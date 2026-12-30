# Skin Cancer FastAPI Final Security Report

**Scope:** local Python environment discovery, mock-only FastAPI test availability, source-level deployment audit, and review of the Node class-score contract change.
**Decision:** **NO-GO for API security readiness.** FastAPI tests could not start because the current Python environment lacks the required runtime and test dependencies. No dependency was installed. Existing research NO-GO decisions remain unchanged.

## Python environment findings

- `python --version`: **Python 3.12.10**.
- `py` and `python3` launchers exist, but no project virtual environment (`pyvenv.cfg`) was found in the checkout.
- The active system interpreter has none of the checked packages: `pytest`, `fastapi`, `starlette`, `httpx`, `python-multipart`, `Pillow`, `pydantic`, `torch`, or `torchvision`.
- No `pytest` executable was found on PATH.
- `ml-service/requirements.txt` declares `pytest>=8.0`, `fastapi==0.143.3`, `httpx>=0.27`, `python-multipart==0.0.37`, `Pillow==13.0.0`, `pydantic>=2.7`, `torch==2.14.1+cpu`, and `torchvision==0.29.1+cpu` (as well as the service’s other runtime dependencies).
- The repository contains npm lockfiles, but no Python lockfile or environment lockfile. No installed project Python environment was available to inspect.

## FastAPI test execution

**Status: blocked before test collection.** The missing `pytest` module is sufficient to prevent test execution; the application and test runtime dependencies are also missing from this interpreter. The earlier attempt produced `No module named pytest`. In this phase I stopped at environment discovery as requested and did not invoke pytest again.

Therefore none of the FastAPI mock checks can be marked as passed or failed in this phase. Source tests exist for request schema, upload size, dimensions/pixels/aspect ratio, corrupt and unsupported images, API key behavior, all seven mocked output positions, malformed model shape, NaN/infinite output, generic exception responses, and inference-slot behavior. Their assertions remain unexecuted here.

No real checkpoint test was run. The optional test named `test_frozen_checkpoint_loads_strictly_and_runs_synthetic_cpu_inference` remains excluded from any future run for this task.

## Deployment security audit

| Area | Static finding | Status |
|---|---|---|
| FastAPI bind | `ml-service/scripts/start-service.ps1` starts Uvicorn with `--host 127.0.0.1` and default port `8001`. | Source verified; live listener not checked. |
| Node bind | `backend/server.js` listens on `process.env.PORT || 5000` without an explicit host. Actual interface binding depends on Node/platform and deployment network controls. | Source verified; exposure not checked. |
| Node to FastAPI | `ML_SERVICE_URL` is server-side configuration. The client posts to `/v1/predict/skin-lesion` and sends `X-API-Key` from `ML_SERVICE_API_KEY`. An unset URL/key disables the client path with an unavailable response. | Source verified. |
| Public exposure | The documented local launcher binds FastAPI to loopback. No cloud ingress, firewall, container, reverse proxy, or deployed process configuration was inspected. | Not established. |
| CORS | FastAPI has no CORS middleware. Node CORS permits the configured `CLIENT_URL` and a localhost/127.0.0.1 equivalent origin, with credentials enabled. CORS is not authentication. | Source verified; deployed values not checked. |
| Authentication | Every `/v1` endpoint, including skin prediction, depends on a shared API key. The Node research router applies JWT auth before the route. The internal key is forwarded only server-side. | Source verified; no live auth probe. |
| Request limits | Node Multer uses memory storage, one file, no fields, JPEG/PNG MIME filter, and 10 MiB file cap. FastAPI bounds total multipart bytes to 10 MiB plus 64 KiB, allows one file/field, validates image signature/decoder, and caps dimensions at 4096 each, pixels at 16,777,216, and aspect ratio at 4:1. | Source verified. |
| Timeout | Node defaults `ML_SERVICE_TIMEOUT_MS` to 4,000 ms and aborts the fetch on timeout. | Source verified; suitability unbenchmarked. |
| Environment and secrets | Startup script reads `ML_SERVICE_API_KEY` from `backend/.env`, assigns it to the child environment, and does not print it. Example env files contain blank placeholders and warnings. No real `.env` values were read. | Source verified. |
| Production errors | Node maps upstream failures to generic unavailable responses and request IDs; FastAPI returns generic model-unavailable and inference-failure messages. Skin route logging avoids exception text and request data. | Source verified; logs not observed. |
| Data handling | Node holds uploaded bytes in Multer memory; FastAPI parses and processes in memory. No persistence is present in the inspected skin route. | Source verified. |

