from __future__ import annotations

import io
from concurrent.futures import ThreadPoolExecutor
from threading import Event
import pytest
import torch
from PIL import Image
from fastapi.testclient import TestClient

from hn_ml import service, skin_lesion as skin, breast_ultrasound as busi
from hn_ml import chest_xray, liver_ct_ultrasound, retinal_fundus, thyroid_ultrasound


API_KEY = "test-skin-research-key"
HEADERS = {"X-API-Key": API_KEY}


def _encoded_image(mode="RGB", size=(40, 30), image_format="PNG", color=None, transparency=None, exif=None):
    color = color if color is not None else (30, 80, 120) if mode == "RGB" else 0
    image = Image.new(mode, size, color)
    if transparency is not None:
        image.info["transparency"] = transparency
    output = io.BytesIO()
    save_options = {}
    if transparency is not None:
        save_options["transparency"] = transparency
    if exif is not None:
        save_options["exif"] = exif
    image.save(output, format=image_format, **save_options)
    image.close()
    return output.getvalue()


def _request_file(data, content_type="image/png", filename="skin.png"):
    return {"image": (filename, data, content_type)}


def _client(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_API_KEY", API_KEY)
    monkeypatch.setenv("ENABLE_SKIN_LESION_MODEL", "true")
    return TestClient(service.app)


def test_skin_route_is_disabled_by_default_and_does_not_read_or_infer(monkeypatch):
    client = _client(monkeypatch)
    monkeypatch.setenv("ENABLE_SKIN_LESION_MODEL", "false")
    monkeypatch.setattr(skin, "predict_skin_image", lambda *_args, **_kwargs: pytest.fail("inference must not run"))
    response = client.post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image()),
    )
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert "disabled" in response.json()["message"]


@pytest.mark.parametrize("path,flag", [
    ("/v1/predict/breast-ultrasound", "ENABLE_BREAST_ULTRASOUND_MODEL"),
    ("/v1/predict/retinal-fundus", "ENABLE_RETINAL_FUNDUS_MODEL"),
    ("/v1/predict/chest-xray", "ENABLE_CHEST_XRAY_MODEL"),
    ("/v1/predict/liver-ct-ultrasound", "ENABLE_LIVER_CT_ULTRASOUND_MODEL"),
    ("/v1/predict/thyroid-ultrasound", "ENABLE_THYROID_ULTRASOUND_MODEL"),
    ("/v1/predict/brain-mri", "ENABLE_BRAIN_MRI_MODEL"),
])
def test_unavailable_imaging_stubs_never_return_mock_predictions(monkeypatch, path, flag):
    client = _client(monkeypatch)
    monkeypatch.setenv(flag, "false")
    response = client.post(path, headers=HEADERS)
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert response.json()["disclaimer"] == "Research and educational use only — not a medical diagnosis."


def test_breast_ultrasound_enabled_without_artifacts_is_still_503(monkeypatch, tmp_path):
    client = _client(monkeypatch)
    monkeypatch.setenv("ENABLE_BREAST_ULTRASOUND_MODEL", "true")
    monkeypatch.setattr(busi, "CHECKPOINT_PATH", tmp_path / "best_checkpoint.pt")
    monkeypatch.setattr(busi, "CLASS_MAPPING_PATH", tmp_path / "idx_to_class.json")
    monkeypatch.setattr(busi, "METRICS_PATH", tmp_path / "evaluation_metrics.json")
    response = client.post("/v1/predict/breast-ultrasound", headers=HEADERS)
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert response.json()["disclaimer"] == busi.DISCLAIMER


@pytest.mark.parametrize("path,flag,module", [
    ("/v1/predict/retinal-fundus", "ENABLE_RETINAL_FUNDUS_MODEL", retinal_fundus),
    ("/v1/predict/chest-xray", "ENABLE_CHEST_XRAY_MODEL", chest_xray),
    ("/v1/predict/liver-ct-ultrasound", "ENABLE_LIVER_CT_ULTRASOUND_MODEL", liver_ct_ultrasound),
    ("/v1/predict/thyroid-ultrasound", "ENABLE_THYROID_ULTRASOUND_MODEL", thyroid_ultrasound),
])
def test_enabled_scaffold_without_artifacts_returns_503(monkeypatch, tmp_path, path, flag, module):
    client = _client(monkeypatch)
    monkeypatch.setenv(flag, "true")
    monkeypatch.setattr(module, "MODEL_DIR", tmp_path / module.__name__.rsplit(".", 1)[-1])
    response = client.post(path, headers=HEADERS)
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert response.json()["disclaimer"] == "Research and educational use only — not a medical diagnosis."


