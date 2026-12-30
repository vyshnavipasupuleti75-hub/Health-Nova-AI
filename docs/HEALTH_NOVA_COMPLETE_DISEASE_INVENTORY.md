# Health-Nova-AI Complete Disease and Condition Inventory

Audit date: 2026-12-30
Scope: current frontend routes and UI, backend report interpretation and API routes, ML service source/artifact metadata, dataset registries and training/evaluation records. This is a read-only inventory; it does not rerun inference or verify clinical performance.

## Executive result and counting rules

The current site has **43 distinct, fixed disease/condition names or concepts displayed** under this counting rule: 40 report-rule findings or screening/BMI categories, one coarse ILPD “liver-patient vs non-liver-patient” pattern, and the two profile-only examples asthma and allergies. Only **41 are report/model concepts supported by implemented behavior**; asthma and allergies appear only as examples in a free-text profile field. The report rules do not constitute diagnoses. BMI bands and vital-sign alerts are findings, not diseases. The chatbot is open-ended; it provides general education and cannot be exhaustively counted as a finite disease catalogue.

Across the backend, **44 distinct implemented condition/task concepts** are identifiable when the three authenticated Heart, WDBC, and skin research prediction APIs are added to those 41 website concepts. The currently mounted frontend does not have research-prediction routes or pages (`frontend/src/App.jsx:71-82`). The deployed report path includes the ILPD model card, while the other research endpoints are not current UI features. NHANES diabetes is a completed, aggregate-only research experiment and is not implemented as a user prediction feature.

The **5 task families with verified training evidence** are ILPD, Cleveland Heart, WDBC, NHANES historical diabetes self-report, and HAM10000 skin lesion classification. Counting clinical conditions rather than task families, diabetes and some other topics also have rules, so implementation-category totals are not a claim that all trained research tasks are website features. The category assignment and one-row-per-condition/task inventory are in [the CSV](HEALTH_NOVA_COMPLETE_DISEASE_INVENTORY.csv).

| Requested count | Result |
|---|---:|
| Distinct fixed disease/condition names or concepts displayed anywhere on current website | **43** |
| Report/model condition concepts with implemented behavior | **41** |
| Distinct implemented backend condition/task concepts | **44** |
| Trained task families, including research-only training | **5** |
| Pretrained/checkpoint-only families with no local training evidence | **0** |
| Inference/API-only families with no training evidence | **0** |
| Rule-based report condition concepts | **40** |
| Research-only dataset/model candidate tasks with no implemented trained model | **8** |
| Mentioned but not implemented conditions/tasks | **8** (6 research-planned tasks plus asthma and allergies profile examples) |
| Named dataset releases discovered in project sources | **25** (24 task/source families when LUNGx is grouped with lung nodule research) |
| Distinct dataset families used in documented training | **5** |
| Training/experiment groups | **At least 6 documented groups; exact run count not verifiable** |
| Trained tasks with documented accuracy | **5** (metrics are task-specific and not comparable across target definitions) |
| Clinically validated models | **0** |

The implementation-category counts here are fixed to the unit in each row, not counts of code mentions. Rule findings may share analytes and can be conditional on missing inputs. The NHANES model predicts a past self-report label, not current diabetes status. For that reason it is kept as a distinct research task, while website diabetes-range interpretation is category D. The two profile examples are counted as names displayed but category F because that field only stores user-entered text.

## What a user can access

The mounted React routes include dashboard, upload, report analysis/details/history, chatbot, profile, and settings (`frontend/src/App.jsx:71-82`). Report analysis renders possible-condition findings and primary condition summaries (`frontend/src/components/ReportAnalysisView.jsx:30`; `frontend/src/components/PrimaryCondition.jsx:3-26`). The only frontend ML result card is explicitly an experimental ILPD pattern match (`frontend/src/components/MlPredictionCard.jsx:5-15`). No separate Research Predictions page is mounted.

Report analysis extracts measurements and applies programmed interpretation rules. It uses values and flags from the report, reference ranges, and hard-coded condition logic; it does not run disease-specific ML for diabetes, kidney disease, thyroid patterns, infection screens, anaemia, or similar findings. The ILPD model call is an optional coarse liver-patient pattern if the exact input feature contract is present; it is not a disease-specific liver diagnosis. Existing report-analysis rule behavior and model behavior are separately classified below.

