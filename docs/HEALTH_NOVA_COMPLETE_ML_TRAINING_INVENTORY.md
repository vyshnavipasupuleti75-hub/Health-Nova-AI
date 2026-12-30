# Health-Nova-AI ML Inventory and Training-History Audit

Audit date: 2026-12-30  
Scope: repository source, model metadata/reports, training code, dependency declarations, safe dataset manifests, and artifact file metadata. This is a documentary audit, not model revalidation.

## Executive summary

The scoped inventory contains **19 disease or dataset task families** under the counting convention below: **5 with documented training**, of which **1 is the existing ILPD service model, 3 are isolated tabular research families (Heart, WDBC, and NHANES), and 1 is HAM10000 skin research**; **14 are research candidates with no training found**. This does not count algorithms, version directories, individual endpoints, or the four distinct cervical targets as separate families. There are no task families in this scope whose only evidence is inference without training, nor checkpoint-only families; no task has clinical validation evidence.

The ILPD model is the only existing generic prediction model exposed through the normal report-analysis ML service path. Heart and WDBC have isolated, authenticated research API support but their former frontend integration is not present in the current tree. Skin has research API support and no frontend integration. NHANES models were fitted in memory for aggregate-only research and no fitted model was saved or served. Rule-based lab interpretation and Gemini-generated explanations are not trained disease classifiers and are excluded from the task count.

No checkpoint was deserialized, imported, or run. The skin baseline checkpoint is identified only by the hash recorded in safe experiment metadata; the experimental continuation checkpoint was hashed as opaque bytes, not loaded. No training or inference was run for this audit. The previously evaluated 1,419-image skin subset and its labels, predictions, metrics, reports, and derived artifacts were excluded. Only safe development and new train/validation experiment records are summarized for HAM10000.

## Counting and evidence method

One row in [the CSV inventory](HEALTH_NOVA_ML_MODEL_INVENTORY.csv) represents one task family defined by its dataset and intended target. Candidate tasks with multiple related outputs are grouped when they share one source and task family (for example, the four cervical test targets). Model algorithm variants and immutable version copies are recorded within a family rather than counted as separate trained tasks.

Evidence was taken from tracked source, training scripts, model cards/configs/split metadata/evaluation reports, dataset registry and retrieval reviews, and safe research reports. Artifact hashes were obtained from file bytes without model deserialization. The report distinguishes documented facts from candidate dataset publisher counts and from uncertain integration/deployment assumptions. It does not treat repository records as proof that any model is appropriate for diagnosis.

Skin-specific exclusion: this audit did not open or use the sealed 1,419-image subset, its report, predictions, labels, metrics, or derived artifacts. The source review does not make a new claim about that subset. New HAM findings refer only to the documented development split and the later derived leakage-aware train/validation experiment.

## Inventory summary

| Status | Task families | Meaning |
|---|---:|---|
| Trained | 5 | Fitting is documented in a training record/script or a safe experiment record. Includes one in-memory-only NHANES experiment. |
| Checkpoint-only | 0 | No family was found with a checkpoint but no evidence of a training process. |
| Inference-only | 0 | No family was found with inference evidence but no underlying training evidence. |
| Dataset/research candidate only | 14 | Sources or candidate tasks are documented; no training was found. |
| Not started / no task evidence | 0 | The count is limited to the 19 documented families above; it does not assert that every imaginable task was catalogued. |
| Clinically validated | 0 | No clinical validation evidence was found. |

