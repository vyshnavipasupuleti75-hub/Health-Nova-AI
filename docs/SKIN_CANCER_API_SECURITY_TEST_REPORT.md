# Skin Cancer API Security and Contract Test Report

**Scope:** source audit and mock-only contract/security tests for the existing FastAPI endpoint and authenticated Node proxy.
**Decision:** **NO-GO for API security readiness.** Targeted proxy tests pass, but the FastAPI suite could not run in the available Python environment, and deployment exposure and operational limits were not verified. Existing research and clinical NO-GO decisions remain unchanged.

## Executive result

The actual routes are `POST /v1/predict/skin-lesion` on FastAPI and `POST /api/research-predictions/skin-lesion` on the Node backend. The Node route requires JWT authentication, validates a single JPEG/PNG memory upload, applies a per-user in-process rate limit, and calls the FastAPI service with `X-API-Key`. The FastAPI service requires the shared key on `/v1` routes and is configured by its start script to bind to loopback by default. No live service or deployment configuration was started or inspected.

The dedicated Node suite passed **9/9 tests** using mocked upstream responses. The FastAPI security/contract suite was **not executed** because Python reports `No module named pytest`; no package was installed. The optional checkpoint-loading test was explicitly excluded from the attempted command. No checkpoint, test-subset artifact, or dataset was accessed.

## API contract audit

| Area | Source finding |
|---|---|
| Method and route | FastAPI `POST /v1/predict/skin-lesion`; Node `POST /api/research-predictions/skin-lesion`. |
| Request schema | Multipart form with exactly one file field named `image`; extra fields/files are rejected. Node requires exactly one uploaded file. |
| Required image | One non-empty image. FastAPI reads at most max upload bytes plus one, then validates size and image content. |
| Accepted type | JPEG and PNG only. Node checks declared MIME (`image/jpeg`, `image/png`); FastAPI checks MIME against signature and Pillow decoder format. File extension is not trusted and is not required to match. |
| Upload maximum | 10 MiB at Node Multer and FastAPI image validation. FastAPI also bounds total multipart body to image maximum plus 64 KiB overhead, including streamed bodies. |
| Dimensions | Each dimension at most 4096 pixels; decoded area at most 16,777,216 pixels; aspect ratio at most 4:1. Decompression-bomb warnings/errors fail closed. |
| Invalid image behavior | Unsupported types/signature mismatch: 415; corrupt/incomplete image: 422; excessive bytes/pixels: 413; malformed or wrong multipart: 400; empty image: 422. |
| Success schema | Status, model/version/checkpoint identity, prediction `{class,label}`, raw uncalibrated score, seven class scores, score meanings, `clinicalValidation: false`, disclaimer. Node validates the fields and returns a normalized allow-listed response. |
| Class order | Checkpoint/model order is `AKIEC`, `BCC`, `BKL`, `DF`, `MEL`, `NV`, `VASC`. Node now rejects out-of-order upstream score keys and reconstructs the allow-listed ordered object. |
| Auth | FastAPI `/v1` routes require `X-API-Key`; missing/invalid configured-key behavior is 503/401. Node applies JWT middleware before the route; missing, invalid, and expired tokens return 401. |
| Errors/timeouts | Node maps upload errors safely, upstream validation errors to generic client text, and timeout/network/unexpected upstream errors to generic 503 plus request ID. FastAPI maps missing model to generic 503 and unexpected inference failure to generic 500. |

## Security test results

### Executed Node tests

Command: `node --test tests/skinLesionResearchPrediction.test.js` from `backend/`.

- **Passed 9/9.** Tested MIME/size/empty buffer validation, exact internal URL/method/key forwarding, safe upstream image-error mapping, service unavailable and timeout behavior, malformed/non-finite/mismatched response rejection, class-score order, invalid image bytes reported by upstream, unexpected 500 masking, controller status mapping, and authenticated route behavior.
- JWT route coverage includes unauthenticated, invalid, expired, and authenticated requests. The authenticated route test also covers missing image, unsupported declared MIME, and oversized upload.
- Tests use synthetic byte buffers and mocked service responses. They do not start FastAPI or invoke a model.

### FastAPI suite status

Attempted command: `python -m pytest tests/test_skin_lesion_service.py -k "not frozen_checkpoint_loads_strictly_and_runs_synthetic_cpu_inference" -q` from `ml-service/`.

