from __future__ import annotations

import hashlib
import io
import json
import zipfile
from pathlib import Path

from scripts.install_colab_models import ARTIFACT_NAMES, inspect_archive, process_archive


def _zip_with_triplets(path: Path, modalities: tuple[str, ...], *, include_metrics: bool = True) -> None:
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for modality in modalities:
            prefix = f"out/{modality}/"
            archive.writestr(prefix + "best_checkpoint.pt", b"synthetic-checkpoint-bytes")
            archive.writestr(prefix + "idx_to_class.json", json.dumps({"0": "class_a", "1": "class_b"}))
            if include_metrics:
                archive.writestr(
                    prefix + "evaluation_metrics.json",
                    json.dumps({"validation": {"accuracy": 0.75, "macroF1": 0.68}}),
                )


def test_complete_triplet_is_validated_and_all_artifact_checksums_are_reported(tmp_path):
    zip_path = tmp_path / "complete.zip"
    _zip_with_triplets(zip_path, ("retinal_fundus",))

    with zipfile.ZipFile(zip_path) as archive:
        result = inspect_archive(archive)["retinal_fundus"]

    assert result.status == "valid"
    assert result.accuracy == 0.75
    assert result.macro_f1 == 0.68
    assert set(result.checksums) == set(ARTIFACT_NAMES)
    assert result.checksums["best_checkpoint.pt"] == hashlib.sha256(b"synthetic-checkpoint-bytes").hexdigest()


def test_missing_metrics_rejects_candidate_without_installing(tmp_path):
    zip_path = tmp_path / "missing-metrics.zip"
    model_root = tmp_path / "models"
    _zip_with_triplets(zip_path, ("chest_xray",), include_metrics=False)
    output = io.StringIO()

    status = process_archive(zip_path, model_root, output=output)

    assert status == 1
    assert "incomplete" in output.getvalue()
    assert "evaluation_metrics.json" in output.getvalue()
    assert not (model_root / "chest-xray").exists()


def test_dry_run_summarizes_full_zip_without_creating_model_directories(tmp_path):
    zip_path = tmp_path / "health_nova_models.zip"
    model_root = tmp_path / "models"
    modalities = ("retinal_fundus", "chest_xray", "liver_ct_ultrasound", "thyroid_ultrasound")
    _zip_with_triplets(zip_path, modalities)
    output = io.StringIO()

    status = process_archive(zip_path, model_root, dry_run=True, output=output)

    summary = output.getvalue()
    assert status == 0
    assert "validation accuracy" in summary
    assert "macro-F1" in summary
    assert "SHA-256" in summary
    assert "Dry run complete" in summary
    assert not model_root.exists()


def test_install_copies_valid_triplet_and_refuses_partial_destination_overwrite(tmp_path):
    zip_path = tmp_path / "complete.zip"
    _zip_with_triplets(zip_path, ("retinal_fundus",))
    model_root = tmp_path / "models"
    output = io.StringIO()

    first_status = process_archive(zip_path, model_root, output=output)

    destination = model_root / "retinal-fundus"
    assert all((destination / name).is_file() for name in ARTIFACT_NAMES)
    assert first_status == 1  # Only retinal is present in this ZIP; the other three are reported missing.
    repeat_output = io.StringIO()
    assert process_archive(zip_path, model_root, output=repeat_output) == 1
    assert "already present (complete triplet)" in repeat_output.getvalue()

    blocked_root = tmp_path / "models-with-partial"
    blocked_destination = blocked_root / "retinal-fundus"
    blocked_destination.mkdir(parents=True)
    sentinel = blocked_destination / "idx_to_class.json"
    sentinel.write_text("existing", encoding="utf-8")
    blocked_output = io.StringIO()

    status = process_archive(zip_path, blocked_root, output=blocked_output)

    assert status == 1
    assert "refusing to overwrite" in blocked_output.getvalue()
    assert sentinel.read_text(encoding="utf-8") == "existing"
    assert not (blocked_destination / "best_checkpoint.pt").exists()
