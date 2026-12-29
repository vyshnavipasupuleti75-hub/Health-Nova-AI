# Data and validation plan for the liver classifier (proposal, 2026-10-19)

Status: **assessment only.** No dataset below has been downloaded or integrated, and no production code, model artifact, API, UI or configuration was changed. Source facts were read from the UCI / PhysioNet / CDC pages on 2026-10-19; anything not stated on those pages is marked "verify".

## 1. What the audit established
From `FINAL_REPORT.md` / `model_comparison.json`: on 456 development rows, six model families reach at best ~71% accuracy (majority baseline 71.1%) and ROC-AUC ~0.73; the deployed Random Forest scored 65.8% on its untouched 114-row test split. Differences between models are inside the fold noise. The limit is the data and the label, not the algorithm.

## 2. Are the nine ILPD features and the label adequate?
**No, not for the intended use.**
- **Label:** "liver patient / non-liver patient" is a coarse, loosely defined target. It does not say which disease, its severity or how it was established, so even a perfect classifier could not tell a user anything diagnostic. The cause (fatty liver, viral hepatitis, alcohol, cirrhosis) is invisible to it.
- **Features:** age, sex, total/direct bilirubin, ALP, ALT, AST, total protein, albumin. Missing items that carry most of the discriminating signal in practice: GGT, platelet count, INR/PT, and clinical context (alcohol, viral serology, BMI/diabetes). Noting that the rule engine already interprets these values against reference ranges, the model adds little beyond it.
- **Size and provenance:** 583 rows (570 after de-duplication), one region (Andhra Pradesh), no patient identifier (patient overlap between splits cannot be ruled out), ages above 89 capped at 90.
- **Conclusion:** keep the model labelled an experimental pattern match (as now); do not tune it further on ILPD.

## 3. Candidate datasets (none integrated)
| Dataset | Verified facts | Fit for this task | Main limitations |
|---|---|---|---|
| **HCV data**, UCI #571 | 615 patients; CC BY 4.0; target Category: 0 blood donor, 0s suspect donor, 1 hepatitis, 2 fibrosis, 3 cirrhosis; features incl. ALB, ALP, ALT, AST, BIL, CHE, CHOL, CREA, GGT, PROT, age, sex; missing values in ALB, ALP, AST, CHOL (page table truncated, others may be affected); Lichtinghagen, Klawonn, Hoffmann; paper Hoffmann et al. 2018 | Better-defined, multi-class (disease stage vs healthy donors). Includes GGT. | Still only 615 rows; no class counts on the page (known to be dominated by donors - verify by inspection); donors vs patients is an easy contrast that overstates clinical performance; needs CHE (cholinesterase), rarely on a routine report; page states no limitations. |
| **Cirrhosis Patient Survival (Mayo PBC)**, UCI #878 | 418 patients; CC BY 4.0; 1974-84 Mayo Clinic primary biliary cholangitis study, 312 trial + 106 non-trial; target = survival status | A prognosis task for one disease, not a screening task. | 1970s cohort, single clinic, untraceable patients, title (cirrhosis) differs from provenance (PBC). Not suitable for the screening goal. |
| **NHANES** (US CDC/NCHS) | Continuing national survey from 1999; Demographics, Examination, Laboratory, Questionnaire files; subject to a CDC Data User Agreement (terms are on a linked page - read before use) | Large (tens of thousands of participants per cycle), population-based, real routine lab panels incl. ALT/AST/GGT/bilirubin/albumin/platelets. Best source for distributions and external reference intervals. | No diagnosis label on the pages read. Liver-specific outcomes (e.g. elastography-based steatosis/fibrosis) exist only in some cycles - **verify per cycle** in the Examination documentation. A label derived from them is a research definition, not a clinical diagnosis. US population only. |
| **MIMIC-IV** (PhysioNet) | Credentialed access; CITI training + signed Credentialed Health Data DUA; derived datasets/models treated as sensitive; ~365k patients, lab results in the hosp module | Large with ICD codes (liver diagnoses) and many labs. | Hospital/ICU population (sicker than screening users), ICD-code labels are billing labels with known noise, access takes time, models derived from it carry sharing restrictions. |
| **UK Biobank** (not checked in this session) | Access by application and fee - verify | Large cohort with liver labs and linked outcomes | Application/approval required; verify terms. |
| **Excluded** | Kaggle uploads with unclear provenance or synthetic content; BUPA liver-disorders (alcohol-intake task, different label); Pima/diabetes sets | - | Unclear licence or provenance, or not the same task |

