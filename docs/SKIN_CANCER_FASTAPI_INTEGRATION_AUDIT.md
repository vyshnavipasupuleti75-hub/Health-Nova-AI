# Skin Cancer FastAPI Integration Readiness Audit

**Scope:** static audit of the existing HAM10000 model adapter, FastAPI ML service, and Node proxy
**Decision:** **NO-GO for new user-facing or Upload Report integration.** The model is already connected to an internal FastAPI route and authenticated Node route. This audit did not run them. Existing research NO-GO decisions remain in force.

## Executive summary

The repository already contains a seven-class HAM10000 MobileNetV2 image inference module in `ml-service/hn_ml/skin_lesion.py`, a FastAPI endpoint at `POST /v1/predict/skin-lesion`, a Node client/controller, and a JWT-protected backend route at `POST /api/research-predictions/skin-lesion`. The FastAPI endpoint requires a shared internal API key. The Node route validates a single JPEG/PNG upload, rate-limits requests by authenticated user, and proxies to the internal FastAPI service. No inference endpoint needs to be created to make this model callable inside the current backend architecture.

This is a static assessment only. The endpoint and tests exist in source, but no service was started, no request was made, and no inference was run. The current route is not wired into a React page in `frontend/src`, and this audit does not add it to the frontend or Upload Report. The API path remains under the existing backend research-predictions router; that is a backend route name, not a request to restore the removed frontend option.

The model can technically run in the CPU-only FastAPI service. Current controls include pinned checkpoint hashing, restricted checkpoint deserialization, strict model loading, a 10 MiB upload bound, image signature/decoder checks, pixel/dimension/aspect limits, one-frame-only validation, single concurrent inference slot, and research-only response wording. Remaining concerns include a machine-specific external checkpoint path, no latency/RSS benchmark in this audit, memory use before the inference semaphore is acquired, and no end-to-end runtime verification. Separately, the HAM10000 development split retains a NO-GO for new training/model selection because train/validation near-duplicate review was incomplete. The previous 1,419-image subset has already been evaluated and is not an untouched test set. These restrictions preclude treating the existing model as independently or clinically validated.

## 1. Existing architecture

```text
React client
  └─ authenticated Axios request to configured Node API origin
       └─ POST /api/research-predictions/skin-lesion (JWT required)
            ├─ user-keyed in-process rate limiter: 6/minute
            ├─ Multer memory upload and MIME/size/one-file checks
            └─ Node ML client, X-API-Key, timeout (default 4 seconds)
                 └─ POST /v1/predict/skin-lesion (FastAPI, normally 127.0.0.1:8001)
                      ├─ API key required
                      ├─ multipart body bound + image decode/validation
                      ├─ one in-process inference slot
                      └─ cached CPU MobileNetV2 and research-only response
```

The normal frontend API helper defaults to `http://localhost:5000/api`, sends the user's Bearer token from local storage, and talks to Node. The ML service start script binds Uvicorn to `127.0.0.1` by default and reads the shared key from `backend/.env`; this audit did not read that environment file or expose any secret. Node's CORS allow-list is based on `CLIENT_URL` with localhost/127.0.0.1 pairing. FastAPI has no CORS middleware in the inspected service; it is intended to remain private behind Node.

The model is not added to Upload Report analysis or saved report history. The backend route is separate and stateless: it accepts no report ID, does not save the image, and has no patient/report association. No React source reference to the skin-lesion endpoint or prediction client was found in the inspected frontend source; this does not claim that every browser bundle or deployed build was inspected.

## 2. Model inventory

| Property | Static finding |
|---|---|
| Model name | `HAM10000 seven-class MobileNetV2` |
| Model version | `ham10000-mobilenetv2-e1-epoch8` |
| Architecture | `torchvision.models.mobilenet_v2(weights=None)` with final linear classifier replaced to emit seven logits |
| Framework / format | PyTorch + torchvision; checkpoint is a PyTorch `.pt` file containing a dictionary with `epoch` and `model_state_dict` |
| Input | One RGB image, resized directly to 224 × 224 |
| Normalization | Tensor conversion, then ImageNet mean `[0.485, 0.456, 0.406]` and std `[0.229, 0.224, 0.225]` |
| Class order (exact) | `AKIEC`, `BCC`, `BKL`, `DF`, `MEL`, `NV`, `VASC` |
| Score interpretation | Softmax values are explicitly called raw, uncalibrated model scores, not clinical probabilities |
| Checkpoint path | `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\run_20261229_continued\best_checkpoint.pt` by default; `SKIN_CHECKPOINT_PATH` can override the path, but the expected SHA-256 remains pinned |
| Current file state | Read-only check: present, 9,177,163 bytes; SHA-256 `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229` |
| Expected hash | Same digest is pinned in the FastAPI module and Node response validator; hash check passed |
| Training provenance | Existing reports identify the epoch-8 best-validation checkpoint from the 10-epoch CPU run, selected by validation macro-F1. No retraining or checkpoint modification occurred here. |

