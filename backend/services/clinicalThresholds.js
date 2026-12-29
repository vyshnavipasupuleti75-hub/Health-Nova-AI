// Inventory and governance record for every critical / marked / urgent cut-off in the rule engine.
//
// WHY THIS FILE EXISTS: these numbers decide when a result is called "critical" or "marked" and when the report shows an urgent
// banner. They were fixed numbers in clinicalRules.js without a recorded source or reviewer. Nothing here changes a cut-off:
// every value is exactly what the engine used before. What is new is that each one is listed with
//   source   - a citation a reviewer has CHECKED, or null. It is null for every entry today: no citation has been verified.
//   signOff  - { reviewer, role, date } of the clinician who approved the value, or null. It is null for every entry today.
//   documentedBasis - what the repository itself says about the number (a pointer only; it is NOT a verified citation).
// A threshold counts as clinically approved only when it has BOTH a source and a sign-off (isClinicallyApproved). Until then the
// engine keeps escalating (over-warning is the safe direction) but the report states that the cut-offs are not clinically
// validated, and no code or text may call them approved. To approve one: add the checked citation and the sign-off here, in a
// reviewed change; do not edit the value without the same review.
//
// `where` says which part of the engine uses the number. `snippet` is the literal still present in clinicalRules.js (a test
// fails if the literal changes without this inventory being updated).

const SEVERITY_FIELD = { 'critical-low': 'criticalLow', 'critical-high': 'criticalHigh', 'marked-low': 'markedLow', 'marked-high': 'markedHigh' };
const DOC_DATASETS = 'backend/docs/DATASETS.md lists this guideline family; the exact cut-off and its mapping to urgency are not cited there.';

const sev = (test, kind, value, unit, extra = {}) => ({
  id: `${test}.${SEVERITY_FIELD[kind]}`, test, kind, value, unit, where: 'severityTable (clinicalRules.severityFor)', documentedBasis: null, source: null, signOff: null, ...extra,
});
const urgent = (id, test, value, unit, where, snippet, extra = {}) => ({
  id, test, kind: 'urgent-trigger', value, unit, where: `deriveFindings: ${where}`, snippet, documentedBasis: null, source: null, signOff: null, ...extra,
});

