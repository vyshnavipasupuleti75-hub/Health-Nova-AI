# HealthNova multi-disease ML platform: repository audit

Audit date: 2026-10-22. This documents the repository state before platform changes. It is an engineering inventory, not clinical validation or endorsement.

## Executive summary

- The repository contains **one trained ML artifact**: a Random Forest for the coarse UCI ILPD label “liver patient” versus “non-liver patient.” It is research/education only and is not a diagnosis or a disease-specific liver model.
- The report analyzer already has a separate rule-based interpretation layer for many lab/vital/screening patterns (including glucose, kidney markers, anaemia, liver tests, thyroid patterns, electrolytes, and positive infection screens). These are not additional ML models and should not be advertised as such. Its own clinical review lists 0 of 71 thresholds approved and no clinical validation.
- One local dataset is present: UCI ILPD, 583 source rows, 13 exact duplicate rows, 570 after the current cleaning path. Its SHA-256 matches the existing provenance record. No CKD, HCV, NHANES, or diabetes dataset files were found in `ml-service/data/raw/`.
- The existing liver model is weak on its recorded held-out split: selected Random Forest accuracy 0.658 vs majority-class baseline 0.711, specificity 0.515, ROC-AUC 0.733 (n=114; AUC 95% CI 0.638–0.820). No external validation or calibration is recorded. Do not expand or promote it as a clinical prediction.
- A measured first increment is a provenance-aware dataset registry plus a model-card resolver with validation. The first additional disease **ML** model is blocked: there is no local candidate dataset or report-compatible, sufficiently justified target/features, and no clinical/external validation cohort. Existing rule-based diabetes/kidney interpretations are already present but do not satisfy a multi-disease ML claim.

## Actual request and report flow

`backend/services/reportExtraction.js` extracts text; `labParser.js` maps result names and values; `clinicalRules.js` evaluates the parsed measurements; `reportAnalysis.js` assembles findings and calls `mlClient.js`; `mlClient.js` forwards a liver estimate only when every exact ILPD input is available; `ml-service/hn_ml/service.py` authenticates the internal request and `predict.py` serves the versioned artifact. A missing feature, absent service or failed service yields no estimate; it does not stop report interpretation.

The ML feature contract in `hn_ml/schema.py` is age, sex, total/direct bilirubin, ALP, ALT, AST, total protein and albumin. The report mapper does not infer missing values. The label does not distinguish hepatitis, fatty liver, cirrhosis, cause, or severity. UI/report paths and the model output state experimental pattern matching; keep that distinction explicit.

The broader condition coverage is implemented in `backend/services/clinicalRules.js` and `labCatalog.js`, not by disease-specific classifiers. It includes report findings for glucose/diabetes and prediabetes ranges, low glucose, dyslipidaemia and metabolic markers, blood pressure/troponin/natriuretic markers, liver enzymes/bilirubin, hepatitis screens, kidney markers/proteinuria/uric acid, anaemia/iron/vitamins/cell counts/platelets/clotting, thyroid patterns, electrolytes, vital signs, infection screens, urinary findings, tumour-marker abnormalities and BMI. These findings are contingent on inputs and code rules; they do not mean all listed diseases are diagnosed or reliably detected.

## Repository inventory

| Area | Present state | Evidence / constraint |
|---|---|---|
| Training | Python pipeline in `ml-service/hn_ml/train.py`; stratified train/validation/test, train-only preprocessing and CV; selection by validation ROC-AUC | Reproducible seed and model card exist. Source has no patient IDs, so row split cannot rule out patient overlap. |
| Serving | FastAPI service, internal API key, one current model pointer and joblib artifact | `models/current.json` points to `1.0.0-b58b3c856a52`; model-card/artifact version agrees. The current pointer remains unchanged. |
| Datasets | ILPD only in raw data | Hash checked on 2026-10-22 against `data/raw/SOURCE.md`; no prospective dataset downloaded during this increment. |
| Report rules | Many hard-coded report interpretation rules | Separate from ML. Clinical review currently reports no clinician-approved thresholds. |
| Evaluation | Model card has train/validation/test metrics; `reports/model_comparison.json` and scripts also exist | Test n=114 is small; no external test; probability calibration not evaluated. Some legacy narrative needs correction (below). |
| Backend integration | Optional ML client and strict, exact feature extraction | Failure does not block ordinary report analysis. No per-disease model registry was previously present. |
| UI | Report components for experimental estimate and model performance exist; performance component may be conditionally/unmounted | UI surfaces should not imply additional supported ML models. |
| Real-world validation | Harness and plans exist | `docs/REAL-WORLD-EVALUATION.md` says no real-world result. Synthetic tooling tests are not accuracy evidence. |