The checkpoint was hashed as a file but was not deserialized, loaded into a model, or used for prediction. The model module pins the checkpoint digest before `torch.load(..., map_location="cpu", weights_only=True)`, checks epoch 8 and state-dictionary presence, loads with `strict=True`, and switches to `eval()` mode. The model is cached in a module-global variable after first successful load.

### Class meanings

The application maps the output codes as follows:

| Output | Label supplied by code | Safety distinction |
|---|---|---|
| AKIEC | Actinic keratoses and intraepithelial carcinoma | Combined HAM10000 label; do not describe as one uniform confirmed cancer diagnosis |
| BCC | Basal cell carcinoma | Dataset class label only |
| BKL | Benign keratosis-like lesions | Benign-like dataset category |
| DF | Dermatofibroma | Dataset class label |
| MEL | Melanoma | Dataset class label only |
| NV | Melanocytic nevi | Benign dataset category |
| VASC | Vascular lesions | Dataset class label |

These are labels for dermoscopic HAM10000 images. They are not interchangeable with smartphone clinical photos, X-ray, CT, MRI, blood smear, or histopathology modalities.

## 3. Checkpoint and research evidence status

The actual checkpoint file's SHA-256 matches the source-pinned expected value. This establishes byte identity with the pinned artifact at the time of this read-only hash check; it does not establish clinical validity, patient-independent performance, or safe performance on other image modalities.

The audit and dataset reports describe a lesion-grouped split, not a patient-grouped split, because HAM10000 patient identifiers are unavailable. The final train/validation review records unresolved/probable duplicate concerns and a **NO-GO for another training run or checkpoint selection on the current split**. The one-time screened 1,419-image internal subset has already been evaluated and analyzed; it must not be used for further tuning, model selection, or a clean-test claim. No old test image or prediction artifact was accessed in this phase.

## 4. FastAPI service audit

### Application and endpoints

- Entry point: `ml-service/hn_ml/service.py`; normal Uvicorn target: `hn_ml.service:app`.
- OpenAPI, Swagger, and ReDoc exposure are disabled in the `FastAPI(...)` constructor.
- Endpoints in the inspected module include `/health`, `/v1/model-card`, `/v1/predict`, `/v1/predict/heart`, `/v1/predict/breast-cancer`, and `/v1/predict/skin-lesion`.
- `POST /v1/predict/skin-lesion` already exists and has `Depends(require_key)`.
- All `/v1` routes require `X-API-Key`; an unset key returns 503 and an invalid key returns 401 using constant-time comparison. `/health` is not API-key protected and invokes the general model loader, not the skin model loader.
- Skin model loading is lazy: `predict_skin_image()` loads it on the first accepted inference, then reuses the cached module-global model. It is not eagerly loaded by the FastAPI app constructor.
- The skin route executes inference through Starlette's threadpool. A `threading.BoundedSemaphore(1)` limits active skin inference to one request per process; contention returns 503 rather than queueing at that semaphore.
- The startup script binds to `127.0.0.1:8001` by default. Network exposure beyond loopback would change the risk boundary and is not recommended by the service's own comments.

### Dependencies

Static pins in `ml-service/requirements.txt` include FastAPI 0.143.3, PyTorch 2.14.1+cpu, torchvision 0.29.1+cpu, Pillow 13.0.0, and python-multipart 0.0.37, with Pydantic 2.7+ and Uvicorn 0.30+. These source pins specify a CPU build; no accelerator is required or selected by this skin module. This audit did not inspect or install an environment to confirm the currently installed runtime versions.

## 5. Existing upload validation and security controls

### Node boundary