Persisted artifact counts are different from task counts. The tracked local checkout contains one ILPD `model.joblib`, six Heart joblibs and six WDBC joblibs. For each of Heart and WDBC, the three model-family payload hashes are identical across version 1.0.0 and 1.0.1; therefore those 12 files represent six distinct payloads. HAM10000 has an externally located baseline checkpoint identified by a recorded SHA-256 and a local ignored experimental continuation checkpoint. NHANES saved no fitted model. Thus, the inventory identifies **nine persisted fitted payloads by bytes** (ILPD 1 + Heart 3 + WDBC 3 + HAM baseline 1 + HAM experimental continuation 1), plus two NHANES estimators fitted in memory and not persisted. The HAM baseline payload itself was not read or hashed during this audit; its hash is the value recorded by the safe experiment metadata. The new experimental checkpoint hash is `946f06952fffaceb5591f1f9d39acd2f6086c8c914a2c0292fe6dddb2fd3f292`.

## Trained task histories

### ILPD liver patient status

The UCI ILPD task predicts the dataset selector (`1` liver patient, `2` non-liver patient). It is a coarse dataset label and should not be read as a specific liver disease diagnosis. The source contained 583 records; training documentation reports 13 exact duplicate rows removed, leaving 570. A seed-42 stratified 60/20/20 split produced 342 train, 114 validation, and 114 test rows. The trainer compared Random Forest and XGBoost with stratified cross-validation and retained Random Forest based on validation ROC-AUC. The saved serving artifact is `ml-service/models/1.0.0-b58b3c856a52/model.joblib`, 1,630,754 bytes, SHA-256 `184bf5d6c258659d62002f3c9505bbdd6a4a68a195a2ea43a6c44c0ad0456b2c`. Training metadata records Python 3.12.10, scikit-learn 1.9.1, XGBoost 3.4.1, pandas 3.0.6, and a 2026-10-16 run. The training code computes test metrics after selection; test is not used for model selection. A later model-comparison report describes six candidate families and nested/repeated stratified CV on development data. These are experiments within this same task family.

The selected model is used by the FastAPI `/v1/predict` path and called from the Node backend client. No patient identifier is available in the dataset. The artifact and evaluation are not clinically validated and do not establish patient-independent generalization.

### Cleveland heart disease research task

The source is the UCI processed Cleveland subset (303 records, CC BY 4.0). The binary target maps `num=0` to 0 and `num=1..4` to 1. Seed 42 stratified 60/20/20 splits were 181/61/61. Dummy majority, Logistic Regression, and Random Forest were trained; 5-fold stratified CV and parameter search used the training partition. Random Forest remains the documented primary artifact by project direction, although Logistic Regression had higher reported metrics on the small test partition. Versions 1.0.0 and 1.0.1 each contain all three families. Corresponding payload hashes are identical across versions; those are duplicate versioned copies, not six independent model payloads. The artifacts are isolated under `ml-service/models/research/heart/` and are not in the shared active model registry. They have authenticated research API support, but the current frontend does not expose Research Predictions.

The recorded test partition has only 61 rows. This uncertainty, dataset-specific feature coding, and lack of clinical validation prevent diagnostic or population-generalization claims.

### Breast Cancer Wisconsin Diagnostic research task

The UCI WDBC source contains 569 records, mapped `B` to benign 0 and `M` to malignant 1. The 30 fine-needle-aspiration measurements are the predictors; the row identifier is excluded. Seed 42 stratified splits were 341/114/114. Dummy majority, Logistic Regression, and Random Forest were trained with 5-fold stratified training-only CV and search. Random Forest is the documented primary artifact by project direction. Versions 1.0.0 and 1.0.1 have byte-identical corresponding joblibs. Artifacts are isolated under `ml-service/models/research/breast-cancer/`; authenticated research API support exists without a current frontend integration.

The input domain is historical FNA measurements, not arbitrary report text or an image. Strong performance on this small source-specific benchmark is not clinical validation or evidence of generalization.

### NHANES 2017–2018 diabetes research experiment

