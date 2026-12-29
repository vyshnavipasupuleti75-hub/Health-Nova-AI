"""Isolated, non-serving research models for UCI Heart Disease and WDBC.

These artifacts intentionally do not use the deployed ILPD registry or API. The
source files are read-only; targets and preprocessing are created in memory.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
RESEARCH_MODELS_DIR = ROOT / "models" / "research"

HEART_COLUMNS = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang",
                 "oldpeak", "slope", "ca", "thal", "num"]
HEART_NUMERIC = ["age", "trestbps", "chol", "thalach", "oldpeak"]
HEART_CATEGORICAL = ["sex", "cp", "fbs", "restecg", "exang", "slope", "ca", "thal"]
HEART_ENUMS = {
    "sex": ["0", "1"], "cp": ["1", "2", "3", "4"], "fbs": ["0", "1"],
    "restecg": ["0", "1", "2"], "exang": ["0", "1"], "slope": ["1", "2", "3"],
    "ca": ["0", "1", "2", "3"], "thal": ["3", "6", "7"],
}
HEART_RANGES = {
    "age": (1, 120), "trestbps": (50, 300), "chol": (50, 700),
    "thalach": (40, 250), "oldpeak": (0, 10),
}
WDBC_MEASURES = ["radius", "texture", "perimeter", "area", "smoothness", "compactness", "concavity",
                 "concave_points", "symmetry", "fractal_dimension"]
WDBC_FEATURES = [f"{measure}_{stat}" for stat in ("mean", "se", "worst") for measure in WDBC_MEASURES]
SPECS: dict[str, dict[str, Any]] = {
    "heart": {
        "dataset_id": "uci-heart-45-cleveland", "dataset_name": "UCI Heart Disease (processed Cleveland subset)",
        "file": "processed.cleveland.data", "source_url": "https://archive.ics.uci.edu/dataset/45/heart+disease",
        "license": "CC BY 4.0", "target_column": "num", "positive_label": "heart-disease-present",
        "numeric": HEART_NUMERIC, "categorical": HEART_CATEGORICAL,
        "features": HEART_NUMERIC + HEART_CATEGORICAL,
        "mapping": {"0": 0, "1": 1, "2": 1, "3": 1, "4": 1},
        "labels": {"0": "no disease label (num=0)", "1": "disease label (num=1–4)"},
        "limitations": [
            "Small historical Cleveland cohort; no external validation or clinical validation.",
            "Binary target merges native num categories 1–4 and is a research convention, not a diagnosis.",
            "Source has no patient identifier suitable for grouped splitting.",
            "Missing ca and thal values are imputed from training folds only.",
        ],
    },
    "breast-cancer": {
        "dataset_id": "uci-wdbc-17", "dataset_name": "Breast Cancer Wisconsin (Diagnostic)",
        "file": "wdbc.data", "source_url": "https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic",
        "license": "CC BY 4.0", "target_column": "diagnosis", "positive_label": "malignant",
        "numeric": WDBC_FEATURES, "categorical": [], "features": WDBC_FEATURES,
        "mapping": {"B": 0, "M": 1}, "labels": {"0": "benign", "1": "malignant"},
        "limitations": [
            "Small historical FNA-derived dataset; features are numeric measurements, not raw medical images.",
            "No external validation or clinical validation; model scores are not diagnostic probabilities.",
            "The source ID column is excluded from predictors.",
        ],
    },
}


class ResearchDataError(ValueError):
    pass


class ResearchInputError(ValueError):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


@dataclass
class ResearchArtifact:
    directory: Path
    card: dict[str, Any]
    pipeline: Pipeline


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _read_source(dataset_key: str, raw_dir: Path = RAW_DIR) -> tuple[pd.DataFrame, pd.Series, dict[str, Any]]:
    if dataset_key not in SPECS:
        raise ResearchDataError(f"Unsupported research dataset: {dataset_key}")
    spec = SPECS[dataset_key]
    path = Path(raw_dir) / spec["file"]
    if not path.is_file():
        raise ResearchDataError(f"Source file is missing: {path}")
    if dataset_key == "heart":
        native = pd.read_csv(path, header=None, names=HEART_COLUMNS, na_values=["?"], keep_default_na=True)
        if native.shape != (303, 14):
            raise ResearchDataError(f"Unexpected UCI Cleveland shape {native.shape}; expected (303, 14)")
        target_native = pd.to_numeric(native["num"], errors="coerce")
        if target_native.isna().any() or not set(target_native.astype(int).unique()) <= {0, 1, 2, 3, 4}:
            raise ResearchDataError("Heart native num target has missing or unsupported values")
        y = (target_native != 0).astype(int).rename("target")
        x = native[spec["features"]].copy()
        for column in spec["categorical"]:
            x[column] = x[column].map(lambda value: pd.NA if pd.isna(value) else str(int(value)))
        for column in spec["numeric"]:
            x[column] = pd.to_numeric(x[column], errors="coerce")
        audit = {
            "rows": int(len(native)), "nativeTargetCounts": {str(int(k)): int(v) for k, v in target_native.value_counts().sort_index().items()},
            "derivedTargetCounts": {str(int(k)): int(v) for k, v in y.value_counts().sort_index().items()},
            "missingByFeature": {str(k): int(v) for k, v in x.isna().sum().items() if v},
            "exactDuplicateRows": int(native.duplicated().sum()),
            "sourceTargetPreserved": True,
        }
    else:
        native = pd.read_csv(path, header=None, names=["id", "diagnosis", *WDBC_FEATURES])
        if native.shape != (569, 32):
            raise ResearchDataError(f"Unexpected WDBC shape {native.shape}; expected (569, 32)")
        if set(native["diagnosis"].dropna().unique()) != {"B", "M"}:
            raise ResearchDataError("WDBC diagnosis must contain only native labels B and M")
        if native["id"].duplicated().any():
            raise ResearchDataError("WDBC source ID values are not unique")
        y = native["diagnosis"].map(spec["mapping"]).astype(int).rename("target")
        x = native[WDBC_FEATURES].apply(pd.to_numeric, errors="coerce")
        if x.isna().any().any():
            raise ResearchDataError("WDBC numeric feature parsing produced missing values")
        audit = {
            "rows": int(len(native)), "nativeTargetCounts": dict(sorted(native["diagnosis"].value_counts().to_dict().items())),
            "derivedTargetCounts": {str(int(k)): int(v) for k, v in y.value_counts().sort_index().items()},
            "missingByFeature": {str(k): int(v) for k, v in x.isna().sum().items() if v},
            "exactDuplicateRows": int(native.duplicated().sum()), "sourceTargetPreserved": True,
            "excludedSourceColumn": "id",
        }
    if x.columns.tolist() != spec["features"] or len(x) != len(y):
        raise ResearchDataError("Prepared feature schema does not match its dataset specification")
    return x.reset_index(drop=True), y.reset_index(drop=True), audit


def load_research_data(dataset_key: str, raw_dir: Path = RAW_DIR) -> tuple[pd.DataFrame, pd.Series, dict[str, Any]]:
    """Read an immutable source and derive labels without writing to it."""
    return _read_source(dataset_key, raw_dir)


def make_preprocessor(dataset_key: str, *, scale_numeric: bool) -> ColumnTransformer:
    spec = SPECS[dataset_key]
    transformers = []
    if spec["numeric"]:
        numeric_steps: list[tuple[str, Any]] = [("imputer", SimpleImputer(strategy="median", keep_empty_features=True))]
        if scale_numeric:
            numeric_steps.append(("scaler", StandardScaler()))
        transformers.append(("numeric", Pipeline(numeric_steps), spec["numeric"]))
    if spec["categorical"]:
        categorical = Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent", keep_empty_features=True)),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ])
        transformers.append(("categorical", categorical, spec["categorical"]))
    return ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=True)


def build_pipeline(dataset_key: str, family: str, params: dict[str, Any], *, seed: int) -> Pipeline:
    from sklearn.dummy import DummyClassifier
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.linear_model import LogisticRegression

    if family == "random_forest":
        estimator = RandomForestClassifier(random_state=seed, class_weight="balanced", n_jobs=1, **params)
        scaler = False
    elif family == "logistic_regression":
        estimator = LogisticRegression(random_state=seed, class_weight="balanced", max_iter=4000, **params)
        scaler = True
    elif family == "dummy_most_frequent":
        estimator = DummyClassifier(strategy="most_frequent")
        scaler = False
    else:
        raise ResearchDataError(f"Unsupported model family: {family}")
    return Pipeline([("preprocess", make_preprocessor(dataset_key, scale_numeric=scaler)), ("model", estimator)])


def stratified_split(y: pd.Series, *, seed: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    from sklearn.model_selection import train_test_split

    positions = np.arange(len(y))
    train_idx, remaining = train_test_split(positions, test_size=0.4, random_state=seed, stratify=y)
    validation_idx, test_idx = train_test_split(remaining, test_size=0.5, random_state=seed, stratify=y.iloc[remaining])
    if len(set(train_idx) & set(validation_idx) | set(train_idx) & set(test_idx) | set(validation_idx) & set(test_idx)):
        raise ResearchDataError("Train, validation, and test positions overlap")
    return np.sort(train_idx), np.sort(validation_idx), np.sort(test_idx)


def validate_features(dataset_key: str, features: Any) -> dict[str, Any]:
    if dataset_key not in SPECS:
        raise ResearchInputError([f"Unsupported dataset: {dataset_key}"])
    if not isinstance(features, dict):
        raise ResearchInputError(["features must be an object"])
    spec = SPECS[dataset_key]
    required = spec["features"]
    problems = []
    missing = [name for name in required if name not in features]
    unknown = sorted(set(features) - set(required))
    if missing:
        problems.append(f"Missing feature(s): {', '.join(missing)}")
    if unknown:
        problems.append(f"Unsupported feature(s): {', '.join(unknown)}")
    clean: dict[str, Any] = {}
    for name in spec["numeric"]:
        if name not in features:
            continue
        value = features[name]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            problems.append(f"{name} must be a finite number")
        else:
            if dataset_key == "breast-cancer" and value < 0:
                problems.append(f"{name} must be non-negative")
            elif dataset_key == "heart" and not HEART_RANGES[name][0] <= value <= HEART_RANGES[name][1]:
                low, high = HEART_RANGES[name]
                problems.append(f"{name} must be between {low} and {high}")
            else:
                clean[name] = float(value)
    for name in spec["categorical"]:
        if name not in features:
            continue
        value = features[name]
        if value is None and name in ("ca", "thal"):
            clean[name] = None
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float, str)):
            problems.append(f"{name} must be a valid category code")
            continue
        if isinstance(value, float) and not math.isfinite(value):
            problems.append(f"{name} must be a valid category code")
            continue
        normalized = str(int(value)) if isinstance(value, (int, float)) and float(value).is_integer() else str(value).strip()
        if normalized not in HEART_ENUMS[name]:
            problems.append(f"{name} must be one of {', '.join(HEART_ENUMS[name])}")
        else:
            clean[name] = normalized
    if problems:
        raise ResearchInputError(problems)
    return clean


def load_artifact(directory: Path) -> ResearchArtifact:
    directory = Path(directory)
    try:
        versioned_card = directory / f"model_card-{directory.name}.json"
        card_path = versioned_card if versioned_card.is_file() else directory / "model_card.json"
        card = json.loads(card_path.read_text(encoding="utf-8"))
        model_file = card["artifact"]["randomForestFile"]
        if Path(model_file).name != model_file:
            raise ResearchDataError("Invalid model artifact filename")
        model_path = directory / model_file
        companion = card.get("artifact", {}).get("companionFiles", {})
        schema_file = companion.get("featureSchema", "feature_schema.json")
        if Path(schema_file).name != schema_file:
            raise ResearchDataError("Invalid feature schema filename")
        schema_path = directory / schema_file
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
    except ResearchDataError:
        raise
    except (OSError, KeyError, TypeError, json.JSONDecodeError) as error:
        raise ResearchDataError("Research model card or feature schema is missing or invalid") from error
    if not model_path.is_file() or sha256_file(model_path) != card.get("artifact", {}).get("randomForestSha256"):
        raise ResearchDataError("Research model artifact is missing or its SHA-256 does not match the model card")
    for key, filename in card.get("artifact", {}).get("companionFiles", {}).items():
        if Path(filename).name != filename:
            raise ResearchDataError("Invalid versioned companion filename")
        try:
            companion_hash = sha256_file(directory / filename)
        except OSError as error:
            raise ResearchDataError(f"Research companion file is missing: {filename}") from error
        if companion_hash != card.get("artifact", {}).get("companionSha256", {}).get(key):
            raise ResearchDataError(f"Research companion file hash mismatch: {filename}")
    dataset_key = card.get("datasetKey")
    if dataset_key not in SPECS or schema.get("datasetKey") != dataset_key or schema.get("features") != SPECS[dataset_key]["features"]:
        raise ResearchDataError("Research artifact feature schema is inconsistent")
    pipeline = joblib.load(model_path)
    if not hasattr(pipeline, "predict_proba") or list(pipeline.classes_) != [0, 1]:
        raise ResearchDataError("Research artifact does not expose the expected binary prediction schema")
    return ResearchArtifact(directory=directory, card=card, pipeline=pipeline)


def predict(artifact: ResearchArtifact, features: Any) -> dict[str, Any]:
    dataset_key = artifact.card["datasetKey"]
    clean = validate_features(dataset_key, features)
    frame = pd.DataFrame([clean], columns=SPECS[dataset_key]["features"])
    probabilities = artifact.pipeline.predict_proba(frame)[0]
    score = float(probabilities[list(artifact.pipeline.classes_).index(1)])
    predicted = int(artifact.pipeline.predict(frame)[0])
    return {
        "status": "ok", "datasetKey": dataset_key, "modelVersion": artifact.card["modelVersion"],
        "predictedClass": predicted, "classLabel": SPECS[dataset_key]["labels"][str(predicted)],
        "score": score,
        "scoreMeaning": "Uncalibrated research-model score; not a clinical probability, diagnosis, or assurance that disease is absent.",
        "clinicalValidation": False,
    }

