"""Read-only registry for deployed research models and dataset provenance."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_PATH = ROOT / "data" / "datasets.json"
MODELS_DIR = ROOT / "models"


class RegistryError(ValueError):
    pass


def load_dataset_registry(path: Path = REGISTRY_PATH) -> dict[str, Any]:
    """Load and validate dataset records without downloading or opening raw clinical files."""
    try:
        registry = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RegistryError("Dataset registry could not be read") from error
    datasets = registry.get("datasets") if isinstance(registry, dict) else None
    if not isinstance(datasets, list):
        raise RegistryError("Dataset registry must contain a datasets list")
    ids = [item.get("id") for item in datasets if isinstance(item, dict)]
    if len(ids) != len(datasets) or any(not value for value in ids) or len(ids) != len(set(ids)):
        raise RegistryError("Dataset records must have unique non-empty IDs")
    for item in datasets:
        if item.get("acquisitionStatus") == "present-and-hash-verified":
            if not item.get("localFile") or not item.get("localSha256") or not item.get("localProvenance"):
                raise RegistryError(f"Present dataset {item['id']} is missing local provenance")
        if item.get("useStatus", "").startswith("candidate") and item.get("localFile"):
            raise RegistryError(f"Candidate dataset {item['id']} must not imply it is locally acquired")
    return registry


def load_deployed_model_card(models_dir: Path = MODELS_DIR) -> dict[str, Any]:
    """Resolve current.json and model card, and fail closed on inconsistent inventory."""
    directory, card = resolve_deployed_model(models_dir)
    if not (directory / "model.joblib").is_file():
        raise RegistryError("Current model artifact is missing")
    return card


def resolve_deployed_model(models_dir: Path = MODELS_DIR) -> tuple[Path, dict[str, Any]]:
    """Resolve the active pointer only when its entry, card, and artifact agree."""
    try:
        current = json.loads((models_dir / "current.json").read_text(encoding="utf-8"))
        version = current["version"]
        if not isinstance(version, str) or Path(version).name != version:
            raise RegistryError("Current model version is invalid")
        directory = models_dir / version
        card = json.loads((directory / "model_card.json").read_text(encoding="utf-8"))
        registry = json.loads((models_dir / "registry.json").read_text(encoding="utf-8"))
    except RegistryError:
        raise
    except (OSError, KeyError, TypeError, json.JSONDecodeError) as error:
        raise RegistryError("Current model pointer, registry, or card is missing or invalid") from error
    entries = [item for item in registry.get("models", []) if item.get("artifactDirectory") == version]
    if len(entries) != 1:
        raise RegistryError("Current model pointer must resolve to exactly one model registry entry")
    entry = entries[0]
    if entry.get("modelVersion") != card.get("modelVersion") or card.get("modelVersion", "").replace("+", "-") != version:
        raise RegistryError("Current model registry entry and model card do not agree")
    if not card.get("dataset", {}).get("name") or not card.get("selectedModel"):
        raise RegistryError("Current model card is missing its dataset or selected model")
    if not (directory / "model.joblib").is_file():
        raise RegistryError("Current model artifact is missing")
    datasets = load_dataset_registry()["datasets"]
    dataset = next((item for item in datasets if item["id"] == entry.get("datasetId")), None)
    if not dataset or dataset["name"] != card["dataset"]["name"]:
        raise RegistryError("Model registry dataset does not match the model card")
    return directory, card
