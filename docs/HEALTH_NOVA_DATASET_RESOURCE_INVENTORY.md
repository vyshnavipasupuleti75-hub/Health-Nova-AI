# Health-Nova-AI Dataset and Resource Inventory

Audit date: 2026-12-30. Read-only inventory from repository data registries, source files, training cards/configs, reports and dependency manifests. No dataset was downloaded, no model was loaded, and no inference/training was run for this audit. Sealed HAM10000 evaluation-subset materials were excluded.

## Dataset inventory

There are **25 named dataset releases**, grouped as 24 task/source families because LUNGx is listed as a separate release under the lung-nodule research family. “Downloaded locally” distinguishes a source artifact available in the project checkout or previously documented local research environment from a publisher-reported dataset. “Verified locally” means a safe source/metadata or file-integrity review is documented; it does not claim that every candidate image/label was validated. Counts for remote candidates are publisher-reported, not local recounts.

| # | Dataset / source | Associated task and labels | Local / verified | Size and split | Training use | License and integrity limits |
|---:|---|---|---|---|---|---|
| 1 | UCI ILPD #225 — [official UCI record](https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset) | Coarse liver patient vs non-liver patient selector (1/2) | Yes / source hash and provenance recorded | 583 source rows; 13 exact duplicates removed; 570 retained; 342/114/114 split | Yes; current ILPD model and comparisons | CC BY 4.0 recorded. No patient ID; patient leakage cannot be excluded. |
| 2 | UCI Cleveland Heart Disease #45 | Binary `num=0` vs `num=1..4`; original target classes 0,1,2,3,4 | Yes / source identity checked | 303; 181/61/61 split | Yes; RF, LR, Dummy | CC BY 4.0 recorded; 4 `ca` and 2 `thal` missing values; only 61 internal test records. |
| 3 | UCI Breast Cancer Wisconsin Diagnostic #17 | Benign `B` / malignant `M` from 30 FNA measurements | Yes / source identity checked | 569; 341/114/114 split | Yes; RF, LR, Dummy | CC BY 4.0 recorded; row ID excluded. Not image data. |
| 4 | CDC/NCHS NHANES 2017–2018 | Prior self-reported clinician diabetes diagnosis (`DIQ010=1` vs `2`) | Source files temporarily downloaded for prior research, not vendored; hashes recorded | 3,036 joined; 2,331 eligible, labels 412/1,919; test 583 (75/25 split) | Yes, aggregate-only in-memory models | NCHS public-use agreement permits statistical analysis/reporting; not approved for individual prediction. Survey weights and single cycle; target is not current adjudicated disease. |
| 5 | HAM10000 / ISIC 2018 Task 3 | Seven dermoscopic lesion classes: AKIEC, BCC, BKL, DF, MEL, NV, VASC | Prior safe development dataset documented on external local disk; metadata/manifests reviewed; sealed evaluation subset excluded | 10,015 source images; baseline dev train 7,010 / validation 1,502. Separate safe derived split 7,100/1,412. | Yes; baseline and one continuation experiment | CC BY-NC 4.0 recorded. Lesion/content grouping is not patient independence; no patient IDs. No sealed subset files or outputs used in this audit. |
| 6 | UCI HCV #571 — [official UCI record](https://archive.ics.uci.edu/dataset/571/hcv+data) | Donor/suspect donor, hepatitis, fibrosis, cirrhosis categories | No / candidate only | 615 publisher-reported | No | CC BY 4.0 recorded. Small/mixed cohort; CHE and other features may not exist in report inputs. |
| 7 | UCI Chronic Kidney Disease #336 | CKD / not CKD | No / candidate only | 400 publisher-reported | No | CC BY 4.0 recorded. Missing values and history/exam features; report-input fit not established. |
| 8 | CDC Diabetes Health Indicators (UCI #891) | Survey-derived diabetes, prediabetes or healthy status | No / candidate only | 253,680 publisher-reported | No | UCI listing defers terms to upstream source; license/use status unresolved. |
| 9 | Pima Indians Diabetes (OpenML #37) | `tested_negative` / `tested_positive` | ARFF source exists locally / content reviewed | 768 rows; 500 negative, 268 positive; no project split | No | Exact downloaded artifact license not verified; do not infer OpenML terms from a related listing. |
| 10 | Disease Symptom Prediction Kaggle snapshot | 41 disease labels; source columns are `Disease`, `Symptom_1` … `Symptom_17` | CSV/archive local / content reviewed | 4,920 rows; 4,616 exact duplicate rows; 304 distinct rows reported | No | Direct primary license confirmation pending; schema differs from previously expected 131 binary predictors; only 5–10 distinct records/class after deduplication. |
| 11 | C-NMC 2019 | ALL vs HEM cell morphology | No dataset image files verified/downloaded | Publisher reports 10,661 train, 1,867 preliminary; final labels withheld | No | CC BY 3.0 cited in readiness review; discrepancy between source counts and grouping/manifest remains. Cell class is not automatically patient diagnosis. |
| 12 | PAD-UFES-20 | Six clinical-photo labels: ACK, BCC, MEL, NEV, SCC, SEK | No; metadata research only | Publisher: 2,298 images, 1,641 lesions, 1,373 patients | No | CC BY 4.0 recorded. Patient and lesion keys described by publisher; exact official downloadable attachment inventory was a prior blocker. Clinical photos are not HAM dermoscopy. |
| 13 | SIIM-ISIC 2020 | Binary melanoma / benign | No; source metadata research only | Publisher: 33,126 training images; 10,982 challenge test images | No | CC BY-NC 4.0 recorded. ISIC source-lineage overlap with HAM is not resolved; not an independent HAM evaluation cohort. |
| 14 | TCIA LIDC-IDRI | CT nodule annotations/detection, not malignancy diagnosis | No | 1,010 subjects publisher-reported | No | CC BY 3.0 with TCIA citation requirements recorded. Nodule annotations are not a cancer-vs-no-cancer target. |
| 15 | LUNGx challenge | Lung CT challenge candidate | No | 10 cases publisher-reported | No | Too small as a standalone cohort; label/task constraints described in candidate report. |
| 16 | BraTS 2021 | Glioma MRI tumor-region segmentation | No | Not locally inventoried | No | Challenge registration/usage terms; no general redistribution license asserted. Segmentation is not general cancer detection. |
| 17 | UCI Cervical Cancer Risk Factors #383 | Four separate outcomes: Hinselmann, Schiller, Cytology, Biopsy | No | 858 rows, 36 features publisher-reported | No | CC BY 4.0 recorded. Outcome leakage if one related test is used to predict another; grouped as one task family in the report. |
| 18 | NCT-CRC-HE-100K | Nine H&E tissue classes | No | 100,000 patches across 86 slides publisher-reported | No | CC BY 4.0 recorded. Tile classes do not equal patient cancer status; slides/patients need grouping. |
| 19 | PROSTATEx | Prostate MRI lesion/clinical significance | No | Publisher-reported 204 training and 140 challenge test subjects | No | TCIA CC BY 3.0 and usage/citation conditions recorded; not general screening. |
| 20 | Bangladesh Multi-Institution Oral Cancer Dataset (BMIOCD) | Oral photo cancer / non-cancer candidate | No | Publisher-described 800 images (330/470) | No | CC BY 4.0 reported. Files, labels, patient/site grouping and overlap not locally checked. |
| 21 | SLICE-3D 2024 | Binary lesion malignancy on total-body photography crops | No | Publisher: 401,059 JPEG crops | No | Main CC BY-NC 4.0; separately listed 217,477-image release has CC BY 4.0. Different modality from dermoscopy; patient-keyed metadata is described. |
| 22 | ISIC 2019 Challenge | Eight classes MEL, NV, BCC, AK, BKL, DF, VASC, SCC | No | 25,331 training images publisher-reported | No | CC BY-NC 4.0 recorded. HAM/source-lineage overlap; exact challenge patient-key mapping unresolved. |
| 23 | Derm7pt / Seven-Point Checklist | Commonly aggregated BCC, NEV, MEL, MISC, SK; paired clinical/dermoscopic images | No | 1,011 lesion cases publisher-reported | No | No clear license or patient-level grouping found; case IDs do not establish patient IDs. |
| 24 | BCN20000 | Eight dermoscopy classes NV, MEL, SCC, BKL, BCC, AK, DF, VASC | No | 18,946 images publisher-reported | No | Descriptor reports CC BY 4.0; archive metadata has lesion IDs but no specified patient IDs. |
| 25 | PH2 | Common nevi, atypical nevi, melanoma | No | 200 RGB images at 768×560; 80/80/40 publisher-reported | No | Owner terms allow research/education and prohibit redistribution/commercial use; no patient identifier. |

No hidden local dataset was counted as trained merely because files exist.

## Training and model resources

### Languages and application stack

- **Python** — training, data processing, metrics and FastAPI ML service (`ml-service/hn_ml/`).
- **JavaScript / JSX** — Node/Express backend and React frontend. JSX is used; no TypeScript source files were found in the project source inventory.
- **Backend/API:** Node.js, Express, FastAPI, Uvicorn, Pydantic, HTTPX. Express research endpoints proxy to FastAPI; ILPD uses its internal service client.
- **Persistence:** MongoDB/Mongoose stores application users/reports; it is not model-training storage. This audit made no database connection.

### ML frameworks, algorithms and libraries

| Resource | Evidence/status |
|---|---|
| scikit-learn | Actually used for ILPD, Heart, WDBC and NHANES; preprocessing pipelines, train/test splitting, CV, metrics, RF, LR, Dummy, SVM, ExtraTrees and GradientBoosting candidate comparisons. |
| XGBoost | Actually used as an ILPD candidate/comparison (`XGBClassifier`); RF is the selected serving artifact. |
| PyTorch | Actually used for HAM10000 training/inference implementation. Historical run was CPU-only. |
| torchvision | Actually used for MobileNetV2 and image transforms in HAM code. |
| MobileNetV2 | Actual seven-class HAM architecture. ImageNet feature weights were used for transfer learning; no ResNet or EfficientNet model found. |
| NumPy / pandas | Actually used by tabular ML/data scripts and metrics. |
| joblib | Actually used to persist scikit-learn pipelines/models. |
| Pillow | Actually used in skin image decode/preprocessing and service tests. |
| OpenCV, Albumentations, Matplotlib, Seaborn, SciPy | No direct use in the audited training or ML-service source was found. Their transitive installation status is not established here. |
| TensorFlow / Keras | No training implementation or import found in audited project ML source. Not listed in `ml-service/requirements.txt`. |

Declared ML dependency pins include scikit-learn 1.9.1, XGBoost 3.4.1, pandas 3.0.6, NumPy ≥2, joblib ≥1.4, FastAPI 0.143.3, torch 2.14.1+cpu, torchvision 0.29.1+cpu, Pillow 13.0, python-multipart 0.0.37, Uvicorn ≥0.30, Pydantic ≥2.7, HTTPX ≥0.27, and pytest ≥8 (`ml-service/requirements.txt:1-13`). “Declared” does not prove installed or used in every experiment. Training card historical versions are treated as runtime evidence only for the runs that record them.

Training families/architectures: ILPD Random Forest with XGBoost comparison; Heart and WDBC DummyClassifier, Logistic Regression and Random Forest; NHANES weighted Logistic Regression and Random Forest; HAM MobileNetV2 classifier. `audit_and_compare.py` and `model_ceiling.py` explore SVM, ExtraTrees and GradientBoosting for the ILPD task and do not create extra disease families.

## Medical document processing and report rules

- **PDF text extraction:** `pdf-parse` in `backend/services/reportExtraction.js`.
- **OCR:** Tesseract.js with English trained-data handling; the backend `.env.example` describes a trusted mirror/cache option for OCR language data.
- **Image handling:** Jimp is declared in the backend package manifest; image preprocessing is also performed in report extraction. Pillow belongs to the Python skin service, not report OCR.
- **LLM/API:** backend calls Google Gemini through the Generative Language REST API (`backend/services/aiService.js`, `reportAI.js`). It supplies educational explanations/extraction assistance; it is not a locally trained disease classifier. API key is an environment configuration, not included in this report.
- **Rule interpretation:** `labParser.js`, `labCatalog.js`, `clinicalThresholds.js`, and `clinicalRules.js` normalize names/units, compare values to report or configured reference ranges, detect patterns and return cautious findings. The rule set is not a trained ML model. The project’s own clinical review says 0 of 71 thresholds were clinician-approved in the reviewed state (`backend/docs/CLINICAL_REVIEW.md`).

### Hardware / resources recorded

- Historical HAM run: Intel Core i5-1235U, 12 logical processors, CPU PyTorch, 8 torch threads; CUDA false. The run report records 16,858,525,696 bytes installed RAM (about 15.7 GiB), with about 5.26 GB available at a later audit and about 4.55–6.03 GiB available during the historical run (`docs/CANCER_RESEARCH_SYSTEMS_AUDIT.md:130-132`).
- Current project ML requirements explicitly pin CPU PyTorch (`+cpu`). `nvidia-smi` was not available during the recorded system audit; Windows GPU query access was denied there. A non-NVIDIA GPU’s presence/VRAM is **not verified**. Do not claim the computer has no GPU based on this evidence.
- HAM baseline: 10 epochs reported, 2,694.5 seconds total; epoch 8 selected by validation macro-F1. The new separate safe continuation ran one epoch for about 314 seconds and stopped for lower validation macro-F1. These are historical measurements, not guarantees for other hardware.
- No cloud training service was identified. Gemini is an external API used by application features. NHANES official files were temporarily fetched for prior aggregate research; this audit performed no downloads. No production DB or deployment access occurred.

## Training sources and reproducibility notes

Training entry points: `ml-service/hn_ml/train.py`, `ml-service/hn_ml/train_research.py`, `ml-service/hn_ml/diabetes_research.py` and the versioned HAM experiment runner in the separate experiment directory. Training source declares seeds/splits and writes metadata. Exact count of completed command executions is not available from a single experiment ledger; model version folders can contain identical serialized payloads, so file count is not run count.

Important data-integrity limits: ILPD has no patient ID; Heart/WDBC split rows are not stated to be patient grouped; NHANES is one participant per joined survey record with survey design handled, but its target is historical self-report and use is aggregate-only; HAM has no patient identifier in the available metadata, and patient-level independence is not established. Candidate source integrity varies: Pima exact license unresolved; symptom data highly duplicated and schema/license blocked; C-NMC source counts have a documented discrepancy; PAD official attachment inventory was not verified; ISIC 2019/2020 and HAM source lineage overlaps are not independent external validation evidence.

## Evidence files

- Dataset registry and local source review: `ml-service/data/datasets.json`, `ml-service/data/raw/SOURCE.md`, `ml-service/data/raw/RETRIEVAL_VERIFICATION.md`.
- Trained histories: `ml-service/models/1.0.0-b58b3c856a52/model_card.json`, `ml-service/reports/HEART_WDBC_RESEARCH_TRAINING_REPORT.md`, `ml-service/reports/DIABETES_RESEARCH.md`, `docs/CANCER_DATASET_VERIFICATION.md`, `docs/CANCER_RESEARCH_SYSTEMS_AUDIT.md`, and safe leakage-aware HAM experiment metadata/results.
- Cancer candidates: `ml-service/reports/CANCER_DATASET_CANDIDATES.md`, `docs/SKIN_CANCER_ALTERNATIVE_DATASET_RESEARCH.md`, and blood-cancer readiness docs.
- Resource manifests: `ml-service/requirements.txt`, `backend/package.json`, `frontend/package.json`.

No data, checkpoint, application code, or dependency was changed by this inventory. Sealed skin evaluation material remains excluded.
