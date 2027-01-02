"""Internal HTTP service. Run on loopback / a private network only, behind the Node backend.

Auth: every /v1 route needs the shared secret in `X-API-Key` (env ML_SERVICE_API_KEY). Without a configured
key the /v1 routes answer 503, so the service is never accidentally open.
Logging: request bodies (medical values) are never logged.
"""
from __future__ import annotations

import hmac
import logging
import os
import threading
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from starlette.concurrency import run_in_threadpool

from .predict import InvalidInput, LoadedModel, ModelUnavailable, load_model, predict
from . import research_models
from . import skin_lesion
from . import breast_ultrasound
from . import chest_xray, imaging_scaffold, liver_ct_ultrasound, retinal_fundus, thyroid_ultrasound

log = logging.getLogger("hn_ml")
app = FastAPI(title="HealthNova ML service", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(skin_lesion.SkinUploadBodyLimitMiddleware)
_model: LoadedModel | None = None
_research_models: dict[str, research_models.ResearchArtifact] = {}
_skin_inference_slot = threading.BoundedSemaphore(1)

# These are the exact audited final artifacts. No active pointer, registry lookup,
# or version fallback participates in research-model serving.
RESEARCH_ARTIFACTS = {
    "heart": (research_models.RESEARCH_MODELS_DIR / "heart" / "1.0.1-a74b7efa387b", "1.0.1+a74b7efa387b"),
    "breast-cancer": (research_models.RESEARCH_MODELS_DIR / "breast-cancer" / "1.0.1-d606af411f3e", "1.0.1+d606af411f3e"),
}
RESEARCH_DISCLAIMER = "Educational research output only. Not a diagnosis, not clinically validated, and not a substitute for review by a qualified clinician."


def get_model() -> LoadedModel:
    global _model
    if _model is None:
        _model = load_model()
    return _model


def require_key(x_api_key: str | None = Header(default=None)) -> None:
    expected = os.environ.get("ML_SERVICE_API_KEY", "")
    if not expected:
        raise HTTPException(503, "ML service is not configured (ML_SERVICE_API_KEY missing)")
    if not x_api_key or not hmac.compare_digest(x_api_key.encode(), expected.encode()):
        raise HTTPException(401, "Invalid API key")


def get_research_model(dataset_key: str) -> research_models.ResearchArtifact:
    if dataset_key not in RESEARCH_ARTIFACTS:
        raise research_models.ResearchDataError("Research model is not configured")
    if dataset_key not in _research_models:
        directory, expected_version = RESEARCH_ARTIFACTS[dataset_key]
        if not (directory / f"model_card-{directory.name}.json").is_file():
            raise research_models.ResearchDataError("The exact pinned research model card is missing")
        try:
            artifact = research_models.load_artifact(directory)
        except research_models.ResearchDataError:
            raise
        except Exception as error:
            raise research_models.ResearchDataError("The pinned research artifact could not be loaded") from error
        if (artifact.card.get("datasetKey") != dataset_key
                or artifact.card.get("modelVersion") != expected_version
                or artifact.directory.resolve() != directory.resolve()):
            raise research_models.ResearchDataError("The pinned research model version is inconsistent")
        _research_models[dataset_key] = artifact
    return _research_models[dataset_key]


class PredictRequest(BaseModel):
    model_config = ConfigDict(extra="allow")  # unknown names are reported by validate_features, not silently dropped
    features: dict[str, Any]


@app.get("/health")
def health() -> dict:
    try:
        model = get_model()
        return {"status": "ok", "modelVersion": model.version}
    except ModelUnavailable as e:
        return JSONResponse(status_code=503, content={"status": "model-unavailable", "detail": str(e)})


@app.get("/v1/model-card", dependencies=[Depends(require_key)])
def model_card() -> dict:
    try:
        return get_model().card
    except ModelUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/v1/predict", dependencies=[Depends(require_key)])
def predict_route(body: PredictRequest) -> dict:
    try:
        return predict(get_model(), body.features)
    except ModelUnavailable as e:
        raise HTTPException(503, str(e))
    except InvalidInput as e:
        return JSONResponse(status_code=422, content={"status": "invalid-input", "problems": e.problems})
    except Exception:  # never echo input or internals
        log.exception("prediction failed")
        raise HTTPException(500, "Prediction failed")


def _research_prediction(dataset_key: str, body: PredictRequest) -> dict:
    try:
        artifact = get_research_model(dataset_key)
        result = research_models.predict(artifact, body.features)
        return {
            "status": result["status"],
            "modelName": artifact.card.get("dataset", {}).get("name") or research_models.SPECS[dataset_key]["dataset_name"],
            "modelVersion": result["modelVersion"],
            "prediction": {"class": result["predictedClass"], "label": result["classLabel"]},
            "researchScore": result["score"],
            "scoreMeaning": result["scoreMeaning"],
            "limitations": research_models.SPECS[dataset_key]["limitations"],
            "disclaimer": RESEARCH_DISCLAIMER,
        }
    except (research_models.ResearchDataError, OSError):
        log.exception("pinned research artifact unavailable: %s", dataset_key)
        raise HTTPException(503, "The requested research model version is unavailable")
    except research_models.ResearchInputError as error:
        return JSONResponse(status_code=422, content={"status": "invalid-input", "problems": error.problems})
    except Exception:
        log.exception("research prediction failed: %s", dataset_key)
        raise HTTPException(500, "Research prediction failed")


@app.post("/v1/predict/heart", dependencies=[Depends(require_key)])
def predict_heart_route(body: PredictRequest) -> dict:
    return _research_prediction("heart", body)


@app.post("/v1/predict/breast-cancer", dependencies=[Depends(require_key)])
def predict_breast_cancer_route(body: PredictRequest) -> dict:
    return _research_prediction("breast-cancer", body)


@app.post("/v1/predict/skin-lesion", dependencies=[Depends(require_key)])
async def predict_skin_lesion_route(request: Request):
    """Stateless JPEG/PNG skin-image research inference; image bytes are never persisted."""
    if os.environ.get("ENABLE_SKIN_LESION_MODEL", "false").lower() != "true":
        return JSONResponse(
            status_code=503,
            content={"status": "unavailable", "message": "Skin lesion research model is disabled by configuration.", "disclaimer": "Research and educational use only — not a medical diagnosis."},
        )
    try:
        try:
            form = await request.form(max_files=1, max_fields=1, max_part_size=64 * 1024)
        except Exception:
            return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "The multipart upload is invalid."})
        try:
            if set(form.keys()) != {"image"}:
                raise HTTPException(400, "Provide exactly one image file in the 'image' field.")
            image_file = form.get("image")
            if not hasattr(image_file, "read"):
                raise HTTPException(400, "Provide one image file in the 'image' field.")
            data = await image_file.read(skin_lesion.MAX_UPLOAD_BYTES + 1)
            skin_lesion.validate_upload_size(data)
            if not _skin_inference_slot.acquire(blocking=False):
                return JSONResponse(status_code=503, content={"status": "unavailable", "message": "Skin research inference capacity is temporarily unavailable."})
            try:
                return await run_in_threadpool(skin_lesion.predict_skin_image, data, image_file.content_type)
            finally:
                _skin_inference_slot.release()
        finally:
            await form.close()
    except HTTPException:
        raise
    except skin_lesion.SkinImageError as error:
        return JSONResponse(status_code=error.status_code, content={"status": "invalid-input", "message": str(error)})
    except skin_lesion.SkinModelUnavailable:
        log.warning("pinned skin research model unavailable: %s", skin_lesion.MODEL_VERSION)
        return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The pinned skin research model is unavailable.", "disclaimer": "Research and educational use only — not a medical diagnosis."})
    except Exception as error:
        # Log only the exception class and pinned model version, never the exception text or request data.
        log.error("skin research inference failed (%s): %s", type(error).__name__, skin_lesion.MODEL_VERSION)
        return JSONResponse(status_code=500, content={"status": "error", "message": "Skin research inference failed."})