**Honest expectation:** no public dataset above directly supplies "large, multi-site, routine-lab, clinician-confirmed diagnosis". The realistic options are (a) a staged research label from NHANES or MIMIC-IV, or (b) a prospectively collected local set of reports with a clinician-assigned diagnosis. Neither guarantees 92%.

## 4. Reproducible training and external-validation design
1. **Define the target first** (written before looking at any results): one disease or a clearly defined composite (e.g. "chronic liver disease with ICD-coded diagnosis", or "advanced fibrosis by elastography"), with index date and exclusion rules. Record the definition in the model card.
2. **Freeze a final test set before any modelling.** Split by *patient* (or by site/cycle), never by row. Hash the file list; commit the hash; the test file is read exactly once, by a script that refuses to run twice for the same model version.
3. **External validation set:** a separate source from training (e.g. train on MIMIC-IV, validate on NHANES-derived labels or a local clinic cohort; or train on some NHANES cycles and test on later ones). Report both internal-test and external results.
4. **Leakage controls:** patient-grouped splits (`GroupKFold`); no features derived from the label or from post-diagnosis tests (e.g. medications, ICD-adjacent notes); impute/scale inside the pipeline; de-duplicate; check near-duplicates; time-based split when dates exist; record the dataset hash and the code commit in the model card.
5. **Modelling:** nested CV on the development partition only (same method as `scripts/audit_and_compare.py`), candidates: logistic regression, gradient boosting/XGBoost, random forest, SVM; calibrate (isotonic/Platt) on a validation partition; choose the operating point on validation for a stated clinical goal (e.g. recall >= 90% with the specificity cost shown).
6. **Metrics:** ROC-AUC and PR-AUC, balanced accuracy, recall/specificity/PPV/NPV at the chosen threshold, calibration curve and Brier score, confusion matrix, 95% bootstrap CIs, subgroup results (sex, age band, site), and always the majority-class baseline beside accuracy.
7. **Promotion rule:** replace the deployed model only if the new model beats the deployed one on the frozen internal test **and** the external set, with intervals that do not overlap the baseline, and passes the safety checks in section 6.

## 5. Separate evaluation plans for the four components
| Component | Gold standard | Metrics | Where it lives |
|---|---|---|---|
| **ML classifier** | Clinician-verified or registry-defined labels (section 4) | As section 4; no result reported without baseline and CI | `ml-service/` |
| **Lab-value extraction** (PDF text, OCR, units) | De-identified real reports with values hand-keyed by two people, disagreements adjudicated | Per test found, exact value, exact unit, printed range, full-record accuracy, with 95% intervals; separate figures for digital PDF vs scanned/photo | existing `backend/evaluation/real-world/` harness and `Performance Metrics` card |
| **Reference-range interpretation** (high/low/normal, severity, condition rules) | Clinician labels of abnormal/normal per value and of each flagged condition | Sensitivity and specificity of abnormal detection; precision/recall of condition findings; abstention rate; check that reports without ranges are marked "typical adult range" | same harness; `clinicalRules.js` benchmark tests |
| **AI-generated explanations** | Clinician rubric review of a sample, plus automatic checks | Fraction with no new values/diagnoses (automatic: every number in the text must exist in the report), banned-wording filter pass rate, clinician-rated correctness and clarity, rate of fallback to the local explanation | `reportAI.js` tests; clinician review sheet |

