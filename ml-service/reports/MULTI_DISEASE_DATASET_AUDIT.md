# Multi-Disease Dataset Audit

Audit date: 2026-12-28  
Scope: read-only inspection of files in this repository. No original dataset or model artifact was changed.

## Inventory result

The repository contains exactly one CSV dataset file: `data/raw/Indian Liver Patient Dataset (ILPD).csv`. No heart disease, Pima Indians diabetes, Wisconsin Diagnostic breast cancer, or symptom prediction dataset file is present. No Excel workbook or other training table is present. A recursive repository file search found no other CSV/XLS/XLSX/parquet data files.

The four absent datasets could not be inspected for actual columns, class counts, missing values, duplicates, invalid values, or file-level provenance. Their training and evaluation are blocked. Dataset names and public metadata are not substitutes for inspecting the exact local files.

## Dataset 1 — UCI Indian Liver Patient Dataset

**Local file:** `data/raw/Indian Liver Patient Dataset (ILPD).csv` (23,755 bytes)  
**SHA-256:** `84feac16488de5cf89bd22bd802c77f25841fe93e9ddd32355683e94d46c3425`  
**Provenance:** UCI ILPD dataset 225; UCI page and download URL are recorded in `data/raw/SOURCE.md`. The UCI page states CC BY 4.0; attribution is required.  
**Target:** `selector`; `1` means liver patient and is encoded as positive class 1, `2` means non-liver patient and is encoded as class 0. This is a coarse liver-patient label, not a specific disease diagnosis.

The headerless data has 583 rows and 11 columns in this order: `age`, `sex`, `total_bilirubin`, `direct_bilirubin`, `alp`, `alt`, `ast`, `total_protein`, `albumin`, `ag_ratio_reported`, `selector`. Numeric features are numeric; `sex` is Male/Female. There are 416 positive and 167 negative labels, 441 Male and 142 Female rows, and ages 4–90. Four values are missing in `ag_ratio_reported`. There are 13 exact duplicate rows. The existing loader removes exact duplicates before splitting, leaving 570 rows; no out-of-range values were found by its configured plausibility checks. The reported missing A/G ratio is not imputed from that column: the model derives A/G ratio from albumin and total protein.

**Existing training procedure:** stratified 60/20/20 train/validation/test split after exact-deduplication (342/114/114); 5-fold stratified CV grid search on training data only; preprocessing is in the fitted pipeline. The categorical `sex` field is engineered to `is_male`; other engineered terms are direct bilirubin / total bilirubin, AST / ALT and derived albumin / globulin. A median imputer is fitted on training rows. The pipeline's selected model is Random Forest, with `n_estimators=200`, `max_depth=None`, `min_samples_leaf=2`, `class_weight='balanced'` and seed 42. The model card also records an XGBoost comparison; the current serving artifact is the selected Random Forest.

**Existing held-out metrics (not newly trained in this task):** test `n=114`; accuracy 0.6579, precision 0.7838, recall 0.7160, specificity 0.5152, F1 0.7484, ROC-AUC 0.7333, confusion matrix TN=17/FP=16/FN=23/TP=58. Train-only CV ROC-AUC is 0.7258. The majority-class test accuracy baseline is 0.7105; the selected Random Forest's test accuracy is below that baseline. Training accuracy is 0.9912 versus test accuracy 0.6579, a substantial train/test gap consistent with overfitting. These figures are from the checked-in model card, not a fresh run.

**Limitations:** 583 source rows from one region; no patient identifier for group split or patient-level leakage checks; small held-out test set; coarse target; probabilities are explicitly uncalibrated model scores; no clinical validation. The current raw feature schema is in `hn_ml/schema.py`; it is not a separate versioned `feature_schema.json` artifact.

## Dataset 2 — UCI Heart Disease

