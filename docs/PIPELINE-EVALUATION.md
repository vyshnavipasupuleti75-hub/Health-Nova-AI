# Medical report pipeline: audit and evaluation

Research / engineering evaluation on **synthetic** reports. It shows that the software reads and rules-checks what is printed
on a report correctly. It is **not** a clinical validation, and nothing here shows the system can diagnose patients.

## 1. Pipeline audit

| Stage | Where | State |
|---|---|---|
| Upload and validation | `routes/reportRoutes.js`, `reportExtraction.detectFileType` | PDF/JPG/PNG only, 10 MB limit, real file signature checked. Wrong type now returns 400 (was 500). |
| Text extraction | `reportExtraction.js` | PDF text layer via pdf-parse; images via local Tesseract OCR (2 passes). Corrupt images are now rejected with 422 before OCR. Scanned PDFs without a text layer need the optional Gemini transcription. |
| Value extraction | `labParser.js`, `labCatalog.js` | Name, value, comparator, unit, printed range, flags. Handles SI/conventional units, decimal commas, thousands separators, two results per line and wrapped names. |
| Unit normalisation | `labCatalog.normaliseUnit`, `toCanonical` | Conversion to one canonical unit per test; unit assumed (and flagged) when none is printed. |
| Range interpretation | `clinicalRules.evaluateMeasurement` | Printed range first, then printed flag, then labelled adult default (sex-specific). Not applied to under-18s. |
| Findings | `clinicalRules.deriveFindings` | Guideline-threshold rules (ADA, KDIGO, ACC/AHA, WHO). Critical values escalate to urgent. |
| Evidence context | `evidenceContext.js` (new) | Per finding: classification, status, supporting values, contradictory results, missing evidence. |
| Primary condition | `primaryCondition.js` | Ranked by urgency, evidence strength, severity; never from the ML models. |
| ML liver estimate | `ml-service`, `mlClient.js` | Separate experimental estimate for liver panels only. Not used for the summary or the primary condition. |
| AI explanation | `reportAI.js` | Gemini, validated against the extracted values; cannot change values or add diagnoses; rule-based text is the fallback. |
| Storage / API / UI | `reportController.js`, `ReportAnalysisView.jsx` | Per-user storage; extracted source text kept separate from the interpretation. |

## 2. Defects found by the tests and fixed

| # | Defect | How it was found | Fix |
|---|---|---|---|
| 1 | **A truncated/corrupt PNG or JPEG crashed the whole backend process** (uncaught OCR worker error) | Edge-case probe | Image must decode before OCR; otherwise 422 |
| 2 | "T. Bilirubin" and "Serum Vitamin B12" not recognised (22 of 1,229 benchmark values missed) | Benchmark | Aliases added |
| 3 | "Ref:" label was read as part of the unit (`x10^3/uL Ref:`) | Benchmark | Unit parsing stops at range labels |
| 4 | Two results on one line: the second was lost and its range attached to the first | Stress benchmark | Lines split where both halves parse |
| 5 | A wrapped name (`LDL` / `Cholesterol: 147`) read the fragment as **total** cholesterol, a wrong test | Stress benchmark | Wrapped rows joined when that changes the identified test |
| 6 | Patient sex not read from "(F, 45 years)" or "Sex/Age: Female / 34 Y" (decides the reference range) | Stress benchmark | Patterns added |
| 7 | "Age: 6 Months" was read as 6 years | Probe | Months/weeks/days converted to years |
| 8 | Adult ranges applied silently to children | Probe | Not applied under 18; warning shown |
| 9 | Two different results for the same test: the second was silently dropped | Probe | Warning lists both values |
| 10 | Printed "H"/"L" flag contradicting the printed range was silently ignored | Probe | Warning; the printed range decides |
| 11 | Result-like lines that matched no test (e.g. OCR "Hernogiobin 9.8") vanished | OCR check | Counted and reported for review |
| 12 | Unsupported file type returned HTTP 500 | Security test | Returns 400 |
| 13 | Upload response named the `GEMINI_API_KEY` variable in a status sentence | Security test | Wording made generic (no secret value was ever exposed) |
| 14 | Opposing results (low and high glucose) gave no conflict message | Benchmark review | Stated as conflicting evidence; status downgraded to "requires confirmation" |

