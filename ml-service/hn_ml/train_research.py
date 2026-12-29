"""Train isolated research baselines/candidates for Heart Disease and WDBC.

Run from ml-service: python -m hn_ml.train_research [heart|breast-cancer|all]
Artifacts are stored below models/research and are never registered or activated.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score, recall_score,
                             roc_auc_score)
from sklearn.model_selection import GridSearchCV, StratifiedKFold

from .research_models import (HEART_ENUMS, RESEARCH_MODELS_DIR, SPECS, ResearchDataError, build_pipeline,
                              load_research_data, sha256_file, stratified_split)

SEED = 42
MODEL_FAMILY_VERSION = "1.0.1"
FAMILIES = ("dummy_most_frequent", "logistic_regression", "random_forest")


def binary_metrics(y_true: np.ndarray, probabilities: np.ndarray, *, threshold: float = 0.5,
                   labels: dict[str, str] | None = None) -> dict[str, Any]:
    y_true = np.asarray(y_true, dtype=int)
    probabilities = np.asarray(probabilities, dtype=float)
    y_pred = (probabilities >= threshold).astype(int)
    matrix = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = (int(v) for v in matrix.ravel())
    by_class = {}
    for class_id in (0, 1):
        one_true = (y_true == class_id).astype(int)
        one_pred = (y_pred == class_id).astype(int)
        ctn, cfp, cfn, ctp = (int(v) for v in confusion_matrix(one_true, one_pred, labels=[0, 1]).ravel())
        by_class[str(class_id)] = {
            "label": (labels or {}).get(str(class_id), str(class_id)), "support": int(one_true.sum()),
            "precision": float(precision_score(one_true, one_pred, zero_division=0)),
            "recall": float(recall_score(one_true, one_pred, zero_division=0)),
            "specificity": float(ctn / (ctn + cfp)) if ctn + cfp else None,
            "f1": float(f1_score(one_true, one_pred, zero_division=0)),
        }
    return {
        "n": int(len(y_true)), "threshold": threshold,
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "specificity": float(tn / (tn + fp)) if tn + fp else None,
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "rocAuc": float(roc_auc_score(y_true, probabilities)) if len(np.unique(y_true)) == 2 else None,
        "confusionMatrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "classWise": by_class,
    }


def _counts(values: pd.Series) -> dict[str, int]:
    return {str(int(k)): int(v) for k, v in values.value_counts().sort_index().items()}


def _grid(dataset_key: str, family: str) -> dict[str, list[Any]]:
    if family == "random_forest":
        return {"model__n_estimators": [150, 300], "model__max_depth": [None, 6],
                "model__min_samples_leaf": [1, 3], "model__max_features": ["sqrt"]}
    if family == "logistic_regression":
        return {"model__C": [0.1, 1.0, 10.0]}
    return {}


def _fit_family(dataset_key: str, family: str, x_train: pd.DataFrame, y_train: pd.Series) -> tuple[Any, dict[str, Any]]:
    base = build_pipeline(dataset_key, family, {}, seed=SEED)
    grid = _grid(dataset_key, family)
    if not grid:
        base.fit(x_train, y_train)
        return base, {"search": "fixed majority-class baseline", "bestParameters": {}}
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    search = GridSearchCV(base, grid, scoring="roc_auc", cv=cv, n_jobs=1, refit=True,
                          return_train_score=False, error_score="raise")
    search.fit(x_train, y_train)
    return search.best_estimator_, {
        "search": "5-fold stratified CV on training partition only", "scoring": "ROC-AUC",
        "bestParameters": {k.removeprefix("model__"): v for k, v in search.best_params_.items()},
        "meanCvRocAuc": float(search.best_score_),
        "stdCvRocAuc": float(search.cv_results_["std_test_score"][search.best_index_]),
        "candidateCount": int(len(search.cv_results_["params"])),
    }


def _positive_scores(model: Any, x: pd.DataFrame) -> np.ndarray:
    class_ids = list(model.classes_)
    if 1 not in class_ids:
        raise ResearchDataError("Fitted candidate does not expose positive class 1")
    return np.asarray(model.predict_proba(x)[:, class_ids.index(1)], dtype=float)


def train_one(dataset_key: str, *, raw_dir: Path | None = None, models_dir: Path = RESEARCH_MODELS_DIR,
              seed: int = SEED) -> Path:
    if dataset_key not in SPECS:
        raise ResearchDataError(f"Unsupported research dataset: {dataset_key}")
    x, y, audit = load_research_data(dataset_key, raw_dir) if raw_dir is not None else load_research_data(dataset_key)
    source_path = (Path(raw_dir) if raw_dir else Path(__file__).resolve().parent.parent / "data" / "raw") / SPECS[dataset_key]["file"]
    source_hash = sha256_file(source_path)
    version = f"{MODEL_FAMILY_VERSION}+{source_hash[:12]}"
    artifact_dir_name = version.replace("+", "-")
    final_dir = Path(models_dir) / dataset_key / artifact_dir_name
    if final_dir.exists():
        raise FileExistsError(f"Refusing to overwrite existing research artifact directory: {final_dir}")

    train_idx, validation_idx, test_idx = stratified_split(y, seed=seed)
    x_train, y_train = x.iloc[train_idx], y.iloc[train_idx]
    x_validation, y_validation = x.iloc[validation_idx], y.iloc[validation_idx]
    x_test, y_test = x.iloc[test_idx], y.iloc[test_idx]
    if min(y_train.value_counts().values) < 5:
        raise ResearchDataError("Training split has fewer than five examples in a class; 5-fold CV is not feasible")

    models: dict[str, Any] = {}
    tuning: dict[str, Any] = {}
    metrics: dict[str, Any] = {}
    spec = SPECS[dataset_key]
    label_map = spec["labels"]
    for family in FAMILIES:
        model, tune_info = _fit_family(dataset_key, family, x_train, y_train)
        models[family] = model
        tuning[family] = tune_info
        metrics[family] = {}
        for split_name, split_x, split_y in (("train", x_train, y_train), ("validation", x_validation, y_validation),
                                             ("test", x_test, y_test)):
            metrics[family][split_name] = binary_metrics(split_y.to_numpy(), _positive_scores(model, split_x), labels=label_map)

    dataset_fingerprint = {"file": spec["file"], "sha256": source_hash, "byteLength": source_path.stat().st_size}
    split_metadata = {
        "seed": seed, "method": "stratified 60/20/20 split; train split is the only input to preprocessing fits and CV tuning",
        "rowIndexBase": 0, "trainRowIndices": train_idx.tolist(), "validationRowIndices": validation_idx.tolist(),
        "testRowIndices": test_idx.tolist(),
        "sizes": {"train": int(len(train_idx)), "validation": int(len(validation_idx)), "test": int(len(test_idx))},
        "targetCounts": {"train": _counts(y_train), "validation": _counts(y_validation), "test": _counts(y_test)},
    }
    versioned_files = {
        family: f"{dataset_key}-{family}-{artifact_dir_name}.joblib" for family in FAMILIES
    }
    companion_files = {
        "featureSchema": f"feature_schema-{artifact_dir_name}.json",
        "splitMetadata": f"split_metadata-{artifact_dir_name}.json",
        "trainingConfig": f"training_config-{artifact_dir_name}.json",
        "evaluationReport": f"evaluation_report-{artifact_dir_name}.json",
    }
    card = {
        "modelVersion": version, "datasetKey": dataset_key, "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "status": "research-only-not-serving", "intendedUse": "Educational research comparison only; not clinically validated and not for diagnosis.",
        "task": f"Binary classification of {spec['dataset_name']} source target under the documented derived mapping.",
        "dataset": {"id": spec["dataset_id"], "name": spec["dataset_name"], "sourceUrl": spec["source_url"],
                    "license": spec["license"], "sourceFile": dataset_fingerprint, "audit": audit},
        "target": {"nativeColumn": spec["target_column"], "mapping": spec["mapping"], "labels": label_map,
                   "positiveLabel": spec["positive_label"]},
        "preprocessing": {
            "features": spec["features"], "numericFeatures": spec["numeric"], "categoricalFeatures": spec["categorical"],
            "steps": (["numeric median imputation", "standard scaling in logistic regression only"] if not spec["categorical"]
                      else ["numeric median imputation", "categorical most-frequent imputation", "one-hot encoding", "standard scaling in logistic regression only"]),
            "fittedOn": "training partition / training CV fold only; no preprocessing fit on validation or test data",
            "excludedFeatures": ["id"] if dataset_key == "breast-cancer" else [],
        },
        "trainingConfig": {
            "seed": seed, "split": split_metadata["method"], "splitSizes": split_metadata["sizes"],
            "cv": "5-fold stratified cross-validation on training partition only for logistic regression and random forest",
            "scoringForTuning": "ROC-AUC", "decisionThreshold": 0.5,
            "candidateModelFamilies": list(FAMILIES), "primaryArtifact": "random_forest",
            "selectionNote": "Random Forest artifact is retained per project request; validation metrics compare all families. Test data was not used for tuning.",
        },
        "tuning": tuning, "evaluation": metrics, "limitations": spec["limitations"],
        "environment": {"python": platform.python_version(), "scikitLearn": sklearn.__version__,
                        "pandas": pd.__version__, "numpy": np.__version__},
    }

    final_dir.parent.mkdir(parents=True, exist_ok=True)
    # Stage the complete immutable version; publish by a non-overwriting directory rename only after all files are written.
    staging = final_dir.parent / f".staging-{artifact_dir_name}-{uuid.uuid4().hex}"
    staging.mkdir(parents=False, exist_ok=False)
    try:
        artifact_hashes = {}
        for family, model in models.items():
            name = versioned_files[family]
            model_path = staging / name
            joblib.dump(model, model_path, compress=3)
            artifact_hashes[family] = sha256_file(model_path)
        schema = {
            "schemaVersion": 1, "datasetKey": dataset_key, "features": spec["features"],
            "numericFeatures": spec["numeric"], "categoricalFeatures": spec["categorical"],
            "categories": HEART_ENUMS if dataset_key == "heart" else {},
            "nullableFeatures": ["ca", "thal"] if dataset_key == "heart" else [],
            "targetNativeColumn": spec["target_column"], "targetMapping": spec["mapping"], "positiveClass": 1,
            "sourceIdExcluded": dataset_key == "breast-cancer",
        }
        config = {"seed": seed, "datasetKey": dataset_key, "datasetSha256": source_hash,
                  "candidateFamilies": list(FAMILIES), "tuning": tuning}
        report = {"datasetKey": dataset_key, "modelVersion": version, "splitMetadata": split_metadata,
                  "metrics": metrics, "tuning": tuning}
        companion_payloads = {"featureSchema": schema, "splitMetadata": split_metadata,
                              "trainingConfig": config, "evaluationReport": report}
        for key, payload in companion_payloads.items():
            name = companion_files[key]
            (staging / name).write_text(json.dumps(payload, indent=2, allow_nan=False), encoding="utf-8")
        card["artifact"] = {
            "randomForestFile": versioned_files["random_forest"], "randomForestSha256": artifact_hashes["random_forest"],
            "comparisonFiles": {family: versioned_files[family] for family in FAMILIES if family != "random_forest"},
            "comparisonSha256": {family: artifact_hashes[family] for family in FAMILIES if family != "random_forest"},
            "companionFiles": companion_files,
            "companionSha256": {key: sha256_file(staging / name) for key, name in companion_files.items()},
        }
        card_name = f"model_card-{artifact_dir_name}.json"
        (staging / card_name).write_text(json.dumps(card, indent=2, allow_nan=False), encoding="utf-8")
        # Recheck destination immediately before rename. No current.json or shared registry is written.
        if final_dir.exists():
            raise FileExistsError(f"Refusing to overwrite existing research artifact directory: {final_dir}")
        os.rename(staging, final_dir)
    except Exception:
        # Keep an incomplete staging directory for forensic review; never touch an existing destination.
        raise
    return final_dir


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", choices=["heart", "breast-cancer", "all"], nargs="?", default="all")
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    keys = ["heart", "breast-cancer"] if args.dataset == "all" else [args.dataset]
    for key in keys:
        print(train_one(key, seed=args.seed))


if __name__ == "__main__":
    main()

