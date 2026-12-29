# Diabetes research candidate: NHANES 2017–2018

**Status: offline research experiment only. Not a diagnosis, not clinically validated, and not integrated into the application.** The target below is a participant's self-report of having previously been told by a clinician they have diabetes. It is not a contemporaneous, adjudicated disease label.

## Source verification

The official [2017–2018 NHANES data page](https://wwwn.cdc.gov/Nchs/Nhanes/Search/DataPage.aspx?Cycle=2017-2018) lists the demographics, diabetes questionnaire, glycohemoglobin, and fasting plasma glucose files. The source documentation says HbA1c is available for examined participants aged 12+, while fasting glucose is measured in a fasting subsample and requires `WTSAF2YR`; glucose participants with a zero fasting weight did not meet the specified fasting conditions or lacked a valid sample ([GHB_J](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/GHB_J.htm), [GLU_J](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/GLU_J.htm)).

The label is `DIQ010`: 1 = ever told by a doctor/health professional they had diabetes; 2 = no; 3 = borderline; 7/9 = refused/don't know. Borderline and unknown labels are excluded. The questionnaire itself says to use appropriate survey weights; linked laboratory subsamples require their subsample weights ([DIQ_J](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DIQ_J.htm)).

NCHS's [Data User Agreement](https://www.cdc.gov/nchs/policy/data-user-agreement.html) limits public-use information to statistical analysis or reporting and prohibits re-identification and linkage to individually identifiable data. This pipeline therefore trains models in memory for aggregate evaluation only, saves no fitted artifact or participant-level output, and has no application-serving integration. An individual prediction use would need written confirmation of permission and further clinical review.

The four official XPT files were downloaded to a temporary folder for this run, checked against the SHA-256 values in `data/datasets.json`, then used by the pipeline. They are not included in the repository. The sample sizes in the upstream component files were 9,254 (DEMO_J), 8,897 (DIQ_J), 6,401 (GHB_J), and 3,036 (GLU_J). Joining on the provided participant sequence number yielded 3,036 rows. After age, label, pregnancy, complete-feature and positive-fasting-weight restrictions, **2,331 adults** remained: 412 positive and 1,919 negative.

## Feature fit and label caveat

The model has only two inputs: HbA1c (`LBXGH`, %) and fasting plasma glucose (`LBXGLU`, mg/dL). Both are explicitly supported by the HealthNova report catalog/parser (`hba1c`, `glucose_fasting`) with unit normalization. No survey lifestyle, self-reported symptoms, treatment, or label-adjacent fields enter the feature set. The age-20+ cohort excludes participants recorded as currently pregnant; the current report-upload experience does not establish pregnancy status, so inference eligibility cannot be safely enforced there.

`DIQ010` represents a **previous report of a prior clinician diagnosis**, not present disease status. Participants may be treated and have normal current values; undiagnosed participants may have abnormal values. NHANES represents the U.S. population in one 2017–2018 cycle, not HealthNova's intended populations. These limitations prevent calling the classifier a diabetes diagnostic or risk model.

## Reproducible method

From `ml-service/`, acquire the four public-use XPT files from the official file URLs recorded in `data/datasets.json`, verify their listed hashes, then run:

```powershell
& 'D:\hn-ml\venv\Scripts\python.exe' scripts\evaluate_diabetes_research.py `
  --data-dir 'C:\path\to\nhanes_2017_2018' `
  --output reports\diabetes_nhanes_2017_2018_research.json `
  --bootstrap 1000
```

The program requires the exact verified checksums and joins the four files one-to-one on `SEQN`. It uses the two report-compatible labs only, excludes target codes other than 1/2, adults under 20, recorded current pregnancies, missing measurements, and zero fasting weights. It splits participants 75/25 with stratification and fixed seed 42; there is one row per participant and no `SEQN` feature. It trains a survey-weighted logistic regression and random forest with fixed, documented settings, plus a training-set weighted-majority baseline and a fixed ADA-range threshold reference. No tuning or model selection uses the test split. Test confusion counts are unweighted participant counts; other metrics are weighted by `WTSAF2YR`. Confidence intervals are percentile bootstrap intervals that resample PSUs within NHANES strata. The output contains aggregate metrics and file hashes only; no model is serialized.

## Observed held-out results

Held-out set: **583 participants** (480 target-negative, 103 target-positive). The result JSON contains exact weighted confusion sums and metrics. Rounded to 3 decimals:

| Fixed comparison | Accuracy | Sensitivity / recall | Specificity | Precision | F1 | ROC-AUC | PR-AUC | Raw confusion (TN, FP, FN, TP) |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Weighted-majority baseline | 0.880 | 0.000 | 1.000 | undefined | undefined | 0.500 | 0.120 | 480, 0, 103, 0 |
| Weighted logistic regression | 0.945 | 0.611 | 0.990 | 0.897 | 0.727 | 0.981 | 0.864 | 469, 11, 39, 64 |
| Weighted random forest | 0.959 | 0.847 | 0.975 | 0.819 | 0.833 | 0.981 | 0.855 | 460, 20, 23, 80 |
| Existing report-rule threshold reference | 0.946 | 0.854 | 0.959 | 0.738 | 0.792 | 0.907 | 0.648 | 450, 30, 21, 82 |

Random Forest 95% PSU-bootstrap intervals: accuracy 0.945–0.973; sensitivity/recall 0.768–0.909; specificity 0.963–0.986; precision 0.756–0.887; F1 0.774–0.884; ROC-AUC 0.971–0.988; PR-AUC 0.794–0.925. Intervals for all methods/metrics are in [`diabetes_nhanes_2017_2018_research.json`](diabetes_nhanes_2017_2018_research.json).

These are metrics for reproducing self-reported prior diagnosis in this one weighted survey sample. The apparently strong discrimination is expected to be affected by label/measurement overlap: prior diagnosis is commonly based on glycaemia, and treatment changes current labs. It is not evidence of diagnostic accuracy, prospective prediction, clinical benefit, or performance on uploaded reports.

## Integration decision and next action

**Do not integrate this model into user-facing predictions.** The allowed source use is statistical analysis/reporting; the current target is historical self-report; pregnancy eligibility is not available in the app; no external validation exists; and clinical thresholds/rules have not been approved by a clinician. Retain the existing lab-threshold interpretation as its distinct rule-based behavior.

Next: ask NCHS in writing whether publishing/serving individual-level predictions from a derived model is allowed; obtain clinician approval for the intended target/population and a pregnancy/age policy; obtain an independent, permitted cohort of de-identified patients with current clinician-adjudicated diabetes status and matching HbA1c/fasting-glucose measurements; pre-register patient/site-separated validation. Until those conditions are met, this experiment remains offline and no diabetes ML model is registered or served.