The authenticated chatbot contains fixed educational topics including diabetes, heart health, blood pressure, symptoms, mental health, pregnancy, child health, and elder care (`backend/services/chatService.js:19-20,73-77,114`). It is not a diagnosis feature and can respond to general conversation beyond these examples. The profile field “Medical Conditions” is a free-text field with examples “Diabetes, allergies, asthma” (`frontend/src/pages/Profile/Profile.jsx:131`), not disease detection or support.

## Category definitions and implementation results

Categories follow the requested A–F scheme. A means training evidence exists for the listed task (it does not mean a model is integrated or clinically ready). D is the primary implementation for report-rule findings. “Research only” is used for dataset candidates not yet trained. “Not implemented” is used for proposed modality-specific tasks with no working predictor. The CSV has one row per counted condition/task concept and evidence paths.

### A. ML model trained — 5 task families

1. **ILPD coarse liver patient status** — the only normal report-analysis model, available through the internal FastAPI `/v1/predict` route and Node client. Target is the source selector 1 vs 2, not a specific disease, cause, or severity.
2. **Cleveland heart disease** — isolated trained research artifact and authenticated backend API. No current React prediction page.
3. **Breast Cancer Wisconsin Diagnostic** — isolated trained research artifact and authenticated backend API. Inputs are 30 historical FNA measurements, not report text or photos. No current React prediction page.
4. **NHANES historical diabetes self-report** — weighted Logistic Regression and Random Forest were fitted in memory for aggregate statistical research. No fitted artifact or endpoint exists; target is whether a participant reported a prior clinician diagnosis.
5. **HAM10000 seven-class dermoscopic lesion classification** — baseline MobileNetV2 checkpoint and a later isolated head-continuation experiment. The research route exists but there is no current frontend page. The new continuation degraded validation macro-F1 and was stopped after one epoch.

### B. Pretrained/checkpoint only — 0

No task was found with a checkpoint and no training evidence at all. HAM uses ImageNet-pretrained MobileNetV2 weights for the baseline architecture, but that is not a separate disease model family; a Health-Nova HAM classifier was trained and has training records.

### C. Inference/API only — 0

All discovered disease-model inference paths have training records. This count is zero even though some research APIs are not UI-accessible: Heart, WDBC, and skin all have training evidence. NHANES has no prediction API.

### D. Rule-based/report analysis — 40 concepts

The current `clinicalRules.js` emits the following fixed concept families (exact ids and line evidence are in the CSV):

| Area | Rule-based findings |
|---|---|
| Glucose/metabolic | Diabetes-range finding, prediabetes, hypoglycaemia, dyslipidaemia, metabolic-syndrome pattern, underweight-range BMI, overweight-range BMI, obesity-range BMI |
| Blood pressure/cardiac | Severely elevated blood pressure, hypotension, possible hypertension, possible heart muscle injury, possible heart strain (heart failure among possible causes) |
| Liver/infection screens | Liver-function abnormality, hyperbilirubinaemia, reactive hepatitis B screen, reactive hepatitis C antibody screen |
| Kidney/urinary | Possible CKD pattern, hyperuricaemia, proteinuria, possible UTI pattern |
| Blood/nutrition | Anaemia, iron deficiency, B12 deficiency, folate deficiency, vitamin D deficiency, leukopenia, leukocytosis/infection-or-inflammation pattern, raised inflammation markers, thrombocytosis, thrombocytopenia, clotting abnormality |
| Thyroid/acute signs | Hypothyroid pattern, hyperthyroid pattern, serious-illness vital-sign warning, dengue screen, malaria screen, typhoid screen, COVID-19 screen, HIV screen |

This count is a catalogue of named finding concepts, not diagnoses. For example, a single elevated blood pressure is not sufficient to diagnose hypertension; reactive HCV antibody does not establish active infection; a CKD finding requires persistence; and raised tumour markers are explicitly screening results, not a cancer diagnosis. `clinicalRules.js:179-469` contains the relevant branches. Normal lab values do not rule out conditions that the report does not measure.

### E. Research only — 8 candidate tasks without trained implementation