Operational risks remain: concurrent requests can consume upload memory before the FastAPI inference semaphore; the semaphore only limits active inference within one process. Node’s six-per-minute per-user limiter is process-local. The 4-second timeout has no latency/RSS benchmark. `/health` is unauthenticated and invokes the general model loader, so it should remain off untrusted networks. Deployment firewall and private-network posture remain unverified.

## Previous class-order change review

The original change rejected `classScores` objects when their JSON property order differed from `AKIEC`, `BCC`, `BKL`, `DF`, `MEL`, `NV`, `VASC`. That check was incorrect: JSON object property order is not a reliable semantic contract and valid responses could be rejected solely due to serialization order.

Authoritative order in the inspected implementation is defined by FastAPI’s explicit `CLASS_NAMES` tuple in `ml-service/hn_ml/skin_lesion.py`. Node’s `SKIN_CLASSES` object mirrors that order. The checkpoint state dictionary itself does not carry semantic class labels, so the explicit model code metadata is the authoritative available mapping.

The order-only rejection has been removed. The validator still requires exactly seven keys, requires each authoritative class value to be finite and in `[0,1]`, checks the score sum and predicted-class score, and returns a newly constructed score object in `SKIN_CLASSES` order. It does not silently change class/value associations; it only normalizes object presentation order after validation. Extra keys, missing keys, invalid values, and mismatched metadata fail as unavailable. Existing valid JSON responses remain compatible regardless of their property order.

The Node test now checks both safe rejection of an extra class and acceptance/normalization of valid scores with reversed JSON property order.

## Checks

### Passed

- Node proxy tests: `node --test tests/skinLesionResearchPrediction.test.js` from `backend/` — **10 passed, 0 failed**. Includes class-order normalization, malformed response rejection, invalid MIME/signature upstream error mapping, upstream 500 masking, timeout/unavailability, and JWT route cases.
- `git diff --check` — passed; Git may emit informational LF-to-CRLF notices for existing worktree files.

### Blocked

- FastAPI test suite — blocked because `pytest` and the required Python test/runtime modules are not installed in the available interpreter. No installation was attempted.
- Actual public/private network exposure and deployed CORS/key values — not inspectable from repository source alone; no production contact or service start occurred.

### Failed

- No executed test failed. FastAPI test assertions were not executed and must not be described as passing.

## Remaining risks and decision

**API security readiness: NO-GO.** The Node mock suite passes and the class-score order handling is now compatible with valid JSON serialization. FastAPI validation, mocked output, and error behavior still lack executed test evidence in an environment with preinstalled dependencies. Actual deployment isolation, process limits, and timeout suitability are also unverified.

This is an API security decision only. It does not claim model validation or clinical validation, and it preserves all existing research NO-GO decisions.

## Changes made in this phase

- `backend/services/skinLesionPredictionClient.js` — removed the JSON property-order rejection; retains class membership/value validation and emits authoritative order.
- `backend/tests/skinLesionResearchPrediction.test.js` — tests rejection of extra class keys and acceptance/normalization of reordered valid JSON properties.
- `docs/SKIN_CANCER_FASTAPI_FINAL_SECURITY_REPORT.md` — this report.

No real inference, training, fine-tuning, downloads, package installations, frontend changes, production database access, or deployment changes occurred.