The target is `DIQ010=1` versus `2`: whether a respondent reports ever being told by a clinician that they have diabetes. It is not current adjudicated disease status. Four public-use source files were temporarily downloaded for the prior offline research run, verified against recorded source hashes, joined to 3,036 records, and filtered to 2,331 eligible adults (412 positive, 1,919 negative). A stratified seed-42 75/25 participant split produced 583 held-out rows. Survey-weighted Logistic Regression and Random Forest were fitted in memory; no fitted artifact or participant-level result was saved. The report records aggregate weighted metrics only. NCHS use restrictions limit the work to statistical analysis/reporting; the model is not integrated into the app and is not approved for individual prediction.

This task is a trained research family despite having no persisted checkpoint. It is kept distinct from questionnaire-only CDC Diabetes Health Indicators and Pima diabetes candidates.

### HAM10000 seven-class skin lesion research task

The existing baseline is a MobileNetV2 classifier for `AKIEC, BCC, BKL, DF, MEL, NV, VASC`. Safe development records document 10,015 source images, with original train 7,010 and validation 1,502. The baseline used 224×224 RGB inputs, a frozen ImageNet MobileNetV2 backbone and classifier head, training-only inverse-frequency weighted cross-entropy, Adam, seed 20261229, up to 10 CPU epochs, with epoch 8 selected by development validation macro-F1. Safe development validation macro-F1 is recorded as 0.5494. The baseline hash recorded in safe experiment metadata is `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229`; the external checkpoint itself was not accessed or loaded for this audit.

A later leakage-aware experiment generated separate manifests with 7,100 train and 1,412 validation rows, preserving candidate-connected groups within partitions. Its one-factor experiment froze the MobileNetV2 feature backbone and trained only the seven-class head, with square-root inverse-frequency weights computed from training labels, Adam at 0.0001, batch size 8, seed 20261230, no augmentation, maximum 3 epochs. Baseline validation macro-F1 was 0.55899; epoch 1 was 0.55482, so training stopped for degradation and no best epoch was selected. The recorded machine was Windows 11, Python 3.12.10, torch 2.14.1+cpu, torchvision 0.29.1+cpu, 12 logical CPUs, CUDA unavailable, 8 torch threads. One epoch took about 314 seconds. The local ignored continuation checkpoint is 9,178,699 bytes and has SHA-256 `946f06952fffaceb5591f1f9d39acd2f6086c8c914a2c0292fe6dddb2fd3f292`; it is experimental and was not deserialized. No result from this experiment supports promotion. The sealed 1,419-image subset remains excluded from this audit and from training/model selection.

No patient IDs are available in the known HAM metadata, so even lesion/content-grouped partitions do not establish patient independence. These are research class outputs only, not clinical diagnoses or validated estimates of patient outcomes.

## Dataset and candidate research inventory

The remaining 14 families are listed row-by-row in the CSV. They include HCV, CKD, CDC Diabetes Health Indicators, Pima diabetes, symptom-derived classification, C-NMC ALL cell images, PAD-UFES-20 clinical-photo skin lesions, SIIM-ISIC 2020 binary melanoma, lung nodule research, BraTS glioma segmentation, cervical risk-factor targets, colorectal tissue patches, PROSTATEx prostate MRI lesions, and BMIOCD oral cancer photos. No training entry was found for these candidate families. Publisher-reported counts in the CSV are not local recounts. Some files such as Pima and symptom data are present locally, but they remain candidates because their license/schema or data-integrity prerequisites are unresolved. Other datasets were not downloaded.

Dataset catalog and retrieval notes also identify a few other sources (including public-use survey records and candidate releases) without a distinct approved task or training run. They are not counted as separate implemented task families. The CSV count is an inventory of explicitly documented task families, not an exhaustive survey of all diseases or datasets.

## Training code, tools, and reproducibility

Training entry points identified in the repository include `ml-service/hn_ml/train.py` (ILPD), `ml-service/hn_ml/train_research.py` (Heart/WDBC), `ml-service/scripts/evaluate_diabetes_research.py` (NHANES), and the external/experimental HAM training code recorded by its manifests and run metadata. `ml-service/scripts/audit_and_compare.py` and `model_ceiling.py` are ILPD same-task comparison/analysis scripts, not additional task families. No notebook-based additional disease training task was identified in tracked project code.