HCV multi-category, CKD, CDC Diabetes Health Indicators, Pima diabetes, disease-symptom classification, C-NMC ALL-cell image classification, PAD-UFES-20 clinical-photo skin lesion classification, and SIIM-ISIC 2020 binary melanoma classification. Some candidate files are local (Pima and symptom snapshots), but license, schema, duplicate, or task-fit blockers remain. Presence of raw files is not training evidence.

### F. Not implemented — 8 mentioned conditions/tasks

Lung nodule detection, BraTS glioma segmentation, UCI cervical cancer clinical-target prediction, colorectal tissue classification, PROSTATEx prostate MRI lesion research, and oral cancer photo classification are documentation candidates only. The repository has no corresponding working model/inference feature. Asthma and allergies appear only as examples in the profile free-text field. These are not prediction capabilities.

## Trained-model performance and provenance

Metrics below are quoted from existing model cards or research reports; this audit did not rerun model evaluation. Test-set metrics are internal dataset splits, not independent external tests. Missing metrics are marked as not reported. “Precision/recall/F1” for binary table rows refer to the documented positive class unless stated otherwise; macro and weighted F1 are not silently substituted.

| Task and evaluated artifact/model | Data and split | Documented performance | Artifact / limits |
|---|---|---|---|
| ILPD Random Forest | 570 after 13 exact duplicate rows removed; train 342, validation 114, test 114. Seed 42, stratified 60/20/20; train-only CV; selected on validation ROC-AUC. | Test accuracy **0.6579**, precision **0.7838**, recall **0.7160**, positive-class F1 **0.7484**, ROC-AUC **0.7333**; confusion TN=17, FP=16, FN=23, TP=58. Macro/weighted F1 not reported as summary metrics. | `ml-service/models/1.0.0-b58b3c856a52/model.joblib`; SHA-256 `184bf5d6c258659d62002f3c9505bbdd6a4a68a195a2ea43a6c44c0ad0456b2c`. No patient ID. Test is internal and small; calibration not evaluated. Source: model card. |
| Cleveland Random Forest primary, with LR comparison | 303 records; train 181, validation 61, test 61; seed 42, stratified. Five-fold CV/search within training partition. | RF test accuracy **0.836**, precision **0.800**, recall **0.857**, F1 **0.828**, ROC-AUC **0.935**, confusion TN=27, FP=6, FN=4, TP=24. LR test accuracy **0.918**, F1 **0.909**, ROC-AUC **0.956**. | Versioned research files under `ml-service/models/research/heart/1.0.1-a74b7efa387b/`. RF primary by project direction though LR scored higher on this test. Only 61 test records. |
| WDBC Random Forest primary, with LR comparison | 569 records; train 341, validation 114, test 114; seed 42, stratified. Five-fold CV/search within training partition. | RF test accuracy **0.982**, precision **0.976**, recall **0.976**, F1 **0.976**, ROC-AUC **0.997**, confusion TN=71, FP=1, FN=1, TP=41. LR accuracy **0.982**, F1 **0.976**, ROC-AUC **0.997**. | Versioned research files under `ml-service/models/research/breast-cancer/1.0.1-d606af411f3e/`. FNA measurement task; no patient/site external validation. |
| NHANES weighted Random Forest and Logistic Regression | 2,331 eligible records from 3,036 joined; train 1,748 and test 583 (75/25 stratified, seed 42). The split count for train is derived by subtraction from report counts; the report specifies test 583. | Weighted RF heldout accuracy **0.959**, sensitivity **0.847**, specificity **0.975**, precision **0.819**, F1 **0.833**, ROC-AUC **0.981**, PR-AUC **0.855**. Logistic regression accuracy **0.945**, sensitivity **0.611**, specificity **0.990**, precision **0.897**, F1 **0.727**, ROC-AUC **0.981**, PR-AUC **0.864**. | No checkpoint. Aggregate-only, temporary source-file research per NCHS limits. Target is historical self-report, not current adjudicated disease. Weighted results are not directly comparable with unweighted results above. |
| HAM10000 baseline MobileNetV2 | Safe original development data: train 7,010, validation 1,502; 10,015 total source images. Later safe derived split: train 7,100, validation 1,412. No sealed test subset information used here. | Original development validation: accuracy **0.7623**, macro precision **0.5356**, macro recall **0.5731**, macro F1 **0.5494**. New derived-split baseline: accuracy **0.7783**, macro F1 **0.5590**, macro ROC-AUC OVR **0.9121**. Continuation epoch 1: accuracy **0.7989**, macro F1 **0.5548**, macro ROC-AUC OVR **0.9148**; stopped because macro-F1 fell. | Baseline hash pinned in safe experiment metadata: `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229`. Experimental local checkpoint SHA-256 `946f06952fffaceb5591f1f9d39acd2f6086c8c914a2c0292fe6dddb2fd3f292`; not promoted. No patient IDs, so patient independence is not established. |