**Local status:** absent; no source file was inspected and no metrics are available.  
**Source candidate:** UCI Heart Disease, dataset 45, DOI `10.24432/C52P4X`; the UCI page describes Cleveland, Hungary, Switzerland and VA Long Beach databases and states CC BY 4.0. It reports a Cleveland processed file with 303 instances and a 13-feature table plus target. UCI describes `goal`/`num` as 0–4 and says conventional Cleveland experiments collapse 1–4 to presence versus 0 absence. The exact cohort, file variant, source schema and target mapping must be fixed from the supplied file before training.  
**Inspection result:** columns, target counts, missingness, duplicates, invalid values and class distribution are unknown because the file is absent. The UCI source reports missing values in the dataset.  
**Integration caution:** canonical Cleveland features include exercise test, ECG, fluoroscopy and thalassemia fields. They do not match a routine medical-lab report schema. Do not populate unavailable features with guesses.

## Dataset 3 — Pima Indians Diabetes

**Local status:** absent; no source file was inspected and no metrics are available.  
**Source / license status:** “Pima Indians Diabetes” is commonly distributed as an older 768-row tabular file with `Outcome`, but that exact copy and its license metadata are not present here. The current UCI dataset 34 page titled “Diabetes” describes a different AIM '94 time-series dataset (patient event records), not the commonly used Pima tabular dataset. It must not be silently substituted. A file-specific source, version, and reuse terms are required.  
**Inspection result:** columns, target, label counts, zero-coded missing values, duplicates and invalid values are unknown because the file is absent. No assumption that zero means missing has been applied.

## Dataset 4 — Breast Cancer Wisconsin Diagnostic

**Local status:** absent; no source file was inspected and no metrics are available.  
**Source candidate:** UCI Breast Cancer Wisconsin (Diagnostic), dataset 17, DOI `10.24432/C5DW2B`; UCI states CC BY 4.0. The diagnostic data is built from fine-needle-aspirate image-derived measurements; the label is benign/malignant diagnosis. Exact file schema and target coding still need validation from the supplied file.  
**Inspection result:** columns, target counts, missingness, duplicates and invalid values are unknown because the file is absent.  
**Integration caution:** its numeric features describe cell-nuclei image measurements, not lab report values. The existing report upload flow cannot create these features from extracted laboratory values.

## Dataset 5 — Disease Symptom Prediction

**Local status:** absent; no source file was inspected and no metrics are available.  
**Source / license status:** the dataset name is not a unique identifier. A commonly referenced Kaggle dataset is `itachi9604/disease-symptom-description-dataset`, but this repository does not establish that this is the user's intended file. Its exact version, files, target column, attribution/share-alike terms and redistribution conditions need to be matched to the supplied copy before use.  
**Inspection result:** the number and names of symptom columns, disease labels, missingness, duplicates and class distribution are unknown because the file is absent. No disease vocabulary or synthetic records were substituted.

## Artifact and service state

There is one deployed model directory, `models/1.0.0-b58b3c856a52/`, with `model.joblib` and `model_card.json`. `models/current.json` and `models/registry.json` point to that ILPD model. Its existing artifact was left untouched. The FastAPI service currently exposes authenticated `/v1/predict` and `/v1/model-card`; the backend client sends only the ILPD feature contract to `/v1/predict`. There are no disease-specific prediction routes or frontend multi-disease form. Adding routes without corresponding trained, evaluated, versioned artifacts would misrepresent model availability, so none were added.

The existing liver training command previously deleted an artifact directory when the dataset-derived version already existed, then rewrote the active pointer without appending a registry entry. The trainer now fails before training if that immutable version directory exists, writes feature schema/training/evaluation JSON beside a newly trained artifact, appends the new registry record, and activates it only after registration. A regression test verifies an existing version directory is preserved. This safeguard does not add training support for the four absent datasets.

## Work required before the requested five-model implementation

1. Place the exact four missing source files in a project data location or provide their paths, together with source/version details. Preserve the original files and their provenance notes.
2. Resolve the exact Pima tabular source/version and license, the exact Heart Disease cohort and target mapping, and the exact symptom dataset/terms. For each file, record a cryptographic hash and attribution.
3. Inspect actual schemas, labels, missing-value conventions and duplicates; reject unsuitable or ambiguous files. Establish a supported input contract for each model separately from what the report parser can supply.
4. Only then train versioned models, save pipelines/schema/cards/reports without replacing the current ILPD artifact, test authenticated prediction routes, and integrate backend/frontend forms that clearly label outputs as unvalidated model signals rather than diagnoses.

No model was trained for any missing dataset. No new performance figures are claimed.
