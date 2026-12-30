# Health-Nova-AI Blood and Skin Cancer Research Audit

**Audit date:** 2026-12-30
**Scope:** Read-only architecture, artifact, test, hardware, and public-dataset source review.
**Status:** Audit and plan only. No dataset was downloaded, no packages were installed, no model was trained, no production code or database was changed, and no Research Predictions frontend was restored.

## Executive summary

Health-Nova-AI already has a general PDF/image-to-text Upload Report pipeline and a separate research-only seven-class HAM10000 image inference adapter. The latter is backed by an immutable MobileNetV2 checkpoint stored outside this repository. Its local validation report is useful for research tracking, but it is not patient-disjoint, does not report a held-out test result, and makes no clinical-validation claim.

There is no blood-cancer model. The installed ML requirements pin CPU-only PyTorch. Public blood-smear and bone-marrow morphology datasets exist, but their labels support cell morphology tasks more directly than patient-level leukemia diagnosis. CBC, report-text, radiology, peripheral-smear, and bone-marrow tasks therefore need separate labels and model pipelines. CBC-only disease diagnosis is not supported by the current project or by the candidate data reviewed here.

The existing Upload Report feature should remain the principal user entry point. Any future research model should be a separately versioned, optional result path that leaves current extracted values, rules, and scores untouched. Do not restore a Research Predictions navigation item or page.

## 1. Existing project audit

### ML architecture and frameworks

- `ml-service` is a FastAPI service (`ml-service/hn_ml/service.py`) with a required `X-API-Key` for `/v1/*` routes. It has a baseline model health endpoint and JSON feature prediction endpoint.
- The dependency file pins scikit-learn, XGBoost, pandas, NumPy, FastAPI, PyTorch, torchvision, Pillow, and pytest. The PyTorch wheel is explicitly `+cpu`; the configured stack does not use CUDA.
- The normal registered model is an ILPD liver-patient versus non-liver-patient tabular classifier. `ml-service/models/registry.json` marks it `experimental-research-only` and says clinical diagnostic use is false.
- Existing immutable research artifacts include heart and Breast Cancer Wisconsin Diagnostic tabular classifiers. The breast artifact uses cytology-derived features, not blood-smear images or CBC. None is a blood-cancer model.
- Research artifact loading is pinned by a model card/version rather than a floating “latest” model. This is a useful pattern to preserve for the proposed separate systems.

### Existing skin model, HAM10000, checkpoint, and evaluation

- `ml-service/hn_ml/skin_lesion.py` implements a research-only MobileNetV2 image classifier for seven HAM10000 labels: AKIEC, BCC, BKL, DF, MEL, NV, and VASC.
- Inputs are JPEG/PNG only. Preprocessing applies EXIF orientation, RGB conversion, 224×224 resize, ImageNet normalization, and resource checks (10 MiB upload limit, dimensions no greater than 4096×4096, 16 megapixel cap, aspect ratio no greater than 4:1, and rejection of malformed/multiframe images).
- The expected checkpoint path is outside the checkout: `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\run_20261229_continued\best_checkpoint.pt`. Read-only inspection found it present at 9,177,163 bytes and matching the SHA-256 pinned in the adapter. The external HAM10000 root exists. No dataset files were opened or used for this audit.
- The checkpoint is the epoch-8 best-validation checkpoint from a 10-epoch CPU MobileNetV2 run. The external `REPORT.md` records 7,010 training rows, 1,502 validation rows, seed 20261229, frozen ImageNet feature backbone, inverse-frequency weighted cross-entropy, and validation selection by macro-F1.
- Recorded epoch-8 validation results: accuracy 0.7623, macro precision 0.5356, macro recall 0.5731, macro-F1 0.5494. Melanoma validation recall is 0.4491 (support 167); the small DF class has support 17 and recall 0.2941. These are validation-only results, not a test estimate.
- The report says patient identifiers were unavailable for this split and explicitly makes no patient-disjoint claim. The held-out test manifest was not read or evaluated. Consequently the reported numbers must not be described as independent, patient-level, external, or clinical validation.
- Training code for this run (`train_resume.py`), manifests, pretrained weights, and checkpoints live under the external HAM10000 folder, not in the project. In the checkout, `skin_lesion.py` is an inference adapter, not a training pipeline. The external checkpoint's location also makes deployment dependent on a machine-specific path unless a future, separately approved packaging plan addresses it.
- The report states 2,694.5 seconds of total epoch time (about 44m 55s) and 4.55–6.03 GiB available RAM during that run. This is a historical local run measurement, not a guaranteed future training estimate.