- Backend route: `POST /api/research-predictions/skin-lesion` under `researchPredictionRoutes.js`.
- `router.use(auth)` applies JWT authentication before the skin endpoint. Unauthenticated requests are rejected.
- Per-user in-process rate limit: 6 requests per 60 seconds.
- Multer uses memory storage and limits one file and 10 MiB; only declared JPEG and PNG MIME types pass the initial filter. Extra fields/files are rejected.
- Node validates `Buffer`, MIME, nonempty content, size, and that `file.size` equals buffer length. This layer alone does not authenticate the actual image bytes; FastAPI performs deeper checks.
- Node posts to the FastAPI service with the shared `X-API-Key`, uses a configurable timeout (default 4,000 ms), validates the upstream response's model/version/hash/class/score semantics, and maps errors to generic safe responses.
- Node CORS is restricted to configured `CLIENT_URL` plus localhost/127.0.0.1 equivalent origin. This is browser-origin policy, not a substitute for JWT auth.

### FastAPI image boundary

- A custom middleware bounds request body bytes to image upload maximum plus 64 KiB multipart overhead, including requests without a trustworthy Content-Length. It returns 413 when the observed body exceeds the cap.
- Multipart parsing is limited to one file, one field, and a 64 KiB non-file part. Exactly one field named `image` is accepted.
- Image bytes are capped at 10 MiB; only JPEG and PNG signatures/decoder formats are accepted, incomplete signatures are rejected, declared content type must agree, and animated/multiframe images are rejected.
- Pillow verifies the image before full decode; decompression-bomb warnings/errors fail closed. Limits include each dimension at most 4096 pixels, decoded area at most 16,777,216 pixels, and aspect ratio no greater than 4:1.
- EXIF orientation is applied; alpha is composited on white; data is converted to RGB and preprocessed per the pinned training pipeline.
- Uploaded bytes are processed in memory and not persisted by the FastAPI route.
- Model-unavailable and inference errors return generic client messages. The skin inference error log records only exception class and pinned version, not exception text or image/request data. The general `/health` path may expose service/model status and should remain on the private service boundary.

### Residual security and reliability risks

1. **Per-request memory before semaphore:** Node and FastAPI buffer/parse an upload before the inference semaphore is acquired. Per-request caps exist, but several concurrent authorized requests can still consume memory while waiting to reach that slot. Node's per-user limiter is in-process and per-user; multiple backend instances would not share it. If deployment grows beyond a single private process, use a shared limiter and/or ingress concurrency/body controls.
2. **CPU and timeout:** PyTorch is CPU-only and the Node default timeout is 4 seconds. No current latency or memory benchmark is claimed. Slow first load or CPU inference may produce unavailable responses at the proxy timeout.
3. **External checkpoint dependency:** the default checkpoint resides outside the repository on a machine-specific D: path. A new host must provision the exact approved file with the expected hash. Do not move, copy into Git, or replace it without a separately approved provenance/packaging plan.
4. **Config coupling:** the normal ML start script reads the internal key from `backend/.env`; no secrets were read during this audit. Keep service configuration private and ensure it binds only to the intended loopback/private interface.
5. **Health route behavior:** `/health` is unauthenticated and loads the non-skin deployed model via `get_model()`. Avoid exposing it on an untrusted network; a future health design should not cause unexpected expensive load or disclose internal state.
6. **No operational verification:** source tests and route code do not prove current process configuration, actual CORS behavior, actual deployment exposure, timeout suitability, or live endpoint availability.

## 6. React and backend integration boundary

React uses the existing Node API client and Bearer-token authentication. If an explicitly approved research-only UI were ever designed, the safe network path is React → authenticated Node endpoint → private FastAPI endpoint; React should not receive the ML API key or call the private model service directly.

The current code does **not** wire the skin endpoint into the visible React application. This audit neither recommends restoring the removed Research Predictions frontend nor adding model output to the Upload Report flow. Upload Report calculations, saved reports, and ownership logic remain outside this model route.

## 7. Medical-safety assessment

The model response already includes:

- `clinicalValidation: false`.
- A disclaimer that it is research-only, not clinically validated, not a diagnosis, and does not confirm or rule out cancer.
- A statement that the top score and class scores are uncalibrated softmax scores, not clinical probabilities.
- Explicit class codes and labels, including benign categories BKL and NV.

These protections are appropriate in the API response. Any future presentation must preserve them, avoid translating an output into “has cancer” or “no cancer,” describe the actual seven-class dermoscopy task, and explain that benign classes exist. A model response cannot replace clinical review. Do not apply this model to smartphone clinical photos, X-ray/CT/MRI, blood smear, or biopsy slide data as if modalities were equivalent.

The prior research NO-GO remains: no patient-independent or external test evidence is established, HAM10000 lacks patient IDs, train/validation duplicate concerns remain, and the prior 1,419-image subset is consumed for evaluation/analysis and must stay excluded from future selection.