export const THRESHOLDS = [
  // ---- severity table: canonical-unit values that make a result "critical" or "marked" regardless of the printed range ----
  sev('hemoglobin', 'critical-low', 7, 'g/dL'), sev('hemoglobin', 'marked-low', 8, 'g/dL'), sev('hemoglobin', 'critical-high', 20, 'g/dL'),
  sev('wbc', 'critical-low', 2000, '/uL'), sev('wbc', 'critical-high', 30000, '/uL'), sev('wbc', 'marked-high', 20000, '/uL'), sev('wbc', 'marked-low', 3000, '/uL'),
  sev('anc', 'critical-low', 500, '/uL'), sev('anc', 'marked-low', 1000, '/uL'),
  sev('platelets', 'critical-low', 20000, '/uL'), sev('platelets', 'marked-low', 50000, '/uL'), sev('platelets', 'critical-high', 1000000, '/uL'),
  sev('glucose_fasting', 'critical-low', 54, 'mg/dL', { documentedBasis: 'The rule text in clinicalRules.js says "below 54 mg/dL is considered clinically significant" without a citation.' }),
  sev('glucose_fasting', 'critical-high', 400, 'mg/dL'), sev('glucose_fasting', 'marked-high', 250, 'mg/dL'),
  sev('glucose_random', 'critical-low', 54, 'mg/dL'), sev('glucose_random', 'critical-high', 400, 'mg/dL'), sev('glucose_random', 'marked-high', 300, 'mg/dL'),
  sev('glucose_pp', 'critical-low', 54, 'mg/dL'), sev('glucose_pp', 'critical-high', 400, 'mg/dL'), sev('glucose_pp', 'marked-high', 300, 'mg/dL'),
  sev('potassium', 'critical-low', 3.0, 'mmol/L', { note: 'Some laboratories use a lower critical limit; clinician to confirm.' }), sev('potassium', 'critical-high', 6.0, 'mmol/L'),
  sev('sodium', 'critical-low', 125, 'mmol/L'), sev('sodium', 'critical-high', 155, 'mmol/L'),
  sev('calcium', 'critical-low', 7, 'mg/dL'), sev('calcium', 'critical-high', 12, 'mg/dL'),
  sev('egfr', 'critical-low', 15, 'mL/min/1.73m2', { documentedBasis: DOC_DATASETS }), sev('egfr', 'marked-low', 30, 'mL/min/1.73m2', { documentedBasis: DOC_DATASETS }),
  sev('triglycerides', 'marked-high', 500, 'mg/dL'), sev('triglycerides', 'critical-high', 1000, 'mg/dL'),
  sev('bilirubin_total', 'marked-high', 3, 'mg/dL'), sev('alt', 'marked-high', 275, 'U/L'), sev('ast', 'marked-high', 200, 'U/L'),
  sev('inr', 'marked-high', 3, 'ratio'), sev('inr', 'critical-high', 5, 'ratio'),
  sev('spo2', 'critical-low', 90, '%'), sev('spo2', 'marked-low', 93, '%'),
  sev('heart_rate', 'critical-high', 130, 'bpm'), sev('heart_rate', 'marked-high', 120, 'bpm'), sev('heart_rate', 'critical-low', 40, 'bpm'), sev('heart_rate', 'marked-low', 50, 'bpm'),
  sev('respiratory_rate', 'critical-high', 28, '/min'), sev('respiratory_rate', 'marked-high', 24, '/min'), sev('respiratory_rate', 'critical-low', 8, '/min'),
  sev('temperature', 'critical-high', 40, '°C'), sev('temperature', 'marked-high', 39, '°C'), sev('temperature', 'critical-low', 35, '°C'),
  sev('gcs', 'critical-low', 12.5, '/15', { note: 'Half-point cut-off on an integer scale (i.e. 12 or lower); clinician to confirm the intended limit.' }), sev('gcs', 'marked-low', 14.5, '/15', { note: 'Half-point cut-off on an integer scale (i.e. 14 or lower).' }),

  // ---- blood pressure severity (evaluateMeasurement) ----
  { id: 'blood_pressure.severity-critical', test: 'blood_pressure', kind: 'critical-trigger', value: '>=180 systolic or >=120 diastolic, or systolic <90', unit: 'mmHg', where: 'evaluateMeasurement (blood pressure severity)',
    snippet: 's >= 180 || d >= 120 || s < 90', documentedBasis: 'backend/docs/DATASETS.md lists the ACC/AHA guideline with "crisis >=180/120"; the systolic <90 limit has no documented basis.', source: null, signOff: null },

  // ---- urgent triggers inside deriveFindings: these raise the urgent banner ----
  urgent('diabetes.glucose-very-high', 'glucose', 400, 'mg/dL', 'diabetes-range', 'c.val(k) > 400'),
  urgent('diabetes.glucose-with-ketones', 'urine_ketones', 'positive ketones with a diabetes-range result', null, 'diabetes-range', "c.positive('urine_ketones') && criteria.length > 0"),
  urgent('low-glucose.severe', 'glucose', 54, 'mg/dL', 'low-glucose', 'c.val(k) < 54'),
  urgent('bp.crisis', 'blood_pressure', '>=180 systolic or >=120 diastolic', 'mmHg', 'bp-crisis', 's >= 180 || d >= 120', { documentedBasis: 'backend/docs/DATASETS.md lists ACC/AHA with "crisis >=180/120"; not a verified citation.' }),
  urgent('bp.low-with-compromise', 'blood_pressure', 'systolic <90 with heart rate >100 or SpO2 <94', null, 'bp-low', "c.val('heart_rate') > 100 || c.below('spo2', 94)"),
  urgent('bp.low-systolic', 'blood_pressure', 90, 'mmHg', 'bp-low', 'if (s < 90)'),
  urgent('troponin.any-high', 'troponin', 'any value above the printed range', null, 'troponin', "id: 'troponin'"),
  urgent('kidney.egfr-below-15', 'egfr', 15, 'mL/min/1.73m2', 'kidney-function', "egfr != null && egfr < 15 ? 'urgent'", { documentedBasis: 'backend/docs/DATASETS.md lists KDIGO categories G3a-G5; urgency for G5 is an application choice, not stated there.' }),
  urgent('anaemia.hb-below-7', 'hemoglobin', 7, 'g/dL', 'anemia', "hb != null && hb < 7 ? 'urgent'"),
  urgent('wbc-low.anc-below-500', 'anc', 500, '/uL', 'wbc-low', "c.val('anc') != null && c.val('anc') < 500"),
  urgent('platelets.below-20000', 'platelets', 20000, '/uL', 'platelets-low', "v < 20000 ? 'urgent'"),
  urgent('electrolytes.any-critical', 'electrolytes', 'any electrolyte whose severity is "critical" (severity table above)', null, 'electrolytes', "c.get(k).severity === 'critical'"),
  urgent('vitals.spo2-below-92', 'spo2', 92, '%', 'vitals', "c.below('spo2', 92)"),
  urgent('vitals.qsofa-2', 'qsofa', 'two or more qSOFA criteria', null, 'vitals', 'qsofa >= 2', { documentedBasis: 'backend/docs/DATASETS.md lists qSOFA (Sepsis-3); not a verified citation.' }),
  urgent('vitals.qsofa-respiratory-rate', 'respiratory_rate', 22, '/min', 'vitals (qSOFA criterion)', "c.val('respiratory_rate') >= 22", { documentedBasis: 'backend/docs/DATASETS.md lists qSOFA with RR >=22; not a verified citation.' }),
  urgent('vitals.qsofa-systolic', 'blood_pressure', 100, 'mmHg', 'vitals (qSOFA criterion)', "c.get('blood_pressure')?.systolic <= 100", { documentedBasis: 'backend/docs/DATASETS.md lists qSOFA with systolic <=100; not a verified citation.' }),
  urgent('vitals.gcs-below-13', 'gcs', 13, '/15', 'vitals', "c.below('gcs', 13)"),
  urgent('vitals.heart-rate-above-130', 'heart_rate', 130, 'bpm', 'vitals', "c.val('heart_rate') > 130"),
  urgent('vitals.respiratory-rate-above-28', 'respiratory_rate', 28, '/min', 'vitals', "c.val('respiratory_rate') > 28"),
  urgent('vitals.temperature-40', 'temperature', 40, '°C', 'vitals', "c.val('temperature') >= 40"),
];

