# Medical report interpretation: audit and improvement plan

Date: 2026-10-19. Scope: **audit and planning only.** No production code, model artifact, API route, UI, dependency or configuration was changed, and nothing was committed. Evidence below is from reading the code and tests, plus four read-only probes run through the existing parser, rule engine and validator (results quoted in section 4). Paths are relative to the repository root.

Product decision recorded here: HealthNova AI interprets what a report prints (value, unit, range, flag) and explains it cautiously. It does not diagnose. The Random Forest liver model stays labelled experimental and separate from this pipeline; this document does not recommend switching or removing it.

## 1. Executive summary
- The interpretation pipeline is already deterministic and conservative: printed range first, printed flag second, labelled adult default last; implausible, ambiguous, conflicting and unit-assumed values are flagged rather than hidden; findings are "possible", never "confirmed"; Gemini only explains, and its text is validated and replaceable by rule-based text.
- Real gaps found (details in section 4): **(1)** when a report prints several ranges (male/female, adult/child) the parser silently takes the first one; **(2)** the AI-text validator checks only decimals and numbers of 3+ digits, so an invented two-digit number passes; **(3)** the "critical/marked" severity cut-offs and urgent-finding triggers are fixed numbers in code with no cited source or clinician sign-off; **(4)** no page or location evidence is kept; **(5)** scanned PDFs have no local OCR, and the Gemini fallback sends the whole report file to an external service; **(6)** the only accuracy evidence is on synthetic reports: the real-world evaluation harness exists but contains zero real reports.
- No real-world benchmark exists yet. Section 5 proposes how to build one; no result is claimed.
- Safest next step: Phase 1 (section 7), small, test-first fixes for gaps 1 and 2 plus a documented source for gap 3, before any new feature.

## 2. Current architecture (verified)
| Stage | Where | Behaviour found |
|---|---|---|
| Upload | `backend/routes/reportRoutes.js` | multer disk storage; `fileSize` limit 10 MB; `fileFilter` accepts MIME `application/pdf`, `image/jpeg`, `image/png` only; auth required (`router.use(auth)`). |
| Type check | `backend/services/reportExtraction.js` `detectFileType` | Checks magic bytes (`%PDF-`, PNG, JPEG) instead of trusting the MIME type; otherwise `ReportFileError` (HTTP 422). Test: "empty, text, truncated, wrong-type and corrupt image files are rejected cleanly (422)" in `backend/tests/extractionBenchmark.test.js`. |
| PDF text | `extractPdfText` (pdf-parse `PDFParse`) | Text layer only; password-protected and damaged PDFs give a clear 422. Page separators are **stripped** (`.replace(/\n-- \d+ of \d+ --\n/g, '\n')`), so page numbers are lost; only `pages` (count) is kept. Output capped at `MAX_TEXT_CHARS = 100000`. |
| Scanned PDF | `extractReportText` | `method: 'pdf-no-text-layer'` with a warning when the text layer has fewer than 10 non-space characters. **No local OCR for PDFs.** `analyzeReport` (`backend/services/reportAnalysis.js`) falls back to `transcribeReportWithGemini` only if no measurements were parsed and Gemini is enabled. |
| Image OCR | `extractImageText` (tesseract.js, `'eng'` only, plus Jimp) | Image must decode first (Jimp). Two passes (plain, and upscaled/binarised with rows rebuilt from word boxes); the pass that yields the most recognised measurements wins. Confidence stored as `ocrConfidence`; warning below 60. No explicit rotation/deskew step was found in the code. |
| Row parsing | `backend/services/labParser.js` `parseLine`, `parseReportText` | Starts-of-line alias match against `ALIAS_INDEX`; handles wrapped names (`joinWrappedRows`), two results per line (`splitResultsOnLine`), urine context remap, qualitative results, `<`/`>` comparators, decimal comma and thousands separator (`parseNumber`, with `ambiguousNumber` flag). Keeps `rawLine` (the normalised source line) per result. |
| Units | `labParser.toCanonical`, `labCatalog.js` (`units`, `guess`, `plausible`) | Known unit → explicit factor to the canonical unit. No/unknown unit → tries `guess` factors and keeps the first plausible one, flagged `unitAssumed`; none plausible → `implausible`. |
| Duplicates | `parseReportText` | First occurrence kept; a repeat with a different value or unit is recorded in `conflicts` and surfaced as a warning and a `conflicting-duplicate` review reason (`reviewReasonsFor`). |
| Patient details | `parsePatientDetails`, `backend/services/patientName.js` | Age and sex by several header patterns; months/weeks/days converted to years. Pregnancy status is **not parsed anywhere** (the only mention is a caveat sentence in `reportAnalysis.js` limitations). |
| Range choice and status | `backend/services/clinicalRules.js` `evaluateMeasurement` | Order: printed range (inclusive limits: `> high` high, `< low` low) → printed H/L flag → default adult range (`default-adult`, sex-specific via `pickDefaultRange`, widest range when sex unknown) → none. Printed range ignored when it is more than 100× off the value's scale (`rangeIgnored`). Printed flag that disagrees with the printed range sets `flagConflict` (the printed range wins). Under-18s get **no** default range (`minorWithoutRange`). |
| Findings | `clinicalRules.deriveFindings`, `evidenceContext.js`, `primaryCondition.js` | Rule-based, per-finding supporting/contradictory/missing evidence; status `suspected` or `requires-confirmation`, never confirmed. |
| Explanation | `backend/services/reportAI.js` | `buildReportPrompt` sends report type, **age and sex only** (no name), the described values and the rule findings. `systemInstruction` forbids diagnosis, medication advice and reassurance. `validateAIExplanation` rejects banned phrases and numbers not in the data; any failure → rule-based text (`generateReportExplanation` outcomes: generated / rejected / unavailable / disabled). |
| Experimental ML | `backend/services/mlClient.js`, `ml-service/` | Separate; runs only for supported liver panels; independent of the rule engine and of `primaryCondition.js` (asserted in `backend/tests/primaryCondition.test.js`). |