def _mock_success(monkeypatch):
    monkeypatch.setattr(
        skin,
        "predict_skin_image",
        lambda data, declared_content_type=None: {
            "status": "ok",
            "modelName": skin.MODEL_NAME,
            "modelVersion": skin.MODEL_VERSION,
            "checkpointSha256": skin.CHECKPOINT_SHA256,
            "prediction": {"class": "NV", "label": skin.CLASS_LABELS["NV"]},
            "researchScore": 0.73,
            "classScores": {"AKIEC": 0.02, "BCC": 0.03, "BKL": 0.04, "DF": 0.02, "MEL": 0.05, "NV": 0.73, "VASC": 0.11},
            "scoreMeaning": skin.SCORE_MEANING,
            "classScoresMeaning": skin.CLASS_SCORES_MEANING,
            "clinicalValidation": False,
            "disclaimer": skin.DISCLAIMER,
        },
    )


def _rgb_at(tensor, x=0, y=0):
    normalized = tensor[0, :, y, x]
    mean = torch.tensor([0.485, 0.456, 0.406])
    std = torch.tensor([0.229, 0.224, 0.225])
    return torch.round((normalized * std + mean) * 255).to(torch.int64).tolist()


def test_upload_size_boundary():
    skin.validate_upload_size(b"x" * skin.MAX_UPLOAD_BYTES)
    with pytest.raises(skin.SkinImageError) as error:
        skin.validate_upload_size(b"x" * (skin.MAX_UPLOAD_BYTES + 1))
    assert error.value.status_code == 413


def test_dimension_boundaries_and_pixel_limit(monkeypatch):
    skin._validate_dimensions(4096, 4096)
    skin._validate_dimensions(400, 100)  # exactly 4:1

    with pytest.raises(skin.SkinImageError) as error:
        skin._validate_dimensions(4097, 1000)
    assert error.value.status_code == 422

    monkeypatch.setattr(skin, "MAX_DECODED_PIXELS", 99)
    with pytest.raises(skin.SkinImageError) as error:
        skin._validate_dimensions(10, 10)
    assert error.value.status_code == 413


def test_real_4096_square_boundary_is_accepted():
    data = _encoded_image(size=(4096, 4096), color=(12, 34, 56))
    tensor = skin.preprocess_image(data, "image/png")
    assert tuple(tensor.shape) == (1, 3, 224, 224)


def test_aspect_ratio_over_limit_is_rejected():
    with pytest.raises(skin.SkinImageError) as error:
        skin.preprocess_image(_encoded_image(size=(401, 100)), "image/png")
    assert error.value.status_code == 422
    assert "aspect ratio" in str(error.value)


def test_oversized_width_is_rejected_before_resize():
    with pytest.raises(skin.SkinImageError) as error:
        skin.preprocess_image(_encoded_image(size=(4097, 10)), "image/png")
    assert error.value.status_code == 422


def test_alpha_png_is_composited_on_white():
    data = _encoded_image(mode="RGBA", color=(255, 0, 0, 128))
    tensor = skin.preprocess_image(data, "image/png")
    pixel = _rgb_at(tensor)
    assert pixel[0] >= 254 and 126 <= pixel[1] <= 128 and 126 <= pixel[2] <= 128


def test_palette_png_with_transparency_is_composited_on_white():
    image = Image.new("P", (8, 8), 0)
    image.putpalette([0, 0, 0, 0, 255, 0] + [0] * (768 - 6))
    image.putdata([0, 1] * 32)
    output = io.BytesIO()
    image.save(output, format="PNG", transparency=0)
    image.close()
    tensor = skin.preprocess_image(output.getvalue(), "image/png")
    assert _rgb_at(tensor) == [255, 255, 255]


