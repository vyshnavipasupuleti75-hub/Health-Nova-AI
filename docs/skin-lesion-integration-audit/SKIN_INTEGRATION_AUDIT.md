# Skin lesion research integration — architecture audit

**Status:** Read-only architecture audit. No application or model files were modified. No package was installed, no training was run, and the HAM10000 checkpoint was inspected only for CPU compatibility loading.

## Existing architecture

### Frontend upload and report flow

- The authenticated `/upload` page uses `frontend/src/pages/Upload/Upload.jsx`. It accepts PDF, JPEG, and PNG up to 10 MiB, posts `FormData` field `report` to `/api/reports/upload`, stores the returned report analysis in browser local storage, and navigates to `/analysis`.
- `frontend/src/services/reports.js` gives report upload a 120-second request timeout because OCR and explanation generation can take time.
- Express `backend/routes/reportRoutes.js` applies JWT authentication to the whole router. Multer writes report files under `backend/uploads`, permits PDF/JPEG/PNG by MIME, and limits files to 10 MiB.
- `backend/controllers/reportController.js` reads the persisted upload, calls `analyzeReport`, stores extracted text/analysis/report metadata, and cleans up an uploaded file on a failed analysis. Report history and file retrieval are user-scoped; files are returned only via authenticated owner-checked routes.
- `backend/services/reportExtraction.js` extracts PDF text and uses Tesseract OCR for images/scanned PDFs. `backend/services/reportAnalysis.js` parses text, routes document types, applies existing rules, optionally requests a report-model estimate and generates an explanation. This is report/text interpretation, not skin-image classification.
- `frontend/src/pages/ReportHistory/ReportHistory.jsx`, report detail/history APIs, and `Report` model are medical-report workflows. They persist report files and analyses. A skin-image request should not create a `Report`, trigger OCR, feed image content to report AI/chat, or appear as a lab report in report history.

### Existing research prediction flow

- Protected frontend routes live in `frontend/src/App.jsx` under `AuthGuard` and `DashboardLayout`; the sidebar links to `/research-predictions`.
- Existing research UI (`ResearchPredictions.jsx` and `ResearchPredictionForm.jsx`) is explicitly educational, presents a safety note, and accepts structured fields for Heart Disease and Breast Cancer Wisconsin. It displays class/label, model/version, a raw uncalibrated score, limitations, and disclaimer.
- `frontend/src/services/researchPredictions.js` calls the Node API. `frontend/src/services/api.js` attaches the user JWT from local storage as a Bearer token.
- Express `backend/routes/researchPredictionRoutes.js` applies JWT auth and currently defines stateless `/heart` and `/breast-cancer` routes. The controller delegates to `backend/services/researchPredictionClient.js`, which validates exact feature names, then calls FastAPI with `X-API-Key`. It does not forward medical feature inputs to logs and maps upstream failures to generic responses.
- `backend/server.js` mounts the research router at `/api/research-predictions`. It has rate limiters for login, chat, and report upload; there is currently no dedicated research-prediction limiter. A new image endpoint needs its own tighter upload/prediction limiter.

### Python ML service

- `ml-service/hn_ml/service.py` is FastAPI. It disables public API docs/OpenAPI routes. Every `/v1` route uses the `X-API-Key` dependency; missing server key yields 503, invalid key 401. The service documents loopback/private-network-only deployment and that request bodies are not logged.
- Existing research model serving uses `RESEARCH_ARTIFACTS`, exact pinned directories, model cards, versions, and hash checks. Current `research_models.py` is built for tabular scikit-learn pipelines and binary classes; the skin image model requires a separate loader/predictor and input schema. Do not force MobileNet through the tabular model helper.
- The primary deployed ILPD model uses a separate registry (`predict.py`/`registry.py`). Skin should not be added as an active pointer or registry fallback.

## Frozen checkpoint compatibility

Audited source path: `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\run_20261229_continued\best_checkpoint.pt`.

- SHA-256 recomputed: `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229` (matches freeze record).
- Existing research environment: Python 3.12.10, torch 2.14.1+cpu, torchvision 0.29.1+cpu.
- Checkpoint contains `epoch`, `model_state_dict`, `validation_metrics`, and `config`; saved epoch is 8. Model state has 314 keys and `classifier.1.weight` shape `[7,1280]`.
- A default `torch.load(..., weights_only=True)` first refused the `torch.torch_version.TorchVersion` global. With only `TorchVersion` narrowly allowlisted in `torch.serialization.safe_globals`, `weights_only=True` loaded the checkpoint. Strict loading into `torchvision.models.mobilenet_v2(weights=None)` with a seven-output classifier succeeded: zero missing and zero unexpected keys.
- This verifies architecture compatibility in the research environment, without changing the checkpoint. It does **not** verify that `ml-service`'s runtime includes compatible PyTorch/torchvision (its current pinned requirements are for the existing scikit-learn/XGBoost service), nor that production/container packaging can access the D: path. Do not move or copy the file into the repository without an approved packaging/storage decision. Add the exact hash as a startup integrity check in an implementation.

## Recommended boundary and security findings

Add a separate stateless endpoint under the research surface, for example:

- Node: `POST /api/research-predictions/skin-lesion`
- FastAPI: `POST /v1/predict/skin-lesion`
- Multipart field: `image`

Keep the Express route behind existing JWT auth; Node relays the image to FastAPI using the service API key. FastAPI remains private, and clients never receive the service key. Keep image content out of report persistence, browser local storage, chat, AI explanation, and logs. Avoid storing the image by using bounded in-memory streaming/buffers at the gateway; if deployment necessitates temporary disk, use non-public private temp storage, restrictive permissions, guaranteed cleanup, and documented retention. Do not log original filename, image bytes, image-derived metadata, prediction inputs, or user identifiers for this endpoint; return a request correlation ID that is not derived from identity.

Trust neither extension nor claimed MIME. Apply byte-signature/image decoder validation; permit only JPEG/PNG; verify decode, dimensions, pixel count, and non-empty image; reject malformed, truncated, oversized, decompression-bomb, multi-frame/animated, and unsupported color modes according to a documented decoder policy. Normalize orientation and convert to RGB only if this is verified consistent with training preprocessing. PDFs, CT, X-ray, and other non-dermoscopic inputs must be rejected. File-type checks alone cannot prove that a picture is dermoscopic; describe dermoscopic images as the supported use and reject obviously unsupported media, while acknowledging that content-purpose verification is limited.

Use both request byte limits and decoded pixel/dimension limits, rate limiting, timeouts, bounded concurrency, and generic error responses. A successful transport/decoder check does not validate the image clinically. Keep research model loading lazy or at startup, pin version+checkpoint SHA-256, and fail closed when path/hash/architecture checks fail.

## Not established by this audit

- No FastAPI/Node test request was made with the image checkpoint.
- No inference was run, no image output was assessed, and production model deployment was not verified.
- The checkpoint’s preprocessing consistency beyond documented 224×224 RGB/ImageNet normalization was not revalidated against a production adapter.
- Existing app logs and retention policies outside the inspected upload/report route were not comprehensively audited for a new endpoint.
- The research model has validation performance only and is not clinically validated.