## 8. Existing tests and additional tests needed

Existing source tests include:

- `ml-service/tests/test_skin_lesion_service.py`: input signatures/formats, malformed and animated images, dimensions/decompression limits, upload/body-size limits, auth, response contract, unavailable/error handling, hash mismatch before deserialization, plus an optional checkpoint-loading and synthetic CPU inference test guarded by checkpoint-file availability.
- `backend/tests/skinLesionResearchPrediction.test.js`: Node client validation, internal API-key forwarding, timeout/unavailable handling, response integrity, authenticated backend route, invalid upload and oversized upload handling.

These tests were inspected but **not run**. The optional ML test would load the checkpoint and execute inference when the external checkpoint exists, so it was deliberately not run under this audit's static-only constraint.

Before any future operational deployment, tests still needed include:

1. A safe cross-process integration check with the real FastAPI process and Node proxy, using synthetic images and a disposable configuration; no production service or patient data.
2. Explicit stream/chunked oversized-body tests, concurrency/memory behavior tests, and service-unavailable/timeout tests across the proxy boundary.
3. Verification that the service binds only to loopback/private network, that the shared key is not exposed to browser bundles/logs, and that CORS is limited to approved frontend origins.
4. A performance/RSS benchmark on the intended CPU environment before choosing timeout, worker count, and concurrency settings. Keep it distinct from scientific model evaluation.
5. Medical-safety response contract tests for every mapped class and disclaimer preservation at any future UI boundary.

Do not run new scientific inference on the old test subset for these operational checks. Synthetic test images must be used.

## 9. Performance assessment

- The checkpoint file is 9,177,163 bytes (about 8.75 MiB). That is on-disk checkpoint size, not a full process-memory figure.
- One float32 input tensor of shape 1×3×224×224 occupies 602,112 bytes (about 0.57 MiB), excluding intermediate activations and Python/PyTorch/Pillow runtime memory.
- The application uses the CPU-only PyTorch wheel, maps checkpoint tensors to CPU, and serializes active skin inferences to one per process. CPU execution is therefore supported by design and consistent with the existing CPU-trained artifact.
- **No latency or peak-RSS benchmark was run or found as a measured result in this audit.** Do not promise a response time. The 4-second backend timeout may be too short for cold loading or a constrained CPU; measure only in a future approved synthetic operational test.
- Concurrency is bounded at the inference section, but upload buffering occurs before that point. Memory demand can scale with concurrent requests up to request-size bounds; deployment-level rate/concurrency limits are still important.

## 10. Integration gaps and implementation risks

There is no missing model-loading logic, inference schema, image validation, FastAPI route, Node client, or authenticated proxy route in the inspected source. The main gaps are operational/provenance rather than missing endpoint code:

- The checkpoint is external to the checkout and tied to a local Windows path.
- Current dependency pins are not proof that the target virtual environment matches them.
- No live end-to-end request was made in this audit.
- No latency/RSS or concurrent-upload benchmark is available here.
- The React feature is not wired to the endpoint and must not be restored or folded into Upload Report under the current scope.
- Research validity remains limited by HAM patient-ID absence, unresolved development-split candidates, consumed internal test subset, and lack of external patient-independent evaluation.

## 11. GO / NO-GO

**Static architecture compatibility:** the endpoint is already integrated into the FastAPI service and Node backend and has code-level authentication, upload limits, rate limiting, hash pinning, and research disclaimers.

**Operational readiness:** **not established**; no service startup, runtime integration check, or performance test was performed.

**New user-facing/Upload Report integration and clinical use:** **NO-GO**. The frontend remains out of scope, the route must not be added to Upload Report, and existing research NO-GO decisions must be respected. Treat any future use as a separate, private research-only endpoint after an explicitly approved operational safety review. Never present results as confirmed diagnoses or disease probabilities.

## Checks performed and restrictions

- Read the seven requested research reports and statically inspected FastAPI, model adapter, backend route/client/controller, dependency pins, service start script, and relevant tests.
- Read-only checkpoint existence, size, and SHA-256 check passed against the pinned digest. The checkpoint was not loaded or executed.
- Ran source searches for route wiring and configuration; no frontend integration reference was found in the inspected React source.
- No test suite was run; no inference was run; no application service was started.
- No training/fine-tuning, dataset download, manifest/checkpoint/dataset modification, production code change, or frontend change occurred.
- No previous 1,419-image HAM10000 test images or prediction artifacts were accessed.
