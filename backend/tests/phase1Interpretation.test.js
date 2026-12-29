// Phase 1 of the report-interpretation audit (ml-service/reports/MEDICAL_REPORT_INTERPRETATION_AUDIT.md).
// Written BEFORE the fixes: each test below reproduces a confirmed issue. Expected answers are written by hand.
//   1. several printed reference ranges (sex / age bands): the applicable one is chosen only when the report gives enough context
//   2. AI numeric validation: every number must come from the report data; the urgent banner can never be contradicted
//   3. critical / urgent threshold governance: every cut-off is inventoried with a source and sign-off field
//   4. a missing or mismatched unit never yields a silent, definitive classification
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';
import { validateAIExplanation, generateReportExplanation } from '../services/reportAI.js';
import { analyzeReport, reviewReasonsFor } from '../services/reportAnalysis.js';
import { makePdf } from './helpers/makePdf.js';

process.env.AI_PROVIDER = 'local';
const evalText = (text) => { const p = parseReportText(text); return { ...p, evaluated: p.measurements.map((m) => evaluateMeasurement(m, p.patient)) }; };
const one = (text) => evalText(text).evaluated[0];
const HB = 'Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5';

// ================= TASK 1: reference-range selection =================
test('R1 male and female ranges: the patient\'s own range is used', () => {
  const f = one(`Age/Sex: 30 Y / Female\n${HB}`);
  assert.equal(f.status, 'normal'); assert.equal(f.rangeUsed.source, 'report'); assert.equal(f.rangeUsed.low, 12.0); assert.equal(f.rangeUsed.high, 15.5);
  const m = one(`Age/Sex: 30 Y / Male\n${HB}`);
  assert.equal(m.status, 'low'); assert.equal(m.rangeUsed.low, 13.0); assert.equal(m.rangeUsed.high, 17.0);
});
test('R2 labels may follow the range, or be abbreviated M / F', () => {
  assert.equal(one('Age/Sex: 30 Y / Female\nHemoglobin 12.5 g/dL 13.0 - 17.0 (Male) 12.0 - 15.5 (Female)').status, 'normal');
  assert.equal(one('Age/Sex: 30 Y / Male\nHemoglobin 12.5 g/dL M: 13.0 - 17.0 F: 12.0 - 15.5').status, 'low');
  assert.equal(one('Age/Sex: 30 Y / Female\nHemoglobin 12.5 g/dL M: 13.0 - 17.0 F: 12.0 - 15.5').status, 'normal');
});
test('R3 inclusive boundaries still hold for the selected range', () => {
  assert.equal(one('Age/Sex: 30 Y / Female\nHemoglobin 12.0 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5').status, 'normal');
  assert.equal(one('Age/Sex: 30 Y / Female\nHemoglobin 15.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5').status, 'normal');
  assert.equal(one('Age/Sex: 30 Y / Female\nHemoglobin 11.9 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5').status, 'low');
});
test('R4 adult / child bands use the printed age', () => {
  const t = 'Creatinine 0.5 mg/dL Adult 0.7 - 1.3 Child 0.3 - 0.7';
  assert.equal(one(`Age/Sex: 45 Y / Male\n${t}`).status, 'low');
  assert.equal(one(`Age/Sex: 45 Y / Male\n${t}`).rangeUsed.low, 0.7);
  assert.equal(one(`Age/Sex: 8 Y / Male\n${t}`).status, 'normal');
  assert.equal(one(`Age/Sex: 8 Y / Male\n${t}`).rangeUsed.low, 0.3);
});
test('R5 numeric age bands, including a boundary that matches two bands', () => {
  const t = 'Creatinine 0.5 mg/dL 1-12 years: 0.3 - 0.7 13-60 years: 0.6 - 1.2';
  assert.equal(one(`Age/Sex: 12 Y / Male\n${t}`).rangeUsed.high, 0.7);
  assert.equal(one(`Age/Sex: 30 Y / Male\n${t}`).rangeUsed.high, 1.2);
  const none = one(`Age/Sex: 70 Y / Male\n${t}`);
  assert.equal(none.status, 'unknown'); assert.equal(none.rangeUsed, null, 'no band covers age 70: not classified');
  const overlap = one(`Age/Sex: 12 Y / Male\nCreatinine 0.5 mg/dL 0-12 years: 0.3 - 0.7 12-18 years: 0.5 - 1.0`);
  assert.equal(overlap.status, 'unknown'); assert.ok(overlap.rangeAmbiguous, 'two bands both cover age 12');
});
test('R6 missing demographic context: not classified, never the first range, never a default range', () => {
  for (const text of [HB, `Age/Sex: 30 Y\n${HB}`]) {
    const e = one(text);
    assert.equal(e.status, 'unknown'); assert.equal(e.rangeUsed, null);
    assert.ok(e.rangeAmbiguous && e.rangeAmbiguous.candidates.length === 2);
    assert.ok(reviewReasonsFor(e).some((r) => r.code === 'multiple-ranges'));
  }
  const sexOnlyNoAge = one(`Sex: Female\nCreatinine 0.5 mg/dL Adult 0.7 - 1.3 Child 0.3 - 0.7`);
  assert.equal(sexOnlyNoAge.status, 'unknown', 'age unknown, so adult vs child cannot be chosen');
});
test('R7 single range and unit-duplicated range behave as before', () => {
  assert.equal(one('Hemoglobin 12.4 g/dL 12.0 - 15.5').status, 'normal');
  const dup = one('Creatinine 1.1 mg/dL 0.7 - 1.3 (62 - 115 umol/L)');
  assert.equal(dup.status, 'normal'); assert.equal(dup.rangeUsed.high, 1.3); assert.equal(dup.rangeAmbiguous, undefined);
});
test('R8 the printed H/L flag is still compared with the selected range', () => {
  const e = one(`Age/Sex: 30 Y / Female\nHemoglobin 12.5 g/dL L Male: 13.0 - 17.0 Female: 12.0 - 15.5`);
  assert.equal(e.status, 'normal'); assert.deepEqual(e.flagConflict, { flagged: 'low', computed: 'normal' });
});
test('R9 ranges that cannot be matched fall back to the report\'s own flag, and say so', () => {
  const e = one(`Hemoglobin 9.0 g/dL L Male: 13.0 - 17.0 Female: 12.0 - 15.5`);
  assert.equal(e.status, 'low'); assert.equal(e.rangeUsed.source, 'report-flag'); assert.ok(e.rangeAmbiguous);
});
test('R10 end to end: an ambiguous range is reported, not guessed, and raises no finding', async () => {
  const a = (await analyzeReport({ buffer: makePdf(['LAB', 'Age/Sex: 40 Y', HB]), mimeType: 'application/pdf' })).analysis;
  assert.equal(a.measurements[0].status, 'unknown'); assert.equal(a.possibleConditions.length, 0);
  assert.ok(a.warnings.some((w) => /more than one reference range/i.test(w)));
  assert.ok(a.measurements[0].reviewReasons.some((r) => r.code === 'multiple-ranges'));
});

