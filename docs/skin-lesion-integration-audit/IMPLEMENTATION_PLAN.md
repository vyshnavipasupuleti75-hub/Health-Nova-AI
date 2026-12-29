# Implementation plan for a separately approved skin-lesion integration

No implementation is included in this audit. The following stages preserve the report workflow and research-model isolation.

## Stage 0 — decisions before coding

- Confirm the research-only product label and disclaimer text.
- Decide image retention policy (recommended: no persistence; transient bounded memory only), maximum upload bytes, decoded pixel/dimension cap, animation policy, alpha/palette policy, orientation handling, and timeout/rate budgets.
- Decide where the checkpoint is mounted in each runtime. Do not copy it into `ml-service/models` or change any active pointer without a separate artifact-management decision.
- Confirm HAM10000 noncommercial licensing is compatible with intended deployment and user access. Define whether any deployment is noncommercial and ensure attribution obligations are met.
- Record Python/PyTorch/torchvision compatibility, CPU/RAM budget and deployment packaging strategy. The current `ml-service/requirements.txt` has no PyTorch/torchvision pin, and the checkpoint path is outside this repository.

## Stage 1 — isolated FastAPI adapter

- Add a skin-specific image adapter/module separate from tabular `research_models.py` and ILPD `predict.py`.
- Pin model version `ham10000-mobilenetv2-e1-epoch8` and the verified checkpoint SHA-256.
- Add `POST /v1/predict/skin-lesion`, with existing `X-API-Key` dependency and private-network deployment only.
- Validate multipart field and raw image bytes. Enforce compressed-byte and decoded pixel/dimension limits, signature and decoder checks, frame restrictions, and known preprocessing. Reject unsupported inputs.
- Load once through safe restricted deserialization, verify checkpoint hash then construct/load strict seven-class MobileNetV2, set eval mode and infer under inference mode. Any mismatch fails closed.
- Return the fixed class order, predicted class/label, raw score semantics, server-defined model version/hash, `clinicalValidation: false`, and required disclaimer.
- Keep request bodies, image metadata, identity, classes, and scores out of logs/traces. Return generic failure categories and correlation IDs.

## Stage 2 — isolated Express gateway

- Add a dedicated endpoint/controller/service beneath the authenticated research router; do not reuse `/reports/upload` multer storage or `uploadReport` controller.
- Use bounded in-memory multipart handling (or approved private transient storage only if necessary) and strict single-file limits. Validate at the gateway enough to reject grossly invalid requests, while treating FastAPI as authoritative decoder validator.
- Forward bytes to private FastAPI using the service key; map 413/415/422/429/503 and sanitize unexpected errors. Never send service key to browser.
- Add endpoint-specific rate limit, timeout, cancellation handling, and correlation ID. No report persistence, OCR, analysis, AI, notifications, or report history.

## Stage 3 — isolated frontend

- Add the dedicated protected route/card under Research Predictions with the separate flow in `FRONTEND_FLOW.md`.
- Create a skin-specific service call using FormData and result component. Keep image bytes/results out of localStorage, query parameters, report analysis, chat and analytics.
- Make input limits, accepted formats, progress and all error states accessible. Show prominent research-only disclaimer and no cancer confirmation/rule-out wording.

## Stage 4 — verification before any deployment

- Unit tests: exact checkpoint hash, safe load, strict architecture, seven class mapping, finite output shape, eval mode, class score semantics, unsupported/corrupt/oversized/animated/decompression-bomb images, MIME/signature mismatch, cleanup on every path, no file writes, no logging of payload/name/user, auth and service key failures, rate limits/timeouts, and generic upstream errors.
- Integration tests with synthetic/sanitized dermoscopic fixtures only; ensure report upload/OCR behavior is unchanged and PDFs remain accepted there but rejected by the skin route.
- Verify response includes model version/hash and disclaimer, `clinicalValidation:false`, and never emits confirm/rule-out cancer claims.
- Verify production-like environment can load the mounted checkpoint by exact digest and meet memory/latency limits. Do not evaluate the test split as part of implementation verification.
- Perform security/privacy review of reverse proxy body logging, tracing/APM, temporary storage, access controls, retention and deletion. Audit license/attribution for deployment context.
- Do not connect to production, change active model pointers, or expose to users until separately approved.

## Main risks and mitigations

| Risk | Mitigation |
|---|---|
| Report OCR consumes or persists a skin image accidentally | Dedicated route, multipart field, controller and service; no report model call/write. |
| Spoofed MIME or image decompression resource exhaustion | Signature plus decoder validation, byte and decoded-pixel limits, bounded concurrency and request timeout. |
| Unsafe checkpoint deserialization or wrong model artifact | Restricted weights-only load, exact SHA-256, strict state load, pinned version, fail closed. |
| Research output interpreted as diagnosis | Fixed disclaimer, raw-score semantics, neutral class language, no risk/urgency/treatment UI, qualified clinician guidance. |
| Medical data appears in logs/traces/browser storage | Stateless handling, no payload/name/user/result logs, avoid APM body capture, no localStorage/query/history. |
| Python dependency/path incompatibility | Explicit runtime pins and mounted immutable artifact; verify in target environment before inference. |
| Licensing mismatch for wider use | Review CC BY-NC constraints and attribution before any deployment; research/demo scope only unless rights permit. |
| Validation/model limitations mistaken for clinical performance | Mark clinical validation false, cite validation-only metrics, retain patient-level split caveat, no test claims. |
