# Real-world evaluation of report analysis

**Status: the workflow is built and tested, but no real-world result exists yet.** No de-identified real report was available, so
nothing has been measured on real documents and no real-world accuracy number is claimed anywhere. The synthetic benchmark
(`docs/PIPELINE-EVALUATION.md`, `backend/tests/benchmark/`) is unchanged and remains a measure of internal consistency only.

## 1. What is needed

| | Minimum for a usable estimate | Better |
|---|---|---|
| Verified reports in the **final** split | 100 | 300+ |
| Verified reports in the **dev** split | 40 | 100 |
| Distinct laboratories (layouts) | 5 | 10+ |
| Each difficulty tag (scanned PDF, phone photo, rotated, low quality, multi-result-per-line, no printed range, SI units) | 15 reports | 40 |
| Reports with reviewer-verified **condition** labels | 50 | 150+ |

Why these sizes: at about 92% accuracy a 95% interval is roughly +/-5 points with 100 independent reports' worth of tests and +/-3 with 300. Tests inside one
report are correlated, so intervals are computed by resampling **reports**, not tests, and are shown only when at least 10 reports contribute.
Every percentage is withheld when its denominator is below 30 (counts are still shown).

Only use reports you are **authorised** to use (patient consent or an ethics/organisational approval that covers this use).
Do **not** use `backend/uploads/`: it holds files uploaded through the running app and may contain real patients' reports.

## 2. Protocol

1. **De-identify** each report before it goes anywhere near this repository: remove name, date of birth, patient/lab/sample IDs, phone numbers, addresses,
   e-mail, referring doctor and signatory names, barcodes/QR codes, logos that name a person, photographs, stamps, and visible metadata (strip PDF author/title and photo EXIF).
   Keep age (in years) and sex, which the analysis needs, and keep the test table exactly as printed. Redact by covering and re-exporting, not by editing the text layer only.
2. Put the file in `backend/evaluation/real-world/data/reports/<reportId>.pdf|png|jpg`. `reportId` is a pseudonymous code (`R0001`), never a name or number from the report.
   The `data/` folder is git-ignored; never commit, e-mail or upload it.
3. `node evaluation/real-world/cli.js screen` scans each file's text, OCR text and metadata for identifier patterns. It prints only the **type and count** of anything found (never the text)
   and stores a hash of the exact file. A file that fails, or is changed afterwards, is never scored. A pass is necessary but not sufficient: a person must also confirm the visual de-identification.
4. `node evaluation/real-world/cli.js template R0001` writes a **blank** label. It deliberately contains no system output, so the reviewer works blind and is not anchored by the system.
5. A qualified clinician or laboratory professional fills the label **from the document** (section 3), then marks `review.status` `"verified"`. For at least 20% of reports (and every report in the final split if
   possible) a second reviewer labels independently; disagreements are resolved by discussion and the agreement rate is recorded in the study report.
6. `node evaluation/real-world/cli.js validate` rejects incomplete labels, draft labels, labels marked synthetic, missing authorisation, identifier-looking text in notes, and a hand-picked split.
7. **Split.** When a report ID is registered it is assigned to `dev` (40%) or `final` (60%) by a hash of the ID. Nobody chooses. The rule is fixed in `schema.js` and tested.
8. `node evaluation/real-world/cli.js evaluate --split dev` scores the development split and lists item-level failures so they can be investigated. **Fixes may be developed against the dev split only.**
9. `node evaluation/real-world/cli.js evaluate --split final` scores the final split. It prints aggregate results **without** item-level failures, so it cannot be used to tune, and every run is appended to `data/final-runs.log` with a hash of the pipeline code.
   If the final split is scored again after the code changed, the output carries a warning that it is no longer an independent estimate. **Score the final split once per release candidate, after all changes are frozen, and never change code in response to its failures.**
10. The evaluation runs with Gemini and the ML model switched off, so no report content leaves the machine and no model output is judged.

## 3. Reviewer instructions (what to put in the label)

Work from the document only. Do not run the system first.

- `tests`: **every** test printed on the report, one entry each: `printedName` (as printed), `catalogKey` (from `cli.js keys`, or `NOT_IN_CATALOG` if none fits), `value` (number; or `qualitative` such as "Positive"),
  `comparator` (`<`/`>` if printed with the value), `unit` exactly as printed (empty if none), `range` (`{low, high}` as printed, `null` if the report prints none), `printedFlag` (`H`/`L`/null), and
  `clinicianStatus`: `high`, `low` or `normal` judged against the **report's own** range (or standard practice if none is printed), or `not-assessable`.
- `tags`: difficulty labels that apply (scanned-pdf, phone-photo, rotated, low-quality, multi-result-per-line, multi-column, wrapped-names, stamps-or-handwriting, si-units, conventional-units, no-printed-range, ...).
- `lab`: a code per laboratory/layout (`LAB-A`, `LAB-B`); the same code for the same layout.
- `unreadable`: anything printed that cannot be read (so it is not counted against the system).
- `conditions`: set `reviewed` true only if you assessed this. `labels` lists the findings from the vocabulary that the report's values **reasonably support as a possible finding needing follow-up**
  (this is a screening-level judgement, not a diagnosis); an empty list means none. Use `other` for something outside the vocabulary. These labels are the only reference for condition-level scoring.