## Evaluation and documentation discrepancies

The source of truth for the currently served model is `ml-service/models/1.0.0-b58b3c856a52/model_card.json`. It reports Random Forest test accuracy **65.8%**, majority baseline **71.1%**, specificity **51.5%**, ROC-AUC **0.733**. `ml-service/reports/FINAL_REPORT.md` contains inconsistent/garbled figures in its opening and interpretation (including 92.2% accuracy) while later paragraphs acknowledge roughly 71% and the card reports 65.8%. Do not quote that legacy report as valid performance; reconcile it against the frozen artifact before publishing model claims. `docs/ML.md` matches the card's 65.8%/71.1% comparison.

`docs/RELEASE_READINESS.md` and `backend/docs/CLINICAL_REVIEW.md` describe engineering-only synthetic verification and explicitly say the system is not ready for real-patient use. This upgrade does not change those conclusions.

## Dataset registry and source status

Machine-readable inventory: [`ml-service/data/datasets.json`](../ml-service/data/datasets.json). It distinguishes locally present data from candidates and records sources, DOI/citation, license assertion, local hash/provenance, target and acquisition/fit limits. Official UCI pages for ILPD, HCV and CKD state CC BY 4.0. The UCI CDC Diabetes Health Indicators listing defers licensing to its linked source, so this registry deliberately leaves its license unverified. NHANES cycle files are not a single disease dataset; terms, codebooks, cycle-specific variables, survey design and target definition need review before use.

| Candidate / source | Status in this repository | Why it is not a new production model |
|---|---|---|
| UCI ILPD #225 | Present; source and license recorded; local CSV hash matches provenance | Existing weak coarse-label model only; no clinical validation. |
| UCI HCV #571 | Source and CC BY 4.0 verified; not downloaded | Small cohort; includes CHE and other features absent from many reports; target mixes donors and disease stages. Inspect missingness/classes/identity before research. |
| UCI CKD #336 | Source and CC BY 4.0 verified; not downloaded | 400 rows, missingness, history/exam variables not consistently available from report inputs. Existing eGFR/kidney rules fit the current product better. |
| CDC Diabetes Health Indicators via UCI #891 | Source listing verified; licensing deferred by UCI and not verified here; not downloaded | Survey/self-reported features differ from report-based inputs. Not eligible for acquisition/training until upstream terms are reviewed. |
| CDC/NCHS Continuous NHANES | Official cycle/documentation source verified; no file acquired; no blanket license assertion | Appropriate to explore population distributions or carefully defined research labels, not an off-the-shelf diagnostic label. Must use cycle documentation and survey design. |
| Credentialed clinical sources (e.g. MIMIC-IV) | Not acquired or evaluated as a local asset | Access, training, and derived-data terms apply; no assumption of redistribution permission. |

No data were downloaded, no credentials or DUA were assumed, and no third-party or synthetic data were fabricated for this increment.

## Proposed disease/model architecture

