"""Train + compare Random Forest and XGBoost on the UCI ILPD data and write a versioned artifact.

    python -m hn_ml.train            (from ml-service/)

Flow: load -> audit -> clean (dedupe) -> stratified 60/20/20 split -> per family: 5-fold CV grid search on
TRAIN only -> fit on train -> metrics on train + validation -> pick family by validation ROC-AUC ->
single evaluation of both families on the untouched TEST set -> save artifact + model card.
Preprocessing (imputer medians) is fitted inside the pipeline on training rows only.
"""
from __future__ import annotations

import hashlib
import itertools
import json
import os
import platform
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
import xgboost
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer
from xgboost import XGBClassifier

from . import data as data_mod
from .evaluate import bootstrap_ci, classification_metrics
from .features import engineer
from .schema import FEATURES, MODEL_FEATURES, NUMERIC_RAW, RAW_FEATURES, SEXES

SEED = 42
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
MODEL_FAMILY_VERSION = "1.0.0"

GRIDS = {
    "random_forest": {"n_estimators": [200, 400], "max_depth": [4, 8, None], "min_samples_leaf": [2, 5]},
    "xgboost": {"n_estimators": [100, 250], "max_depth": [2, 3, 4], "learning_rate": [0.03, 0.1],
                "subsample": [0.8], "colsample_bytree": [0.8]},
}
LABELS = {"random_forest": "Random Forest", "xgboost": "XGBoost"}


def build_pipeline(family: str, params: dict, scale_pos_weight: float = 1.0) -> Pipeline:
    if family == "random_forest":
        clf = RandomForestClassifier(random_state=SEED, class_weight="balanced", n_jobs=1, **params)
    else:
        clf = XGBClassifier(random_state=SEED, scale_pos_weight=scale_pos_weight, eval_metric="logloss",
                            n_jobs=1, tree_method="hist", **params)
    return Pipeline([
        ("engineer", FunctionTransformer(engineer)),
        ("impute", SimpleImputer(strategy="median")),
        ("model", clf),
    ])


def split(df: pd.DataFrame, seed: int = SEED):
    """Stratified 60/20/20. Duplicates were removed beforehand, so no record appears in two splits."""
    strat = df["y"].astype(str) + "_" + df["sex"]
    train, rest = train_test_split(df, test_size=0.4, random_state=seed, stratify=strat)
    val, test = train_test_split(rest, test_size=0.5, random_state=seed, stratify=strat.loc[rest.index])
    return train, val, test


def _cv_auc(family, params, X, y, spw) -> float:
    scores = []
    for tr, va in StratifiedKFold(5, shuffle=True, random_state=SEED).split(X, y):
        p = build_pipeline(family, params, spw).fit(X.iloc[tr], y.iloc[tr])
        scores.append(roc_auc_score(y.iloc[va], p.predict_proba(X.iloc[va])[:, 1]))
    return float(np.mean(scores))


def tune(family, X, y):
    spw = float((y == 0).sum() / (y == 1).sum())
    keys = list(GRIDS[family])
    best = None
    for combo in itertools.product(*GRIDS[family].values()):
        params = dict(zip(keys, combo))
        score = _cv_auc(family, params, X, y, spw)
        if best is None or score > best[0] + 1e-12:
            best = (score, params)
    return best[1], best[0], spw


