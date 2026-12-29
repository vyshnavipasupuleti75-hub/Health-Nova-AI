from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from .schema import FEATURES, NUMERIC_RAW, RAW_FEATURES, SEXES
from .registry import RegistryError, resolve_deployed_model

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"

LABELS = {
    "age": "Age", "sex": "Sex", "total_bilirubin": "Total bilirubin", "direct_bilirubin": "Direct bilirubin",
    "alp": "ALP", "alt": "ALT", "ast": "AST", "total_protein": "Total protein", "albumin": "Albumin",
}


class ModelUnavailable(RuntimeError):
    pass


class InvalidInput(ValueError):
    """Raised for missing, mistyped, impossible or inconsistent features (never for a model failure)."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


class LoadedModel:
    def __init__(self, directory: Path):
        self.directory = directory
        self.card: dict[str, Any] = json.loads((directory / "model_card.json").read_text(encoding="utf-8"))
        self.pipeline = joblib.load(directory / "model.joblib")
        self.name: str = self.card["models"][self.card["selectedModel"]]["label"]
        self.version: str = self.card["modelVersion"]
        self.threshold: float = self.card["trainingConfig"]["decisionThreshold"]
        self.reference = self.card["trainingReference"]


def load_model(models_dir: Path = MODELS_DIR) -> LoadedModel:
    try:
        directory, _ = resolve_deployed_model(models_dir)
    except RegistryError as error:
        raise ModelUnavailable(str(error)) from error
    return LoadedModel(directory)


def validate_features(features: dict[str, Any]) -> dict[str, Any]:
    """Strict validation. Unknown names, missing required fields, wrong types and impossible values are rejected.
    Nothing is imputed or defaulted here."""
    problems: list[str] = []
    allowed = set(RAW_FEATURES)
    unknown = sorted(set(features) - allowed)
    if unknown:
        problems.append(f"Unsupported feature(s): {', '.join(unknown)}")
    missing = [LABELS[k] for k in RAW_FEATURES if features.get(k) is None]
    if missing:
        problems.append(f"Missing required feature(s): {', '.join(missing)}")
    clean: dict[str, Any] = {}
    for name in NUMERIC_RAW:
        value = features.get(name)
        if value is None:
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            problems.append(f"{LABELS[name]} must be a finite number")
            continue
        unit, lo, hi = FEATURES[name]
        if not lo <= value <= hi:
            problems.append(f"{LABELS[name]} {value} {unit} is outside the plausible range {lo}-{hi}")
            continue
        clean[name] = float(value)
    sex = features.get("sex")
    if sex is not None:
        if sex not in SEXES:
            problems.append("Sex must be 'Male' or 'Female'")
        else:
            clean["sex"] = sex
    if "total_protein" in clean and "albumin" in clean and clean["total_protein"] - clean["albumin"] <= 0.05:
        problems.append("Total protein must exceed albumin (globulin would be zero or negative)")
    if "total_bilirubin" in clean and "direct_bilirubin" in clean and clean["direct_bilirubin"] > clean["total_bilirubin"] + 1e-9:
        problems.append("Direct bilirubin cannot exceed total bilirubin")
    if clean.get("age", 0) > 90:
        clean["age"] = 90.0  # ILPD records every age above 89 as 90
    if problems:
        raise InvalidInput(problems)
    return clean


def _score(model: LoadedModel, row: dict[str, Any]) -> float:
    frame = pd.DataFrame([row], columns=RAW_FEATURES)
    return float(model.pipeline.predict_proba(frame)[0, 1])


def predict(model: LoadedModel, features: dict[str, Any]) -> dict[str, Any]:
    row = validate_features(features)
    score = _score(model, row)

    # Explanation: how much the score changes when one input is replaced by the training-set median
    # (sex: swapped). Model-agnostic, local, and descriptive only: it is not a causal statement.
    contributions = []
    for name in RAW_FEATURES:
        alt = dict(row)
        alt[name] = ("Female" if row["sex"] == "Male" else "Male") if name == "sex" else model.reference["median"][name]
        delta = score - _score(model, alt)
        contributions.append({"feature": name, "label": LABELS[name], "value": row[name], "unit": FEATURES.get(name, ("",))[0],
                              "effect": round(delta, 4)})
    contributions.sort(key=lambda c: abs(c["effect"]), reverse=True)

    outside = [
        {"feature": n, "label": LABELS[n], "value": row[n], "trainingMin": model.reference["min"][n], "trainingMax": model.reference["max"][n]}
        for n in NUMERIC_RAW
        if not model.reference["min"][n] <= row[n] <= model.reference["max"][n]]

    return {
        "status": "ok",
        "modelName": model.name,
        "modelVersion": model.version,
        "datasetName": model.card["dataset"]["name"],
        "score": round(score, 4),
        "scoreMeaning": "Uncalibrated model score for the ILPD 'liver patient' class (0-1). It is not a clinical probability or a diagnosis.",
        "threshold": model.threshold,
        "pattern": "resembles-ilpd-liver-patient-group" if score >= model.threshold else "resembles-ilpd-non-liver-patient-group",
        "topContributors": contributions[:4],
        "outsideTrainingRange": outside,
    }
