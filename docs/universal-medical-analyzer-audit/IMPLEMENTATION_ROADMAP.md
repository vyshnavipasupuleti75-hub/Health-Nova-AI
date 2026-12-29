# Universal Medical Analyzer — implementation roadmap

This roadmap is based on the inspected code. It proposes work only; no phase is implemented by this audit. Existing digital/scanned-PDF and laboratory support is real code, while the skin pipeline is wired but still needs live deployment verification. The order preserves that distinction and prioritizes stabilizing existing workflows before adding new image modalities.

## Phase 1 — harden and verify PDF/OCR/laboratory analysis

- **Scope:** Treat this as completion/hardening of existing support, not a greenfield build. Confirm digital PDF, scanned PDF, PDF page limits, JPEG/PNG report OCR, lab units/ranges/flags, unsupported document routing, and data persistence in a disposable environment.
- **Files to reuse/review:** `backend/routes/reportRoutes.js`, `backend/controllers/reportController.js`, `backend/services/reportExtraction.js`, `backend/services/documentRouter.js`, `backend/services/labParser.js`, `backend/services/labCatalog.js`, `backend/services/clinicalRules.js`, `backend/services/reportAnalysis.js`, `backend/models/Report.js`; `frontend/src/pages/Upload/Upload.jsx`, `frontend/src/components/ReportAnalysisView.jsx`, `frontend/src/pages/ReportHistory/ReportHistory.jsx`, `frontend/src/services/reports.js`.
- **Dependencies:** Existing `pdf-parse`, `tesseract.js`, and `jimp`. Avoid adding packages until PDF/image resource controls and parser behavior have been measured.
- **Data:** Synthetic/de-identified digital lab PDFs, scanned PDFs, image reports, edge cases (encrypted, malformed, oversized, multi-page, rotated, low-contrast), and unsupported documents. No real patient uploads for engineering tests.
- **Tests/acceptance:** Signature/MIME mismatch, encrypted/corrupt PDF, text-layer extraction, first-20-page OCR behavior, OCR unavailable/low confidence, unit conversion, ranges/flags/conflicts, unknown analytes, pediatric caveats, failed-upload cleanup, owner-scoped history, and no silent fabricated values. Verify external Gemini transcription behavior and disclosure before enabling it for uploaded files.
- **Blockers:** Atlas DNS/Node issue prevents reliable live authenticated persistence testing; Tesseract language data may require first-use download; some files are written to disk and retained.
- **Complexity:** **Medium**.

## Phase 2 — structured research models at validated boundaries

- **Scope:** Keep ILPD liver, heart, and WDBC inputs separate. Existing liver inference may run only when all nine exact inputs are available and validated. Do not derive heart or WDBC inputs from arbitrary report/image text. Existing heart/WDBC research forms can remain separately labelled.
- **Files to reuse/review:** `backend/services/mlClient.js`, `backend/services/researchPredictionClient.js`, `backend/routes/researchPredictionRoutes.js`; `ml-service/hn_ml/predict.py`, `registry.py`, `research_models.py`, `service.py`; the versioned model cards and evaluation reports; `frontend/src/services/researchPredictions.js` and the heart/WDBC pages.
- **Dependencies:** Existing scikit-learn, XGBoost, joblib, FastAPI, and frontend stack. No new dependency is necessary for current tabular paths.
- **Data/model requirements:** Pin model version/hash and exact schema. Keep source labels, split metadata, dataset license and limitations with each model. Reconcile the contradictory ILPD metric claims in `ml-service/reports/FINAL_REPORT.md` against the deployed model card before presenting metrics.
- **Tests/acceptance:** Missing/extra/out-of-range feature rejection; only complete liver inputs trigger prediction; unavailable service does not break report interpretation; version/hash checks; research-only copy; no image-to-tabular coercion; no probability or diagnosis claims.
- **Blockers:** Backend/Atlas DNS runtime verification; small/historical datasets and no clinical validation. Heart features are not equivalent to ECG image interpretation; WDBC values are tabular measurements, not a breast image.
- **Complexity:** **Medium**.

## Phase 3 — skin-lesion research runtime and deployment verification

- **Scope:** The React, Express, and FastAPI source path already exists. Finish environment/package/artifact deployment and real synthetic-image verification; do not expand the skin model’s intended input to X-ray, CT, MRI, or ordinary photographs.
- **Files to reuse/review:** `ml-service/hn_ml/skin_lesion.py`, `ml-service/hn_ml/service.py`, `backend/routes/researchPredictionRoutes.js`, `backend/services/skinLesionPredictionClient.js`, `frontend/src/pages/ResearchPredictions/SkinLesionResearch.jsx`, `frontend/src/services/skinLesionResearch.js` and their tests.
- **Dependencies:** Compatible pinned CPU PyTorch and torchvision must be explicitly represented in the serving environment; `Pillow` and `python-multipart` are needed. Existing `ml-service/requirements.txt` does not declare PyTorch/torchvision.
- **Data/model requirements:** Mount immutable HAM10000 epoch-8 checkpoint at the configured path; verify SHA `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229`; retain version, preprocessing, validation report, license/attribution, and noncommercial-use review.
- **Tests/acceptance:** Startup/load strict hash and seven-class architecture; synthetic 224×224 CPU inference; authenticated browser→Express→FastAPI request; malformed/oversize/incorrect MIME, timeout, unavailable service, invalid response, no image persistence/logging; verify result disclaimer and raw-score semantics.
- **Blockers:** External D: checkpoint path is not a portable deployment contract; no live end-to-end result is established by this audit; prior skin research is validation-only, macro-F1 0.5494, and not clinically validated. HAM10000 CC BY-NC 4.0 conditions must be reviewed for the intended deployment.
- **Complexity:** **Medium** for controlled local research deployment; **High** for production packaging/privacy review.