/** A threshold is clinically approved only with a checked source AND a named reviewer's sign-off. Nothing else makes it approved. */
export function isClinicallyApproved(t) {
  return Boolean(t && t.source && t.signOff && t.signOff.reviewer && t.signOff.date);
}

/** { test: { criticalLow, markedLow, ... } } built from the inventory: the one place the severity numbers live. */
export function severityTable() {
  const table = {};
  for (const t of THRESHOLDS) {
    const field = SEVERITY_FIELD[t.kind];
    if (!field) continue;
    (table[t.test] ||= {})[field] = t.value;
  }
  return table;
}

export const UNVALIDATED_NOTICE = 'The urgent and severity cut-offs used by this software have not been clinically validated or reviewed by a clinician. Where your report prints its own critical or urgent flag, follow it and contact your doctor or emergency services as advised.';

/**
 * CLINICAL DECISIONS still open. Each is a place where the engine's severity ("critical") and its escalation (the urgent banner)
 * disagree, or where two severity scales disagree. NONE has been changed: deciding the right urgency or cut-off is a clinical
 * decision for a qualified clinician, not an engineering one. `decision` and `approvedBy` stay null until that decision is made
 * and recorded in a reviewed change (and, if a cut-off or escalation changes, in THRESHOLDS above with its source and sign-off).
 * Each `probe` is a report line that reaches the critical severity; `urgentFinding` records whether the engine currently raises an
 * urgent finding for it (a test keeps this record true to behaviour).
 */
