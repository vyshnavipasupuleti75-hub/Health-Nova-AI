# Universal Medical Analyzer — architecture audit and proposal

## Current architecture

### Frontend and authentication

- `frontend/src/App.jsx` places application pages under `AuthGuard` and `DashboardLayout`. Upload, report analysis, report history, structured research forms, and the skin research form are distinct routes.
- `frontend/src/pages/Upload/Upload.jsx` accepts PDF/JPEG/PNG (10 MiB client-side), creates multipart field `report`, calls `frontend/src/services/reports.js`, then stores report analysis/current report in browser local storage and navigates to `/analysis`.
- `frontend/src/services/api.js` attaches the JWT as a Bearer token from local storage. Authentication is also required at Express.
- `frontend/src/pages/ResearchPredictions/SkinLesionResearch.jsx` and `frontend/src/services/skinLesionResearch.js` form a separate image workflow. It does not call the report upload API or persist the skin result in local storage.

### Express report path

`backend/server.js` loads `backend/.env`, requires `MONGO_URI` and `JWT_SECRET`, mounts report routes at `/api/reports`, research routes at `/api/research-predictions`, and starts the listener before invoking `connectDB()`.

`backend/routes/reportRoutes.js` applies `auth` to the router, accepts one report file using Multer disk storage in `backend/uploads`, and applies a 10 MiB file limit. Multer uses claimed MIME to gate PDF/JPEG/PNG, while `backend/services/reportExtraction.js` later checks PDF/JPEG/PNG signatures. `backend/controllers/reportController.js` reads the disk file and calls `analyzeReport()`.

### Extraction and report analysis

`backend/services/reportExtraction.js`:

1. Detects PDF/JPEG/PNG from bytes.
2. Uses `pdf-parse` for digital PDF text.
3. If PDF text is effectively empty, renders at most 20 pages and sends page images to local Tesseract OCR.
4. Uses Tesseract for uploaded JPEG/PNG report images.
5. Produces method, text, OCR confidence and warnings. First-use English language data may be downloaded into `backend/.cache/tesseract`.

`backend/services/documentRouter.js` classifies extracted text into pathology/radiology/screening/symptom-history/laboratory/unknown. Only laboratory-like documents enter the existing interpretation pipeline; radiology wording is not image interpretation.

`backend/services/labParser.js`, `labCatalog.js`, and `clinicalRules.js` parse known measurements, units, report ranges, printed flags and conflicts, normalize recognized units, and build rule-based findings. Unknown/ambiguous readings are reported or flagged for review. `backend/services/reportAnalysis.js` assembles the final analysis and may request an optional liver research estimate. It does not route arbitrary medical images to a general-purpose model.

When enabled and local extraction of a supported scanned report/photo yields no parsed measurements, `transcribeReportWithGemini()` in `backend/services/reportAI.js` sends the raw file bytes as inline data to Gemini for transcription, then feeds the returned text into the existing parser. This is an external data flow to document and review before a broader analyzer is offered. The code comments describe transcription rather than interpretation; that does not eliminate privacy/consent requirements.

### Persistence and history

`backend/models/Report.js` stores user, original and stored filename, MIME, size, report type, status, extraction, analysis version, and analysis. `extractedText` is `select:false` by default but is persisted. `reportController.js` scopes report/history/file queries to `req.user._id`; deletion removes the stored file. Upload files are therefore persistent until deleted, not transient. Reports can include extracted text and analysis in responses. `ReportHistory` and report detail pages consume this report API.

### FastAPI and models

`ml-service/hn_ml/service.py` exposes an internal API with `X-API-Key` auth for `/v1` endpoints. It serves:

- the active ILPD model via `/v1/predict`;
- pinned heart and breast-cancer tabular models via `/v1/predict/heart` and `/v1/predict/breast-cancer`;
- a separate skin-image model via `/v1/predict/skin-lesion`.

`ml-service/hn_ml/registry.py` resolves the active ILPD `current.json` pointer. `service.py` pins heart and breast research directories in `RESEARCH_ARTIFACTS`; `research_models.load_artifact()` validates artifact and companion hashes. `skin_lesion.py` is separate from both tabular prediction paths and does not use an active pointer.

## Current system flow

