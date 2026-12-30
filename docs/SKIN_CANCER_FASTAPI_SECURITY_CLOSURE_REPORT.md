# Skin Cancer FastAPI Security Closure Report

**Scope:** mock-only FastAPI security tests, Node proxy review, and source-level deployment isolation review.
**API security decision: NO-GO for operational readiness.** The focused FastAPI and Node suites passed, but actual process/network exposure and deployment controls were not verified. Existing research NO-GO decisions remain unchanged.

## Python environment and test execution

System Python is 3.12.10 and has no pytest or FastAPI test dependencies. `py -0p` reports no registered Python installs. However, the project launcher `ml-service/scripts/dev-env.ps1` explicitly points to an existing environment at `D:\hn-ml\venv`; this environment was present and used without modification. This corrects the environment conclusion in the prior final security report, which checked system Python and checkout-local environments but missed the launcher’s external venv.

The existing environment reports Python 3.12.10 and these relevant installed versions:

| Dependency | Installed version | Requirement |
|---|---:|---:|
| pytest | 9.1.1 | `pytest>=8.0` |
| FastAPI | 0.143.3 | `fastapi==0.143.3` |
| Starlette | 1.8.0 | transitive |
| httpx | 0.28.1 | `httpx>=0.27` |
| python-multipart | 0.0.37 | `python-multipart==0.0.37` |
| Pillow | 13.0.0 | `Pillow==13.0.0` |
| PyTorch | 2.14.1+cpu | `torch==2.14.1+cpu` |
| torchvision | 0.29.1+cpu | `torchvision==0.29.1+cpu` |
| Pydantic | 2.14.1 | `pydantic>=2.7` |

No dependency installation or environment creation occurred.

### FastAPI tests executed

From `ml-service/`:

```text
D:\hn-ml\venv\Scripts\python.exe -m pytest tests/test_skin_lesion_service.py -k "not frozen_checkpoint_loads_strictly_and_runs_synthetic_cpu_inference" -q
```

**Result: 40 passed, 1 deselected, 1 warning, exit 0, 15.45 seconds.** The warning is Starlette’s deprecation warning that `httpx` use with `starlette.testclient` is deprecated and suggests `httpx2`; it did not fail tests. The deselected test is the only test in this file that loads the external checkpoint and runs real model inference.

The executed mocked suite covered upload-size and multipart-body limits, dimension/pixel/aspect boundaries, malformed and corrupt images, unsupported formats and MIME/signature mismatch, authentication, response schema and score semantics, each of the seven mocked output positions, malformed output shape, NaN and positive/negative infinity outputs, unavailable and generic error masking, checkpoint-hash mismatch before deserialization using a temporary dummy file, and single-slot concurrent request behavior. No test-subset image or artifact was accessed.

### Node tests executed

From `backend/`:

```text
node --test tests/skinLesionResearchPrediction.test.js
```

**Result: 10 passed, 0 failed, exit 0.** Coverage includes JWT missing/invalid/expired/valid requests, input validation, internal URL and API-key forwarding, timeout/unavailable behavior, invalid upstream image response mapping, malformed/non-finite/mismatched response rejection, JSON property-order normalization, extra class rejection, generic upstream 500 masking, and controller response mapping.

## Node proxy and class-order review

The proxy validates the expected model name/version/checkpoint hash, prediction code/label pairing, the exact seven allowed class names, finite score ranges, score sum, predicted-class score equality, score semantics, and research disclaimer. Missing classes fail through exact key-count/expected-key validation; unexpected class names fail through the same checks. Successful output is reconstructed in `SKIN_CLASSES` order, retaining each score under the same named class. Reordered JSON properties are valid and do not cause relabeling.

The authoritative source-level ordering contract is the explicit `CLASS_NAMES` tuple in `ml-service/hn_ml/skin_lesion.py`, mirrored by Node’s ordered `SKIN_CLASSES` object and documented in the integration audit. Inspection of the loader contract shows the checkpoint dictionary has `epoch` and `model_state_dict`; it does not carry a class-name metadata field. Thus the ordered code constant/documented contract, rather than checkpoint-embedded metadata, is authoritative in this implementation.

Duplicate **wire-level JSON property names** require a qualification: standard `response.json()` parsing collapses duplicate object keys before `validateModelResponse` receives the object. The validator can reject duplicate names represented as distinct object keys (including extra classes), but it cannot count repeated raw JSON properties after parsing. The inspected FastAPI response is constructed from a Python dictionary with one entry per `CLASS_NAMES`, so the normal service serializer emits unique names. This limitation was not changed because no client-controlled path to forge the upstream response was found; the upstream is a key-protected internal service. If the threat model later includes a compromised or untrusted upstream, raw response parsing with duplicate-key detection would be needed.

No demonstrated production behavior defect was found in the current Node class association/normalization logic. No production behavior change was made in this phase.

## FastAPI security findings

