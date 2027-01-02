"""Pinned BUSI breast ultrasound research inference helpers."""
from __future__ import annotations

import io
import json
import hashlib
from pathlib import Path

import torch
from PIL import Image
from torch import nn
from torchvision import transforms
from torchvision.models import efficientnet_b0


MODEL_DIR = Path(__file__).resolve().parents[1] / "models" / "breast-ultrasound"
CHECKPOINT_PATH = MODEL_DIR / "best_checkpoint.pt"
CLASS_MAPPING_PATH = MODEL_DIR / "idx_to_class.json"
METRICS_PATH = MODEL_DIR / "evaluation_metrics.json"
DISCLAIMER = "Research and educational use only \u2014 not a medical diagnosis."
EXPECTED_CLASSES = ("benign", "malignant", "normal")
PREPROCESS = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])
_model: nn.Module | None = None
_classes: tuple[str, ...] | None = None
_metrics: dict | None = None


class BreastUltrasoundUnavailable(RuntimeError):
    """The expected BUSI artifact is missing or invalid."""


def _load_classes() -> tuple[str, ...]:
    try:
        raw = json.loads(CLASS_MAPPING_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, list):
            classes = tuple(raw)
        elif isinstance(raw, dict):
            classes = tuple(raw[str(index)] for index in range(len(raw)))
        else:
            raise ValueError("class mapping must be an array or index mapping")
        if classes != EXPECTED_CLASSES:
            raise ValueError("class mapping must be benign, malignant, normal in checkpoint order")
        return classes
    except Exception as error:
        raise BreastUltrasoundUnavailable("BUSI class mapping is missing or invalid") from error


def load_breast_ultrasound_model() -> tuple[nn.Module, tuple[str, ...], dict]:
    global _model, _classes, _metrics
    if _model is not None and _classes is not None and _metrics is not None:
        return _model, _classes, _metrics
    if not CHECKPOINT_PATH.is_file() or not CLASS_MAPPING_PATH.is_file() or not METRICS_PATH.is_file():
        raise BreastUltrasoundUnavailable("BUSI model artifacts are not installed")
    try:
        classes = _load_classes()
        metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        checkpoint = torch.load(CHECKPOINT_PATH, map_location="cpu", weights_only=True)
        if isinstance(checkpoint, dict) and "state_dict" in checkpoint:
            state = checkpoint["state_dict"]
        elif isinstance(checkpoint, dict) and "model_state_dict" in checkpoint:
            state = checkpoint["model_state_dict"]
        else:
            state = checkpoint
        if not isinstance(state, dict):
            raise ValueError("checkpoint does not contain a state_dict")
        model = efficientnet_b0(weights=None)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(classes))
        model.load_state_dict(state, strict=True)
        model.eval()
        _model, _classes, _metrics = model, classes, metrics
        return model, classes, metrics
    except BreastUltrasoundUnavailable:
        raise
    except Exception as error:
        raise BreastUltrasoundUnavailable("BUSI model artifacts are invalid or incompatible") from error


def predict_breast_ultrasound(data: bytes, content_type: str | None) -> dict:
    if content_type not in ("image/jpeg", "image/png"):
        raise ValueError("Only JPEG and PNG images are supported.")
    if not data:
        raise ValueError("The uploaded image is empty.")
    try:
        with Image.open(io.BytesIO(data)) as source:
            expected = "JPEG" if content_type == "image/jpeg" else "PNG"
            if source.format != expected:
                raise ValueError("The declared image type does not match the image data.")
            source.load()
            image = source.convert("RGB")
        try:
            tensor = PREPROCESS(image).unsqueeze(0)
        finally:
            image.close()
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("The uploaded file is not a valid JPEG or PNG image.") from error
    model, classes, metrics = load_breast_ultrasound_model()
    with torch.inference_mode():
        logits = model(tensor)
        if tuple(logits.shape) != (1, len(classes)):
            raise BreastUltrasoundUnavailable("BUSI model output shape is invalid")
        probabilities = torch.softmax(logits[0].float(), dim=0)
        if not bool(torch.isfinite(probabilities).all().item()):
            raise BreastUltrasoundUnavailable("BUSI model output is invalid")
    index = int(probabilities.argmax().item())
    digest = hashlib.sha256(CHECKPOINT_PATH.read_bytes()).hexdigest()
    return {
        "status": "ok",
        "modelName": metrics.get("modelName", "BUSI EfficientNet-B0"),
        "modelVersion": metrics.get("modelVersion", "busi-efficientnet-b0"),
        "checkpointSha256": digest,
        "prediction": {"class": classes[index], "label": classes[index]},
        "classProbabilities": {name: float(probabilities[i].item()) for i, name in enumerate(classes)},
        "validationMetrics": metrics.get("validation", metrics),
        "researchOnly": True,
        "disclaimer": DISCLAIMER,
    }