## Phase 4 — separate X-ray image pipeline

- **Scope:** Add a dedicated radiograph pipeline only after selecting one bounded use case (for example, a named view and task). No existing code/model supports X-ray interpretation.
- **Files to create/modify:** New modality adapter and API schema in `ml-service/hn_ml/`; new authenticated Express route/client; a separate React workflow; deployment/model documentation. Do not reuse the skin adapter or report OCR path.
- **Dependencies:** Evaluate a safe DICOM/image decoder and PyTorch/torchvision compatibility; no new dependency is currently present for radiograph inference.
- **Data/model requirements:** Licensed, representative, de-identified data; clearly defined target labels/views; split design avoiding patient leakage; external validation and clinical review; pinned immutable artifact and preprocessing card.
- **Tests/acceptance:** DICOM and raster validation, orientation/view handling, corrupt/unsupported input, subgroup and calibration evaluation, safe abstention, no unsupported diagnosis claims, synthetic/sanitized integration fixture.
- **Blockers:** No model, source dataset, model card, image pipeline, or clinical validation exists in this codebase.
- **Complexity:** **High**.

## Phase 5 — CT/DICOM series ingestion and CT research pipeline

- **Scope:** Begin with safe DICOM series ingestion/validation as an independent deliverable. Only after that should a specific CT model task be selected.
- **Files to create/modify:** Dedicated DICOM upload/series service, schemas and routes; separate model adapter if authorized; versioned report asset metadata; specific frontend series review. Existing `Report` file semantics are single-file and need design work before series persistence.
- **Dependencies:** Select and threat-model DICOM tooling (candidate categories include `pydicom` for metadata/pixel handling and a volume conversion/processing library); none is currently declared. Review native codecs, decompression and licensing before approval.
- **Data/model requirements:** Licensed de-identified studies, series-level labels, patient/study-grouped splits, consistent CT geometry and acquisition metadata, pinned model artifacts, independent evaluation.
- **Tests/acceptance:** Transfer syntaxes, compressed and malformed objects, missing slices, mixed series, orientation/spacing/geometry, size/series-count limits, metadata protection, interrupted upload cleanup, volume-to-model contract, and external validation.
- **Blockers:** No DICOM reader, series route, storage model, CT artifact, or data in the repository. Atlas-backed history is not reliable until DNS is resolved.
- **Complexity:** **High**.

## Phase 6 — separate MRI pipeline

- **Scope:** MRI is a distinct modality with sequence-specific handling. Do not route MRI studies to the CT or X-ray model.
- **Files to create/modify:** Separate MRI ingestion/validation, preprocessing, model adapter, API, React result view, and model card. Share only generic authentication and file lifecycle components with other modalities.
- **Dependencies:** Select MRI/DICOM tooling after the Phase 5 DICOM threat model; likely reuse approved DICOM primitives, but validate MRI-specific formats and preprocessing separately.
- **Data/model requirements:** Sequence-labelled, de-identified, patient-grouped and licensed data; task-specific model; multi-site external evaluation and clinician review.
- **Tests/acceptance:** Sequence/series validation, missing/extra series, orientation and voxel-spacing checks, corrupt and oversized input, model schema, safe unsupported state, clinical-language review, and integration tests.
- **Blockers:** No MRI artifacts, datasets, dependencies, routes, or inference code found.
- **Complexity:** **High**.

## Phase 7 — unified result UI, history, security, and cross-modal verification

- **Scope:** Unify result presentation and auditability only after individual modality contracts are stable. Preserve per-modality model and extraction semantics.
- **Files to modify/create:** Versioned result schema/normalizer; `backend/models/Report.js` and owner-scoped report services only after retention approval; frontend analyzer/result components and history; API contracts, data-retention documentation, and integration tests.
- **Dependencies:** Prefer current stack. Any queue, object store, DICOM codec, OCR, or observability package requires separate privacy/security review.
- **Data/model requirements:** Provenance per extracted value and model signal; immutable version/hash; license/attribution; user consent and retention selection; robust deployment-managed artifacts.
- **Tests/acceptance:** Cross-modal routing, unsupported inputs, no cross-pipeline confusion, account isolation, delete/retention behavior, safe error paths, logging/redaction, offline/timeout handling, accessibility, synthetic-only end-to-end tests, and unchanged report regressions.
- **Blockers:** Requires decisions for DICOM retention, external Gemini use, patient identifiers, unified persistence, consent, and operational observability. Do not call a combined report “clinically validated” without separate evidence.
- **Complexity:** **High**.

## Recommended sequence

Start with Phase 1 because its code exists and anchors the current product’s report workflow. Resolve Node/Atlas DNS so DB-dependent acceptance can run in an authorized disposable environment. Phase 2 should remain strictly schema-gated. Phase 3 then verifies the already-integrated skin path and its external artifact/runtime. X-ray, CT/DICOM and MRI require new datasets and independent models, so they follow as separate high-complexity work. Phase 7 belongs last because a shared UI/schema should not mask unverified modality-specific behavior.