- Route: `POST /v1/predict/skin-lesion`, guarded by `Depends(require_key)` and a shared `X-API-Key`.
- Multipart contract: exactly one file field named `image`; body middleware caps total upload at 10 MiB plus 64 KiB overhead. Image bytes cap at 10 MiB.
- Content validation: JPEG/PNG signature must agree with declared MIME and decoder format; malformed/corrupt or unsupported input fails closed. Animated/multiframe images are rejected.
- Decode limits: each dimension at most 4096, total decoded area at most 16,777,216 pixels, aspect ratio at most 4:1. Pillow decompression-bomb warnings/errors are rejected.
- Model output contract: expected shape is one batch by seven values; softmax values must be finite and in range. Mapping uses `CLASS_NAMES` by output index. Tests mock the callable and do not load the real model.
- Error privacy: model-unavailable response is generic; unexpected route errors return a generic 500 message. Logging records exception class and pinned model version, not exception text or request data. The tests confirmed sensitive injected exception/path strings are absent from client responses.
- `/health` is unauthenticated and invokes the general model loader; it may reveal model status/version and should not be reachable from untrusted networks.

## Deployment isolation evidence and unresolved checks

| Control | Evidence | What remains unresolved |
|---|---|---|
| FastAPI bind | `ml-service/scripts/start-service.ps1` invokes Uvicorn with host `127.0.0.1` and default port `8001`. | No process was started and no live listener, firewall, container, reverse proxy, or cloud ingress was inspected. Actual external reachability is unknown. |
| Node bind | `backend/server.js` calls `app.listen(process.env.PORT || 5000)` without a host argument. | The deployment network/interface and public exposure are not established by this source line. |
| Node-to-FastAPI auth | Server-side client reads `ML_SERVICE_URL` and `ML_SERVICE_API_KEY`, calls `/v1/predict/skin-lesion`, sends `X-API-Key`, and aborts at configured/default 4,000 ms. | Configured production values were not read; no network request was made. |
| Authentication boundary | Node’s research router applies JWT middleware before its skin route; FastAPI `/v1` route applies API-key dependency. | No live authentication probe; mock tests cover the route and dependency behavior. |
| CORS | FastAPI has no CORS middleware. Node CORS allows configured `CLIENT_URL` plus localhost/127.0.0.1 pairing, credentials enabled. | Deployed `CLIENT_URL` and actual browser/network policy are unknown. CORS does not replace auth. |
| Request limits | Node Multer: one file, no fields, JPEG/PNG MIME, 10 MiB. FastAPI enforces multipart body, decoded dimension, pixel, aspect, signature, and decoder limits. | No proxy/ingress limit or concurrent-upload memory benchmark was inspected. Upload buffers exist before the inference semaphore. |
| Secrets | Launcher reads the internal key from `backend/.env` into the service process environment and does not log the value. Example env files contain blank placeholders. | Real env files/values were not read; secret permissions and deployment secret-manager configuration are unknown. |
| Errors | Node maps unexpected upstream/network/timeout errors to generic unavailable output with request ID. FastAPI returns generic unavailable/error responses for the skin route. | Production logs and reverse-proxy-generated errors were not inspected. |

Node’s per-user limiter is process-local (six requests per minute); FastAPI’s semaphore limits active inference to one per process but does not cap buffers parsed before the semaphore. The 4-second timeout has no verified latency/RSS basis. These are operational risks, not measured failures in this test run.

## Passed, failed, and blocked checks

### Passed

- FastAPI mocked security suite: **40 passed**.
- Node authenticated proxy suite: **10 passed**.
- Source review of configured FastAPI loopback bind, API-key forwarding, JWT boundary, request caps, timeout, CORS, and error mapping.
- Class-order mapping review and test for valid reordered JSON properties being normalized without changing class-score association.

### Failed

- No executed test failed.

### Blocked or not established

- Real-checkpoint test was explicitly deselected; no checkpoint loading or inference was performed.
- External reachability, production bind addresses, firewall/ingress, configured CORS origin, production secret storage, and live logs remain unverified because no production service or deployment was contacted.
- A duplicate JSON property in raw upstream bytes cannot be detected after the current `response.json()` parse step. Normal FastAPI dictionary serialization emits unique keys; the upstream is internal and API-key protected. This remains a documented hardening boundary if upstream trust assumptions change.

## Final decision

**NO-GO for API security readiness.** Mock-only service and proxy tests pass, and the inspected code enforces the principal request, auth, response, and information-disclosure checks. Readiness cannot be closed while actual network isolation and deployment configuration are unknown, and because the upstream raw-JSON duplicate-key case is outside the object-level validator’s visibility. No clinical validation, patient-level independence, model performance, or medical safety claim is made.

Existing research NO-GO decisions remain in force. This phase did not access the previously evaluated test subset, change deployment, or alter production behavior.

## Files changed in this phase

- `docs/SKIN_CANCER_FASTAPI_SECURITY_CLOSURE_REPORT.md` — created to record the discovered existing test environment, exact test results, source-level security evidence, unresolved deployment checks, and final decision.

No production code, tests, frontend files, Upload Report files, dataset/checkpoint files, or environment/dependency files were changed in this phase.

No real inference, training, downloads, installations, production database access, or deployment changes occurred.