def test_palette_png_without_transparency_converts_to_rgb():
    image = Image.new("P", (8, 8), 0)
    image.putpalette([20, 90, 160] + [0] * (768 - 3))
    output = io.BytesIO()
    image.save(output, format="PNG")
    image.close()
    tensor = skin.preprocess_image(output.getvalue(), "image/png")
    assert _rgb_at(tensor) == [20, 90, 160]


def test_grayscale_converts_to_three_equal_rgb_channels():
    tensor = skin.preprocess_image(_encoded_image(mode="L", color=100), "image/png")
    pixel = _rgb_at(tensor)
    assert pixel == [100, 100, 100]


def test_exif_orientation_is_applied_before_inference(monkeypatch):
    exif = Image.Exif()
    exif[274] = 6
    data = _encoded_image(mode="RGB", size=(50, 100), image_format="JPEG", exif=exif)
    seen = []

    def capture(image):
        seen.append(image.size)
        return torch.zeros((3, 224, 224), dtype=torch.float32)

    monkeypatch.setattr(skin, "_PREPROCESS", capture)
    skin.preprocess_image(data, "image/jpeg")
    assert seen == [(100, 50)]


@pytest.mark.parametrize("payload,content_type,expected_status", [
    (b"%PDF-1.7 not a skin image", "application/pdf", 415),
    (b"not an image", "image/jpeg", 415),
    (b"\x89PNG\r\n\x1a\nnot-a-png\x00\x00\x00\x00IEND\xaeB`\x82", "image/png", 422),
    (_encoded_image(), "image/jpeg", 415),  # actual PNG, claimed JPEG
])
def test_unsupported_or_invalid_file_is_rejected(payload, content_type, expected_status):
    with pytest.raises(skin.SkinImageError) as error:
        skin.preprocess_image(payload, content_type)
    assert error.value.status_code == expected_status


def test_truncated_image_is_rejected():
    valid = _encoded_image(size=(200, 100))
    with pytest.raises(skin.SkinImageError):
        skin.preprocess_image(valid[:-12], "image/png")


def test_animated_png_is_rejected():
    first = Image.new("RGB", (8, 8), (0, 0, 0))
    second = Image.new("RGB", (8, 8), (255, 255, 255))
    output = io.BytesIO()
    first.save(output, format="PNG", save_all=True, append_images=[second], duration=100, loop=0)
    first.close()
    second.close()
    with pytest.raises(skin.SkinImageError) as error:
        skin.preprocess_image(output.getvalue(), "image/png")
    assert error.value.status_code == 415


def test_pillow_decompression_bomb_warning_is_rejected(monkeypatch):
    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 10)
    with pytest.raises(skin.SkinImageError) as error:
        skin.preprocess_image(_encoded_image(size=(5, 5)), "image/png")
    assert error.value.status_code == 413


def test_missing_authentication_is_rejected(monkeypatch):
    client = _client(monkeypatch)
    response = client.post("/v1/predict/skin-lesion", files=_request_file(_encoded_image()))
    assert response.status_code == 401


def test_invalid_or_unconfigured_api_key_is_rejected(monkeypatch):
    client = _client(monkeypatch)
    invalid = client.post(
        "/v1/predict/skin-lesion", headers={"X-API-Key": "wrong-test-key"},
        files=_request_file(_encoded_image()),
    )
    assert invalid.status_code == 401

    monkeypatch.delenv("ML_SERVICE_API_KEY")
    unconfigured = client.post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image()),
    )
    assert unconfigured.status_code == 503


def test_missing_or_extra_multipart_fields_are_rejected(monkeypatch):
    client = _client(monkeypatch)
    response = client.post("/v1/predict/skin-lesion", headers=HEADERS, files={})
    assert response.status_code == 400
    extra = client.post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image(), "image/png"), data={"extra": "not allowed"},
    )
    assert extra.status_code == 400


def test_empty_upload_and_malformed_multipart_are_rejected(monkeypatch):
    client = _client(monkeypatch)
    empty = client.post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(b"", "image/png"),
    )
    assert empty.status_code == 422

    malformed = client.post(
        "/v1/predict/skin-lesion",
        headers={**HEADERS, "Content-Type": "multipart/form-data; boundary=bad"},
        content=b"not a multipart body",
    )
    assert malformed.status_code == 400


