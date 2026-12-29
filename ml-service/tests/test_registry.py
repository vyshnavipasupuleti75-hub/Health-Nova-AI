import json

import pytest

from hn_ml.registry import RegistryError, load_dataset_registry, load_deployed_model_card


def test_dataset_registry_distinguishes_acquired_and_candidate_sources():
    registry = load_dataset_registry()
    datasets = {item["id"]: item for item in registry["datasets"]}
    assert datasets["uci-ilpd-225"]["acquisitionStatus"] == "present-and-hash-verified"
    assert datasets["uci-ilpd-225"]["localFile"]
    assert datasets["uci-hcv-571"]["acquisitionStatus"] == "not-downloaded"
    assert datasets["uci-ckd-336"]["acquisitionStatus"] == "not-downloaded"
    assert datasets["uci-cdc-diabetes-891"]["licenseVerifiedAt"] is None


def test_dataset_registry_rejects_duplicate_ids(tmp_path):
    path = tmp_path / "datasets.json"
    path.write_text(json.dumps({"datasets": [{"id": "same"}, {"id": "same"}]}), encoding="utf-8")
    with pytest.raises(RegistryError, match="unique"):
        load_dataset_registry(path)


def test_dataset_registry_rejects_candidate_marked_as_local(tmp_path):
    path = tmp_path / "datasets.json"
    path.write_text(json.dumps({"datasets": [{"id": "candidate", "useStatus": "candidate-research-only", "localFile": "x.csv"}]}), encoding="utf-8")
    with pytest.raises(RegistryError, match="must not imply"):
        load_dataset_registry(path)


def test_deployed_model_card_is_resolved_from_current_pointer():
    card = load_deployed_model_card()
    assert card["selectedModel"] == "random_forest"
    assert card["dataset"]["name"] == "ILPD (Indian Liver Patient Dataset)"
    assert card["intendedUse"].startswith("Experimental research/education")


def test_deployed_model_registry_fails_closed_on_mismatch(tmp_path):
    (tmp_path / "current.json").write_text('{"version":"v1"}', encoding="utf-8")
    (tmp_path / "registry.json").write_text(json.dumps({"models": [{"modelVersion": "v1", "artifactDirectory": "v1", "datasetId": "x"}]}), encoding="utf-8")
    model = tmp_path / "v1"
    model.mkdir()
    (model / "model.joblib").write_bytes(b"test")
    (model / "model_card.json").write_text(json.dumps({"modelVersion": "v2", "dataset": {"name": "x"}, "selectedModel": "m"}), encoding="utf-8")
    with pytest.raises(RegistryError, match="do not agree"):
        load_deployed_model_card(tmp_path)


def test_deployed_model_registry_requires_an_entry_for_current_pointer(tmp_path):
    (tmp_path / "current.json").write_text('{"version":"v1"}', encoding="utf-8")
    (tmp_path / "registry.json").write_text('{"models":[]}', encoding="utf-8")
    model = tmp_path / "v1"
    model.mkdir()
    (model / "model.joblib").write_bytes(b"test")
    (model / "model_card.json").write_text(json.dumps({"modelVersion": "1", "dataset": {"name": "x"}, "selectedModel": "m"}), encoding="utf-8")
    with pytest.raises(RegistryError, match="exactly one"):
        load_deployed_model_card(tmp_path)