const open = (fields) => ({ category: 'clinical-decision', decision: null, approvedBy: null, ...fields });
export const CLINICAL_DECISIONS = [
  open({ id: 'wbc-low-critical', probe: 'WBC 1900 cells/cumm 4000 - 11000', urgentFinding: false, thresholds: ['wbc.criticalLow'],
    currentBehaviour: 'Result severity is "critical" (so the overall risk level is High) but the finding is "soon", not urgent. Only an absolute neutrophil count below 500 makes a low white-cell finding urgent.',
    question: 'When the white cell count reaches the critical limit, should the finding be urgent, or is "soon" intended? Is the limit itself right?' }),
  open({ id: 'wbc-high-critical', probe: 'WBC 31000 cells/cumm 4000 - 11000', urgentFinding: false, thresholds: ['wbc.criticalHigh'],
    currentBehaviour: 'Severity "critical"; the finding is "soon".',
    question: 'When the white cell count reaches the critical high limit, should the finding be urgent, or is "soon" intended? Is the limit itself right?' }),
  open({ id: 'anc-critical', probe: 'Absolute Neutrophil Count 400 cells/cumm 1500 - 8000', urgentFinding: false, thresholds: ['anc.criticalLow', 'wbc-low.anc-below-500'],
    currentBehaviour: 'Severity "critical", but NO finding at all is produced unless the total white cell count is also low, because the only rule that looks at the neutrophil count is part of the low-WBC rule.',
    question: 'Should an absolute neutrophil count below the limit produce a finding (and which urgency) even when the total white count is not flagged low?' }),
  open({ id: 'platelets-high-critical', probe: 'Platelet Count 1100000 cells/cumm 150000 - 410000', urgentFinding: false, thresholds: ['platelets.criticalHigh'],
    currentBehaviour: 'Severity "critical"; the finding is "routine".',
    question: 'At this platelet count, should the finding stay "routine", or be "soon" or urgent? Is the limit itself right?' }),
  open({ id: 'triglycerides-critical', probe: 'Triglycerides 1100 mg/dL 0 - 150', urgentFinding: false, thresholds: ['triglycerides.criticalHigh', 'triglycerides.markedHigh'],
    currentBehaviour: 'Severity "critical"; the finding is "soon".',
    question: 'At this triglyceride level, should the finding stay "soon", or be urgent? Are the 500 and 1000 mg/dL limits right?' }),
  open({ id: 'inr-critical', probe: 'INR 5.5 0.8 - 1.2', urgentFinding: false, thresholds: ['inr.criticalHigh', 'inr.markedHigh'],
    currentBehaviour: 'Severity "critical"; the clotting finding is "soon" and the clotting rule has no urgent trigger.',
    question: 'At an INR at or above the critical limit, should the finding be urgent? Should the answer depend on whether a blood thinner is being taken (not known from the report)?' }),
  open({ id: 'heart-rate-low-critical', probe: 'Heart Rate 38 bpm', urgentFinding: false, thresholds: ['heart_rate.criticalLow', 'vitals.heart-rate-above-130'],
    currentBehaviour: 'Severity "critical"; the vitals finding is "soon". The urgent triggers cover a fast heart rate (above 130) but there is none for a slow one.',
    question: 'Should a heart rate below the critical limit be urgent? Is the limit right?' }),
  open({ id: 'respiratory-rate-low-critical', probe: 'Respiratory Rate 7 /min', urgentFinding: false, thresholds: ['respiratory_rate.criticalLow', 'vitals.respiratory-rate-above-28'],
    currentBehaviour: 'Severity "critical", but NO finding at all: the vitals rule only looks for a fast rate (above 20).',
    question: 'Should a respiratory rate below the critical limit produce a finding, and which urgency? Is the limit right?' }),
  open({ id: 'temperature-low-critical', probe: 'Temperature 34 C', urgentFinding: false, thresholds: ['temperature.criticalLow', 'vitals.temperature-40'],
    currentBehaviour: 'Severity "critical"; the vitals finding is "soon". The urgent trigger covers a high temperature (40 or above) only.',
    question: 'Should a temperature below the critical limit be urgent? Is the limit right?' }),
  open({ id: 'bp-low-critical', probe: 'Blood Pressure 85/55 mmHg', urgentFinding: false, thresholds: ['blood_pressure.severity-critical', 'bp.low-systolic', 'bp.low-with-compromise'],
    currentBehaviour: 'Severity "critical" (systolic below 90, so the overall risk level is High) but the finding is "soon" unless the heart rate is above 100 or oxygen saturation below 94.',
    question: 'Should a systolic pressure below the limit be urgent on its own, or only with the current extra conditions? Is the limit right?' }),
  open({ id: 'hemoglobin-severity-wording',
    currentBehaviour: 'Two severity scales are shown for haemoglobin. The result card uses distance from the printed range (so the same value can get a different label under a different printed range) plus fixed limits (critical below 7, marked below 8). The anaemia finding uses fixed limits only: below 8 "severe", below 10 "moderate", otherwise "mild", with urgency "urgent" below 7 and "soon" below 8. The words also differ ("marked" on the card, "severe" in the finding). Examples are pinned in backend/tests/severityConsistency.test.js.',
    question: 'Which severity scale should be shown, and which fixed limits are right (do they depend on sex, pregnancy or age)? Until this is decided both scales stay as they are. the repository docs name WHO as the intended source for severity wording, but no checked citation or sign-off is recorded.' }),
  open({ id: 'lab-critical-flag-policy',
    currentBehaviour: 'A laboratory critical flag (HH, LL, CRIT, CRITICAL, PANIC) is recorded and shown beside the software\'s own classification, with a notice that the software does not confirm, grade or downgrade it. It does NOT raise the urgent banner and does NOT change the severity, the risk level or any finding: no urgency category has been invented for it.',
    question: 'What should a laboratory critical flag do: raise the urgent banner, set the risk level, or only be shown as it is now? What do HH and LL mean (a laboratory-specific panic limit?) and should H / L alone ever be treated differently? Who decides what is shown to the patient?' }),
  open({ id: 'unrecognised-tests-policy',
    currentBehaviour: 'A line that looks like a result but names a test this software does not know is listed as "not interpreted" with any laboratory flag printed on it, and a warning is added. It is never classified, and a critical flag on it does not raise the urgent banner.',
    question: 'Which tests with no rule here must still be escalated when the laboratory flags them critical (for example lactate or ammonia), and with what wording?' }),
  open({ id: 'paediatric-rules',
    currentBehaviour: 'For a patient under 18 (age read from the report) no condition rule, urgency, risk level or risk score is produced, the adult blood-pressure classes and the adult fixed critical limits are not applied, and the report says it was not interpreted under validated age-specific rules. High / Low / Normal still comes from the report\'s own printed range. No paediatric cut-off exists in the software. When the age is not printed on the report the adult rules still apply, because the software cannot know the patient is a child.',
    question: 'Which paediatric (age-banded) ranges, critical limits and vital-sign rules should be implemented, from which source? Should a report with no age on it be handled differently (for example by asking for the age)?' }),
  open({ id: 'pregnancy-handling',
    currentBehaviour: 'Pregnancy is not read from the report and is not asked for. Every range and rule is applied as for a non-pregnant adult; the limitations text says ranges depend on pregnancy.',
    question: 'Which tests change in pregnancy (haemoglobin, thyroid, creatinine, glucose, blood pressure ...) and how should the software behave for a pregnant patient or when pregnancy is possible?' }),
  open({ id: 'risk-score-validation',
    currentBehaviour: 'The "risk level" (Low / Medium / High) and the "abnormality index" (0-100) come from fixed weights chosen by the developers (critical 40, marked 20, moderate 10, mild 4, +20 per urgent finding, capped at 100). They are labelled as an unvalidated software calculation, not a probability and not a diagnosis. They are not removed; they are not produced for a patient under 18.',
    question: 'Should the risk level and abnormality index be kept, renamed, replaced by a validated score, or removed? If kept, who approves the weights and the wording?' }),
  open({ id: 'default-ranges-provenance',
    currentBehaviour: 'When a report prints no range, a built-in typical adult range is used (labelled "typical adult range"). The origin of each built-in range is not recorded in the repository.',
    question: 'What is the source and edition of each built-in adult range, and are they right for the laboratory methods and populations served?' }),
  open({ id: 'guideline-thresholds-uninventoried',
    currentBehaviour: 'The condition rules in clinicalRules.js contain about 97 further numeric comparisons (guideline figures such as ADA, KDIGO, ACC/AHA, NCEP) that are not in the cut-off inventory below, so they have no recorded source, edition or sign-off.',
    question: 'Which guideline and edition does each rule follow, and should each be added to the inventory with a checked source and sign-off?' }),
  open({ id: 'patient-facing-text-review',
    currentBehaviour: 'The patient-facing explanations, next steps and advice in the condition rules, the lifestyle / diet / exercise suggestions and the "possible condition" names were written by developers. No clinician has reviewed them. They were not changed in this phase.',
    question: 'Does each explanation and piece of advice say what a clinician would accept for a patient, including when it advises seeing a doctor and when it says nothing is needed?' }),
  open({ id: 'urgency-tiers-definition',
    currentBehaviour: 'Findings carry the urgency "urgent", "soon" or "routine". Only "urgent" has any visible tag; "soon" and "routine" have no written definition (no time frame) and the assignment of a tier to each rule is a developer choice with no recorded source.',
    question: 'What does each tier mean (time frame and action), which findings belong in each, and should "soon" and "routine" be shown to the patient?' }),
  open({ id: 'urgent-vs-critical-boundaries',
    currentBehaviour: 'Some urgent triggers and critical severity limits do not meet: oxygen saturation is "critical" below 90 but the urgent trigger is below 92, and a temperature of 40 or above is urgent while "critical" is strictly above 40. In the gaps one flag fires without the other.',
    question: 'What should the boundary be for each (inclusive or exclusive, and at which value) so that the severity and the urgent banner agree?' }),
  open({ id: 'severity-percentage-rule',
    currentBehaviour: 'When no fixed limit exists, severity comes from how far a value is beyond the printed range: more than 25% beyond is "moderate", more than 100% is "marked" (clinicalRules.js, severityFor). These percentages are not in the cut-off inventory and have no source.',
    question: 'Is a percentage-from-range rule acceptable for severity, and if so which percentages? Should it differ by test?' }),
  open({ id: 'hb-high-critical', probe: 'Hemoglobin 21 g/dL 13.0 - 17.0', urgentFinding: false, thresholds: ['hemoglobin.criticalHigh'],
    currentBehaviour: 'A haemoglobin of 20 g/dL or more is "critical" (so the overall risk level is High) but no finding and no urgent banner is produced: the haemoglobin rules only look for a LOW value.',
    question: 'Should a very high haemoglobin produce a finding, and with which urgency? Is the limit right?' }),
  open({ id: 'plain-flag-in-range-policy',
    currentBehaviour: 'When a report prints a plain H or L flag on a value that is inside its own printed range, the printed range wins: the row is "Normal", a warning and a flag chip say the report\'s mark disagrees, and the summary can still say no major abnormality was identified. A critical-level flag (HH, LL, CRIT, CRITICAL, PANIC) is handled differently: it blocks the reassuring wording and the "Low" risk level.',
    question: 'Should a plain H or L flag that disagrees with the printed range also block the reassuring wording, and which should win in the row status?' }),
  open({ id: 'age-not-printed-policy',
    currentBehaviour: 'When no age is printed the adult rules apply, with a warning and a limitation saying so. A date of birth is not read and no age is derived from it.',
    question: 'Should a report with no age be held back from interpretation, should the age be requested, or may it be derived from a printed date of birth (and from which date)?' }),
];