@app.post("/v1/predict/chest-xray", dependencies=[Depends(require_key)])
async def predict_chest_xray_route():
    return _unavailable_imaging("chest X-ray", "ENABLE_CHEST_XRAY_MODEL", "chest_xray", chest_xray)


@app.post("/v1/predict/breast-ultrasound", dependencies=[Depends(require_key)])
async def predict_breast_ultrasound_route(request: Request):
    if os.environ.get("ENABLE_BREAST_ULTRASOUND_MODEL", "false").lower() != "true":
        return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The breast ultrasound research model is disabled by configuration.", "disclaimer": breast_ultrasound.DISCLAIMER})
    if not all(path.is_file() for path in (breast_ultrasound.CHECKPOINT_PATH, breast_ultrasound.CLASS_MAPPING_PATH, breast_ultrasound.METRICS_PATH)):
        return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The breast ultrasound research model artifacts are not installed.", "disclaimer": breast_ultrasound.DISCLAIMER})
    try:
        form = await request.form(max_files=1, max_fields=1, max_part_size=64 * 1024)
    except Exception:
        return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "The multipart upload is invalid.", "disclaimer": breast_ultrasound.DISCLAIMER})
    try:
        if set(form.keys()) != {"image"}:
            return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "Provide one image file in the 'image' field.", "disclaimer": breast_ultrasound.DISCLAIMER})
        image_file = form.get("image")
        if not hasattr(image_file, "read"):
            return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "Provide one image file in the 'image' field.", "disclaimer": breast_ultrasound.DISCLAIMER})
        data = await image_file.read(skin_lesion.MAX_UPLOAD_BYTES + 1)
        if len(data) > skin_lesion.MAX_UPLOAD_BYTES:
            return JSONResponse(status_code=413, content={"status": "invalid-input", "message": "The image exceeds the 10 MiB upload limit.", "disclaimer": breast_ultrasound.DISCLAIMER})
        try:
            return await run_in_threadpool(breast_ultrasound.predict_breast_ultrasound, data, image_file.content_type)
        except ValueError as error:
            return JSONResponse(status_code=415, content={"status": "invalid-input", "message": str(error), "disclaimer": breast_ultrasound.DISCLAIMER})
        except breast_ultrasound.BreastUltrasoundUnavailable:
            log.warning("BUSI breast ultrasound model unavailable")
            return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The breast ultrasound research model is not installed or could not be loaded.", "disclaimer": breast_ultrasound.DISCLAIMER})
    finally:
        await form.close()


