import json
import hashlib
import shutil
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from hn_ml import data, predict as P, train
from hn_ml.evaluate import classification_metrics
from hn_ml.features import engineer
from hn_ml.schema import MODEL_FEATURES

GOOD = {"age": 50, "sex": "Male", "total_bilirubin": 1.0, "direct_bilirubin": 0.3, "alp": 200, "alt": 40,
        "ast": 45, "total_protein": 7.0, "albumin": 3.8}


@pytest.fixture(scope="module")
def raw():
    return data.load_raw()


@pytest.fixture(scope="module")
def cleaned(raw):
    return data.clean(raw)


@pytest.fixture(scope="module")
def model():
    return P.load_model()


# ---- dataset / schema -------------------------------------------------------------------------------
def test_dataset_schema_and_size(raw):
    assert raw.shape == (583, 11)
    assert set(raw["selector"].unique()) == {1, 2}
    assert data.audit(raw)["missingByColumn"] == {"ag_ratio_reported": 4}


def test_clean_removes_duplicates_and_builds_binary_target(raw, cleaned):
    assert len(cleaned) == len(raw) - raw.duplicated().sum()
    assert set(cleaned["y"].unique()) == {0, 1}
    assert (cleaned["y"] == (cleaned["selector"] == 1)).all()


def test_invalid_target_rejected(raw):
    bad = raw.copy()
    bad.loc[0, "selector"] = 3
    with pytest.raises(data.DataError):
        data.clean(bad)


# ---- preprocessing / split / leakage ---------------------------------------------------------------
def test_feature_engineering_columns_and_ratio():
    f = engineer(pd.DataFrame([GOOD]))
    assert list(f.columns) == MODEL_FEATURES
    assert f["ag_ratio"].iloc[0] == pytest.approx(3.8 / 3.2)
    assert f["direct_fraction"].iloc[0] == pytest.approx(0.3, rel=1e-3)


def test_nonpositive_globulin_becomes_nan_not_inf():
    f = engineer(pd.DataFrame([{**GOOD, "total_protein": 3.8}]))
    assert np.isnan(f["ag_ratio"].iloc[0])


def test_split_is_disjoint_complete_and_stratified(cleaned):
    tr, va, te = train.split(cleaned)
    assert not (set(tr.index) & set(va.index)) and not (set(tr.index) & set(te.index)) and not (set(va.index) & set(te.index))
    assert len(tr) + len(va) + len(te) == len(cleaned)
    raw_cols = [c for c in cleaned.columns if c not in ("y", "selector")]
    # no identical feature row in more than one split (duplicates were removed before splitting)
    key = lambda d: set(map(tuple, d[raw_cols].astype(str).values))
    assert not (key(tr) & key(te)) and not (key(tr) & key(va)) and not (key(va) & key(te))
    for part in (va, te):
        assert abs(part["y"].mean() - cleaned["y"].mean()) < 0.05


def test_split_is_reproducible(cleaned):
    a = train.split(cleaned)[2].index.tolist()
    b = train.split(cleaned)[2].index.tolist()
    assert a == b


def test_imputer_is_fitted_on_training_rows_only(cleaned):
    tr, _, _ = train.split(cleaned)
    pipe = train.build_pipeline("random_forest", {"n_estimators": 10}).fit(tr[train.RAW_FEATURES], tr["y"])
    expected = engineer(tr[train.RAW_FEATURES]).median()
    assert np.allclose(pipe.named_steps["impute"].statistics_, expected.values)


def test_training_is_reproducible(cleaned):
    tr, va, _ = train.split(cleaned)
    p = {"n_estimators": 50, "max_depth": 4, "min_samples_leaf": 2}
    a = train.build_pipeline("random_forest", p).fit(tr[train.RAW_FEATURES], tr["y"]).predict_proba(va[train.RAW_FEATURES])
    b = train.build_pipeline("random_forest", p).fit(tr[train.RAW_FEATURES], tr["y"]).predict_proba(va[train.RAW_FEATURES])
    assert np.array_equal(a, b)


# ---- metrics ------------------------------------------------------------------------------------------
def test_metrics_and_confusion_matrix_hand_computed():
    y = [1, 1, 1, 0, 0, 0, 0, 1]
    p = [0.9, 0.8, 0.2, 0.1, 0.6, 0.3, 0.4, 0.7]
    m = classification_metrics(y, p)
    assert m["confusionMatrix"] == {"tn": 3, "fp": 1, "fn": 1, "tp": 3}
    assert m["accuracy"] == 0.75 and m["precision"] == 0.75 and m["recall"] == 0.75
    assert m["specificity"] == 0.75 and m["f1"] == 0.75
    assert m["rocAuc"] == pytest.approx(13 / 16)  # 13 of 16 pos-neg pairs ranked correctly