def run(raw_path: Path = data_mod.ILPD_CSV, out_dir: Path = MODELS_DIR, seed: int = SEED) -> Path:
    raw = data_mod.load_raw(raw_path)
    audit = data_mod.audit(raw)
    df = data_mod.clean(raw)
    dataset_hash = hashlib.sha256(pd.util.hash_pandas_object(df, index=False).values.tobytes()).hexdigest()[:12]
    model_version = f"{MODEL_FAMILY_VERSION}+{dataset_hash}"
    target = out_dir / model_version.replace("+", "-")
    if target.exists():
        raise FileExistsError(
            f"Refusing to overwrite versioned model artifact {target}. Bump MODEL_FAMILY_VERSION or use a new output directory."
        )
    train, val, test = split(df, seed)
    cols = RAW_FEATURES
    Xtr, ytr, Xva, yva, Xte, yte = train[cols], train["y"], val[cols], val["y"], test[cols], test["y"]

    families, fitted = {}, {}
    for family in ("random_forest", "xgboost"):
        params, cv_auc, spw = tune(family, Xtr, ytr)
        model = build_pipeline(family, params, spw).fit(Xtr, ytr)
        fitted[family] = model
        families[family] = {
            "label": LABELS[family],
            "hyperparameters": params,
            "cvRocAucOnTrain": cv_auc,
            "train": classification_metrics(ytr, model.predict_proba(Xtr)[:, 1]),
            "validation": classification_metrics(yva, model.predict_proba(Xva)[:, 1]),
        }

    # Model selection uses VALIDATION ROC-AUC only (threshold-free, robust to the ~71/29 class imbalance).
    selected = max(families, key=lambda f: families[f]["validation"]["rocAuc"])
    other = next(f for f in families if f != selected)
    # The test set is evaluated once, after selection, for every family (for the comparison charts).
    for family, model in fitted.items():
        prob = model.predict_proba(Xte)[:, 1]
        families[family]["test"] = classification_metrics(yte, prob)
        families[family]["testConfidenceIntervals95"] = {
            m: bootstrap_ci(yte.values, prob, m) for m in ("rocAuc", "recall", "precision", "accuracy")}

    card = {
        "modelVersion": model_version,
        "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "task": "Binary classification: ILPD 'liver patient' vs 'non-liver patient' from routine liver blood tests",
        "intendedUse": "Experimental research/education screening signal. Not a diagnosis. Cannot identify the cause of any liver condition.",
        "dataset": {
            "name": "ILPD (Indian Liver Patient Dataset)",
            "source": "UCI Machine Learning Repository",
            "url": "https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset",
            "license": "CC BY 4.0 (stated on the UCI dataset page)",
            "citation": "Ramana, B., Surendra, M., Babu, P., Venkateswarlu, N. (2012). A Critical Comparative Study of Liver Patients from USA and INDIA. Int. J. Computer Science 9.",
            "targetColumn": "Selector (1 = liver patient -> positive class, 2 = non-liver patient)",
            "datasetVersion": dataset_hash,
            "audit": audit,
            "rowsAfterCleaning": int(len(df)),
            "splitSizes": {"train": int(len(train)), "validation": int(len(val)), "test": int(len(test))},
            "positiveRate": {"train": float(ytr.mean()), "validation": float(yva.mean()), "test": float(yte.mean())},
            "limitations": [
                "583 records from one region (north-east Andhra Pradesh, India); may not generalise to other populations.",
                "No patient identifier exists, so patient-level leakage cannot be excluded. Exact duplicates were removed before splitting.",
                "'Liver patient' is a coarse label; the cause and severity of disease are unknown.",
                "Small test set: see the confidence intervals; differences between models may be within noise.",
                "Ages above 89 are recorded as 90 in the source data.",
            ],
        },
        "trainingConfig": {
            "seed": seed, "split": "stratified 60/20/20 on target+sex", "selectionMetric": "validation ROC-AUC",
            "tuning": "5-fold stratified CV grid search on the training split only", "decisionThreshold": 0.5,
            "classImbalance": "RF class_weight='balanced'; XGBoost scale_pos_weight = n_negative/n_positive (train)",
            "calibration": "Not evaluated. Probabilities are model scores, not calibrated risks.",
        },
        "preprocessing": {
            "steps": ["feature engineering (row-wise)", "median imputation fitted on training rows only"],
            "inputFeatures": cols, "modelFeatures": MODEL_FEATURES,
            "engineered": ["is_male", "direct_fraction = DB/TB", "ast_alt_ratio = AST/ALT",
                           "ag_ratio = albumin/(total protein - albumin)"],
            "droppedColumn": "ag_ratio_reported (4 missing in source; replaced by derived ag_ratio)",
        },
        "selectedModel": selected,
        "selectionRationale": (
            f"{LABELS[selected]} had the higher ROC-AUC on the validation split "
            f"({families[selected]['validation']['rocAuc']:.3f} vs {families[other]['validation']['rocAuc']:.3f}). "
            "Test-set metrics were computed only after this choice."),
        "models": families,
        "majorityClassBaseline": {
            "accuracy": float(max(yte.mean(), 1 - yte.mean())),
            "note": "Accuracy of always predicting the most common class on the test split; compare model accuracy against this."},
        "trainingReference": {
            "median": {k: float(Xtr[k].median()) for k in NUMERIC_RAW},
            "min": {k: float(Xtr[k].min()) for k in NUMERIC_RAW},
            "max": {k: float(Xtr[k].max()) for k in NUMERIC_RAW},
            "note": "Statistics of the training split only.",
        },
        "environment": {"python": platform.python_version(), "scikit-learn": sklearn.__version__,
                        "xgboost": xgboost.__version__, "pandas": pd.__version__},
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    target.mkdir(parents=False, exist_ok=False)
    joblib.dump(fitted[selected], target / "model.joblib")
    (target / "model_card.json").write_text(json.dumps(card, indent=2), encoding="utf-8")
    (target / "feature_schema.json").write_text(json.dumps({
        "schemaVersion": 1,
        "target": {"name": "selector", "mapping": {"1": "liver patient", "2": "non-liver patient"}},
        "inputFeatures": [{"name": "age", "type": "number", "unit": "years", "range": [1, 120]},
                          {"name": "sex", "type": "categorical", "values": list(SEXES)},
                          *[{"name": name, "type": "number", "unit": FEATURES[name][0], "range": [FEATURES[name][1], FEATURES[name][2]]}
                            for name in NUMERIC_RAW if name != "age"]],
        "modelFeatures": MODEL_FEATURES,
    }, indent=2), encoding="utf-8")
    (target / "training_config.json").write_text(json.dumps({
        **card["trainingConfig"], "selectedModel": selected, "selectedHyperparameters": families[selected]["hyperparameters"],
        "datasetHash": dataset_hash,
    }, indent=2), encoding="utf-8")
    (target / "evaluation_report.json").write_text(json.dumps({
        "selectedModel": selected, "models": families, "majorityClassBaseline": card["majorityClassBaseline"],
    }, indent=2), encoding="utf-8")

    registry_path = out_dir / "registry.json"
    registry = json.loads(registry_path.read_text(encoding="utf-8")) if registry_path.exists() else {"schemaVersion": 1, "models": []}
    entries = registry.get("models")
    if not isinstance(entries, list) or any(
        item.get("artifactDirectory") == target.name or item.get("modelVersion") == model_version
        for item in entries if isinstance(item, dict)
    ):
        raise ValueError("Model registry contains a duplicate or invalid models list")
    entries.append({
        "id": f"ilpd-liver-pattern-{target.name}", "diseaseArea": "liver-pattern", "modelVersion": model_version,
        "datasetId": "uci-ilpd-225", "task": card["task"], "status": "experimental-research-only",
        "artifactDirectory": target.name, "clinicalDiagnosticUse": False,
    })

    def write_json_atomically(path: Path, value: dict) -> None:
        temp_name = None
        try:
            with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False) as temp:
                temp_name = temp.name
                json.dump(value, temp, indent=2)
                temp.flush()
                os.fsync(temp.fileno())
            os.replace(temp_name, path)
        finally:
            if temp_name and os.path.exists(temp_name):
                os.unlink(temp_name)

    # Register the immutable artifact before activating it; current.json is replaced last.
    write_json_atomically(registry_path, registry)
    write_json_atomically(out_dir / "current.json", {"version": target.name})
    return target


if __name__ == "__main__":
    print(f"Saved artifact: {run()}")
