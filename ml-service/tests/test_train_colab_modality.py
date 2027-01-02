from __future__ import annotations

from pathlib import Path

import pytest
from PIL import Image

from scripts.train_colab_modality import atomic_json, discover_images


def _write_image(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (8, 8), color=(120, 140, 160)).save(path)


def test_discover_images_uses_breast_service_class_order_and_skips_masks(tmp_path):
    data_dir = tmp_path / "busi"
    for class_name in ("normal", "malignant", "benign"):
        for index in range(5):
            _write_image(data_dir / class_name / f"image-{index}.png")
    _write_image(data_dir / "benign" / "case_mask_1.png")

    classes, rows = discover_images(data_dir, "breast_ultrasound")

    assert classes == ("benign", "malignant", "normal")
    assert len(rows) == 15
    assert all("mask" not in path.stem for path, _ in rows)


def test_discover_images_sorts_unknown_classes_and_requires_enough_examples(tmp_path):
    data_dir = tmp_path / "other"
    for class_name in ("zebra", "alpha"):
        for index in range(3):
            _write_image(data_dir / class_name / f"image-{index}.jpeg")

    classes, rows = discover_images(data_dir, "custom_modality")

    assert classes == ("alpha", "zebra")
    assert len(rows) == 6
    (data_dir / "zebra" / "image-2.jpeg").unlink()
    (data_dir / "zebra" / "image-1.jpeg").unlink()
    with pytest.raises(ValueError, match="at least two"):
        discover_images(data_dir, "custom_modality")


def test_known_modality_rejects_unexpected_class_folders(tmp_path):
    for class_name in ("benign", "malignant", "normal", "extra"):
        _write_image(tmp_path / class_name / "one.png")
        _write_image(tmp_path / class_name / "two.png")

    with pytest.raises(ValueError, match="Expected class folders"):
        discover_images(tmp_path, "breast-ultrasound")


def test_atomic_json_writes_parseable_artifact_metadata(tmp_path):
    artifact = tmp_path / "out" / "evaluation_metrics.json"

    atomic_json(artifact, {"accuracy": 0.5})

    assert artifact.read_text(encoding="utf-8").endswith("\n")
    assert '"accuracy": 0.5' in artifact.read_text(encoding="utf-8")