def test_single_class_gives_no_auc():
    assert classification_metrics([1, 1], [0.9, 0.4])["rocAuc"] is None


# ---- artifact / model card ----------------------------------------------------------------------------
def test_model_card_is_consistent_with_artifact(model):
    c = model.card
    assert c["dataset"]["license"].startswith("CC BY 4.0")
    for fam in ("random_forest", "xgboost"):
        cm = c["models"][fam]["test"]["confusionMatrix"]
        assert sum(cm.values()) == c["dataset"]["splitSizes"]["test"]
    sel = c["selectedModel"]
    assert c["models"][sel]["validation"]["rocAuc"] >= max(m["validation"]["rocAuc"] for m in c["models"].values())


def test_training_refuses_to_overwrite_an_existing_dataset_version(tmp_path, raw):
    cleaned = data.clean(raw)
    dataset_hash = hashlib.sha256(pd.util.hash_pandas_object(cleaned, index=False).values.tobytes()).hexdigest()[:12]
    version_dir = tmp_path / f"{train.MODEL_FAMILY_VERSION}-{dataset_hash}"
    version_dir.mkdir()
    sentinel = version_dir / "preserve-me.txt"
    sentinel.write_text("existing artifact", encoding="utf-8")

    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        train.run(out_dir=tmp_path)

    assert sentinel.read_text(encoding="utf-8") == "existing artifact"


def test_artifact_roundtrip(model, tmp_path):
    joblib.dump(model.pipeline, tmp_path / "m.joblib")
    again = joblib.load(tmp_path / "m.joblib")
    frame = pd.DataFrame([GOOD], columns=train.RAW_FEATURES)
    assert np.allclose(again.predict_proba(frame), model.pipeline.predict_proba(frame))


def test_missing_artifact_reported(tmp_path):
    with pytest.raises(P.ModelUnavailable):
        P.load_model(tmp_path)


# ---- prediction validation ----------------------------------------------------------------------------
def test_predict_ok(model):
    r = P.predict(model, GOOD)
    assert r["status"] == "ok" and 0 <= r["score"] <= 1 and len(r["topContributors"]) == 4
    assert "not a clinical probability" in r["scoreMeaning"]


@pytest.mark.parametrize("change,fragment", [
    ({"alt": None}, "Missing required"),
    ({"mystery": 1}, "Unsupported feature"),
    ({"alt": "40"}, "finite number"),
    ({"alt": float("nan")}, "finite number"),
    ({"alt": -5}, "plausible range"),
    ({"sex": "M"}, "Male"),
    ({"total_protein": 3.8}, "exceed albumin"),
    ({"direct_bilirubin": 5.0}, "cannot exceed"),
])
def test_predict_rejects_bad_input(model, change, fragment):
    with pytest.raises(P.InvalidInput) as e:
        P.predict(model, {**GOOD, **change})
    assert fragment in str(e.value)


def test_out_of_training_range_is_flagged_not_hidden(model):
    r = P.predict(model, {**GOOD, "alt": 9000})
    assert [o["feature"] for o in r["outsideTrainingRange"]] == ["alt"]


# ---- service ------------------------------------------------------------------------------------------
@pytest.fixture()
def client(monkeypatch):
    from hn_ml import service
    monkeypatch.setenv("ML_SERVICE_API_KEY", "test-key")
    service._model = None
    return TestClient(service.app)


def test_service_requires_key(client):
    assert client.post("/v1/predict", json={"features": GOOD}).status_code == 401
    assert client.post("/v1/predict", json={"features": GOOD}, headers={"X-API-Key": "wrong"}).status_code == 401


def test_service_not_open_when_key_unset(monkeypatch):
    from hn_ml import service
    monkeypatch.delenv("ML_SERVICE_API_KEY", raising=False)
    assert TestClient(service.app).get("/v1/model-card", headers={"X-API-Key": ""}).status_code == 503


def test_service_predict_and_validation(client):
    h = {"X-API-Key": "test-key"}
    ok = client.post("/v1/predict", json={"features": GOOD}, headers=h)
    assert ok.status_code == 200 and ok.json()["status"] == "ok"
    bad = client.post("/v1/predict", json={"features": {**GOOD, "alt": None}}, headers=h)
    assert bad.status_code == 422 and bad.json()["status"] == "invalid-input"
    assert client.get("/v1/model-card", headers=h).json()["selectedModel"] in ("random_forest", "xgboost")


def test_service_reports_missing_model(client, monkeypatch, tmp_path):
    from hn_ml import service
    monkeypatch.setattr(P, "MODELS_DIR", tmp_path)
    monkeypatch.setattr(service, "load_model", lambda: P.load_model(tmp_path))
    r = client.post("/v1/predict", json={"features": GOOD}, headers={"X-API-Key": "test-key"})
    assert r.status_code == 503
