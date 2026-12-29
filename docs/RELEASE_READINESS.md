# HealthNova AI: release-readiness report (engineering safety verification)

Date: 2026-10-19. Scope: Phase 2, verification of the Phase 1 safety fixes plus a pipeline audit. All evidence is from synthetic reports on a disposable in-memory database; no real patient data, production database or `.env` value was used.

## Status

**Not clinically validated and not ready for real-patient use.** No cut-off, rule, advice text or risk calculation in this software has a verified source or a clinician sign-off (see `backend/docs/CLINICAL_REVIEW.md`: 0 of 71 cut-offs approved, 25 clinical decisions open, none decided). This report covers engineering behaviour only: it says what the software now does with laboratory flags, children, missing ages and unreadable values, and what it still cannot do.

## 1. What was verified

Every scenario was run through the real pipeline (`analyzeReport`) and, where it matters, in the real app (real frontend and backend, disposable database, headless Chrome).

| Scenario | Result |
|---|---|
| Adult, all values normal | "No major abnormality", Low (unvalidated), unchanged |
| Adult, abnormal values | findings, risk and advice unchanged |
| Recognised test flagged HH, LL, CRIT, CRITICAL, PANIC | flag kept as printed and shown beside the app's own status; lab-alert banner; no invented urgency; **no reassurance** (fixed in this phase, D1) |
| Unrecognised flagged test | listed with its flag; warning; no reassurance (D2) |
| Lab flag vs the app's classification | both shown, `notRatedCritical` stated; the flag is never downgraded |
| Under 18 | no conditions, urgency, risk level or risk score; banner; **no reassurance** (D3) |
| No printed age | adult rules apply, now with a warning and a limitation (D8) |
| No printed range | adult default range (labelled) for adults; unclassified for children |
| Missing or malformed values | listed as "not read" instead of being dropped or truncated (D5, D6, D7) |

## 2. Defects found and fixed in this phase (all engineering, no clinical judgement)

| # | Defect | Evidence before the fix | Fix |
|---|---|---|---|
| D1 | A critical-level lab flag on a value the app calls normal got reassurance | `Potassium 4.0 HH mmol/L 3.5 - 5.1`: "no major abnormality", Low risk, "continue routine check-ups" | neutral wording that states the flag; "Low" is never shown beside a flag |
| D2 | A flagged line the software could not read got the same reassurance | `Lactate 9.0 CRITICAL …` plus normal values | same neutral wording |
| D3 | An under-18 report contradicted its own "not interpreted" banner | child with normal values: "no major abnormality", "continue routine check-ups" | neutral wording for under-18 reports |
| D4 | AI validator knew nothing about flags or age; accepted "normal for his age"; the AI summary replaced the rule summary and dropped the lab-flag and under-18 notices | `validateAIExplanation` returned `ok:true` | validator rejects reassurance in those cases; fixed notices are always added to an accepted AI summary |
| D5 | Critical flag with no readable value was dropped | `Creatinine HH mg/dL 0.7 - 1.3` returned nothing | listed as unrecognised with its flag |
| D6 | Known test with an unreadable value was dropped; `1..0` was read as 1.0 and called normal | `Albumin ... g/dL`, `Creatinine 1..0 mg/dL` | listed; a malformed number is unreadable |
| D7 | **Pre-existing.** A result line was swallowed by the join of the line above it | `HIV Reactive` followed by `Albumin 4.1 …` lost Albumin | a line that already reads as a result is never joined |
| D8 | No printed age: adult rules applied silently; summary said "no major abnormality" beside an urgent finding | adult heart-rate rule on a report with no age | warning and limitation; the summary states both facts |
| D9 | Found in the live browser run: the page's own empty-state text ("no major abnormality was identified", "no abnormality to suggest a condition") still appeared beside a flag or for a child | live check failed 4 of 17 | neutral text on the report page and in the summary card |

Pinned by `backend/tests/phase2Verification.test.js` (28 tests) and frontend tests SAFE6 and SAFE7.

## 3. Wording inventory (documented; clinical advice not changed)

