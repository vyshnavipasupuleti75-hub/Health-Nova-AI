# Heart Disease and WDBC isolated research training

Run date: 2026-12-28. Models were trained only for the two datasets marked READY in `DATASET_READINESS_AUDIT.md`. This work does not change the FastAPI service, backend, frontend, shared model registry, or active model pointer. Source datasets are read-only. These are educational research models, not clinically validated and not suitable for diagnosis.

## Reproducibility and leakage controls

- Seed: 42.
- Stratified split: 60% train / 20% validation / 20% test. Split positions are stored in each versioned `split_metadata-*` file.
- The full source data hash is recorded in each model card and training config.
- Numeric/categorical imputation and encoding are inside sklearn pipelines. Hyperparameter search uses 5-fold stratified CV on the training partition only; every fold fits its own preprocessing. Validation and test rows are transform-only.
- Threshold is fixed at 0.5; no threshold was tuned on test data.
- Random Forest is retained as the primary artifact per project direction. Logistic Regression and majority-class DummyClassifier are saved for comparison. Test results are reported for all three families.
- No data augmentation or source-row deduplication was applied.

## Heart Disease

Source: UCI processed Cleveland subset, CC BY 4.0. Raw target `num` was preserved in the source. Derived target is `0 → 0`, `1–4 → 1`, following the UCI-described binary task. Original counts: num 0:164, 1:55, 2:36, 3:35, 4:13; derived 0:164, 1:139. Four `ca` and two `thal` values are missing and use most-frequent imputation fitted in training folds only.

Dataset SHA-256: `a74b7efa387bc9d108d7d0115d831fe9b414b29ae7124f331b622b4efa0427c8`.

Split counts: train 181 (0:98, 1:83); validation 61 (0:33, 1:28); test 61 (0:33, 1:28).

Best Random Forest CV ROC-AUC: 0.8952 ± 0.0364; parameters: 150 trees, max depth 6, min leaf 3, `sqrt` max features, balanced class weights.

| Model | Test accuracy | Precision | Recall | Specificity | F1 | ROC-AUC | Confusion matrix TN/FP/FN/TP |
|---|---:|---:|---:|---:|---:|---:|---|
| Dummy majority baseline | 0.541 | 0.000 | 0.000 | 1.000 | 0.000 | 0.500 | 33 / 0 / 28 / 0 |
| Logistic Regression | 0.918 | 0.926 | 0.893 | 0.939 | 0.909 | 0.956 | 31 / 2 / 3 / 25 |
| Random Forest (primary artifact) | 0.836 | 0.800 | 0.857 | 0.818 | 0.828 | 0.935 | 27 / 6 / 4 / 24 |

The test set has 61 records, so estimates have substantial sampling uncertainty. Logistic Regression outperformed Random Forest on this split; RF remains the primary saved model per the project’s prior RF requirement. Per-class metrics are in `evaluation_report-1.0.1-a74b7efa387b.json`.

## Breast Cancer Wisconsin Diagnostic

Source: UCI WDBC, CC BY 4.0. Native diagnosis labels are preserved in the source and mapped `B → 0` (benign), `M → 1` (malignant). Counts: B 357, M 212. The UCI row ID is excluded; all 30 FNA-derived numeric measurements are predictors. No missing values or exact duplicate rows were present.

Dataset SHA-256: `d606af411f3e5be8a317a5a8b652b425aaf0ff38ca683d5327ffff94c3695f4a`.

Split counts: train 341 (0:214, 1:127); validation 114 (0:71, 1:43); test 114 (0:72, 1:42).

Best Random Forest CV ROC-AUC: 0.9860 ± 0.0113; parameters: 300 trees, unlimited depth, min leaf 1, `sqrt` max features, balanced class weights.

| Model | Test accuracy | Precision | Recall | Specificity | F1 | ROC-AUC | Confusion matrix TN/FP/FN/TP |
|---|---:|---:|---:|---:|---:|---:|---|
| Dummy majority baseline | 0.632 | 0.000 | 0.000 | 1.000 | 0.000 | 0.500 | 72 / 0 / 42 / 0 |
| Logistic Regression | 0.982 | 1.000 | 0.952 | 1.000 | 0.976 | 0.997 | 72 / 0 / 2 / 40 |
| Random Forest (primary artifact) | 0.982 | 0.976 | 0.976 | 0.986 | 0.976 | 0.997 | 71 / 1 / 1 / 41 |

The test set has 114 records. The measurements are historical FNA-derived values, not images or image analysis. Strong benchmark performance on this small, source-specific dataset is not evidence of clinical validity or generalization. Per-class metrics are in `evaluation_report-1.0.1-d606af411f3e.json`.

## Versioned artifacts

Each directory below contains versioned Random Forest, Logistic Regression, and DummyClassifier joblib files plus versioned model card, feature schema, split metadata, training config, and evaluation report. Random Forest artifacts include their fitted preprocessing pipeline. There is no active pointer and they are not in the shared registry.

- `models/research/heart/1.0.1-a74b7efa387b/`
- `models/research/breast-cancer/1.0.1-d606af411f3e/`

The first 1.0.0 training outputs were preserved; the final, fully versioned companion files are in 1.0.1. Loader and artifact SHA checks are implemented in `hn_ml/research_models.py`.

## Verification and limitations

Full ML suite: 47 passed. Actual version 1.0.1 artifacts loaded successfully through the isolated loader and returned the documented prediction schema. The source dataset files and `models/current.json` / shared `models/registry.json` were not modified.

Integration is intentionally not done. A future authenticated route would need a separate endpoint and strict schema for Heart’s 5 numeric + 8 categorical codes (with nullable `ca`/`thal`) or WDBC’s 30 measurement values. WDBC features cannot be extracted from arbitrary report PDFs, JPGs, or PNGs by the current OCR pipeline. Neither model should be routed from generic report upload or represented as a confirmed diagnosis. Existing `/v1/predict` remains the ILPD API.