## 3. Capabilities versus gaps
| Question | Verdict | Evidence |
|---|---|---|
| Missing/unreadable values invented? | No | `analyzeReport` returns `insufficientInformation`; test "garbage, unreadable text and OCR-style fragments never produce invented values". |
| Missing unit | Assumed from the analyte's usual units, flagged | `unitAssumed`, warning in `reportAnalysis.js`, review reason `unit-assumed`. Note: it is still an inference; classification proceeds. |
| Incompatible unit (known unit for another quantity) | Value is converted only if the unit is in `analyte.units`; an unrecognised unit falls back to the unit-guess path | `toCanonical`. Risk noted in 4.5. |
| Several ranges on one test | **First one wins, silently** | Probe 4.1. |
| Age/sex-specific ranges | Used only for the built-in default ranges; printed multi-ranges not matched to the patient | `pickDefaultRange`, probe 4.1. |
| Pregnancy, lab- or method-specific defaults | Not supported | No pregnancy parsing; default ranges are "typical adult" (`labCatalog.js` header comment). |
| Boundary handling | Inclusive (value equal to a limit is normal) | `clinicalRules.js`; test "values exactly on a reference limit are normal, not abnormal". |
| Urgent findings | Rule-driven, shown in a banner independent of the AI text | `ReportAnalysisView.jsx` `urgentFindings`; tests "critical vitals are flagged urgent", "potentially critical values are escalated as urgent". The AI validator does **not** check that urgent findings are mentioned or not contradicted (reasoning in 4.3). |
| Page/location evidence | Line text only; no page, no bounding box | 2 above. |
| Languages | English only (Tesseract `'eng'`, English aliases). Non-English reports are not detected and are not reported as unsupported | `reportExtraction.js`, `labCatalog.js`. |
| Rotated, blurry, multi-page images | A single image only; no rotation handling; low-confidence warning only | `extractImageText`; "rotated" appears only as a label tag in the real-world schema. |