- `review`: your pseudonymous id and role (`clinician` or `laboratory-professional`), the date, and `status: "verified"` when finished.

Illustrative entry (made-up numbers, for format only):
```json
{ "printedName": "Haemoglobin (Hb)", "catalogKey": "hemoglobin", "value": 11.2, "comparator": null, "qualitative": null,
  "unit": "g/dL", "range": { "low": 12.0, "high": 15.5 }, "printedFlag": "L", "clinicianStatus": "low" }
```

## 4. What is measured (each separately)

| Measure | Definition |
|---|---|
| Coverage | share of printed tests that exist in the catalog (the rest cannot be read at all) |
| Detection / false negatives | in-catalog printed tests the system found / missed |
| Exact value, exact unit, printed range | among detected tests; value includes the `<`/`>` sign |
| Full record | value and unit and range all exactly right; denominator is every in-catalog printed test, so a miss counts as wrong |
| False positives | extracted tests that are not on the report |
| Abnormal classification | sensitivity, specificity, precision on tests the system answered; **abstentions** (unknown/implausible) reported separately and never counted as correct; end-to-end sensitivity counts missed and abstained abnormal tests as failures |
| OCR / reading failures | per report: no text, low OCR confidence (<60), or zero values read although tests exist |
| Condition level | precision/recall of the engine's findings against **reviewer labels only**; whether the primary condition is among them. The ML liver model is disabled and is never treated as a diagnosis |
| Breakdowns | by difficulty tag and by laboratory, with report counts |

No ROC-AUC is computed: these components are deterministic rules, not scored classifiers.

## 5. Reporting rules
- Report counts and denominators with every percentage, the report-level interval, the number of laboratories, and the difficulty mix.
- State that results describe these laboratories and this sample only, and are not clinical validation.
- Report the pipeline code hash and how many times the final split has been scored.
- Do not quote 92% (or any figure) unless the final-split result, with its interval, supports it.

## 6. What the tooling guarantees (tested in `backend/tests/realWorldWorkflow.test.js`)
Identifier findings are reported by type and count only; the result file contains no report text; unscreened, changed, failed, unverified, synthetic or unauthorised items are never scored;
real mode rejects synthetic fixtures; the split cannot be hand-picked; the final split hides item-level failures and logs each use; small samples show counts, not percentages; external services are disabled.
The tests use clearly labelled synthetic **tooling** fixtures (`provenance: "synthetic-selftest"`) and prove nothing about real-world accuracy.

## 7. Next fixes supported by evidence
**None yet**, because there is no real-world result. The following are hypotheses to check, not findings, listed from the synthetic work:
1. Test-name coverage: the catalog has a fixed list of names; the first real run will show the true coverage figure and the most frequent unrecognised names.
2. Phone-photo and low-quality images: only a four-image OCR smoke test exists.
3. Multi-column and wrapped layouts beyond those the generator produces.
4. Laboratory-specific units and ranges not yet in the catalog.
Order the work by the dev-split failure counts once real data exists.

## 8. Commands (Windows PowerShell)
Run from the `backend` folder, **one command per line**. Do not paste several commands joined with `|`: in PowerShell `|` is the pipe operator
(`status | keys` runs `status`, then tries to run a program called `keys`, which fails with "keys is not recognized").
```powershell
cd C:\Users\Asus\OneDrive\Desktop\Health-Nova-AI\backend
npm run eval:status                  # what exists, what is still needed
npm run eval:keys                    # test keys, tags and condition labels for reviewers
npm run eval:screen                  # identifier screen of every file in data\reports
npm run eval:template -- R0001       # blank label for a reviewer (the "--" is required by npm)
npm run eval:validate                # check every label file
npm run eval:dev                     # score the development split
npm run eval:final                   # score the final split once per frozen release candidate
npm run eval:publish                 # make an eligible final result visible in the app
npm test                             # all backend tests (synthetic fixtures only)
```
The same commands work without npm, from any folder: `node backend\evaluation\real-world\cli.js status`.
With no data, `eval:dev` / `eval:final` / `eval:publish` exit with code 3 and print "Nothing was estimated" or the reasons; they never print a percentage.

## 9. How the app shows performance
The "Performance Metrics" section on the report page reads `GET /api/reports/evaluation-summary`. It shows percentages only when
`evaluation/real-world/published/` contains a result that passes every check: final split, not a self-test, not re-scored after code changes,
at least 100 reports, at least 5 laboratories, and an unmodified file (hash checked). Otherwise it shows exactly **Real-world performance not yet established**.
Nothing is published today. Synthetic benchmarks, development runs and research-dataset or model-card figures are never shown in this section.
The section groups three separate things: reading values from reports, abnormal-result classification, and condition-level findings (reviewer labels only).
It names no algorithm, model or dataset. Publish with `npm run eval:publish`; remove the `published` folder to withdraw a result.