- **Blocked before test collection:** the available Python 3.12 environment has no `pytest` module.
- No install was attempted. Therefore FastAPI behavior listed in this report is established by source inspection and existing test definitions, not by execution in this phase.
- The excluded test would load the external checkpoint and run inference if present. It was not selected or run.

## Mocked model test coverage in source

`ml-service/tests/test_skin_lesion_service.py` defines mocked model tests for every output position and class, output shape rejection, NaN and positive/negative infinity rejection, response disclaimer and schema, upload format/signature/corruption and size/dimension limits, authentication, model unavailable/error masking, and concurrent inference-slot behavior. These tests were not executable in the current environment. The optional real checkpoint test remains deliberately excluded.

The Node suite verifies that malformed model responses, non-finite scores, mismatched metadata, and reordered class score keys are rejected. The response contract explicitly says raw uncalibrated scores and `clinicalValidation: false`; it does not issue a clinical diagnosis. This report makes no clinical or model validation claim.

## Architecture and isolation

- FastAPI has no browser CORS middleware and the documented launcher binds to `127.0.0.1:8001` by default. This is a source/configuration finding; actual process binding and firewall isolation were not runtime-verified.
- Node’s route-wide JWT middleware precedes the skin route. It forwards its server-side internal API key; the key is not part of the returned response.
- Both layers enforce 10 MiB upload limits. FastAPI adds a bounded multipart request body and decoded-image safety limits.
- Image bytes are held in memory and processed without persisting them. Node’s Multer memory storage and FastAPI’s multipart parsing mean concurrent uploads can consume memory before the single inference semaphore is acquired.
- FastAPI uses a per-process bounded semaphore of one for active skin inference; contention returns 503. This avoids concurrent calls into shared model state but does not bound all upload buffering.
- The Node per-user limiter is in-process (six requests per minute). Multiple backend instances do not share its state.

## Vulnerabilities and required fixes

1. **Runtime verification is incomplete.** Run the FastAPI mock-only suite in an approved environment that already has its declared test dependencies. Verify streamed over-limit bodies and exact auth/error behavior without enabling the checkpoint test.
2. **Resource pressure before inference gating.** Add deployment-level request concurrency/body controls or a shared admission limiter if service concurrency or instance count grows. Upload limits alone still allow multiple in-memory buffers.
3. **Deployment boundary is unverified.** Confirm the deployed FastAPI listener is loopback/private only, ingress blocks direct public access, and `ML_SERVICE_API_KEY` is provisioned only server-side. Do not expose `/health` publicly; it can trigger loading a separate model and returns model status.
4. **Timeout suitability is unmeasured.** The default proxy timeout is 4 seconds. No latency/RSS benchmark or live service test was run; choose operational timeouts based on a separately approved synthetic benchmark.
5. **Rate limiting is process-local.** Use a shared limiter if multiple backend replicas must enforce a global per-user quota.

The targeted API contract issue found and fixed in this phase was that the Node validator accepted correctly named class scores in a non-checkpoint order. It now rejects reordered keys and normalizes the returned order. No other source-level client disclosure issue was observed in the examined paths; runtime logging and deployment settings remain unverified.

## Failed and skipped tests

- Python FastAPI test command: **blocked**, because `pytest` is absent. This is an environment limitation, not a test assertion failure.
- Optional checkpoint loading/synthetic inference test: **skipped by explicit `-k` exclusion** to ensure the real checkpoint is never loaded.
- No end-to-end FastAPI process test, live network test, or deployment exposure test was run.

## GO / NO-GO

**API security readiness: NO-GO.** Source controls and the passing Node mock suite are encouraging, but the FastAPI suite was not executed and network exposure, shared-key deployment, resource behavior under concurrent upload, and timeout suitability have not been operationally verified. This decision is limited to API security readiness and does not alter any research NO-GO decision. It does not establish clinical safety, clinical validation, or model performance.

## Files changed in this phase

- `backend/services/skinLesionPredictionClient.js` — added strict checkpoint class-score ordering check.
- `backend/tests/skinLesionResearchPrediction.test.js` — added proxy tests for reordered scores, MIME/signature-invalid upstream rejection, unexpected 500 masking, and auth token cases. The file already had concurrent unrelated working-tree changes; those were preserved.
- `docs/SKIN_CANCER_API_SECURITY_TEST_REPORT.md` — this report.

No real model inference, training, fine-tuning, dataset download, test-subset access, or package installation occurred.