def test_oversized_upload_is_rejected_at_endpoint_before_decode(monkeypatch):
    client = _client(monkeypatch)
    response = client.post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(b"x" * (skin.MAX_UPLOAD_BYTES + 1), "image/png"),
    )
    assert response.status_code == 413


def test_oversized_multipart_envelope_is_rejected_before_parsing(monkeypatch):
    client = _client(monkeypatch)
    response = client.post(
        "/v1/predict/skin-lesion",
        headers={**HEADERS, "Content-Length": str(skin.MAX_REQUEST_BODY_BYTES + 1)},
        content=b"ignored",
    )
    assert response.status_code == 413


def test_valid_jpeg_and_png_return_seven_class_research_response(monkeypatch):
    _mock_success(monkeypatch)
    client = _client(monkeypatch)
    for data, mime, filename in (
        (_encoded_image(image_format="JPEG"), "image/jpeg", "lesion.jpg"),
        (_encoded_image(image_format="PNG"), "image/png", "lesion.png"),
    ):
        response = client.post(
            "/v1/predict/skin-lesion", headers=HEADERS, files=_request_file(data, mime, filename)
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["prediction"]["class"] in skin.CLASS_NAMES
        assert body["modelVersion"] == skin.MODEL_VERSION
        assert body["checkpointSha256"] == skin.CHECKPOINT_SHA256
        assert body["clinicalValidation"] is False
        assert 0 <= body["researchScore"] <= 1
        assert "uncalibrated" in body["scoreMeaning"]
        assert tuple(body["classScores"]) == skin.CLASS_NAMES
        assert sum(body["classScores"].values()) == pytest.approx(1.0)
        assert body["classScores"][body["prediction"]["class"]] == body["researchScore"]
        assert "not clinical probabilities" in body["classScoresMeaning"]
        assert "does not confirm or rule out cancer" in body["disclaimer"]


@pytest.mark.parametrize("index,class_name", list(enumerate(skin.CLASS_NAMES)))
def test_mocked_model_maps_all_seven_output_positions(monkeypatch, index, class_name):
    class MockModel:
        def __call__(self, _tensor):
            logits = torch.full((1, len(skin.CLASS_NAMES)), -5.0)
            logits[0, index] = 5.0
            return logits

    monkeypatch.setattr(skin, "load_skin_model", lambda: MockModel())
    result = skin.predict_skin_image(_encoded_image(), "image/png")
    assert result["prediction"] == {"class": class_name, "label": skin.CLASS_LABELS[class_name]}
    assert tuple(result["classScores"]) == skin.CLASS_NAMES
    assert result["clinicalValidation"] is False
    assert "does not confirm or rule out cancer" in result["disclaimer"]


def test_missing_model_fails_closed_without_internal_details(monkeypatch):
    def fail(_data, _content_type=None):
        raise skin.SkinModelUnavailable("private checkpoint path")

    monkeypatch.setattr(skin, "predict_skin_image", fail)
    response = _client(monkeypatch).post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image(), "image/png"),
    )
    assert response.status_code == 503
    assert "private checkpoint path" not in response.text


@pytest.mark.parametrize("value", [float("nan"), float("inf"), float("-inf")])
def test_non_finite_mocked_model_output_fails_safely(monkeypatch, value):
    class BadModel:
        def __call__(self, _tensor):
            return torch.full((1, 7), value)

    monkeypatch.setattr(skin, "load_skin_model", lambda: BadModel())
    with pytest.raises(RuntimeError, match="inference failed"):
        skin.predict_skin_image(_encoded_image(), "image/png")


def test_mocked_model_output_shape_is_checked(monkeypatch):
    class BadShapeModel:
        def __call__(self, _tensor):
            return torch.zeros((1, 6))

    monkeypatch.setattr(skin, "load_skin_model", lambda: BadShapeModel())
    with pytest.raises(RuntimeError, match="inference failed"):
        skin.predict_skin_image(_encoded_image(), "image/png")


