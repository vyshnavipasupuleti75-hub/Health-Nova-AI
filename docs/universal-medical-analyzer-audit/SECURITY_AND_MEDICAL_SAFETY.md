# Universal Medical Analyzer — security and medical-safety audit

## Current controls and evidence

### Authentication and authorization

- `backend/middleware/auth.js` requires a Bearer JWT, verifies it with `JWT_SECRET`, loads the user, and returns 401 for missing/invalid sessions.
- `backend/routes/reportRoutes.js` applies JWT auth to report routes. `reportController.js` scopes report lookup, list, save, delete, and file download to `req.user._id`.
- `backend/routes/researchPredictionRoutes.js` applies JWT auth to heart, breast-cancer, and skin routes. The FastAPI `/v1` routes use `X-API-Key` through `require_key()` in `ml-service/hn_ml/service.py`; FastAPI is intended to remain private.
- React’s `frontend/src/services/api.js` puts its JWT in local storage and adds it to API requests. This is existing behavior; an expanded analyzer should continue using the authenticated client and avoid putting uploads/results in URLs or analytics.

### Upload validation and storage

- Medical reports: Express Multer disk storage under `backend/uploads`, 10 MiB limit, PDF/JPEG/PNG MIME allowlist; `detectFileType()` later checks magic bytes. The file is retained with a Report record until user deletion. There is no report retention TTL in the inspected path. Generic Multer `LIMIT_FILE_SIZE` handling in `backend/middleware/errorHandler.js` returns 400, not a distinct 413.
- Skin research: Express memory storage, one JPEG/PNG part, 10 MiB limit, per-account in-process limiter; FastAPI validates actual image bytes, format/decode, EXIF orientation, dimensions, pixel count, aspect ratio, decompression-bomb errors, mode, and preprocessing. The route does not create a Report or retain image bytes by design. Its browser result is not stored in local storage.
- Existing report image OCR has a compressed-file limit but no comparable explicit decoded image pixel cap in the inspected report extraction path. PDF parsing/rendering and OCR should receive measured resource/time limits and malformed-file tests.
- The file field MIME/extension does not prove modality. The skin API technically accepts structurally valid JPEG/PNG; it cannot reliably prove that the pixels are dermoscopic. This must remain an intended-input statement, not a model capability claim.

### Persistence and data exposure

- `backend/models/Report.js` persists report filenames, type/size, extracted text, extraction metadata and analysis. `extractedText` is excluded from default queries but is persisted and explicitly selected for report detail. `reportController.js` returns report data and history to the owning user.
- Uploaded report files are stored on disk. Delete removes the stored file after deleting the owned record; failed analysis also attempts cleanup. The code path does not establish a general retention policy or at-rest encryption policy.
- `frontend/src/pages/Upload/Upload.jsx` stores report analysis and the returned report object in local storage. This differs from the skin research workflow, which is stateless at the UI layer.
- `reportController.uploadReport()` logs user ID, a server-generated upload filename, extraction method, character/value/finding counts, and whether Gemini was used. It does not log the image or extracted report text in that line. `reportExtraction.js` logs OCR error text and `reportAI.js` logs safe status/metadata; these logs still warrant an operational privacy review.
- When the Gemini transcription fallback is enabled, `transcribeReportWithGemini()` sends original scanned PDF/photo bytes to the external service. `generateReportExplanation()` sends structured patient/value/finding context. Confirm consent, vendor terms, data-minimization, region, and retention before enabling this flow in a universal medical intake.
- DICOM is not supported now. Any future support must treat headers and private tags as potentially identifying; define de-identification, access, persistence, and deletion before intake.

### ML output safety

