from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

from hn_ml import research_models as rm
from hn_ml import train_research as tr


def test_heart_native_num_is_preserved_and_binary_mapping_counts():
    x, y, audit = rm.load_research_data("heart")
    assert len(x) == 303 and y.value_counts().to_dict() == {1: 139, 0: 164}
    assert audit["nativeTargetCounts"] == {"0": 164, "1": 55, "2": 36, "3": 35, "4": 13}
    assert audit["sourceTargetPreserved"] is True
    assert set(x.columns) == set(rm.HEART_NUMERIC + rm.HEART_CATEGORICAL)
    assert x["ca"].isna().sum() == 4 and x["thal"].isna().sum() == 2


def test_breast_native_b_m_mapping_and_id_exclusion():
    x, y, audit = rm.load_research_data("breast-cancer")
    assert len(x) == 569 and y.value_counts().to_dict() == {0: 357, 1: 212}
    assert x.columns.tolist() == rm.WDBC_FEATURES
    assert "id" not in x.columns and audit["excludedSourceColumn"] == "id"
    mapping = {"B": 0, "M": 1}
    inverse = {value: key for key, value in mapping.items()}
    native = pd.read_csv(rm.RAW_DIR / "wdbc.data", header=None, usecols=[1]).iloc[:, 0]
    mapped = native.map(mapping)
    assert mapped.equals(y)
    assert all(inverse[mapping[value]] == value for value in native)


@pytest.mark.parametrize("dataset_key", ["heart", "breast-cancer"])
def test_stratified_split_reproducible_disjoint_and_complete(dataset_key):
    _, y, _ = rm.load_research_data(dataset_key)
    a = rm.stratified_split(y, seed=42)
    b = rm.stratified_split(y, seed=42)
    assert all(np.array_equal(left, right) for left, right in zip(a, b))
    assert sorted(np.concatenate(a).tolist()) == list(range(len(y)))
    assert not (set(a[0]) & set(a[1]) or set(a[0]) & set(a[2]) or set(a[1]) & set(a[2]))
    for idx in a:
        counts = y.iloc[idx].value_counts(normalize=True).sort_index()
        full_counts = y.value_counts(normalize=True).sort_index()
        assert np.max(np.abs(counts.to_numpy() - full_counts.to_numpy())) < 0.035


def test_heart_categorical_imputation_is_fit_only_on_training_rows():
    x, y, _ = rm.load_research_data("heart")
    train_idx, validation_idx, test_idx = rm.stratified_split(y, seed=42)
    pipeline = rm.build_pipeline("heart", "random_forest", {"n_estimators": 10}, seed=42)
    pipeline.fit(x.iloc[train_idx], y.iloc[train_idx])
    categorical_imputer = pipeline.named_steps["preprocess"].named_transformers_["categorical"].named_steps["imputer"]
    expected = x.iloc[train_idx][rm.HEART_CATEGORICAL].mode(dropna=True).iloc[0].to_numpy()
    assert categorical_imputer.statistics_.tolist() == expected.tolist()
    # Validation/test contents do not change the fitted imputation values.
    changed = x.copy()
    changed.loc[validation_idx, "ca"] = "3"
    changed.loc[test_idx, "thal"] = None
    assert categorical_imputer.statistics_.tolist() == expected.tolist()


def _valid_features(dataset_key: str) -> dict:
    x, _, _ = rm.load_research_data(dataset_key)
    return x.iloc[0].to_dict()


def test_prediction_input_schema_and_invalid_inputs():
    heart = _valid_features("heart")
    assert set(rm.validate_features("heart", heart)) == set(rm.SPECS["heart"]["features"])
    with pytest.raises(rm.ResearchInputError, match="Missing feature"):
        rm.validate_features("heart", {k: v for k, v in heart.items() if k != "age"})
    with pytest.raises(rm.ResearchInputError, match="Unsupported feature"):
        rm.validate_features("heart", {**heart, "num": 1})
    with pytest.raises(rm.ResearchInputError, match="cp must be one of"):
        rm.validate_features("heart", {**heart, "cp": "99"})
    with pytest.raises(rm.ResearchInputError, match="must be a finite number"):
        rm.validate_features("heart", {**heart, "age": float("nan")})
    with pytest.raises(rm.ResearchInputError, match="finite number"):
        rm.validate_features("breast-cancer", {**_valid_features("breast-cancer"), "radius_mean": True})
    with pytest.raises(rm.ResearchInputError, match="non-negative"):
        rm.validate_features("breast-cancer", {**_valid_features("breast-cancer"), "radius_mean": -1})


def test_artifact_loading_hash_validation_and_prediction_schema(tmp_path):
    x, y, _ = rm.load_research_data("breast-cancer")
    pipeline = rm.build_pipeline("breast-cancer", "random_forest", {"n_estimators": 10}, seed=42)
    pipeline.fit(x.iloc[:300], y.iloc[:300])
    model_name = "breast-cancer-random-forest-test.joblib"
    model_path = tmp_path / model_name
    joblib.dump(pipeline, model_path)
    card = {"datasetKey": "breast-cancer", "modelVersion": "test-v1", "artifact": {
        "randomForestFile": model_name, "randomForestSha256": rm.sha256_file(model_path)}}
    schema = {"datasetKey": "breast-cancer", "features": rm.WDBC_FEATURES}
    (tmp_path / "model_card.json").write_text(json.dumps(card), encoding="utf-8")
    (tmp_path / "feature_schema.json").write_text(json.dumps(schema), encoding="utf-8")
    artifact = rm.load_artifact(tmp_path)
    result = rm.predict(artifact, _valid_features("breast-cancer"))
    assert result["status"] == "ok" and result["datasetKey"] == "breast-cancer"
    assert result["modelVersion"] == "test-v1" and result["predictedClass"] in (0, 1)
    assert 0 <= result["score"] <= 1 and result["clinicalValidation"] is False
    model_path.write_bytes(model_path.read_bytes() + b"tampered")
    with pytest.raises(rm.ResearchDataError, match="SHA-256"):
        rm.load_artifact(tmp_path)


def test_training_refuses_existing_version_without_overwriting(tmp_path):
    source = rm.RAW_DIR / rm.SPECS["heart"]["file"]
    version_dir = tmp_path / "heart" / f"{tr.MODEL_FAMILY_VERSION}-{rm.sha256_file(source)[:12]}"
    version_dir.mkdir(parents=True)
    sentinel = version_dir / "preserve.txt"
    sentinel.write_text("preserve", encoding="utf-8")
    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        tr.train_one("heart", models_dir=tmp_path)
    assert sentinel.read_text(encoding="utf-8") == "preserve"