Recorded tools include Python 3.12.10, pandas, NumPy, scikit-learn 1.9.1, XGBoost 3.4.1 for ILPD candidate fitting, joblib for persisted scikit-learn pipelines, PyTorch 2.14.1+CPU, torchvision 0.29.1+CPU, and Pillow 13.0 for the skin experiment. FastAPI/Uvicorn and Node/Express are serving/proxy technologies, not training frameworks. No TensorFlow/Keras training pipeline was identified in the audited training entry points. MongoDB stores application data, not model-training state. Gemini use is text generation/explanation, not a trained Health-Nova disease classifier.

Dependency versions above are historical training metadata. This audit did not install packages, execute a training workflow, load a model, or run inference.

## Integration and release status

| Task | ML service / model path | Node / application status |
|---|---|---|
| ILPD | FastAPI `/v1/predict`; active registry points to its model | Backend ML client connects in the report-analysis path; this is the only normal served disease model identified |
| Heart | Isolated research artifacts and `/v1/predict/heart` | Authenticated Node research route; current frontend research page absent |
| WDBC | Isolated research artifacts and `/v1/predict/breast-cancer` | Authenticated Node research route; current frontend research page absent |
| HAM10000 | `/v1/predict/skin-lesion`, external baseline pin; separate local experimental checkpoint is not active | Authenticated Node research route; no current frontend page; experimental checkpoint not promoted |
| NHANES | No serving artifact or endpoint | No app integration |

The research models are separate from ILPD's shared active registry. Existing diagnostic-sounding app rules are deterministic lab interpretation, not evidence that these research estimators are deployed as diagnoses. Current routing and auth statements are based on source inspection; no production service or database was contacted.

## Limitations and audit boundaries

- Dataset records without a patient key cannot support patient-independent split claims. This applies to ILPD and HAM with current documented metadata; the other task protocols have their own source-specific grouping limits.
- Benchmark split sizes are modest for Heart/WDBC, and aggregate NHANES performance targets historical self-report rather than current disease status.
- HAM development validation and its derived experiment are not clinical validation. No sealed test subset information was inspected or used in this report.
- Publisher-reported candidate counts may differ from a future verified local release.
- A checkpoint's existence, filename, artifact hash, or API route does not prove clinical validity, calibration, safety, or intended-population performance.
- This is a repository evidence inventory. It does not independently rerun metrics or establish source data provenance beyond documented hashes and reports.

## Recommendation

**NO-GO for clinical use, diagnostic claims, or promotion of any research candidate on the basis of this inventory.** The ILPD model remains an experimental coarse-label service with documented limitations. Heart, WDBC, NHANES, and HAM remain research artifacts/experiments with their stated boundaries. Any future work should use task-specific governance, verified permitted data, patient/site-aware evaluation when keys allow, and an independently reviewed clinical protocol. The prior research NO-GO decisions remain in force.

## Files used as evidence

Key evidence includes `ml-service/data/datasets.json`, `ml-service/data/raw/RETRIEVAL_VERIFICATION.md`, ILPD training source and reports under `ml-service/hn_ml/` and `ml-service/reports/`, versioned Heart/WDBC metadata and `ml-service/reports/HEART_WDBC_RESEARCH_TRAINING_REPORT.md`, `ml-service/reports/DIABETES_RESEARCH.md`, `ml-service/reports/CANCER_DATASET_CANDIDATES.md`, `docs/CANCER_DATASET_VERIFICATION.md`, `docs/SKIN_CANCER_ALTERNATIVE_DATASET_RESEARCH.md`, and the safe leakage-aware HAM experiment metadata/results under ignored `experiments/skin-cancer/ham10000-leakage-aware-v1/`. The sealed skin-subset report and all related sealed artifacts were not used.