### FastAPI and Node/Express integration

- FastAPI exposes `/v1/predict/skin-lesion`, protected by the ML service API key. It parses exactly one image, applies size and decoding checks, runs inference in a bounded slot, and returns raw uncalibrated softmax scores with `clinicalValidation: false` and a research-only disclaimer.
- Express has a separate authenticated skin research route/client (`backend/routes/researchPredictionRoutes.js`, `backend/controllers/skinLesionPredictionController.js`, `backend/services/skinLesionPredictionClient.js`). It limits requests to one 10 MiB JPEG/PNG, applies per-user rate limiting, forwards to the private ML endpoint, validates the pinned model version and response shape, and returns a safe unavailable/error response.
- Existing research routes for heart and breast cancer are also present in backend/FastAPI. In the current working tree, Research Predictions frontend files and frontend service links are deleted. This audit does not restore or change them.

### Upload Report, PDF/OCR, lab extraction, and report history

- `POST /api/reports/upload` is an authenticated Express route using an in-memory multipart upload. Current supported report formats are PDF, JPEG, and PNG, capped at 10 MiB. The extractor checks file signatures, filename/MIME consistency, image dimensions/pixel count/aspect ratio, image decoding, EXIF orientation, and corrupt/truncated inputs.
- Digital PDF text is read using `pdf-parse`. Scanned PDFs and raster images use the existing image/OCR path (Tesseract/Jimp); scanned-PDF OCR is bounded to the first 20 pages and records OCR warnings/confidence. This is text extraction, not CT/MRI/DICOM or pathology-image interpretation.
- Text flows through `documentRouter`, `labParser`, `labCatalog`, clinical rules, and report analysis. Recognized laboratory values/units/ranges can be analyzed; unsupported radiology/pathology content is routed as unsupported rather than into an unrelated model. Existing ML client use is distinct from the skin adapter.
- Reports are stored with authenticated `user` ownership. List, get, download, save, and delete controller queries constrain access by `req.user._id`; report history is already part of the Upload Report experience. This design should remain intact.
- The current pipeline does not infer cancer from a CBC. A blood-cancer research branch must not be silently inserted into the existing report calculations.

### Current Git working tree

`git status --short` showed existing changes before this audit. They were preserved:

- **Backend modified:** `backend/package.json`, `backend/server.js`, `backend/services/reportAnalysis.js`, `backend/services/skinLesionPredictionClient.js`, `backend/tests/aiExplanationRobustness.test.js`, `backend/tests/reportPipeline.test.js`, `backend/tests/skinLesionResearchPrediction.test.js`.
- **Backend added:** `backend/e2e/`, `backend/tests/e2eSafetyGuard.test.js`.
- **Docs modified:** `docs/skin-lesion-integration-audit/SKIN_INTEGRATION_AUDIT.md`.
- **Frontend modified:** `frontend/package.json`, `frontend/src/App.jsx`, `frontend/src/components/ReportAnalysisView.jsx`, `frontend/src/layouts/DashboardLayout.jsx`, `frontend/src/pages/ReportHistory/ReportHistory.jsx`, `frontend/src/pages/Upload/Upload.jsx`, `frontend/src/utils/resultStatus.js`, `frontend/tests/browser/nav-drawer.browser.mjs`, `frontend/tests/patientName.test.js`, `frontend/tests/reportUi.test.js`.
- **Research Predictions frontend deletions already present:** five files under `frontend/src/pages/ResearchPredictions/`, `frontend/src/services/researchPredictions.js`, `frontend/src/services/skinLesionResearch.js`, `frontend/src/styles/researchPredictions.css`, and three research prediction test files under `frontend/tests/`.
- **ML service modified:** `ml-service/.env.example`, `ml-service/hn_ml/skin_lesion.py`, `ml-service/requirements.txt`, `ml-service/tests/test_skin_lesion_service.py`.
- The ignored root `.env.e2e.local` did not appear in `git status`. Its secrets were not inspected for this audit.