def test_filename_extension_is_not_trusted_for_image_validation(monkeypatch):
    _mock_success(monkeypatch)
    response = _client(monkeypatch).post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image(), "image/png", "misleading.txt"),
    )
    assert response.status_code == 200
    assert response.json()["prediction"]["class"] == "NV"


def test_concurrent_requests_are_serialized_without_real_model(monkeypatch):
    started = Event()
    release = Event()
    calls = []

    def blocked_mock(_data, _content_type=None):
        calls.append("started")
        started.set()
        assert release.wait(timeout=5)
        return {
            "status": "ok",
            "modelName": skin.MODEL_NAME,
            "modelVersion": skin.MODEL_VERSION,
            "checkpointSha256": skin.CHECKPOINT_SHA256,
            "prediction": {"class": "NV", "label": skin.CLASS_LABELS["NV"]},
            "researchScore": 0.73,
            "classScores": {"AKIEC": 0.02, "BCC": 0.03, "BKL": 0.04, "DF": 0.02, "MEL": 0.05, "NV": 0.73, "VASC": 0.11},
            "scoreMeaning": skin.SCORE_MEANING,
            "classScoresMeaning": skin.CLASS_SCORES_MEANING,
            "clinicalValidation": False,
            "disclaimer": skin.DISCLAIMER,
        }

    monkeypatch.setattr(skin, "predict_skin_image", blocked_mock)
    first_client = _client(monkeypatch)
    second_client = _client(monkeypatch)
    with ThreadPoolExecutor(max_workers=1) as pool:
        first_future = pool.submit(
            first_client.post,
            "/v1/predict/skin-lesion",
            headers=HEADERS,
            files=_request_file(_encoded_image()),
        )
        try:
            assert started.wait(timeout=3)
            second = second_client.post(
                "/v1/predict/skin-lesion", headers=HEADERS,
                files=_request_file(_encoded_image()),
            )
            assert second.status_code == 503
        finally:
            release.set()
        first = first_future.result(timeout=5)

    assert first.status_code == 200
    assert calls == ["started"]


def test_inference_failure_endpoint_returns_generic_error(monkeypatch):
    def fail(_data, _content_type=None):
        raise RuntimeError("sensitive implementation detail")

    monkeypatch.setattr(skin, "predict_skin_image", fail)
    response = _client(monkeypatch).post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image(), "image/png"),
    )
    assert response.status_code == 500
    assert "sensitive implementation detail" not in response.text


def test_checkpoint_hash_mismatch_fails_before_deserialization(tmp_path, monkeypatch):
    path = tmp_path / "not-the-pinned-checkpoint.pt"
    path.write_bytes(b"not a checkpoint")
    monkeypatch.setattr(skin, "_skin_model", None)
    with pytest.raises(skin.SkinModelUnavailable, match="hash mismatch"):
        skin.load_skin_model(path)


@pytest.mark.skipif(not skin.CHECKPOINT_PATH.is_file(), reason="frozen checkpoint is outside this checkout")
def test_frozen_checkpoint_loads_strictly_and_runs_synthetic_cpu_inference(monkeypatch):
    monkeypatch.setattr(skin, "_skin_model", None)
    model = skin.load_skin_model()
    assert not model.training
    with torch.inference_mode():
        logits = model(torch.zeros((1, 3, 224, 224), dtype=torch.float32))
    assert tuple(logits.shape) == (1, 7)
    assert bool(torch.isfinite(logits).all())
    result = skin.predict_skin_image(_encoded_image(), "image/png")
    assert result["clinicalValidation"] is False
    assert result["checkpointSha256"] == skin.CHECKPOINT_SHA256
    assert set(result["classScores"]) == set(skin.CLASS_NAMES)
    assert sum(result["classScores"].values()) == pytest.approx(1.0)
    assert result["classScores"][result["prediction"]["class"]] == result["researchScore"]
    response = _client(monkeypatch).post(
        "/v1/predict/skin-lesion", headers=HEADERS,
        files=_request_file(_encoded_image(), "image/png"),
    )
    assert response.status_code == 200, response.text
    assert response.json()["clinicalValidation"] is False
    assert response.json()["prediction"]["class"] in skin.CLASS_NAMES
    assert set(response.json()["classScores"]) == set(skin.CLASS_NAMES)