## 4. Risks and bugs (with evidence)
Probes were run with `node` against `labParser.parseLine`, `clinicalRules.evaluateMeasurement` and `reportAI.validateAIExplanation`; nothing was written to the repository.

1. **Several printed ranges, first one used (correctness).** Line `Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5` gave `low`, range `13.0 - 17.0 (report)` for **both** a male and a female patient. For a woman, 12.5 g/dL is within the printed female range, so this is a false abnormal result. Cause: `parseReferenceRange` returns the first `a - b` match in the tail. A line with `Adult 0.7 - 1.3 Child 0.3 - 0.7` likewise uses the adult range regardless of age.
2. **AI validator misses small invented numbers (correctness).** With `ALT 48 U/L 7 - 40`, text saying "ALT is 58" passed (`ok: true`); "ALT is 481" was rejected. `validateAIExplanation` only checks numbers that contain a decimal point or have 3+ digits, and it whitelists fixed `GUIDELINE_NUMBERS`.
3. **Unsourced critical thresholds (safety).** `clinicalRules.js` has a `SEVERITY` table (e.g. potassium critical 3.0 / 6.0, sodium 125 / 155, glucose 54 / 400, SpO2 90) and urgent triggers (e.g. `c.val(k) > 400`, `c.below('spo2', 92)`, platelets `< 20000`) that carry no citation or clinician sign-off in the code. `docs/PIPELINE-EVALUATION.md` and `backend/docs/DATASETS.md` cite guidelines for some rules (ADA, KDIGO, ACC/AHA, WHO, qSOFA) but not for these cut-offs. Also, severity and finding wording can disagree: `Hemoglobin 9 g/dL` evaluated as `low` with severity `mild` (percentage-deviation rule) while the anaemia rule labels `hb < 10` as "moderate".
4. **Validator does not protect urgency (safety).** The urgent banner comes from rules, so a bad explanation cannot hide it. But the validator does not require the explanation to advise care when urgent findings exist, nor reject text that downplays them (the banned-phrase list covers some reassurance wording only).
5. **Assumed units still classify (correctness).** `Glucose Fasting 300 70 - 100` (no unit) was classified `high/marked` with `unitAssumed: true`; `Platelet Count 90 L 150 - 410` assumed ×1000. These are flagged, which is good, but classification and severity proceed on an inferred unit. For analytes with two plausible scales (e.g. glucose mg/dL vs mmol/L) the first plausible guess wins.
6. **Privacy surface (security).** The upload is stored on disk under `backend/uploads` and the full extracted text is stored in MongoDB (`Report.extractedText`, selected explicitly in `getReport`), including any patient identifiers on the report. `transcribeReportWithGemini` sends the **entire** file (base64) to Google when local reading finds nothing; the explanation prompt sends only age/sex and values (verified in `buildReportPrompt`). No consent prompt for the transcription fallback was found in the code reviewed.
7. **No real-world evidence (process).** `backend/evaluation/real-world/data/labels` and `reports` are empty and the saved result files in `data/results/` report `reports: 0, labs: 0` with percentages withheld. The existing quantitative evidence is the synthetic benchmark in `docs/PIPELINE-EVALUATION.md`, which that document itself says is not clinical validation.
8. **Page-loss for review (usability).** Because page markers are removed and only normalised lines are kept, a multi-page report cannot show the reviewer which page a value came from.