## 2. Dataset research

Counts below are source-reported counts, not results from locally downloaded or re-counted archives. Dataset licenses/terms must be rechecked and captured for the exact version before acquisition. “Patient IDs available” means the source indicates patient/subject grouping; verify the actual downloaded manifest and image-to-subject mapping before any split.

### Blood and hematology candidates

| Dataset and official source | Classes / sample count / modality | Label and patient-group quality | License / restrictions | Main limitations and leakage risks |
|---|---|---|---|---|
| **C-NMC 2019 / ALL Challenge**, [TCIA collection](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) | B-ALL malignant versus normal cell images; peripheral-blood microscopy. TCIA inventory lists **15,135 images and 118 participants**; the challenge phase counts cited with this set sum to **15,114**. | Expert/oncologist cell labels and challenge patient-level phase organization. Subject grouping exists; respect official patient-level phases. | **CC BY 3.0** on the TCIA collection; follow TCIA citation and data-use policy. | Counts differ between inventory and challenge manifests; resolve the exact release before training. This is a narrow B-ALL cell-image task, not ALL subtype diagnosis or a general leukemia screen. Cell crops from one patient must never cross splits. |
| **AML-Cytomorphology_LMU**, [TCIA collection](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=61080958) | **18,365** expert-labelled single-cell images from peripheral blood smears: 100 AML patients and 100 non-malignant controls; standard morphology classes. | Expert morphological labels, with a subset re-annotated. TCIA reports 200 participants, supporting patient-level grouping; inspect the released mapping before use. | **CC BY 3.0**; TCIA citation/data-use requirements. | Single lab/scanner/stain and limited cohort; morphology labels are not a multi-subtype patient diagnosis label. Acquisition/site artifacts can be learned. Keep all cells per patient together. |
| **Bone-Marrow-Cytomorphology_MLL_Helmholtz_Fraunhofer**, [TCIA collection](https://www.cancerimagingarchive.net/collection/bone-marrow-cytomorphology_mll_helmholtz_fraunhofer/) | **171,375** annotated cell images from **945** bone-marrow smear subjects, 21 morphology categories (e.g., blast, lymphocyte, plasma cell, promyelocyte, artefact). | Expert cell morphology categories; TCIA lists subjects. These are not automatically patient-level leukemia subtype labels. | **CC BY 4.0**; cite and follow TCIA policy. | Single specialized laboratory and staining/acquisition pipeline. Disease mix is broad; do not treat a cell label as a patient cancer label. Group by subject and test site shift. |
| **ALL-IDB1 / ALL-IDB2**, [University of Milan owner page](https://scotti.di.unimi.it/all/) | ALL-IDB1: **108** full microscope images with lymphoblast locations; about 39,000 blood elements. ALL-IDB2: **260** cropped cell images derived from ALL-IDB1. Peripheral-blood microscopy. | Expert blast annotations and image labels. The official page does not expose a reliable patient-level split manifest. | Access instructions require a signed application form and direct request; no clear standard redistribution license is stated on the official page. The authors strongly discourage diagnostic use. | Very small; IDB2 overlaps/derives from IDB1 and is not independent. Do not combine them as independent train/test sets. Consider only as an explicitly permitted legacy benchmark, not a primary training cohort. |
| **MIMIC-IV v3.1**, [PhysioNet project](https://physionet.org/content/mimiciv/3.1/) | Deidentified EHR with labs, diagnoses, and encounters, including CBC-like laboratory events. The official documentation reports **364,627 unique patients for v3.0**; verify exact v3.1 cohort counts after access/version selection. | Stable `subject_id` supports patient grouping. Cancer diagnoses are billing/clinical codes, not a curated pathology-adjudicated blood-cancer cohort. | Credentialed access, required CITI human-subjects training, and signed PhysioNet DUA; treat derived data/models as sensitive. | ICU/ED selection, clinical workflow/missingness, coding noise, repeated tests and temporal leakage. It is not recommended as a disease-label source without a carefully designed pathology-confirmed cohort and approved use. |

**Blood-cancer dataset conclusion:** C-NMC, AML-Cytomorphology, and MLL are promising for narrowly scoped cell morphology research. They do not by themselves justify an integrated “blood cancer detection” output from patient CBC values or arbitrary reports. A patient-level diagnosis model requires a vetted mapping to pathology/flow-cytometry/cytogenetic reference labels, dates, and approved patient-level splits. No CBC-only cancer dataset with those properties was verified in this audit.

### Skin candidates

| Dataset and official source | Classes / sample count / modality | Label and patient-group quality | License / restrictions | Main limitations and leakage risks |
|---|---|---|---|---|
| **HAM10000**, [Harvard Dataverse DOI record](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/DBW86T) and [ISIC 2018 data/license page](https://challenge.isic-archive.com/data/) | **10,015** dermoscopic images, seven classes: AKIEC, BCC, BKL, DF, MEL, NV, VASC. | Diagnosis evidence is mixed: more than half histopathology-confirmed; remaining labels include follow-up, expert consensus, or confocal microscopy. Metadata has lesion IDs; a reliable patient ID is not established by the classic HAM metadata. | **CC BY-NC 4.0** for the aggregate ISIC 2018 training dataset; attribution and non-commercial restrictions apply. | Repeated views of lesions and no dependable patient identifier in classic metadata. Lesion-group split is the minimum; it cannot guarantee patient-disjoint separation. Strong class imbalance, limited demographic/device diversity, dermoscopy-only domain. |
| **ISIC 2019 Challenge Training**, [official challenge page](https://challenge.isic-archive.com/landing/2019/), [official data page](https://challenge.isic-archive.com/data/), [Archive collection statistics](https://api.isic-archive.com/collections/65/) | **25,331** dermoscopic training images across MEL, NV, BCC, AKIEC, BKL, DF, VASC, SCC. “None of the others” is a challenge outlier class, not a ninth training class. | Gold-standard lesion diagnoses. The Archive reports 369 specified patients, while the challenge training metadata description lists age/sex/site/common lesion ID; verify whether a usable patient mapping is present in the exact snapshot. | Aggregate training data **CC BY-NC 4.0** with contributor attribution. | Source combines multiple collections; substantial imbalance and duplicates/repeated lesions. Do not rely on a patient split unless actual patient mapping is verified. Train/test source overlap and duplicate images require auditing. |
| **SIIM-ISIC 2020 Challenge**, [official collection](https://api.isic-archive.com/collections/70/) and [official data/terms](https://challenge.isic-archive.com/data/) | **33,126** dermoscopic images; binary melanoma vs benign lesion task. Archive reports 32,701 specified lesions and **2,056 specified patients**. | Gold-standard lesion diagnoses; dataset descriptor reports 584 histopathologically confirmed melanomas. Patient and lesion IDs are available in the official metadata. | **CC BY-NC 4.0** aggregate citation/license. Non-commercial use and attribution apply. | Severe class imbalance, 425 duplicate images are listed by the official page, repeated lesions per patient, source/site effects. Group all records by patient and deduplicate before splitting. |
| **PAD-UFES-20**, [Mendeley Data v1](https://data.mendeley.com/datasets/zr7vgbcyr2/1) | **2,298 smartphone clinical images**, 1,641 lesions, **1,373 patients**; six classes BCC, SCC (includes Bowen’s disease grouping), MEL, ACK, NEV, SEK; up to 22 clinical features. | Patient and lesion references are in the metadata. All BCC/SCC/MEL are biopsy-proven; other labels may be dermatologist consensus. About 58% overall are biopsy-proven. | **CC BY 4.0** on the original Mendeley record; attribution required. | Small, geographically/site-specific cohort; label evidence differs between malignant and nonmalignant groups; missing metadata and class imbalance. This is smartphone clinical photography, not dermoscopy; use as its own domain/external cohort, not naïvely mixed with HAM pixels. |
| **SLICE-3D 2024**, [official ISIC data page](https://challenge.isic-archive.com/data/) | **401,059** 15×15 mm lesion crops extracted from 3D total-body photographs; binary gold-standard malignancy values. A separate “Permissive” collection has **217,477** images. | Patient identifiers and multiple metadata fields are provided; exact label ascertainment and cohort selection must be reviewed before use. | Main collection **CC BY-NC 4.0**; the separate permissive subset is **CC BY 4.0**. Follow the selected collection’s exact license/citation. | Large patient/lesion dependence and repeated views; total-body-photo crops differ from dermoscopy and phone photos. A hidden/unavailable independent test set is not a substitute for an external test cohort. |
| **TCGA-SKCM**, [NCI Genomic Data Commons project](https://portal.gdc.cancer.gov/projects/TCGA-SKCM) | **470 cases**, 475 diagnostic-slide files and 475 tissue-slide files in the GDC project summary; histopathology slides plus molecular/clinical data. | Case-level identifiers and melanoma disease cohort. The cohort is melanoma cases, not benign skin controls; slide-level primary/metastatic context varies. | GDC access/data-use terms; file access varies, and controlled linked data requires dbGaP approval. Do not assume a blanket permissive image license. | Not a clean dermoscopy classifier dataset or benign-negative cohort. Suitable only for a separate pathology research task after slide-level diagnostic mapping and access review. WSI tile splitting by tile is severe leakage; split by case. |

**Skin conclusion:** Use HAM/ISIC only for dermoscopy-domain work. PAD-UFES-20 or SLICE-3D can support a separate clinical-photo/total-body-photo path and external domain evaluation. TCGA-SKCM is a separate histopathology problem. Never pool dermoscopy, smartphone clinical photos, total-body-photo crops, and histopathology tiles as if they were interchangeable images.

## 3. Separate research architectures

### A. Blood Cancer Detection research system

This should be a collection of independently evaluated tasks, not one universal image model:

1. **Peripheral-smear cell morphology:** detector/segmenter or validated cell crops → ResNet/ConvNeXt-class cell encoder → morphology classifier. Start with C-NMC or AML-Cytomorphology only for the task their labels support. Aggregate cell findings to a slide/patient only after a patient-label dataset and reference standard are established; multiple-instance learning is a candidate aggregator, not a substitute for labels.
2. **Bone-marrow morphology:** distinct stain/slide pipeline using MLL’s morphology classes. First task should be the 21 cell categories. Do not reinterpret “blast” or morphology as leukemia subtype. Patient-level disease modeling is a later, separate stage if diagnosis mapping is available and licensed.
3. **CBC/clinical laboratory branch:** structured, time-aware tabular baseline (regularized logistic regression and gradient-boosted trees) with explicit missingness and unit handling. Require pathology-confirmed patient labels, dates that precede diagnosis, and a defined intended cohort. CBC-only patterns can be exploratory signals and cannot confirm or rule out cancer.
4. **Report-text branch:** do not train on unapproved raw records. Prefer a versioned schema of deidentified, extracted test names/values/units and pathology terms with human-verified labels. Any text encoder is a separate experiment with a documented data license and patient-level split.
5. **Radiology branch:** do not treat X-ray/CT/MRI as generic blood-cancer inputs. Imaging for lymphoma staging, complications, or CNS disease must be a separately specified organ/indication task with its own label definition and dataset. A radiology model should not infer leukemia from an arbitrary X-ray.

Fusion is optional and only after each modality branch is independently characterized. A late-fusion layer should consume explicitly aligned patient/timepoint data and expose missing-modality state; it must not silently change CBC results in Upload Report.

### B. Skin Cancer research system

1. **Dermoscopy:** maintain a dermoscopy-only image encoder and seven-/multiclass diagnosis task. Rebaseline the existing MobileNetV2 against a simple pretrained ResNet/ConvNeXt model, but prioritize split correctness and external generalization over backbone size.
2. **Clinical smartphone photography:** use PAD-UFES-20 as its own task/domain with patient metadata in a separate tabular branch and late fusion. Evaluate on patient groups and report performance by site, skin type where data supports it, camera, and label source.
3. **3D total-body photo crops:** use SLICE-3D as its own binary malignancy task. Confirm the exact ground-truth definition and license variant before selecting it.
4. **Histopathology:** use whole-slide pathology-specific processing (tiling, stain handling, slide-level multiple-instance learning) and case-grouped splits. Do not send WSI tiles into the dermoscopy MobileNetV2 or mix pathology labels with HAM classes.
5. **Clinical/report metadata:** if linked to an image, add only a clearly typed, versioned branch. Do not use age/site/clinical variables to leak the diagnosis or to make the image score appear more certain.

## 4. Training and evaluation plan

For each task, create a fresh immutable experiment directory and record source version/DOI, license file, retrieval date, archive hash, label schema, preprocessing, environment, and random seeds. Keep data outside Git and do not use production reports.

1. **Eligibility and label audit:** inventory every file, label, group ID, source site, stain/device, diagnosis date, and label confidence. Resolve the C-NMC count/version discrepancy and the exact task labels before sampling.
2. **Duplicates:** hash exact files, then compute perceptual hashes/embedding-based near-duplicate candidates. Review duplicates across sources and ensure all related images/crops remain in one split. Do not delete originals; create a documented exclusion list.
3. **Patient-first splits:** split by patient, never by image/cell/tile. For patient datasets, reserve a locked patient-disjoint test set first, then patient-disjoint train/validation. Keep institution/lab/device as an additional external/generalization axis where possible. Assert zero patient overlap programmatically.
4. **Preprocessing:** preserve modality-specific resolution, stain, color, orientation, and acquisition metadata. Fit stain normalization, imputation, scaling, feature selection, thresholds, and any calibration only using training data. Augment training only; do not create augmented validation/test images. Avoid transforms that erase clinically meaningful color or anatomy.
5. **Imbalance:** report patient and image/cell counts per class. Use training-fold-only class weights or carefully defined sampling; do not oversample validation/test. Keep natural prevalence in external/test evaluation and report it.
6. **Reproducibility:** record seeds for Python/NumPy/framework/data-loader operations, deterministic flags, hardware, package lock, checkpoint hash, and exact split manifest hashes. Save best checkpoint by a prespecified validation metric; never select using test results.
7. **Metrics:** provide per-class precision, recall/sensitivity, specificity, F1, support, and confusion matrix. Report ROC-AUC for binary tasks only when class support permits; use explicitly defined macro/one-vs-rest multiclass AUC only where appropriate. Add calibration plots and Brier score/reliability metrics for any score intended to be interpreted; raw softmax is not probability.
8. **Uncertainty and subgroup checks:** compute patient-clustered confidence intervals, not image-independent intervals. Report site/device/stain and demographic slices only where sample sizes support them. Publish the denominator and missingness for every subgroup.
9. **Independent evaluation:** prefer PAD-UFES-20 or a carefully selected separate ISIC source as a domain holdout for skin; seek an independent blood/marrow institution cohort. Never tune on these external sets. If unavailable, call results internal validation, not external validation.
10. **Limitations:** document cohort selection, label evidence, scanner/stain/site bias, prevalence shift, spectrum bias, repeated images, missing patient IDs, intended-input mismatch, uncertainty, and nonclinical status.

## 5. Hardware, storage, and dependency audit

- **CPU:** Intel Core i5-1235U, 12 logical processors (read from local processor registry/environment); the existing skin training run used 8 CPU threads.
- **RAM:** 16,858,525,696 bytes total (about 15.7 GiB), about 5.26 GB available at audit time. The previous skin run observed about 4.55–6.03 GiB available RAM.
- **GPU:** `nvidia-smi` is unavailable and ML requirements specify CPU-only PyTorch. Windows CIM access was denied in the sandbox, so I cannot assert that the machine has no non-NVIDIA GPU. Treat current project execution as CPU-only unless a future authorized local check establishes otherwise.
- **Disk:** C: 208,465,293,312 total / 42,233,536,512 free bytes (about 39.3 GiB free); D: 302,393,585,664 total / 288,053,657,600 free bytes (about 268.2 GiB free). The external HAM10000 directory and checkpoint are on D:.
- **Storage planning:** TCIA C-NMC and AML morphology archives are each about 10–11 GB; MLL bone marrow is 6.8 GB; ISIC 2020 JPEG is listed as 23 GB; PAD-UFES is about 3.35 GB in common packaged releases. Extraction, split copies, caches, checkpoints, and preprocessing outputs can multiply this. D: has room for a controlled subset/one or two datasets, but a combined full imaging program should reserve at least 50–100 GB and use streaming/manifested storage. Do not download until a dataset and storage plan are approved.
- **Dependencies:** project package manifests are present and `node_modules` exists. No package was installed. The external CPU Python environment exists, but it does not contain `pytest`; the Python launcher reports no registered installations. No attempt was made to install it.

## 6. Integration plan with Upload Report

1. Preserve existing `/api/reports/upload`, PDF text extraction/OCR, lab parser, unit/reference-range handling, analysis calculations, report ownership, saved history, and existing disclaimers.
2. Keep the existing Upload Report workflow as the user entry point. If approved later, add explicit modality-specific input choices inside that workflow; do not add or restore a Research Predictions sidebar item or route.
3. Reject unsupported medical-image modalities with clear messages. Current PDF/JPEG/PNG report upload does not support DICOM, NIfTI, SVS/whole-slide files, or X-ray/CT/MRI analysis. Any future image endpoint needs an explicit modality, strict decoder/size limits, and its own synthetic/security tests.
4. Keep blood-smear, bone-marrow, CBC/table, and skin models in separate service modules, routes, schemas, artifacts, and model cards. Skin dermoscopy, clinical photos, SLICE-3D crops, and histopathology must also remain distinct tasks.
5. Return research findings as an optional, separately named block with model version, input modality, score meaning, dataset/scope note, and “research-only; not a diagnosis” language. Never populate or overwrite current lab values/statuses or existing score/risk calculations.
6. Store outputs only under authenticated report ownership, using the existing user ID from the JWT. Do not pass arbitrary user IDs from request bodies. Keep internal service keys private and use rate limits, timeouts, request-size caps, and fail-closed unavailable states.
7. Require explicit review/consent before sending identifiable reports or images to external services. Use synthetic data for automated integration tests.

## 7. Risks, limitations, and unresolved questions

- The “blood cancer detection” objective needs an exact endpoint: patient-level screening support, cell classification, blast counting, or subtype classification. The current public datasets chiefly support cell morphology.
- Blood cancer requires an explicit reference standard (flow cytometry, pathology, cytogenetics/molecular results, or clinician-adjudicated diagnosis), diagnosis timing, and an independent cohort. CBC values alone are insufficient.
- Existing HAM validation was not patient-disjoint and the test set was not evaluated. The current model cannot be represented as validated or production-ready.
- Mixed image modalities can create shortcut learning from scanner, stain, institution, background, or file-generation artifacts. Exact/near-duplicate and patient overlap audits are prerequisites.
- Skin datasets have noncommercial licensing in several cases. ISIC 2019/2020 and HAM are not safe to treat as permissively usable for a commercial product; verify actual per-image contributor licenses. PAD-UFES has CC BY 4.0, but attribution and privacy/ethics still apply. TCIA requires citations and usage-policy compliance.
- MIMIC requires credentialing, CITI training, and DUA compliance. Its labels and sample selection do not automatically create a pathology-confirmed cancer dataset.
- The checkpoint is outside the repository and tied to a local drive path. Relocation/packaging would need explicit approval and artifact-provenance review.
- The current Upload Report image path is OCR/report extraction, not image diagnosis; adding cancer models there requires careful typed modality handling and must not be implicit.
- No live browser workflow, MongoDB, or production database was tested or contacted as part of this audit.

## 8. Safe test results

- Backend synthetic report/input validation and skin Express adapter tests: **53 passed, 0 failed** (`node --test tests/reportPipeline.test.js tests/reportInputValidation.test.js tests/skinLesionResearchPrediction.test.js`). These tests use generated PDFs/images and mocked service requests; no database was contacted.
- Frontend suite: **91 passed, 0 failed** (`npm.cmd test`). Existing tests confirm Research Predictions is absent from user-facing navigation.
- ML FastAPI skin test suite: **blocked, not run**. The existing external CPU interpreter does not have `pytest` (`No module named pytest`). No package was installed. The test suite was not otherwise emulated.
- No training, dataset download, E2E test, browser process, MongoDB connection, or frontend production build was performed for this audit.

## 9. Exact next steps after approval

1. Choose research-only intended tasks and whether deployment is strictly noncommercial; record the permitted users and output boundaries.
2. Select one first blood task (recommended: MLL morphology classification or C-NMC B-ALL cell classification) and one skin task (recommended: audit/rebaseline current HAM model, then reserve PAD-UFES-20 or SLICE-3D for distinct-domain evaluation).
3. Approve dataset versions, license/attribution, storage location, approximate download volume, and whether restricted PhysioNet access is in scope. Do not begin download before this approval.
4. Build metadata-only manifests first; verify IDs, labels, duplicates, license files, and patient-disjoint split feasibility before reading image pixels for training.
5. Create separate model cards and experiment directories. Run baseline and evaluation plan above, preserve current checkpoints, and do not modify the current Upload Report calculations.
6. Review metrics/limitations and integration threat model. Only then propose changes inside the existing Upload Report workflow. Keep Research Predictions frontend absent.

## Sources

- [TCIA C-NMC 2019](https://www.cancerimagingarchive.net/collection/c-nmc-2019/)
- [TCIA AML-Cytomorphology_LMU](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=61080958)
- [TCIA Bone-Marrow-Cytomorphology MLL](https://www.cancerimagingarchive.net/collection/bone-marrow-cytomorphology_mll_helmholtz_fraunhofer/)
- [ALL-IDB owner page](https://scotti.di.unimi.it/all/)
- [PhysioNet MIMIC-IV v3.1](https://physionet.org/content/mimiciv/3.1/) and [MIMIC access requirements](https://mimic.mit.edu/docs/faq/how-to-get-access.html)
- [Harvard Dataverse HAM10000](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/DBW86T)
- [ISIC official challenge data and licenses](https://challenge.isic-archive.com/data/), [ISIC 2019 task](https://challenge.isic-archive.com/landing/2019/), [ISIC 2019 collection metadata](https://api.isic-archive.com/collections/65/), [ISIC 2020 collection metadata](https://api.isic-archive.com/collections/70/)
- [PAD-UFES-20 Mendeley Data v1](https://data.mendeley.com/datasets/zr7vgbcyr2/1)
- [NCI GDC TCGA-SKCM](https://portal.gdc.cancer.gov/projects/TCGA-SKCM)