Some early benchmark failures were flaws in the benchmark itself (unrounded truth values, implausibly low sodium values, and
reference-range conventions that legitimately differ such as LDL < 100 versus < 130). They were fixed in the generator, not in the app.
Three gold definitions were corrected after I reviewed dev failures: the truth is the printed (rounded) number, "liver enzymes" includes ALP as on a standard panel, and no-range reports avoid the zone where published reference conventions disagree.
These were made before the held-out tiers were run, and each is a stated rationale, not a search for a passing number; but readers should know the dev tier was used to refine the benchmark as well as the code.

## 3. Test data

`backend/tests/benchmark/generate.js` writes synthetic reports from a seed. No real patient data. The expected answer for each
test (name, printed value, unit, printed range) is what the generator printed; the expected abnormal label comes from the true value and
the range; expected conditions come from guideline thresholds applied to the true values (HbA1c ≥ 6.5 etc.), never from the parser output.

| Tier | Seeds | Reports | Values | Use |
|---|---|---|---|---|
| dev | 1000-1149 | 150 | 1,229 | finding defects |
| stress-dev | 3000-3149 | 150 | ~1,200 | finding defects (harder formats) |
| **held-out** | 900000-900149 | 150 | 1,175 (581 abnormal / 594 normal) | final, run once after the fixes |
| **stress-held-out** | 950000-950149 | 150 | 1,176 (556 / 620) | final, run once after the fixes |

Variation: 34 laboratory tests, conventional and SI units, sexes and ages 19-82, printed ranges / flags only / neither, six line layouts,
noise lines, decimal commas, thousands separators, "<" values, two results per line, wrapped names, five patient-header styles.
Plus 21 hand-written edge/robustness tests and real PDF round-trips (25 tests in `extractionBenchmark.test.js` in all, including the four benchmark gates).

## 4. Results

Before (dev tiers, before the fixes in section 2) and after:

| Metric | dev before | dev after | stress-dev before | stress-dev after |
|---|---|---|---|---|
| Test detected | 98.2% | 100% | 88.7% | 100% |
| Full record correct (name, value, unit, range) | 98.1% | 100% | 87.8% | 100% |
| Patient sex / age read | not measured | 100% | 84% | 100% |

Final, held-out (never inspected while fixing):

| Task | Held-out | Stress held-out | 95% CI (Wilson) | Baseline |
|---|---|---|---|---|
| Extraction, full record | 1,175 / 1,175 | 1,176 / 1,176 | 99.7% - 100% | n/a |
| Invented values from noise | 0 | 0 | | |
| Abnormal vs normal accuracy | 100% | 100% | 99.7% - 100% | always-normal 50.6% / 52.7%; trusting printed flags only 75.3% / 78.4% (recall 50% / 54%) |
| Abnormal precision / recall / specificity / F1 | 1 / 1 / 1 / 1 | 1 / 1 / 1 / 1 | | |
| Condition rules (7 conditions x 150 reports) | tp 128 fp 0 fn 0 | tp 127 fp 0 fn 0 | | |
| Groups: range printed / flag only / no range (default range) / female / male | 100% each | 100% each | | |

ROC-AUC is not applicable: these components are deterministic rules, not scored models.

**How to read these numbers.** 100% on synthetic held-out reports shows that the code is consistent with the
generator's formats and with the stated thresholds. It does not predict accuracy on real laboratory PDFs, whose layouts the generator does not cover.
The held-out set shares the generator's layout families; it tests unseen random draws, not unseen layouts.
The 92% target is met and exceeded for these deterministic tasks on this data, but it must not be quoted as real-world accuracy.

