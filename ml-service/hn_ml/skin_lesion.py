"""Pinned, research-only HAM10000 MobileNetV2 image inference."""
from __future__ import annotations

import hashlib
import io
import os
import warnings
from pathlib import Path

import torch
from PIL import Image, ImageOps
from torchvision import transforms
from torchvision.models import mobilenet_v2
from torch import nn
from torch.torch_version import TorchVersion


MODEL_NAME = "HAM10000 seven-class MobileNetV2"
MODEL_VERSION = "ham10000-mobilenetv2-e1-epoch8"
CHECKPOINT_SHA256 = "70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229"
CHECKPOINT_PATH = Path(os.environ.get(
    "SKIN_CHECKPOINT_PATH",
    r"D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\run_20261229_continued\best_checkpoint.pt",
))

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_WIDTH = 4096
MAX_HEIGHT = 4096
MAX_DECODED_PIXELS = 16_777_216
MAX_ASPECT_RATIO = 4.0
MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024
MAX_REQUEST_BODY_BYTES = MAX_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png"}
CLASS_NAMES = ("AKIEC", "BCC", "BKL", "DF", "MEL", "NV", "VASC")
CLASS_LABELS = {
    "AKIEC": "Actinic keratoses and intraepithelial carcinoma",
    "BCC": "Basal cell carcinoma",
    "BKL": "Benign keratosis-like lesions",
    "DF": "Dermatofibroma",
    "MEL": "Melanoma",
    "NV": "Melanocytic nevi",
    "VASC": "Vascular lesions",
}
DISCLAIMER = (
    "Research-only output from a model that is not clinically validated. It does not confirm or rule out cancer "
    "and is not a diagnosis. Consult a qualified clinician for medical interpretation."
)
SCORE_MEANING = "Raw uncalibrated softmax model score; not a clinical probability."
CLASS_SCORES_MEANING = "Raw uncalibrated softmax scores for the seven research classes; not clinical probabilities."

_PREPROCESS = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ]
)
_skin_model: nn.Module | None = None


class SkinImageError(ValueError):
    """An input image is invalid or outside the approved limits."""

    def __init__(self, message: str, status_code: int = 422):
        super().__init__(message)
        self.status_code = status_code


class SkinModelUnavailable(RuntimeError):
    """The exact pinned checkpoint could not be verified or loaded."""


def validate_upload_size(data: bytes) -> None:
    if not data:
        raise SkinImageError("The uploaded image is empty.", 422)
    if len(data) > MAX_UPLOAD_BYTES:
        raise SkinImageError("The image exceeds the 10 MiB upload limit.", 413)


def _validate_dimensions(width: int, height: int) -> None:
    if width < 1 or height < 1:
        raise SkinImageError("The image dimensions are invalid.", 422)
    if width > MAX_WIDTH or height > MAX_HEIGHT:
        raise SkinImageError("Image width and height must each be no more than 4096 pixels.", 422)
    if width * height > MAX_DECODED_PIXELS:
        raise SkinImageError("The decoded image exceeds the 16 megapixel limit.", 413)
    if max(width / height, height / width) > MAX_ASPECT_RATIO:
        raise SkinImageError("The image aspect ratio must be no greater than 4:1 in either orientation.", 422)


def _to_rgb(image: Image.Image) -> Image.Image:
    """Convert supported modes to RGB; preserve transparent pixels on white."""
    has_alpha_or_transparency = any(band.upper() == "A" for band in image.getbands()) or "transparency" in image.info
    if has_alpha_or_transparency:
        rgba = image.convert("RGBA")
        try:
            background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            try:
                return Image.alpha_composite(background, rgba).convert("RGB")
            finally:
                background.close()
        finally:
            rgba.close()
    return image.convert("RGB")