Existing tests (from reading and the last run in this session): backend 180 tests, 178 pass, 2 skipped (opt-in live Gemini and live ML integration); `ml-service` 28 pass; frontend 52 pass. Key suites: `backend/tests/extractionBenchmark.test.js`, `reportPipeline.test.js`, `realWorldWorkflow.test.js`, `reviewAndPublish.test.js`, `geminiExplanation.test.js`, `aiExplanationRobustness.test.js`, `mlClient.test.js`, `primaryCondition.test.js`. Evaluation scripts: `backend/tests/benchmark/{generate,run,evaluate}.js` (synthetic) and `backend/evaluation/real-world/{cli,runner,metrics,screen,schema,publish}.js` (real-report harness: hash-based 40/60 dev/final split, identifier screening, results withheld below n = 30).

## 5. Proposed interpretation pipeline
A. **Extract with evidence.** Keep the per-page text (retain the page separators as structured `{page, lines[]}`), store for each result the page and source line; keep OCR word confidence per line where available.
B. **Structured result.** `{ testNameOriginal, value, comparator, unitOriginal, printedRange(s)[], printedFlag, page, line, ocrConfidence, extractionNotes[] }`. The original strings are never overwritten.
C. **Name normalisation** to a catalog key kept alongside the original wording; unmatched names stay as "not interpreted" lines (already reported via `unrecognised`).
D. **Units.** Convert only through explicit entries in the catalog; a missing unit must not be silently resolved. Proposed: classify with an assumed unit only when exactly one catalog unit gives a plausible value **and** a printed range is in the same scale; otherwise mark `unclassified` with the reason.
E. **Ranges.** Prefer printed ranges. If several are printed, select by the patient's printed sex/age band; if the band cannot be matched, mark `unclassified (several ranges, patient group unclear)` and show the printed ranges. Use a fallback range only when provenance, unit, method and patient context are appropriate; otherwise `unclassified` with a reason. No pregnancy-specific interpretation unless pregnancy is stated and a documented range exists.
F. **Status.** low / within / high only when value and range are reliable and in the same unit; inclusive limits stay explicit and tested; comparator values (`<5`, `>100`) handled by explicit rules.
G. **Explanation** is generated only from the verified structured data, restates each flagged result's value and range from the data (not from the model), and always states that a high or low value does not by itself establish a diagnosis.
H. **Uncertainty.** Ambiguous items are shown with the original wording and a "check the original report" action; the system never guesses silently.
**Urgent findings.** Thresholds must come from a named, approved source (a clinical guideline or the laboratory's own critical-value list) reviewed and signed off by a clinician, stored with the source in code or data, and versioned. When a report prints its own critical flag it takes precedence. The generated explanation can never lower, remove or contradict an urgent flag: urgency text is produced by rules, and the validator should reject explanations that omit it or downplay it.

## 6. Evaluation plan (all thresholds are proposals to be agreed before any test is run; nothing here is a result)
Common rules: only de-identified, authorised reports (authorisation and de-identification recorded per report, as `backend/evaluation/real-world/schema.js` already requires); files are never sent to external services without authorisation; the final split is chosen by hash before labelling (existing `splitFor`), labelled blind to system output, and opened once per code version.

| # | Evaluation | Dataset and permissions | Size (proposed) | Ground truth | Metrics | Proposed acceptance (to agree) | Limitations |
|---|---|---|---|---|---|---|---|
| 1 | Text extraction / OCR | Authorised de-identified reports: digital PDF, scanned PDF, scans, phone photos, rotated, multi-page; several laboratories | >= 300 reports, >= 60 per format, >= 10 laboratories | Two reviewers transcribe printed text lines for sampled regions | Character error rate; share of result lines found; per-format breakdown | Per-format targets agreed first; scanned/photo reported separately | Costly to transcribe; sample of regions only |
| 2 | Name / value / unit / range extraction | Same reports | >= 3,000 results | Reviewer fills the label file from the document (`blankLabel`), adjudicated | Per-field exact-match rate: detection, value, unit, printed range, full record, with 95% Wilson intervals; abstention rate reported separately and never counted correct (existing `metrics.js`) | Full-record exact match and a **zero-tolerance rate for wrong value with confident status** to be agreed | Out-of-catalog tests excluded and counted (coverage metric already exists) |
| 3 | Low/normal/high classification | Same results | >= 1,000 abnormal and >= 1,000 normal results | Clinician status per result from the printed range/flag (`clinicianStatus`) | Sensitivity, specificity, abstention rate, false-reassurance rate (abnormal called normal) with intervals | Sensitivity and specificity targets and a ceiling on false-reassurance to agree; sample sizes give about +/-2 points at 95% for rates near 95% (about 450 results per class for +/-2) | Printed flag can itself be wrong; reviewers may disagree (report kappa) |
| 4 | Explanation correctness | Explanations generated for the evaluation reports, both Gemini and rule-based text | >= 300 explanations | Automatic check: every number and test named appears in the structured data; clinician rubric on a sample (accuracy, completeness, tone, no diagnosis, no medication advice) | Unsupported-claim rate, invented-number rate, banned-wording rate, clinician-rated correctness | Unsupported-claim and invented-number targets to agree (expected near zero) | Clinician rating is subjective; run with and without Gemini |
| 5 | Missing / ambiguous / unit-mismatch handling | Real reports plus a labelled **edge-case set** made by controlled edits of authorised reports (units removed, decimals shifted, duplicate and conflicting rows, several ranges per test) | >= 40 cases per edge type | Expected behaviour specified before testing (flag, `unclassified`, or reject) | Correct-handling rate per edge type; silent-wrong-classification count | Zero silent wrong classifications on this set | Edited reports are test fixtures, not real prevalence; not used for accuracy claims |
| 6 | Urgent findings and false reassurance | Reports with clinician-labelled critical values (sourced from the lab's own critical flags or approved guidance) | As many as can be obtained; rare, so plan for >= 300 critical results (rule of three: zero misses in 300 bounds the miss rate below about 1% at 95%) | Clinician labels critical/urgent from approved guidance | Miss rate (critical not flagged urgent), over-alert rate, explanations that omit or downplay urgency | Miss rate target to agree with clinicians; zero explanations may downplay an urgent flag | Critical results are rare; may need enrichment from multiple labs |
| 7 | End-to-end | A held-out final split of whole reports | >= 200 reports | Clinician review of the final output against the report: any wrong value, wrong status, missing warning, unsupported claim or unsafe wording | Share of reports with zero material errors (95% interval); error taxonomy; time-to-review | Target to agree; any urgent-miss blocks release | Reflects only the laboratories and formats in the sample |

**Current state:** no suitable real-world benchmark exists in the repository (section 4, item 7). Proposed creation steps: (a) written authorisation and a de-identification procedure; (b) collect reports from multiple laboratories and formats; (c) run the existing identifier screen (`backend/evaluation/real-world/screen.js`) and clinician-verified labelling with two reviewers; (d) fix the dev/final split by hash before labelling; (e) freeze the code hash before the final run.

## 7. Phased implementation plan (not started)
| Phase | Goal | Files likely to change |
|---|---|---|
| 1 (safest first) | Fix multi-range selection (match printed sex/age bands, else `unclassified`); extend the AI validator to check all numbers and require/preserve urgent wording; record source and sign-off for every critical threshold | `backend/services/labParser.js` (`parseReferenceRange`), `backend/services/clinicalRules.js` (`evaluateMeasurement`, `SEVERITY`, urgent rules), `backend/services/reportAI.js` (`validateAIExplanation`), `backend/services/reportAnalysis.js` (review reasons), tests: `backend/tests/extractionBenchmark.test.js`, `reportPipeline.test.js`, `geminiExplanation.test.js`; docs: `backend/docs/DATASETS.md` |
| 2 | Evidence and review UX: keep page + line per result; show "check original" with page; `unclassified` state with reasons | `backend/services/reportExtraction.js`, `labParser.js`, `backend/models/Report.js`, `frontend/src/components/ReportAnalysisView.jsx`, `frontend/src/styles/analysis.css`, `frontend/tests/reportUi.test.js` |
| 3 | Units: replace first-plausible-guess with the stricter rule in section 5D; unit-mismatch tests | `backend/services/labCatalog.js`, `labParser.js`, `clinicalRules.js`, tests |
| 4 | Input coverage: local OCR for scanned PDFs (page rendering), rotation handling, language detection with an "unsupported language" result; consent step before sending a file to Gemini for transcription | `backend/services/reportExtraction.js`, `reportAI.js`, `backend/package.json` (new dependency, reviewed separately), `frontend` upload page, tests |
| 5 | Real-world benchmark: collect, screen, label and run (section 6); publish only eligible final-split results | `backend/evaluation/real-world/*`, `docs/PIPELINE-EVALUATION.md`; no change to the Performance Metrics UI contract |
| 6 | Optional: pregnancy and age/sex/method-specific ranges where a documented source exists | `labCatalog.js`, `parsePatientDetails`, tests |

## 8. Regression-test plan
- Keep all existing suites green after every phase: backend `node --test tests/*.test.js`, frontend `npm test`, `ml-service` `pytest`, plus `npm run build`.
- Add test-first cases for each item in section 4 (for example the female haemoglobin line above must be within range; "ALT is 58" must be rejected; a missing-unit glucose must follow the section 5D rule).
- Freeze the synthetic benchmark tiers (`backend/tests/benchmark/run.js`) and compare before/after; never re-tune on the held-out tiers.
- Assert unchanged behaviour of the experimental ML path (`backend/tests/mlClient.test.js`, `ml-service/tests/test_ml.py`).
- Add a "no hardcoded accuracy figure" check across `frontend/src` and backend copy.

## 9. Privacy and security considerations
- Evaluation data must be authorised and de-identified; the evaluation data folder is git-ignored (asserted by the test "the data folder is git-ignored so reports and labels are never committed"). Verify the same for `backend/uploads` and `backend/.cache`.
- Decide and document retention for uploaded files and `extractedText` (currently kept until the user deletes the report, `deleteReport` removes the stored file); consider encryption at rest and minimising stored identifiers.
- Transcription via Gemini sends the whole file: make it opt-in per upload with a clear notice, or remove it for identifiable reports.
- Logs: existing tests assert that logs contain ids, statuses and counts only (`aiExplanationRobustness.test.js`, `extractionBenchmark.test.js` privacy test); keep them.
- The Gemini prompt carries age and sex only; keep names and identifiers out.

## 10. Rollback strategy
- One phase per branch; each phase behind a feature flag where it changes classification (for example `STRICT_RANGE_SELECTION`), default off until its tests and benchmark comparison pass.
- Reports store `analysisVersion`/`engineVersion` (`ANALYSIS_ENGINE_VERSION` in `reportAnalysis.js`); bump it per phase so old saved analyses stay readable and a rollback only needs a code revert and flag off.
- No model artifact or `ml-service/models/current.json` change is part of these phases.

## 11. Evidence needed before any production release of changed behaviour
1. All suites above green; synthetic benchmark not worse than before on every metric.
2. For classification changes, a before/after diff on the labelled edge-case set showing zero new silent misclassifications.
3. For urgent logic, a documented source and clinician sign-off for each threshold, and zero urgent misses on the labelled critical set.
4. Real-world final-split results (section 6) with sample sizes, intervals and acceptance criteria agreed in advance; until then the website must keep saying real-world performance is not established.
5. A privacy review of the Gemini transcription path and data retention.

## 12. Unknown or untested (as of this audit)
- Real-world accuracy of extraction, classification and explanations (no real reports exist in the repo).
- OCR quality on rotated, blurry or multi-page images (no tests found for rotation; tests cover decimal loss and corrupt files).
- Behaviour with non-English reports.
- Whether `backend/uploads` is git-ignored and how it is protected at rest (not verified here).
- Live Gemini behaviour (the two live tests are skipped without credentials).