### OCR (image reports), small check
Four synthetic images (clean, rotated 4 degrees, blurred, low resolution) of a 4-test report. Results varied by image: 3 or 4 of 4 values read; none read wrongly **and used**:
a lost decimal point (HbA1c "84") was marked implausible and not interpreted, and misread names (e.g. "Hernogiobin") are now reported for review instead of vanishing.
Four images is a smoke test, not a benchmark; OCR accuracy on real phone photos is **not** established.

## 5. The ML liver model and the 92% target

`ml-service/scripts/model_ceiling.py` (train + validation only; the test split is never read), 456 records, 3 x 5-fold CV:

| Model | ROC-AUC | accuracy at 0.5 |
|---|---|---|
| Logistic regression | 0.735 | 0.629 |
| SVM (RBF) | 0.735 | 0.698 |
| Random Forest | 0.725 | 0.664 |
| Extra Trees | 0.743 | 0.662 |
| Gradient Boosting | 0.707 | 0.700 |
| XGBoost | 0.726 | 0.701 |

Always predicting "liver patient" scores 71.3%. Every standard model family lands at ROC-AUC 0.71-0.74, and even choosing the best threshold on the scored fold (an optimistic bound) reaches only about 0.74 accuracy.
**The ceiling comes from the data** (456 records, heavily overlapping lab distributions, no patient IDs so leakage cannot be excluded), not from model choice. 92% accuracy is not
achievable on this dataset by honest means, so the deployed model was not changed and no label or test split was altered. The model stays an experimental research estimate, shown separately and never used for the summary.

## 6. Security and reliability checks (live backend, two accounts)
23 of 23 passed: owner can read; another user gets 404 for read / save / delete of someone else's report, and does not see it in lists or the dashboard; no token and forged token give 401;
text disguised as PDF, empty file, corrupt PNG and an 11 MB file are rejected (4xx) with the server staying healthy; a valid upload still works afterwards; no secret appears in the response.
Logs contain no patient name or lab value (automated test). Secrets are not modified or printed anywhere.

## 7. Remaining limitations and risks
- Real-world layouts and scanned/phone-photo reports are not covered by a labelled corpus; expect lower accuracy than the synthetic figures. The next step is a small set of de-identified real reports labelled by a clinician.
- The rules cover common tests; unrecognised tests are reported but not interpreted. Paediatric, pregnancy and lab-specific ranges are not modelled beyond what a report prints.
- Condition rules apply guideline thresholds to single reports; they cannot weigh symptoms, history or medicines. Clinician review is always required.
- Gemini live verification is still unconfirmed (earlier runs hit quota/overload).
- Two results on one line are split only where both halves are recognised; a multi-column layout with unusual spacing may still be mis-read.

## 8. Running the tests
```
cd backend  && npm test                                   # includes the benchmark gates and the edge/robustness tests
node tests/benchmark/run.js dev|stress-dev|heldout|stress-heldout [--errors]   # full metrics
cd frontend && npm test && npm run build
cd ml-service && python -m pytest tests -q ; python scripts/model_ceiling.py     # ML (use scripts/dev-env.ps1 on this machine)
```

Next step: validation on real, de-identified reports: see [REAL-WORLD-EVALUATION.md](REAL-WORLD-EVALUATION.md) (workflow built; no real-world result exists yet).

## Update: manual-review marks and the patient-facing performance section
- Each extracted value now carries `reviewReasons` (unit assumed, implausible value, flag disagrees with printed range, test printed twice with different results, number readable two ways, printed range not usable, no child range, read from an image). The values table shows "Check original" with the reasons, and the report-level warnings repeat them. Nothing is silently settled.
- The Performance Metrics section no longer shows research-dataset or model figures. It shows published real-world results only (see REAL-WORLD-EVALUATION.md, section 9), or "Real-world performance not yet established".
- The experimental liver estimate card no longer shows a model name, version, dataset or raw score.