// ================= TASK 2: AI numeric validation =================
const ALT = () => evalText('Age/Sex: 45 Y / Male\nSGPT (ALT) 48 U/L 7 - 40').evaluated;
const ai = (text, extra = {}) => validateAIExplanation({ summary: text, doctorExplanation: 'Please discuss this with a doctor.', keyPoints: [], questionsForDoctor: [] }, extra.evaluated || ALT(), extra);
test('V1 a source value does not authorise a different number: 48 is fine, 58 / 481 / 4.8 / 480 are not', () => {
  assert.equal(ai('The ALT result is 48 U/L, above the range.').ok, true);
  for (const wrong of ['58', '481', '4.8', '480', '47', '48.5']) assert.equal(ai(`The ALT result is ${wrong} U/L.`).ok, false, wrong);
});
test('V2 reference range numbers, decimals and units are accepted when they match the data', () => {
  assert.equal(ai('ALT 48 U/L; the report range is 7 - 40 U/L.').ok, true);
  assert.equal(ai('The range printed is 7-40, and the value is 48.').ok, true);
  const hb = evalText('Hemoglobin 12.5 g/dL 13.0 - 17.0').evaluated;
  assert.equal(ai('Hemoglobin is 12.5 g/dL (range 13.0 to 17.0).', { evaluated: hb }).ok, true);
  assert.equal(ai('Hemoglobin is 12.6 g/dL.', { evaluated: hb }).ok, false);
  assert.equal(ai('Hemoglobin is 12 g/dL.', { evaluated: hb }).ok, false, 'rounding a lab value changes it');
});
test('V3 a right number with the wrong unit is rejected', () => {
  assert.equal(ai('ALT is 48 mg/dL.').ok, false);
  assert.equal(ai('ALT is 48 U/L.').ok, true);
});
test('V4 permitted derived numbers: counts, the patient age, and differences or ratios computed from the data', () => {
  assert.equal(ai('1 value is outside the range.', { patient: { age: 45 } }).ok, true);
  assert.equal(ai('At age 45, the ALT is 48.', { patient: { age: 45 } }).ok, true);
  assert.equal(ai('ALT is 8 units above the upper limit of 40.').ok, true, '48 - 40');
  assert.equal(ai('ALT is about 1.2 times the upper limit.').ok, true, '48 / 40');
  assert.equal(ai('ALT is about 3 times the upper limit.').ok, false);
  assert.equal(ai('Another 9 values were abnormal.').ok, false);
});
test('V5 numbers inside test names, units and ordinals are not treated as claims', () => {
  const ev = evalText('Vitamin B12 150 pg/mL 200 - 900\nHbA1c 5.4 % 4.0 - 5.6\neGFR 95 mL/min/1.73m2 60 - 120\nWBC 7.0 x10^3/uL 4.0 - 11.0').evaluated;
  assert.equal(ai('Vitamin B12 is 150 pg/mL and HbA1c is 5.4 %. The eGFR is 95 mL/min/1.73 m2 and WBC is 7.0 x10^3/uL.', { evaluated: ev }).ok, true);
  assert.equal(ai('Vitamin B12 is 160 pg/mL.', { evaluated: ev }).ok, false);
});
test('V6 dates are accepted only when the report supplied them, and never authorise lab numbers', () => {
  assert.equal(ai('The report dated 12/03/2025 shows ALT 48.').ok, false);
  assert.equal(ai('The report dated 12/03/2025 shows ALT 48.', { reportDates: ['12/03/2025'] }).ok, true);
  assert.equal(ai('The report dated 12/03/2025 shows ALT 12.', { reportDates: ['12/03/2025'] }).ok, false, 'digits of a date do not authorise a value');
});
test('V7 thousands separators and negatives are read as numbers', () => {
  const wbc = evalText('WBC 11,800 cells/cumm 4000 - 11000').evaluated;
  assert.equal(ai('WBC is 11,800 cells/cumm.', { evaluated: wbc }).ok, true);
  assert.equal(ai('WBC is 11,900 cells/cumm.', { evaluated: wbc }).ok, false);
  assert.equal(ai('ALT is -48.').ok, false);
});
test('V8 urgent findings: the explanation must point to urgent care and must not downplay it', () => {
  const ev = evalText('Hemoglobin 6.1 g/dL 13.0 - 17.0').evaluated;
  const findings = deriveFindings(ev, { sex: 'male' });
  assert.ok(findings.some((f) => f.urgency === 'urgent'));
  const check = (text) => validateAIExplanation({ summary: text, doctorExplanation: 'This needs review.', keyPoints: [], questionsForDoctor: [] }, ev, { findings });
  assert.equal(check('Hemoglobin is 6.1 g/dL, which is low. Please seek urgent medical care.').ok, true);
  assert.equal(check('Hemoglobin is 6.1 g/dL, which is low. Please discuss it at your next routine visit.').ok, false, 'no urgent advice');
  assert.equal(check('Hemoglobin is 6.1 g/dL. This is not urgent, but seek urgent care if you feel worse.').ok, false, 'downplays the urgent flag');
  assert.equal(check('Hemoglobin is 6.1 g/dL. There is no need for emergency care.').ok, false);
});
test('V9 without an urgent finding the urgent-advice requirement does not apply', () => {
  assert.equal(ai('The ALT result is 48 U/L. Please discuss it with a doctor.').ok, true);
});
test('V10 a failed validation falls back to the rule-based text and never shows the AI text', async () => {
  const { patient, evaluated } = evalText('Age/Sex: 45 Y / Male\nSGPT (ALT) 48 U/L 7 - 40');
  const bad = { enabled: true, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ summary: 'ALT is 58 U/L.', doctorExplanation: 'Please see a doctor.', keyPoints: [], questionsForDoctor: [] }) }] } }] }) }) };
  const out = await generateReportExplanation({ patient, evaluated, findings: [], reportType: 'Liver' }, 't', bad);
  assert.equal(out.used, false); assert.equal(out.outcome, 'rejected'); assert.equal(out.failure, 'safety-check');
  assert.equal(out.summary, undefined);
});