- Existing heart, WDBC, liver, and skin outputs are research/experimental, not clinically validated. Structured research models accept exact tabular schemas; they are not general medical image models.
- The liver card says probabilities are not calibrated. Its test accuracy (65.8%) is below the recorded majority-class baseline (71.1%); avoid accuracy-only promotion. `ml-service/reports/FINAL_REPORT.md` has a contradictory 92.2% statement and should be reconciled with the deployed card.
- Heart and WDBC are small historical tabular cohorts with no clinical validation. WDBC’s measured features are not image pixels. The skin model has validation-only macro-F1 evidence (0.5494 in the prior research record) and cannot confirm or rule out cancer. HAM10000 license is listed as CC BY-NC 4.0 in `ml-service/reports/CANCER_DATASET_CANDIDATES.md`.
- Existing report rules include warnings for ambiguous/unrecognized data and pediatric limitations. A universal UI must preserve missingness, unit assumptions, OCR confidence, and source provenance; never silently fill values or turn a low-confidence extraction into a certain diagnosis.
- Avoid “normal/clear/cancer-free” claims from an unvalidated model. Keep abstention/unsupported states distinct from negative predictions. Emergency guidance and urgency wording need separate clinician-approved policy and testing.

## Environmental and verification blocker

Known evidence from the read-only Node/Atlas investigation:

- Node v24.24.0 x64 is `C:\Program Files\nodejs\node.exe`. Node reported DNS servers `2401:4900:92dc:2d91::10` and `10.241.22.226`.
- PowerShell resolved Atlas SRV/TXT records from both servers; Node `dns.promises`/`dns.Resolver` timed out against the same resolvers. Windows DNS Client Operational logging and firewall connection logging are disabled; available Firewall/Defender logs had no matching events. Interface/route and WFP audit inspection was permission-limited. Cause is **not established**; do not claim a firewall, credentials, Atlas, or endpoint-security fault.
- `backend/config/db.js` has a hard-coded public DNS fallback that activates if Node reports loopback DNS. Current known resolver values do not include loopback, and this audit did not start the backend or activate the fallback. Do not change DNS or claim it is responsible without evidence.
- `backend/server.js` starts Express and then calls `connectDB()`, while auth middleware queries MongoDB. DB-dependent auth, upload persistence/history, and authenticated browser E2E checks require a working authorized Atlas connection. Do not use a real account or patient data for test flows.

### Work that can continue without MongoDB

- Read-only code/model-card audits.
- Pure unit tests for parsers, normalization, feature validation, route response mapping, and UI/service behavior when they do not call Mongoose.
- Synthetic frontend tests using mocked HTTP adapters.
- FastAPI request/preprocessing tests with `TestClient`, temporary synthetic images, and controlled/mocked model loading.
- Synthetic report parsing/OCR fixtures if the test writes only to an isolated temp directory and does not call Atlas or external services.

### Work that requires a working disposable/authorized database

- Express tests that create/query users or reports, JWT login with DB-backed users, report upload/history/delete ownership integration, and real browser login/upload/history workflows.
- Any test whose setup or fixture touches the configured Atlas database. Before running it, inspect the test target and use a disposable database, not the configured real database.

## Safety requirements before implementation/deployment

1. Establish exact accepted file types, byte/page/pixel/series limits, decoder policies, timeouts, and concurrency per modality.
2. Keep report OCR, structured-tabular prediction, skin images, radiographs, CT, and MRI on distinct validated routes/adapters.
3. Pin model version/hash and validate artifact, schema and preprocessing at startup; fail closed on mismatch or missing artifact.
4. Define consent and retention for report uploads, Gemini egress, DICOM metadata, model outputs, logs, local storage, and deletion.
5. Apply owner checks and access controls to every persisted asset/result. Keep model service keys server-side only.
6. Log only request correlation and fixed failure classes where possible; do not log patient IDs, filenames, image metadata, extracted text, scores, or payloads unless a reviewed operational need exists.
7. Test corrupt/malicious inputs, resource exhaustion, unauthorized access, cross-account access, service timeout, invalid model output, no-result states, cleanup, and unsupported modality routes using synthetic/de-identified inputs.
8. Require documented dataset/artifact licenses, external validation, clinician review, and modality-specific intended-use limits before any clinical-facing claim.