/** Kept under its Phase 1 name; same list. */
export const REVIEW_NOTES = CLINICAL_DECISIONS;

/** Engineering items, kept apart from the clinical decisions above: they need no clinical judgement. */
export const ENGINEERING_NOTES = [
  { id: 'ui-raw-statuses', category: 'engineering-defect', status: 'fixed', summary: 'The report page showed the internal values "unknown", "multiple-ranges" and "unit-mismatch" to readers.', fix: 'frontend/src/utils/resultStatus.js maps them to plain sentences; the data sent by the backend is unchanged.' },
  { id: 'ai-prompt-unclassified', category: 'engineering-defect', status: 'fixed', summary: 'The AI prompt listed an unclassified value with no status, so the model could describe it as normal or abnormal.', fix: 'backend/services/reportAI.js marks every unclassified value NOT CLASSIFIED and the system rules forbid calling it normal, abnormal, high or low. The validator now also enforces this (see unclassified-wording-check), so the prompt is no longer the only safeguard.' },
  { id: 'unclassified-wording-check', category: 'engineering-limitation', status: 'fixed-conservative', summary: 'validateAIExplanation now rejects an explanation when any value is unclassified and a sentence that uses classification words (normal, high, within range ...) either names an unclassified value or names no measurement at all.', fix: 'Deliberately conservative and sentence-based: it can reject harmless sentences, and it does not read meaning, so a very indirect statement (for example one that refers to a value only as "it" in a sentence that also names a classified value) can still pass. Rejection means the rule-based text is shown.' },
  { id: 'validator-spelled-numbers', category: 'engineering-limitation', status: 'partially-fixed', summary: 'Spelled-out numbers (cardinals up to the thousands, decimals such as "four point eight", negatives, "percent", and multiples such as "twice" or "threefold") are checked like digits. A single number word from zero to ten with no unit, "percent" or "times" after it (for example "the ALT is four") is NOT checked, because it cannot be told from ordinary prose. Numeric validation is therefore not complete.', fix: 'Pinned by test S8. Closing the rest would reject most explanations ("one of the values", "no one", "two results") or need a language model, so it is left open on purpose.' },
  { id: 'rule-summary-unclassified', category: 'engineering-defect', status: 'fixed', summary: 'The rule-based summary could read as reassurance ("no major abnormality identified") while a value had not been classified, and said "no measurable values could be read" when values were read but none could be classified.', fix: 'backend/services/reportAnalysis.js and primaryCondition.js now say how many values could not be classified and that they were not assessed.' },
  { id: 'validator-guideline-numbers', category: 'design-choice', status: 'open', summary: 'Guideline numbers that are not in the report (for example a diabetes threshold quoted from memory) are rejected, so the rule-based text is used more often.', fix: 'Intentional: the explanation may only repeat numbers it was given. Revisit only with clinician input on which guideline numbers may be quoted.' },
  { id: 'lab-flag-visibility', category: 'engineering-defect', status: 'fixed', summary: 'The laboratory\'s own flag (H, HH, L, LL, CRITICAL, PANIC ...) was reduced to a normalised token and never shown, and a result the laboratory flagged critical could be rated only "marked" with a routine finding and no mention of the flag.', fix: 'labParser.js keeps the flag exactly as printed (flagsPrinted) beside the normalised one. clinicalRules.js marks a critical-level flag as labAlert without changing status, severity or findings. reportAnalysis.js returns labAlerts (the flag beside the app\'s own status and severity, with notRatedCritical) and a warning, a per-value review reason and a summary sentence; the report page shows a warning banner and a flag chip. Pinned by backend/tests/labFlagsAndPaediatric.test.js. What the flag should trigger is a clinical decision (lab-critical-flag-policy).' },
  { id: 'unrecognised-flagged-results', category: 'engineering-defect', status: 'fixed', summary: 'A result for a test this software does not know was dropped silently when the laboratory flag came between the number and the unit ("Lactate 9.0 CRITICAL mmol/L"), or when no recognised unit was printed.', fix: 'labParser.js now treats a name, a number and a flag, or a flag between the number and a unit, as a result. It is returned in unrecognisedResults (text, flags, labAlert), listed on the report page and added to the warnings. It is never classified. Lines that only look like headers, dates or identifiers are still ignored (tested).' },
  { id: 'lab-flag-not-downgraded', category: 'engineering-defect', status: 'fixed', summary: 'The application\'s own classification and the laboratory\'s critical flag could disagree with nothing showing it.', fix: 'Both are shown together and the report states that the software does not confirm, grade or downgrade the laboratory\'s flag. The AI prompt carries the flag and forbids contradicting or playing it down. No urgency or severity is changed or invented from the flag.' },
  { id: 'paediatric-adult-rules', category: 'engineering-defect', status: 'fixed-with-limit', summary: 'Adult-only rules classified children: a 2-year-old with a normal heart rate got an urgent "possible medical emergency" finding, and an 8-year-old\'s blood pressure was rated with adult classes.', fix: 'For a patient under 18 no condition rule, urgency, risk level or risk score is produced, the adult blood-pressure classes and adult fixed critical limits are skipped, and the report says it was not interpreted under validated age-specific rules. No paediatric cut-off was invented. Limit: the age is only known when it is printed on the report; when the age is not printed, or cannot be read, the adult rules still apply because the software cannot detect that the patient is a child. See paediatric-rules.' },
  { id: 'risk-score-labelling', category: 'design-choice', status: 'relabelled', summary: 'The risk level and abnormality index were shown as if they were clinical measures although they come from developer-chosen weights.', fix: 'They are kept (no feature removed) but labelled as an unvalidated software calculation, not a validated risk score, probability or diagnosis (riskBasis and riskNote in the analysis, and the labels on the report, home and history pages). The numbers themselves are unchanged. See risk-score-validation.' },
  { id: 'reassurance-beside-lab-flag', category: 'engineering-defect', status: 'fixed', summary: 'A critical-level laboratory flag (HH, LL, CRIT, CRITICAL, PANIC) on a value the app called normal, or a flagged line the software could not read, still got "no major abnormality identified", a "Low" risk level and "continue routine check-ups".', fix: 'reportAnalysis.js replaces the reassuring summary, prediction, key finding and consultation with neutral text that states the flag, and never shows a "Low" risk level beside a flag (it shows "Risk not assessed"; the abnormality index is unchanged). No urgency is invented. Pinned by backend/tests/phase2Verification.test.js.' },
  { id: 'reassurance-for-under-18', category: 'engineering-defect', status: 'fixed', summary: 'An under-18 report said "no major abnormality identified" and "continue routine check-ups" while also saying it was not interpreted under age-specific rules.', fix: 'The summary, prediction, key finding, consultation and explanation are neutral for an under-18 report.' },
  { id: 'ai-explanation-flag-and-age', category: 'engineering-defect', status: 'fixed-conservative', summary: 'The AI validator knew nothing about laboratory flags or the patient\'s age: it accepted reassurance beside a flagged value and "normal for his age" for a child, and an accepted AI summary replaced the rule-based summary together with its lab-flag and under-18 notices.', fix: 'validateAIExplanation rejects reassurance wording (and age-normality claims for under 18) when a lab flag, an unreadable flagged result or an under-18 patient is present, and the fixed notices are always added to an accepted AI summary. Deliberately conservative and phrase-based: it can reject a harmless sentence (for example "albumin is within range" on a report where another value is flagged) and cannot read meaning, so an unusual reassuring phrase can still pass. Rejection shows the rule-based text.' },
  { id: 'silent-drops-in-parser', category: 'engineering-defect', status: 'fixed', summary: 'Four results could be lost without a trace: a line with a critical flag but no readable value, a known test with an unreadable value ("Albumin ... g/dL"), a malformed number read as a different value ("1..0" became 1.0 and normal), and a result line swallowed by the wrapped-row join of the line above it ("HIV Reactive" followed by "Albumin 4.1 ..." lost Albumin).', fix: 'labParser.js lists such lines in unrecognisedResults, treats a malformed number as unreadable, and never joins a line that already reads as a complete result. Pinned by tests D5, D6 and D7. Lines that only mention a flag word (headings, notes) are not listed.' },
  { id: 'no-age-warning', category: 'engineering-defect', status: 'fixed', summary: 'A report with no printed age was interpreted with adult rules and no warning, and the summary could say "no major abnormality" beside an urgent finding.', fix: 'A warning and a limitation say no age was found and adult rules were applied; the summary states both the in-range values and the findings raised by the software\'s own rules. See age-not-printed-policy.' },
];