// ================= TASK 3: threshold governance =================
test('G1 every critical / marked / urgent cut-off is inventoried; none is claimed as approved', async () => {
  const mod = await import('../services/clinicalThresholds.js');
  assert.ok(mod.THRESHOLDS.length >= 40, `inventory has ${mod.THRESHOLDS.length} entries`);
  for (const t of mod.THRESHOLDS) {
    assert.ok(t.id && t.test && t.kind && t.where, `entry ${t.id} is complete`);
    assert.ok('source' in t && 'signOff' in t, `${t.id} has source and signOff fields`);
    assert.equal(mod.isClinicallyApproved(t), Boolean(t.source && t.signOff && t.signOff.reviewer && t.signOff.date));
    assert.equal(t.source, null, `${t.id}: no source is claimed without evidence`);
    assert.equal(t.signOff, null, `${t.id}: no clinician sign-off is claimed`);
  }
  assert.equal(mod.THRESHOLDS.some(mod.isClinicallyApproved), false);
  assert.equal(new Set(mod.THRESHOLDS.map((t) => t.id)).size, mod.THRESHOLDS.length, 'ids are unique');
});
test('G2 the severity table used by the rule engine IS the inventory (one source of truth)', async () => {
  const mod = await import('../services/clinicalThresholds.js');
  assert.deepEqual(mod.severityTable().potassium, { criticalLow: 3.0, criticalHigh: 6.0 });
  assert.deepEqual(mod.severityTable().hemoglobin, { criticalLow: 7, markedLow: 8, criticalHigh: 20 });
  const rules = fs.readFileSync(new URL('../services/clinicalRules.js', import.meta.url), 'utf8');
  assert.match(rules, /severityTable\(\)/); assert.doesNotMatch(rules, /potassium: \{ criticalLow/, 'the literal table is gone from clinicalRules.js');
});
test('G3 urgent-trigger literals still in the rules are all inventoried (drift check)', async () => {
  const mod = await import('../services/clinicalThresholds.js');
  const rules = fs.readFileSync(new URL('../services/clinicalRules.js', import.meta.url), 'utf8');
  for (const t of mod.THRESHOLDS.filter((x) => x.snippet)) assert.ok(rules.includes(t.snippet), `${t.id}: "${t.snippet}" is still in clinicalRules.js`);
});
test('G4 a report with urgent or critical results says the cut-offs are not clinically validated; a normal one does not', async () => {
  const urgent = (await analyzeReport({ buffer: makePdf(['LAB', 'Hemoglobin 6.1 g/dL 13.0 - 17.0']), mimeType: 'application/pdf' })).analysis;
  assert.ok(urgent.limitations.some((l) => /not been clinically validated/i.test(l)));
  assert.ok(urgent.urgentFindings.length >= 1, 'the urgent finding itself is NOT suppressed');
  const normal = (await analyzeReport({ buffer: makePdf(['LAB', 'Hemoglobin 14.0 g/dL 13.0 - 17.0']), mimeType: 'application/pdf' })).analysis;
  assert.ok(!normal.limitations.some((l) => /not been clinically validated/i.test(l)));
});
test('G5 known severity / urgency inconsistencies are recorded for clinician review, and the record matches behaviour', async () => {
  const mod = await import('../services/clinicalThresholds.js');
  const probe = (text, sex = 'male') => { const p = { sex, age: 40 }; const ev = parseReportText(text).measurements.map((m) => evaluateMeasurement(m, p)); return { ev, urgent: deriveFindings(ev, p).some((f) => f.urgency === 'urgent') }; };
  for (const c of mod.REVIEW_NOTES.filter((n) => n.probe)) {
    const r = probe(c.probe);
    assert.equal(r.ev.some((e) => e.severity === 'critical'), true, `${c.id}: probe is critical`);
    assert.equal(r.urgent, c.urgentFinding, `${c.id}: recorded urgency matches the engine`);
  }
  assert.ok(mod.REVIEW_NOTES.some((c) => c.id === 'hemoglobin-severity-wording'));
  for (const id of ['anc-critical', 'bp-low-critical', 'inr-critical', 'respiratory-rate-low-critical']) assert.ok(mod.REVIEW_NOTES.some((c) => c.id === id && c.urgentFinding === false), `${id} is recorded as critical without an urgent finding`);
});

// ================= TASK 4: units =================
test('U1 no unit and no range: not classified (no default range on an assumed unit)', async () => {
  const e = one('Glucose 280');
  assert.equal(e.status, 'unknown'); assert.equal(e.rangeUsed, null); assert.equal(e.severity, 'none');
  assert.ok(e.unitAssumed); assert.ok(reviewReasonsFor(e).some((r) => r.code === 'unit-assumed'));
  const a = (await analyzeReport({ buffer: makePdf(['LAB', 'Glucose 280']), mimeType: 'application/pdf' })).analysis;
  assert.equal(a.possibleConditions.length, 0); assert.equal(a.insufficientInformation, true);
  assert.ok(a.warnings.some((w) => /no unit/i.test(w)));
});
test('U2 no unit but a printed range: compared with the printed range, flagged, and never escalated by an assumed unit', async () => {
  const e = one('Glucose Fasting 300 70 - 100');
  assert.equal(e.status, 'high'); assert.equal(e.rangeUsed.source, 'report'); assert.ok(e.unitAssumed);
  assert.notEqual(e.severity, 'critical');
  const big = one('Glucose Fasting 450 70 - 100');
  assert.ok(big.unitAssumed && big.unitAmbiguous); assert.notEqual(big.severity, 'critical', 'a critical cut-off is not applied to a guessed unit');
  assert.equal(one('Glucose Fasting 450 mg/dL 70 - 100').severity, 'critical', 'with the unit printed the cut-off applies');
  const k = one('Potassium 6.4 3.5 - 5.1');
  assert.ok(k.unitAssumed); assert.equal(k.unitAmbiguous, false); assert.equal(k.severity, 'critical', 'a test reported on one scale only keeps its limit: the unit is fixed by the test');
  const a = (await analyzeReport({ buffer: makePdf(['LAB', 'Glucose Fasting 450 70 - 100']), mimeType: 'application/pdf' })).analysis;
  assert.equal(a.urgentFindings.length, 0, 'urgent escalation needs a verified unit');
  assert.ok(!a.possibleConditions.some((f) => f.id === 'diabetes-range'), 'guideline thresholds are not applied to an assumed unit');
});
test('U3 a printed unit that does not belong to the test is flagged as a mismatch, not read as the usual unit', () => {
  const e = one('Glucose Fasting 90 g/dL');
  assert.equal(e.status, 'unknown'); assert.ok(e.unitMismatch);
  assert.ok(reviewReasonsFor(e).some((r) => r.code === 'unit-mismatch'));
  const ok = one('Glucose Fasting 90 mg/dL');
  assert.equal(ok.status, 'normal'); assert.equal(ok.unitAssumed, false);
});
test('U4 verified units are unchanged: mmol/L glucose still converts and classifies', () => {
  const e = one('Fasting Plasma Glucose 7.8 mmol/L 3.9 - 5.5');
  assert.equal(e.status, 'high'); assert.ok(Math.abs(e.canonicalValue - 140.5) < 0.5); assert.equal(e.unitAssumed, false);
});