def preprocess_image(data: bytes, declared_content_type: str | None = None) -> torch.Tensor:
    """Decode JPEG/PNG, apply approved orientation/mode policy, then frozen preprocessing."""
    validate_upload_size(data)
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        signed_format = "PNG"
        if not data.endswith(b"\x00\x00\x00\x00IEND\xaeB`\x82"):
            raise SkinImageError("The uploaded PNG is incomplete or malformed.", 422)
    elif data.startswith(b"\xff\xd8"):
        signed_format = "JPEG"
        if not data.endswith(b"\xff\xd9"):
            raise SkinImageError("The uploaded JPEG is incomplete or malformed.", 422)
    else:
        raise SkinImageError("Only JPEG and PNG images are supported.", 415)
    if declared_content_type and declared_content_type.lower() != ALLOWED_FORMATS[signed_format]:
        raise SkinImageError("The declared image type does not match the image data.", 415)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as probe:
                actual_format = probe.format
                if actual_format not in ALLOWED_FORMATS:
                    raise SkinImageError("Only JPEG and PNG images are supported.", 415)
                if actual_format != signed_format:
                    raise SkinImageError("The decoded image type does not match its signature.", 415)
                if declared_content_type and declared_content_type.lower() != ALLOWED_FORMATS[actual_format]:
                    raise SkinImageError("The declared image type does not match the decoded image.", 415)
                if getattr(probe, "n_frames", 1) != 1:
                    raise SkinImageError("Animated and multi-frame images are not supported.", 415)

                # Header-only guard before verification, full decode, or EXIF transpose.
                _validate_dimensions(*probe.size)
                probe.verify()
            with Image.open(io.BytesIO(data)) as source:
                if source.format != actual_format:
                    raise SkinImageError("The decoded image type changed during validation.", 415)
                source.load()
                oriented = ImageOps.exif_transpose(source)
                try:
                    _validate_dimensions(*oriented.size)
                    rgb = _to_rgb(oriented)
                finally:
                    if oriented is not source:
                        oriented.close()
                try:
                    return _PREPROCESS(rgb).unsqueeze(0)
                finally:
                    rgb.close()
    except SkinImageError:
        raise
    except (Image.DecompressionBombWarning, Image.DecompressionBombError):
        raise SkinImageError("The decoded image exceeds the supported safety limits.", 413) from None
    except (OSError, SyntaxError, ValueError, EOFError):
        raise SkinImageError("The uploaded file is not a valid, complete JPEG or PNG image.", 422) from None


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as checkpoint:
        for block in iter(lambda: checkpoint.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_skin_model(checkpoint_path: Path = CHECKPOINT_PATH) -> nn.Module:
    """Load only the exact approved checkpoint using restricted deserialization."""
    global _skin_model
    if _skin_model is not None:
        return _skin_model
    try:
        if _sha256(checkpoint_path) != CHECKPOINT_SHA256:
            raise SkinModelUnavailable("Pinned skin research checkpoint hash mismatch")
        with torch.serialization.safe_globals([TorchVersion]):
            checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
        if not isinstance(checkpoint, dict) or checkpoint.get("epoch") != 8:
            raise SkinModelUnavailable("Pinned skin research checkpoint metadata is invalid")
        state = checkpoint.get("model_state_dict")
        if not isinstance(state, dict):
            raise SkinModelUnavailable("Pinned skin research checkpoint has no model state")
        model = mobilenet_v2(weights=None)
        model.classifier[1] = nn.Linear(model.last_channel, len(CLASS_NAMES))
        model.load_state_dict(state, strict=True)
        model.eval()
        _skin_model = model
        return model
    except SkinModelUnavailable:
        raise
    except Exception as error:
        raise SkinModelUnavailable("Pinned skin research model is unavailable") from error


def predict_skin_image(data: bytes, declared_content_type: str | None = None) -> dict:
    tensor = preprocess_image(data, declared_content_type)
    model = load_skin_model()
    try:
        with torch.inference_mode():
            logits = model(tensor)
            if not isinstance(logits, torch.Tensor) or tuple(logits.shape) != (1, len(CLASS_NAMES)):
                raise RuntimeError("unexpected model output shape")
            scores = torch.softmax(logits[0].float(), dim=0)
            if not bool(torch.isfinite(scores).all().item()):
                raise RuntimeError("non-finite model output")
            index = int(torch.argmax(scores).item())
            score = float(scores[index].item())
            if not 0.0 <= score <= 1.0:
                raise RuntimeError("invalid score")
            class_scores = {name: float(scores[position].item()) for position, name in enumerate(CLASS_NAMES)}
            if any(not 0.0 <= value <= 1.0 for value in class_scores.values()):
                raise RuntimeError("invalid class score")
    except Exception as error:
        if isinstance(error, SkinModelUnavailable):
            raise
        raise RuntimeError("Skin research inference failed") from error
    return {
        "status": "ok",
        "modelName": MODEL_NAME,
        "modelVersion": MODEL_VERSION,
        "checkpointSha256": CHECKPOINT_SHA256,
        "prediction": {"class": CLASS_NAMES[index], "label": CLASS_LABELS[CLASS_NAMES[index]]},
        "researchScore": score,
        "classScores": class_scores,
        "classScoresMeaning": CLASS_SCORES_MEANING,
        "scoreMeaning": SCORE_MEANING,
        "clinicalValidation": False,
        "disclaimer": DISCLAIMER,
    }


class SkinUploadBodyLimitMiddleware:
    """Bound multipart bytes before Starlette parses or spools an uploaded file."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http" or scope.get("method") != "POST" or scope.get("path") != "/v1/predict/skin-lesion":
            await self.app(scope, receive, send)
            return

        headers = {key.lower(): value for key, value in scope.get("headers", [])}
        raw_length = headers.get(b"content-length")
        if raw_length:
            try:
                if int(raw_length) > MAX_REQUEST_BODY_BYTES:
                    await self._too_large(send)
                    return
            except ValueError:
                await self._too_large(send)
                return

        consumed = 0
        too_large = False
        messages = []

        async def limited_receive():
            nonlocal consumed, too_large
            message = await receive()
            if message.get("type") == "http.request":
                consumed += len(message.get("body", b""))
                if consumed > MAX_REQUEST_BODY_BYTES:
                    too_large = True
                    return {"type": "http.request", "body": b"", "more_body": False}
            return message

        async def buffered_send(message):
            messages.append(message)

        await self.app(scope, limited_receive, buffered_send)
        if too_large:
            await self._too_large(send)
            return
        for message in messages:
            await send(message)

    @staticmethod
    async def _too_large(send):
        body = b'{"status":"invalid-input","message":"The image upload exceeds the request size limit."}'
        await send({"type": "http.response.start", "status": 413, "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})