The HAM values above are development validation only. The old sealed 1,419-image evaluation subset and its report, predictions, labels, metrics, and derived artifacts were not accessed. There is no clinical validation for any listed model. No checkpoint was deserialized or executed during this audit.

## Datasets and task linkage

The dataset/resource deliverable lists 25 named dataset releases found in project source and research documentation, grouped into 24 task/source families by treating LUNGx as a second lung-nodule candidate release. Five dataset families have documented model-fitting use: ILPD, Cleveland Heart, WDBC, NHANES 2017–2018, and HAM10000. The same dataset may appear in multiple manifests or version folders; those do not increase the dataset-family count. Other named families are candidate/research-only, and source-reported counts are not local recounts.

Dataset class names are given only where supported by a safe source: Heart source target `num=0,1,2,3,4` (derived binary `0` vs `1..4`); WDBC `B`/`M`; HAM `AKIEC, BCC, BKL, DF, MEL, NV, VASC`; Pima `tested_negative`/`tested_positive`; symptom snapshot has 41 disease labels but the source schema/license is blocked; PAD-UFES20 has `ACK, BCC, MEL, NEV, SCC, SEK`; ISIC 2020 is melanoma/benign. See the companion resource inventory for source status, counts, licenses, split and leakage limitations.

## Source and line evidence

| Claim | Primary evidence |
|---|---|
| Current UI routes and absent Research Predictions page | `frontend/src/App.jsx:71-82` |
| Report possible-condition findings and no-condition text | `frontend/src/components/ReportAnalysisView.jsx:18,30`; `frontend/src/components/PrimaryCondition.jsx:3-26` |
| User-facing ILPD wording | `frontend/src/components/MlPredictionCard.jsx:5-15` |
| Profile free-text examples for asthma/allergies, not condition support | `frontend/src/pages/Profile/Profile.jsx:131` |
| Chatbot education topics and disclaimer | `frontend/src/pages/Chatbot/Chatbot.jsx:2`; `backend/services/chatService.js:19-20,73-77,114` |
| Report-rule conditions | `backend/services/clinicalRules.js:179-469` |
| Laboratory analytes, aliases and ranges | `backend/services/labCatalog.js:36-133` |
| Research prediction API routes | `backend/routes/researchPredictionRoutes.js:12-45`; `ml-service/hn_ml/service.py:98,135-145` |
| Dataset registry | `ml-service/data/datasets.json` |
| Training and metrics | `ml-service/hn_ml/train.py:29-189`; `ml-service/hn_ml/train_research.py:104-191`; `ml-service/hn_ml/diabetes_research.py:179-238`; model cards and cited research reports |
| Dataset/research candidates | `ml-service/reports/CANCER_DATASET_CANDIDATES.md:11-19`; `docs/SKIN_CANCER_ALTERNATIVE_DATASET_RESEARCH.md`; `ml-service/data/raw/RETRIEVAL_VERIFICATION.md` |

Line references point to the current repository state observed during this audit. Candidate evidence and model facts are separated in the CSV; raw mentions are not treated as implemented conditions.

## Limitations and conclusion

“Website count” is not a medically validated product scope. It counts fixed report findings and the single ILPD estimate that the current UI can display. User-entered profile text and open-ended chatbot discussion cannot be enumerated as supported disease functionality. Research APIs can be called through backend paths but are not current frontend pages. Some candidate datasets are present locally without acceptable provenance or task readiness. The number of exact prior training executions is not reconstructible from immutable artifact versions alone; therefore the report gives a documented minimum rather than a fabricated exact run count.

**Clinical readiness: NO-GO.** There are zero clinically validated models and no evidence that the website diagnoses or rules out the listed conditions. Keep every research model within its stated dataset and use limitations. This audit did not change source behavior, checkpoints, datasets, manifests, or model registries.