@app.post("/v1/predict/retinal-fundus", dependencies=[Depends(require_key)])
async def predict_retinal_fundus_route(request: Request):
    if os.environ.get("ENABLE_RETINAL_FUNDUS_MODEL", "false").lower() != "true":
        return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The retinal fundus research model is disabled by configuration.", "disclaimer": retinal_fundus.DISCLAIMER})
    if not all(path.is_file() for path in (retinal_fundus.CHECKPOINT_PATH, retinal_fundus.CLASS_MAPPING_PATH, retinal_fundus.METRICS_PATH)):
        return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The retinal fundus model artifacts are not installed.", "disclaimer": retinal_fundus.DISCLAIMER})
    try:
        form = await request.form(max_files=1, max_fields=1, max_part_size=64 * 1024)
    except Exception:
        return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "The multipart upload is invalid.", "disclaimer": retinal_fundus.DISCLAIMER})
    try:
        if set(form.keys()) != {"image"}:
            return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "Provide one image file in the 'image' field.", "disclaimer": retinal_fundus.DISCLAIMER})
        image_file = form.get("image")
        if not hasattr(image_file, "read"):
            return JSONResponse(status_code=400, content={"status": "invalid-input", "message": "Provide one image file in the 'image' field.", "disclaimer": retinal_fundus.DISCLAIMER})
        data = await image_file.read(retinal_fundus.MAX_UPLOAD_BYTES + 1)
        try:
            return await run_in_threadpool(retinal_fundus.predict_retinal_fundus, data, image_file.content_type)
        except ValueError as error:
            status = 413 if len(data) > retinal_fundus.MAX_UPLOAD_BYTES else 415
            return JSONResponse(status_code=status, content={"status": "invalid-input", "message": str(error), "disclaimer": retinal_fundus.DISCLAIMER})
        except retinal_fundus.RetinalFundusUnavailable:
            log.warning("retinal fundus model unavailable")
            return JSONResponse(status_code=503, content={"status": "unavailable", "message": "The retinal fundus research model is not installed or could not be loaded.", "disclaimer": retinal_fundus.DISCLAIMER})
    finally:
        await form.close()


@app.post("/v1/predict/liver-ct-ultrasound", dependencies=[Depends(require_key)])
async def predict_liver_ct_ultrasound_route():
    return _unavailable_imaging("liver CT/ultrasound", "ENABLE_LIVER_CT_ULTRASOUND_MODEL", "liver_ct_ultrasound", liver_ct_ultrasound)


@app.post("/v1/predict/thyroid-ultrasound", dependencies=[Depends(require_key)])
async def predict_thyroid_ultrasound_route():
    return _unavailable_imaging("thyroid ultrasound", "ENABLE_THYROID_ULTRASOUND_MODEL", "thyroid_ultrasound", thyroid_ultrasound)


@app.post("/v1/predict/brain-mri", dependencies=[Depends(require_key)])
async def predict_brain_mri_route():
    return _unavailable_imaging("brain MRI", "ENABLE_BRAIN_MRI_MODEL", "brain_mri")


@app.post("/v1/predict/ct-scan", dependencies=[Depends(require_key)])
async def predict_ct_scan_route():
    return _unavailable_imaging("CT scan", "ENABLE_CT_SCAN_MODEL", "ct_scan")


def _unavailable_imaging(label: str, flag: str, modality: str, loader=None) -> JSONResponse:
    enabled = os.environ.get(flag, "false").lower() == "true"
    if enabled and loader is not None:
        try:
            loader.load_model()
        except imaging_scaffold.ImagingModelUnavailable as error:
            reason = str(error)
        else:
            reason = "has no inference implementation"
    else:
        reason = "is not installed" if enabled else "is disabled by configuration"
    return JSONResponse(status_code=503, content={
        "status": "unavailable",
        "message": f"The {label} research model {reason}.",
        "modality": modality,
        "disclaimer": imaging_scaffold.DISCLAIMER,
    })