| Wording | Where | Assessment |
|---|---|---|
| "Risk level (unvalidated)", "Abnormality index (unvalidated)", "High Risk (unvalidated)" | report page, Home, History | Acceptable. Ambiguity: the red/amber/green pill colour can still read as severity. Pending: `risk-score-validation`. |
| `prediction` (for example "Warning signs of serious illness", "Diabetes mellitus (+1 more)") | Dashboard, report stat card | Not labelled unvalidated and reads as a headline diagnosis, although the condition text says "possible". Ambiguous; not changed. |
| "Arrange a doctor's appointment soon…", "Routine review with a doctor is recommended" | Medical Recommendations | These are the internal tiers "soon" and "routine" shown as advice, with no defined time frame and no recorded source. Misleading if read as a clinical timeframe. Pending: `urgency-tiers-definition`. |
| "Seek urgent medical care…" / "Seek care urgently" | urgent banner, finding tag | Rule-based and unvalidated; the notice that says so is shown only when an urgent or critical result exists. Pending: `urgent-vs-critical-boundaries`. |
| "not clinically validated" notice | Limitations list | Shown only when a critical or urgent result exists, so a report with no urgent result carries no validation statement apart from the risk note. Ambiguous; showing it always would be a wording decision, left for review. |
| "No major abnormality was identified" | adult reports with no flag | Reassuring wording that rests on unvalidated rules. Pending: `patient-facing-text-review`. |
| Lab-alert, unrecognised and under-18 notices | banners, summary, consultation | New this phase. Checked by tests: no "urgent", "emergency", "immediately" or "promptly"; they say the software has not assessed urgency. |

The lab-alert banner and the urgent banner are separate elements with separate titles and styles, and are never shown for the same reason (checked live: a flagged report shows the lab-alert banner and no urgent banner; an adult heart rate of 150 shows the urgent banner and no lab-alert banner).

## 4. Limitations that remain

- **No age printed (or age unreadable):** the software cannot know the patient is a child, so adult rules apply. A date of birth is not read. Only a warning is shown.
- **Plain H or L flag that disagrees with the printed range:** the printed range wins, with a warning and a chip. The summary can still say no major abnormality. Pending: `plain-flag-in-range-policy`.
- **Risk level "Medium" can appear beside a lab critical flag** (only "Low" is blocked). The label says unvalidated.
- **AI validator is phrase-based and conservative:** it can reject a harmless sentence and cannot read meaning; an unusual reassuring phrase can pass. Rejection shows the rule-based text.
- **Unflagged unreadable lines** produce a warning only.
- **Pregnancy** is not read or asked for. **Paediatric ranges** do not exist in the software.
- **Optical character recognition** (images) can misread digits; the warning exists, the accuracy is not measured on real reports.
- The live AI (Gemini) and ML-service integration tests are opt-in and were not run.

## 5. Remaining clinician decisions

All recorded as open in `backend/docs/CLINICAL_REVIEW.md` (section A): lab critical flag policy, unrecognised-test policy, paediatric rules, pregnancy, risk-score validation, default range provenance, ~97 uninventoried guideline comparisons, patient-facing text review, urgency tier definitions, urgent-vs-critical boundaries, the percentage severity rule, haemoglobin high, plain H or L flag policy, and no-age policy, plus the ten existing "critical without urgent" items. Nothing was decided or approved by engineering.

## 6. Test evidence (run on this machine, 2026-10-19)

| Suite | Result |
|---|---|
| Backend `node --test tests/*.test.js` | 306 tests: 304 passed, 0 failed, 2 skipped (opt-in live Gemini; opt-in live ML integration) |
| Frontend `npm test` | 83 tests: 83 passed, 0 failed, 0 skipped |
| Frontend `npm run build` | succeeds (existing chunk-size warning only) |
| ML-service `pytest tests` (project venv `D:\hn-ml\venv`, as documented in README and `ml-service/scripts/dev-env.ps1`; nothing installed) | 28 passed, 0 failed |
| Browser: `nav-drawer.browser.mjs` | 23 passed, 0 failed |
| Browser: `a11y-polish.browser.mjs` | 99 passed, 0 failed (run from a copy that waits for `domcontentloaded`, because the repository script's `networkidle2` wait times out on the login page of the Vite dev server; the repository script was not changed) |
| Browser: end-to-end `e2e.mjs` | 43 passed, 0 failed |
| Browser: Phase 2 live check (`p2-live.mjs`) | 17 passed, 0 failed (after fixing D9) |

The browser runs used a disposable in-memory MongoDB on port 27555, a backend on 5099 and a Vite server on 5199, with AI and ML switched off; a configuration check confirmed no Atlas or production setting could apply. These were stopped by recorded process id; the existing servers on ports 5000 and 5175 were not touched (the backend on 5000 was restarted by its own file watcher when source files changed).