1. Keep deterministic report interpretation and disease-specific research models as separate capability types. A condition label in `clinicalRules.js` must never imply an ML model exists.
2. For each model, store an immutable version, target definition, source dataset IDs/hashes, license/attribution, population, feature schema with units, exclusions, missing-input/abstention behavior, split method, frozen evaluation metrics and limitations in its model card.
3. A model plugin owns its feature contract and predictor. The common service resolves a registry entry, checks all required inputs and units, and abstains if inputs are missing, ambiguous or out of domain. Never fill a patient's missing test with training medians.
4. Return a typed result: `status`, model and dataset versions, qualitative estimate, uncertainty/limitations and abstention reason. Keep rules authoritative for urgent warnings; ML must not suppress or overwrite them.
5. Promotion is explicit and atomic: validate artifact/card/dataset hashes and tests, then update the current pointer; retain prior artifacts for rollback. Do not load arbitrary user-provided pickle files.
6. Use source-specific loaders into an immutable raw-data area, record retrieval date, URL, license text/link, checksum, citation and transformations. Block training if provenance/license/target review is incomplete. Keep restricted data outside Git and apply their agreement to derived artifacts.
7. Keep separate evaluation protocols by task. Require patient-grouped or site/time split where identifiers permit, a locked untouched test, external validation, baseline, PR-AUC/ROC-AUC, sensitivity/specificity/PPV/NPV with intervals, calibration and subgroup review. Dataset-specific claims must be evaluated against intended report inputs and abstention rates.

## First additional disease decision

No second ML disease model is added in this increment. Diabetes is the first existing rule-based report capability, but the available CDC indicators candidate is questionnaire-derived and its UCI listing does not establish licensing; it is not an appropriate drop-in report model. CKD is small and depends on clinical-history features; HCV needs extra lab markers and has a mixed donor/stage target. The evidence does not support a new report-facing disease classifier yet.

**Exact blocker:** no additional locally acquired data source whose license, target, feature availability and validation design are all suitable for an honest report-based prediction. **Decision/data required:** choose a precisely defined disease target with a clinician; approve a source and license/DUA; obtain permissioned patient-level data or a validated public cohort with identifiers and matching point-of-care features; define age/pregnancy/population exclusions; freeze patient/site-separated internal and external cohorts; secure qualified clinical review. Until that exists, extend carefully reviewed lab interpretation and dataset research only, without claiming added ML coverage.

## Useful increment implemented

- Added a versioned dataset registry with reviewed source/license assertions and explicit acquisition states.
- Added registry validation for unique dataset IDs, provenance on locally present datasets, and no accidental local-file claim for candidates.
- Added an explicit model inventory and connected it to model loading; the current pointer must match exactly one registry entry, its model card/version, dataset registry entry and artifact.
- Kept the current model artifact, pointer, API, report flow, and interpretation rules unchanged.

## Verification

Fresh verification: backend tests **191 passed, 0 failed, 2 skipped**; frontend tests **83 passed, 0 failed**; frontend production build succeeded (Vite reports existing large-chunk warnings); ML service tests **34 passed, 0 failed** (two dependency/runtime warnings). The live backend/browser was not restarted for this ML-registry-only change. The registry tests are engineering checks only. They do not validate model performance, clinical safety or an additional disease classifier. No external dataset acquisition or real-patient evaluation was run.

## Phase 2 update (2026-10-22): diabetes research dataset

Official 2017–2018 NHANES files were verified and downloaded temporarily for an isolated research evaluation. The source cohort has matching report-extracted HbA1c and fasting-glucose fields, but its target is **self-reported prior clinician diagnosis**, and NCHS limits public-use data to statistical analysis/reporting. `ml-service/reports/DIABETES_RESEARCH.md` and `ml-service/reports/diabetes_nhanes_2017_2018_research.json` document the sample construction and held-out evaluation. A research classifier was trained in memory; no model artifact was retained, no model registry entry or production pointer was changed, and there is still **no user-facing diabetes ML prediction**. The NHANES candidate row in `ml-service/data/datasets.json` now records the verified file URLs, hashes, target, features, cohort, and use limits. The result is not clinical validation.

Phase 2 ML-service verification: **38 passed, 0 failed**, with two existing dependency/runtime warnings. The four downloaded XPT files were removed from the temporary directory after the aggregate report was generated. The trained estimators were not serialized. `models/current.json` still points to the original ILPD liver model, and `models/registry.json` still contains only that liver model.