```mermaid
flowchart LR
  U[Authenticated React user] -->|report multipart: report| R[Express report route + JWT]
  R --> D[Disk upload: backend/uploads]
  D --> X[Signature check + PDF text / OCR]
  X --> C[Document router + lab parser + rule evaluation]
  C -->|all exact liver inputs available| L[FastAPI ILPD research model]
  C -->|optional scanned report transcription| G[Gemini]
  C --> P[MongoDB Report: extraction + analysis + file reference]
  P --> H[Report analysis/history UI]

  U -->|structured fields| E[Express research route + JWT]
  E -->|X-API-Key| F[FastAPI heart/WDBC research models]
  U -->|dermoscopic JPEG/PNG| S[Express skin route: memory upload]
  S -->|X-API-Key| K[FastAPI skin model + pinned external checkpoint]
```

## Proposed Universal Analyzer architecture

The universal experience should be an orchestration layer over **separate validated pipelines**, not one model that accepts every medical input.

1. **Authenticated intake:** One UI may offer supported types, but the server owns validation. Preserve the JWT-protected gateway and private service key boundary. Set per-modality size, decoded-size, page, series, concurrency, and timeout budgets.
2. **Content validation:** Inspect signatures and decode with format-specific parsers. Treat extension and browser MIME as hints only. Reject malformed/encrypted/unsupported files with safe errors. Do not classify a PDF as an image or DICOM series by filename alone.
3. **Intent and modality routing:** Combine explicit user-selected intent with server-side content checks. Identify digital PDF, scanned PDF, lab-report image, dermoscopic image, X-ray, CT series, MRI series, or unsupported input. A valid JPEG signature does not establish whether an image is dermoscopic or radiographic; do not silently send ambiguous images to the skin model.
4. **Document extraction branch:** Digital PDF text extraction; scanned PDF page rendering/OCR with page-level provenance and confidence; existing laboratory parsing and rule evaluation. OCR output is evidence to review, not ground truth.
5. **DICOM branch:** A separately reviewed DICOM ingestion endpoint should validate transfer syntax, modality, study/series/instance consistency, geometry, pixel dimensions, file count, and volume size. Strip or protect DICOM patient identifiers according to explicit retention/consent policy. Do not flatten a series into a generic single-image endpoint.
6. **Modality-specific inference:** Separate adapters and artifacts for skin, X-ray, CT, and MRI. Every artifact needs a pinned version/hash, preprocessing contract, licensing record, evaluation report, uncertainty semantics, and fail-closed loader. Do not invoke a model when its exact inputs are missing or invalid.
7. **Unified result contract:** Normalize presentation, not inference. Suggested versioned fields:

   ```json
   {
     "schemaVersion": "1",
     "requestId": "opaque-correlation-id",
     "modality": "laboratory-report",
     "status": "complete|partial|unsupported|failed",
     "extraction": [{"method": "pdf-text|ocr|dicom-metadata", "page": null, "confidence": null}],
     "measurements": [{"name": "...", "value": null, "unit": "...", "referenceRange": null, "printedFlag": null, "source": null, "reviewRequired": true}],
     "findings": [],
     "researchSignals": [],
     "limitations": [],
     "clinicalValidation": false
   }
   ```

   Keep patient identifiers and image bytes out of this response unless a separately approved use case requires them. Every research signal should carry model version/hash, raw score semantics, and its own disclaimer.
8. **Persistence:** Extend `Report` only after retention and data-model review. Preserve owner filtering, extraction provenance, source references, schema version, and explicit lifecycle. Skin’s current design is stateless; do not make its image or score a report record by default.
9. **Frontend:** Keep modality-specific result sections, warnings, unsupported-input handling, and manual-review states distinct. Do not mix radiology/skin signals with lab history or present a research score as a clinical probability.

## API boundaries and current blockers

- Existing report API: `POST /api/reports/upload`, multipart `report`, Bearer JWT. It writes a file and report record.
- Existing skin API: `POST /api/research-predictions/skin-lesion`, multipart `image`, Bearer JWT → private `POST /v1/predict/skin-lesion`, `X-API-Key`. It uses in-memory Express upload and no Report persistence.
- Existing tabular research APIs: `/api/research-predictions/heart` and `/breast-cancer`, structured JSON; never images.
- MongoDB Atlas DNS resolution remains a backend runtime blocker: PowerShell resolves SRV/TXT while Node.js v24.24.0 x64 requests time out. Root cause is unestablished. API/auth/history live verification is consequently incomplete.
- The skin checkpoint is outside the repository at a Windows D: path, and `ml-service/requirements.txt` does not pin PyTorch/torchvision. Packaging and deployment must explicitly mount and verify this artifact/runtime.
- No X-ray, CT/DICOM, or MRI model, pipeline, artifact, or route was found.