/** The review document handed to the project owner and the clinician. Generated from the data above; a test keeps the file in sync. */
export function renderReviewDocument() {
  const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const val = (t) => `${t.value}${t.unit ? ` ${t.unit}` : ''}`;
  const lines = [
    '# Clinical review: cut-offs and open decisions',
    '',
    '<!-- Generated by clinicalThresholds.renderReviewDocument(); do not edit by hand. A test fails if this file and the code disagree. -->',
    '',
    '**Status: no cut-off in this software has a verified source or a clinician sign-off. None is clinically validated.** The engine keeps escalating (over-warning is the safe direction) and every report with urgent or critical results says so. Nothing below has been changed by engineering: deciding a cut-off or an escalation is a clinical decision.',
    '',
    '## A. Clinical decisions needed (for a qualified clinician)',
    '',
    'Each row is a result the engine calls **critical** (which sets the overall risk level to High) without raising the **urgent banner**, or two severity scales that disagree. "Decision" and "Approved by" are empty until a clinician decides; record the decision in a reviewed change.',
    '',
    '| ID | What the engine does today | Question for the clinician | Decision | Approved by (name, role, date) |',
    '|---|---|---|---|---|',
    ...CLINICAL_DECISIONS.map((d) => `| ${d.id} | ${cell(d.currentBehaviour)} | ${cell(d.question)} | ${d.decision ?? ''} | ${d.approvedBy ?? ''} |`),
    '',
    '## B. Engineering items (no clinical judgement needed)',
    '',
    '| ID | Kind | Status | What | Fix or limitation |',
    '|---|---|---|---|---|',
    ...ENGINEERING_NOTES.map((n) => `| ${n.id} | ${n.category} | ${n.status} | ${cell(n.summary)} | ${cell(n.fix)} |`),
    '',
    '## C. Inventory of every critical, marked and urgent cut-off',
    '',
    `${THRESHOLDS.length} entries; ${THRESHOLDS.filter(isClinicallyApproved).length} approved. "Documented basis" only points to what the repository says; it is not a verified citation.`,
    '',
    '| ID | Test | Kind | Value | Used in | Source (checked) | Sign-off | Documented basis |',
    '|---|---|---|---|---|---|---|---|',
    ...THRESHOLDS.map((t) => `| ${t.id} | ${t.test} | ${t.kind} | ${cell(val(t))} | ${cell(t.where)} | ${t.source ?? 'none'} | ${t.signOff ? `${t.signOff.reviewer}, ${t.signOff.date}` : 'none'} | ${cell(t.documentedBasis ?? '')} |`),
    '',
  ];
  return lines.join('\n');
}