## 6. Safety requirements (must hold before any model result is shown)
- Model output is always worded as a pattern match ("resembles the group labelled liver patient in dataset X"), never a diagnosis or a probability of disease; the existing score meaning text stays.
- No accuracy figure on the website unless it comes from a frozen test or external set stored in a versioned model card, shown with dataset name, n, date, baseline and interval. The 92% target must not appear in code, copy or marketing.
- If a required feature is missing, unreadable, unit-ambiguous or out of range, the model returns nothing (already enforced); values are never imputed for a user.
- The classifier never changes the rule-engine findings, risk level or urgent warnings; urgent findings always take precedence.
- Out-of-scope reports (no liver tests, paediatric, pregnancy, known liver disease on treatment) produce no model output.
- Model card and UI must state intended use, population, known gaps and "not clinically validated" until independent clinical evidence exists.
- Automated tests assert: no hardcoded percentage in `frontend/src` or backend copy; no "confirmed/diagnosis" wording from model output; the metrics endpoint serves only published, eligible evaluations.

## 7. Implementation plan (not started; files that would change)
**Phase 0 - decisions (no code):** choose the target definition and data source; start access requests (MIMIC-IV credentialing, CDC DUA review).
**Phase 1 - data pipeline** (`ml-service/`): new `hn_ml/datasets/<source>.py` loaders with provenance/licence checks; changes to `hn_ml/schema.py` (feature list, units, ranges), `hn_ml/data.py` (group-aware cleaning), new `scripts/freeze_test_set.py`, `data/raw/SOURCE.md` per dataset.
**Phase 2 - training/validation:** `hn_ml/train.py` (patient-grouped split, calibration, operating-point selection, external-set evaluation), `hn_ml/evaluate.py` (PR-AUC, calibration, subgroup metrics), `hn_ml/features.py` (new features only if present in routine reports), `scripts/audit_and_compare.py` (parametrise by dataset), tests in `ml-service/tests/test_ml.py`.
**Phase 3 - serving:** only after the promotion rule is met: `hn_ml/predict.py` and `hn_ml/service.py` (new feature contract, model card fields), new versioned artifact directory under `ml-service/models/` (old artifact kept; `current.json` flipped last).
**Phase 4 - backend/UI integration:** `backend/services/mlClient.js` (feature extraction for added tests, scope checks), `backend/tests/mlClient.test.js`, `backend/docs/DATASETS.md` (replace the "no ML model" status), `frontend/src/components/ModelPerformance.jsx` / `utils/modelPerformance.js` / `MlPredictionCard.jsx` (currently unmounted on the report page) - show dataset, n, date, definitions only from the model card; matching tests in `frontend/tests/`.
**Phase 5 - real-world checks:** extend `backend/evaluation/real-world/` for extraction/range/condition metrics and an explanation-review sheet.

## 8. Next steps, data requirements and success criteria
1. Decide the clinical question and target with a clinician; write it down.
2. Request MIMIC-IV access (credentialing + CITI) and read the CDC data user agreement; inspect NHANES liver-related files per cycle. In parallel, download and inspect HCV (#571) only as a small methodological check (class counts, missingness), not as production data.
3. Collect or obtain de-identified real reports with clinician-assigned diagnoses (consented, ethics-approved) for external validation and for extraction evaluation.
4. Minimum data to make any accuracy claim credible: thousands of patients, multiple sites, patient-level IDs, a documented label process, and at least a few hundred positive cases in each held-out set (sets of ~100, like the current test split, give intervals of about +/-9 points).
5. **Success = measured, not targeted:** classifier beats the majority baseline on the frozen test and external sets with CIs excluding it; AUC and calibration reported; sensitivity target met at a disclosed specificity cost; extraction full-record accuracy and abnormal-detection sensitivity reported separately; explanation audit shows zero invented values. If the numbers fall short, the website keeps reporting them as they are, and 92% remains a target, not a claim.
