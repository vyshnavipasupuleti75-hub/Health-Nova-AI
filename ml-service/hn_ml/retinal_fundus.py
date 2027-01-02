"""Strict APTOS-derived retinal fundus diabetic-retinopathy inference."""
from __future__ import annotations

import hashlib
import io
import json
from pathlib import Path

import torch
from PIL import Image
from torch import nn
from torchvision import transforms
from torchvision.models import efficientnet_b0


MODEL_DIR = Path(__file__).resolve().parents[1] / "models" / "retinal-fundus"
CHECKPOINT_PATH = MODEL_DIR / "best_checkpoint.pt"
CLASS_MAPPING_PATH = MODEL_DIR / "idx_to_class.json"
METRICS_PATH = MODEL_DIR / "evaluation_metrics.json"
DISCLAIMER = "Research and educational use only \u2014 not a medical diagnosis."
EXPECTED_CLASSES = ("no_dr", "mild", "moderate", "severe", "proliferative_dr")
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
PREPROCESS = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])
_model: nn.Module | None = None
_classes: tuple[str, ...] | None = None
_metrics: dict | None = None


class RetinalFundusUnavailable(RuntimeError):
    """Retinal model artifacts are missing or invalid."""


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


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
            raise ValueError("unexpected retinal grade class order")
        return classes
    except Exception as error:
        raise RetinalFundusUnavailable("Retinal class mapping is missing or invalid") from error


def load_retinal_fundus_model() -> tuple[nn.Module, tuple[str, ...], dict]:
    global _model, _classes, _metrics
    if _model is not None and _classes is not None and _metrics is not None:
        return _model, _classes, _metrics
    if not all(path.is_file() for path in (CHECKPOINT_PATH, CLASS_MAPPING_PATH, METRICS_PATH)):
        raise RetinalFundusUnavailable("Retinal fundus model artifacts are not installed")
    try:
        classes = _load_classes()
        metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        if metrics.get("classOrder") != list(classes) or "validation" not in metrics:
            raise ValueError("evaluation metrics do not match the class mapping")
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
    except RetinalFundusUnavailable:
        raise
    except Exception as error:
        raise RetinalFundusUnavailable("Retinal fundus artifacts are invalid or incompatible") from error


def predict_retinal_fundus(data: bytes, content_type: str | None) -> dict:
    if not data:
        raise ValueError("The uploaded image is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("The image exceeds the 10 MiB upload limit.")
    if content_type not in ("image/jpeg", "image/png"):
        raise ValueError("Only JPEG and PNG images are supported.")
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
    model, classes, metrics = load_retinal_fundus_model()
    with torch.inference_mode():
        logits = model(tensor)
        if tuple(logits.shape) != (1, len(classes)):
            raise RetinalFundusUnavailable("Retinal model output shape is invalid")
        probabilities = torch.softmax(logits[0].float(), dim=0)
        if not bool(torch.isfinite(probabilities).all().item()):
            raise RetinalFundusUnavailable("Retinal model output is invalid")
    index = int(probabilities.argmax().item())
    return {
        "status": "ok",
        "modelName": metrics.get("modelName", "Retinal fundus diabetic retinopathy EfficientNet-B0"),
        "modelVersion": metrics.get("modelVersion", "retinal-fundus-efficientnet-b0"),
        "checkpointSha256": _sha256(CHECKPOINT_PATH),
        "prediction": {"class": classes[index], "label": classes[index]},
        "classProbabilities": {name: float(probabilities[i].item()) for i, name in enumerate(classes)},
        "validationMetrics": metrics["validation"],
        "researchOnly": True,
        "disclaimer": DISCLAIMER,
    }
