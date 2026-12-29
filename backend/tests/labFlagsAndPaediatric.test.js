// Engineering safety fixes from the clinical safety audit (read-only audit, then Phase 1). Written BEFORE the fixes: every test reproduces an audit example.
//   1. a result the laboratory flags (H, HH, L, LL, CRITICAL, PANIC ...) is never silently dropped, even for a test this software does not know
//   2. the laboratory's own flag is preserved exactly as printed, and is never downgraded or overridden: the app's classification is shown BESIDE it
//   3. adult-only rules never classify an under-18 patient: no conditions, no urgency, no risk level, no adult blood-pressure class
//   4. the risk level and abnormality index are labelled as an unvalidated software calculation
// NOTHING here invents an urgency category, a paediatric cut-off or a medical threshold: those are pending clinician decisions
// (see backend/docs/CLINICAL_REVIEW.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReportText, parseLine } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';
import { analyzeReport, reviewReasonsFor } from '../services/reportAnalysis.js';
import { buildReportPrompt } from '../services/reportAI.js';
import { CLINICAL_DECISIONS, ENGINEERING_NOTES } from '../services/clinicalThresholds.js';
import { makePdf } from './helpers/makePdf.js';

process.env.AI_PROVIDER = 'local';
const run = (text, patient = { sex: 'male', age: 40 }) => { const p = parseReportText(text); const ev = p.measurements.map((m) => evaluateMeasurement(m, patient)); return { ...p, ev, f: deriveFindings(ev, patient) }; };
const analyse = async (lines) => (await analyzeReport({ buffer: makePdf(['LAB', ...lines]), mimeType: 'application/pdf' })).analysis;

// ================= 1. flagged results are never silently dropped =================
test('F1 the audit example: a flagged result for a test this software does not know is reported, not dropped', async () => {
  const p = parseReportText('Lactate 9.0 CRITICAL mmol/L 0.5 - 2.2');
  assert.equal(p.measurements.length, 0);
  assert.equal(p.unrecognised.length, 1, 'it is listed (it was silently ignored before)');
  assert.deepEqual(p.unrecognisedResults[0].flags, ['CRITICAL']); assert.equal(p.unrecognisedResults[0].labAlert, true);
  assert.match(p.unrecognisedResults[0].text, /Lactate 9\.0 CRITICAL/);
  const a = await analyse(['Lactate 9.0 CRITICAL mmol/L 0.5 - 2.2', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(a.unrecognisedResults.length, 1);
  assert.deepEqual(a.unrecognisedResults[0], { text: 'Lactate 9.0 CRITICAL mmol/L 0.5 - 2.2', flags: ['CRITICAL'], labAlert: true });
  assert.ok(a.warnings.some((w) => /laboratory flag/i.test(w) && /Lactate/.test(w)), 'and a warning names it');
});
test('F2 every flag style is detected, with the flag kept as printed: H, L, HH, LL, CRITICAL, CRIT, PANIC, (H), arrows', () => {
  const cases = [['Ammonia 250 umol/L 11 - 32 HH', ['HH'], true], ['Lactate 9.0 H mmol/L 0.5 - 2.2', ['H'], false], ['Lactate 0.1 LL mmol/L 0.5 - 2.2', ['LL'], true], ['Lactate 0.2 L mmol/L 0.5 - 2.2', ['L'], false],
    ['Lactate 9.0 mmol/L 0.5 - 2.2 CRIT', ['CRIT'], true], ['Lactate 9.0 PANIC mmol/L 0.5 - 2.2', ['PANIC'], true], ['Lactate 9.0 (H) mmol/L 0.5 - 2.2', ['H'], false], ['Lactate 9.0 mmol/L 0.5 - 2.2 ↑', ['↑'], false]];
  for (const [line, flags, alert] of cases) {
    const u = parseReportText(line).unrecognisedResults;
    assert.equal(u.length, 1, line); assert.deepEqual(u[0].flags, flags, line); assert.equal(u[0].labAlert, alert, line);
  }
});
test('F3 a flagged line with no recognisable unit is still caught; ordinary text and headers are not', () => {
  assert.equal(parseReportText('Ferritin-like marker 9000 HH').unrecognisedResults.length, 1);
  assert.equal(parseReportText('Mystery Test 12.5 L').unrecognisedResults.length, 1);
  for (const noise of ['Page 2 of 3', 'Collected on 12/03/2025 H', 'Reg No 1234567 H', 'Patient Name: Test Person Age: 45 Y', 'Method: enzymatic colorimetric', 'END OF REPORT', 'Dr. Smith MD Pathology']) assert.equal(parseReportText(noise).unrecognisedResults.length, 0, noise);
  assert.equal(parseReportText('Lactate 9.0 mmol/L 0.5 - 2.2').unrecognisedResults.length, 1, 'the unit-hint rule that already existed still works');
});
test('F4 recognised tests are unaffected: they parse as before and do not appear as unrecognised', () => {
  const p = parseReportText('Creatinine 9.0 CRITICAL mg/dL 0.7 - 1.3\nAlbumin 4.1 g/dL 3.5 - 5.2');
  assert.equal(p.measurements.length, 2); assert.equal(p.unrecognisedResults.length, 0);
});

// ================= 2. the laboratory flag is preserved and never downgraded =================
test('P1 the printed flag is preserved exactly (original token) beside the normalised flag, on recognised tests', () => {
  const m = parseLine('Creatinine 9.0 critical mg/dL 0.7 - 1.3'); assert.deepEqual(m.flagsPrinted, ['critical']); assert.deepEqual(m.flags, ['CRITICAL']);
  assert.deepEqual(parseLine('Potassium 7.2 (H) mmol/L 3.5 - 5.1').flagsPrinted, ['(H)']);
  assert.deepEqual(parseLine('Potassium 7.2 mmol/L 3.5 - 5.1 HH').flagsPrinted, ['HH']);
  assert.deepEqual(parseLine('Albumin 4.1 g/dL 3.5 - 5.2').flagsPrinted, [], 'no flag printed, none invented');
  assert.equal(parseLine('Creatinine 9.0 critical mg/dL 0.7 - 1.3').valueText, '9.0', 'the value is preserved as printed');
});
test('P2 critical-level flags (HH, LL, CRITICAL, CRIT, PANIC) mark the result as laboratory-alerted; H, L, HIGH, LOW do not', () => {
  const alert = (line) => run(line).ev[0].labAlert;
  for (const f of ['HH', 'LL', 'CRITICAL', 'CRIT', 'PANIC', 'critical']) assert.equal(alert(`Creatinine 9.0 ${f} mg/dL 0.7 - 1.3`), true, f);
  for (const f of ['H', 'L', 'HIGH', 'LOW', '(H)', '↑']) assert.equal(alert(`Creatinine 9.0 ${f} mg/dL 0.7 - 1.3`), false, f);
  assert.equal(alert('Creatinine 9.0 mg/dL 0.7 - 1.3'), false);
});
test('P3 the app does not change its own classification because of the lab flag, and does not invent urgency (the audit example)', () => {
  const plain = run('Creatinine 9.0 mg/dL 0.7 - 1.3'); const flagged = run('Creatinine 9.0 CRITICAL mg/dL 0.7 - 1.3');
  assert.equal(flagged.ev[0].status, plain.ev[0].status); assert.equal(flagged.ev[0].severity, plain.ev[0].severity);
  assert.deepEqual(flagged.f.map((x) => [x.id, x.urgency]), plain.f.map((x) => [x.id, x.urgency]), 'no urgency category is invented from the flag; that needs an approved policy');
  assert.equal(flagged.f.some((x) => x.urgency === 'urgent'), false);
});
test('P4 the analysis lists every lab-critical flag beside the application\'s own classification, so a disagreement is visible and never hidden (audit examples)', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Creatinine 9.0 CRITICAL mg/dL 0.7 - 1.3', 'TSH 80 HH uIU/mL 0.4 - 4.0', 'CRP 400 CRITICAL mg/L 0 - 5', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(a.labAlerts.length, 3);
  const by = Object.fromEntries(a.labAlerts.map((x) => [x.key, x]));
  assert.deepEqual(by.creatinine.flags, ['CRITICAL']); assert.equal(by.creatinine.appStatus, 'high'); assert.equal(by.creatinine.appSeverity, 'marked'); assert.equal(by.creatinine.notRatedCritical, true);
  assert.deepEqual(by.tsh.flags, ['HH']); assert.equal(by.crp.valueText, '400');
  assert.equal(a.urgentFindings.length, 0, 'no urgency invented');
  const rows = Object.fromEntries(a.measurements.map((m) => [m.key, m]));
  assert.deepEqual(rows.creatinine.flagsPrinted, ['CRITICAL']); assert.equal(rows.creatinine.labAlert, true); assert.equal(rows.albumin.labAlert, false);
  assert.ok(rows.creatinine.reviewReasons.some((r) => r.code === 'lab-critical-flag' && /does not confirm, grade or downgrade/.test(r.message)));
  assert.ok(a.warnings.some((w) => /3 results? carr(y|ies) a laboratory (critical|extreme)/i.test(w)));
});
test('P5 a lab-critical flag on a value the app calls NORMAL or cannot classify is surfaced too, with that disagreement stated', async () => {
  const a = await analyse(['Potassium 4.0 HH mmol/L 3.5 - 5.1', 'Glucose 280 CRITICAL']);
  const by = Object.fromEntries(a.labAlerts.map((x) => [x.key, x]));
  assert.equal(by.potassium.appStatus, 'normal'); assert.equal(by.potassium.notRatedCritical, true);
  assert.equal(by.glucose_random.appStatus, 'unknown', 'the unit-less value is unclassified, and the lab flag is still listed');
  assert.deepEqual(by.glucose_random.flags, ['CRITICAL']);
});
test('P6 where the app already rates a result critical, the lab flag is listed and notRatedCritical is false', async () => {
  const a = await analyse(['Potassium 6.4 HH mmol/L 3.5 - 5.1']);
  assert.equal(a.labAlerts[0].appSeverity, 'critical'); assert.equal(a.labAlerts[0].notRatedCritical, false);
  assert.ok(a.urgentFindings.length >= 1, 'the existing rule-based urgent finding is untouched');
});
test('P7 a summary that mentions the lab flag is part of the rule-based text, and no flag means no extra text', async () => {
  const flagged = await analyse(['Creatinine 9.0 CRITICAL mg/dL 0.7 - 1.3']); const plain = await analyse(['Creatinine 9.0 mg/dL 0.7 - 1.3']);
  assert.match(flagged.summary, /laboratory/i); assert.doesNotMatch(plain.summary, /laboratory (critical|extreme)/i);
  assert.deepEqual(plain.labAlerts, []); assert.deepEqual(plain.unrecognisedResults, []);
});
test('P8 the AI prompt carries the lab flag and forbids contradicting it', () => {
  const p = run('Age/Sex: 45 Y / Male\nCreatinine 9.0 CRITICAL mg/dL 0.7 - 1.3');
  const prompt = buildReportPrompt({ patient: p.patient, evaluated: p.ev, findings: p.f, reportType: 'x' });
  assert.match(prompt, /LABORATORY FLAG: CRITICAL/); assert.match(prompt, /must not be contradicted or played down/);
});

// ================= 3. adult-only rules do not classify under-18 patients =================
test('K1 the audit examples: a 2-year-old and a newborn with a normal heart rate and respiratory rate get NO urgent finding', () => {
  const hr = run('Heart Rate 150 bpm 100 - 160', { sex: 'male', age: 2 });
  assert.equal(hr.ev[0].status, 'normal'); assert.equal(hr.ev[0].severity, 'none'); assert.deepEqual(hr.f, [], 'previously: vitals:urgent "possible medical emergency" beside a Normal row');
  assert.deepEqual(run('Respiratory Rate 32 /min 20 - 40', { sex: 'male', age: 2 }).f, []);
  assert.deepEqual(run('Heart Rate 150 bpm 100 - 180', { sex: 'female', age: 0.05 }).f, []);
});
test('K2 the audit example: adult blood-pressure classes are not applied to a child', () => {
  const e = run('Blood Pressure 88/55 mmHg', { sex: 'male', age: 8 }).ev[0];
  assert.equal(e.status, 'unknown'); assert.equal(e.severity, 'none'); assert.equal(e.rangeUsed, null); assert.equal(e.paediatricNotInterpreted, true);
  assert.deepEqual(run('Blood Pressure 88/55 mmHg', { sex: 'male', age: 8 }).f, []);
  assert.ok(reviewReasonsFor(e).some((r) => r.code === 'paediatric-not-interpreted'));
});
test('K3 for a child the report\'s OWN printed range still decides High / Normal / Low, but the adult fixed critical table and every condition rule are not applied', () => {
  const wbc = run('WBC 14000 cells/cumm 4500 - 13500', { sex: 'male', age: 8 });
  assert.equal(wbc.ev[0].status, 'high'); assert.deepEqual(wbc.f, [], 'no condition finding from adult rules');
  const hb = run('Hemoglobin 6.5 g/dL 11.5 - 15.5', { sex: 'female', age: 10 });
  assert.equal(hb.ev[0].status, 'low'); assert.notEqual(hb.ev[0].severity, 'critical', 'the adult table (critical below 7) is not applied');
  assert.deepEqual(hb.f, []);
  const adult = run('Hemoglobin 6.5 g/dL 11.5 - 15.5', { sex: 'female', age: 30 });
  assert.equal(adult.ev[0].severity, 'critical'); assert.equal(adult.f[0].urgency, 'urgent');
});
test('K4 the adult cases are unchanged (regression guard): an adult with heart rate 150 still gets the existing urgent finding', () => {
  const r = run('Heart Rate 150 bpm', { sex: 'male', age: 30 }); assert.ok(r.f.some((x) => x.id === 'vitals' && x.urgency === 'urgent'));
  assert.ok(run('Blood Pressure 85/55 mmHg', { sex: 'male', age: 30 }).ev[0].severity === 'critical');
  assert.ok(deriveFindings(run('Heart Rate 150 bpm', { sex: 'male' }).ev, { sex: 'male' }).some((x) => x.urgency === 'urgent'), 'age unknown: unchanged (cannot be detected)');
  assert.ok(run('Heart Rate 150 bpm', { sex: 'male', age: 18 }).f.length > 0, '18 is an adult under the existing under-18 rule');
});
test('K5 end to end for an under-18 report: clearly marked not interpreted under age-specific rules; no conditions, no urgency, no risk level, no risk score', async () => {
  const a = await analyse(['Patient Name: Test Child   Age/Sex: 2 Y / Male', 'Heart Rate 150 bpm 100 - 160', 'Respiratory Rate 32 /min 20 - 40', 'Blood Pressure 88/55 mmHg', 'WBC 14000 cells/cumm 4500 - 13500']);
  assert.equal(a.patient.age, 2);
  assert.deepEqual(a.possibleConditions, []); assert.deepEqual(a.urgentFindings, []);
  assert.equal(a.riskLevel, 'Unknown'); assert.equal(a.riskScore, null);
  assert.equal(a.paediatricNotInterpreted, true);
  assert.ok(a.warnings.some((w) => /under 18/i.test(w) && /adult-only/i.test(w) && /not (been )?interpreted|no conditions/i.test(w)));
  assert.ok(a.limitations.some((l) => /under 18/i.test(l)));
  assert.match(a.summary, /under 18/i); assert.equal(a.primaryCondition.status === 'determined', false);
  const rows = Object.fromEntries(a.measurements.map((m) => [m.key, m]));
  assert.equal(rows.heart_rate.status, 'normal'); assert.equal(rows.blood_pressure.status, 'unknown'); assert.equal(rows.wbc.status, 'high');
  assert.equal(rows.blood_pressure.paediatric, true);
});
test('K6 a lab-critical flag on a child\'s result is still surfaced (the age rule hides app interpretation, never the laboratory\'s flag)', async () => {
  const a = await analyse(['Age/Sex: 5 Y / Female', 'Potassium 7.1 HH mmol/L 3.5 - 5.1']);
  assert.equal(a.labAlerts.length, 1); assert.deepEqual(a.possibleConditions, []);
  assert.equal(a.paediatricNotInterpreted, true);
});
test('K7 an adult report is untouched: no paediatric marker, same risk level as before', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'SGPT (ALT) 48 U/L 7 - 40']);
  assert.equal(a.paediatricNotInterpreted, false); assert.notEqual(a.riskLevel, 'Unknown'); assert.equal(typeof a.riskScore, 'number');
  assert.equal(a.limitations.some((l) => /under 18/i.test(l)), false);
});

// ================= 4. the risk level and abnormality index are labelled unvalidated =================
test('R1 the analysis states that the risk level and abnormality index are an unvalidated software calculation, not a probability, and the numbers are unchanged', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'SGPT (ALT) 48 U/L 7 - 40', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(a.riskBasis, 'unvalidated-software-calculation');
  assert.match(a.riskNote, /not a validated clinical risk score/i); assert.match(a.riskNote, /not a probability/i); assert.match(a.riskNote, /not a diagnosis/i);
  assert.ok(['Low', 'Medium', 'High'].includes(a.riskLevel)); assert.equal(typeof a.riskScore, 'number', 'the feature is kept, not removed');
});

// ================= 5. pending clinical decisions are recorded, not decided =================
test('D1 everything that needs a clinician is recorded as pending in the clinical review data, with nothing decided or approved', () => {
  const ids = new Set(CLINICAL_DECISIONS.map((d) => d.id));
  for (const id of ['lab-critical-flag-policy', 'unrecognised-tests-policy', 'paediatric-rules', 'pregnancy-handling', 'risk-score-validation', 'default-ranges-provenance', 'guideline-thresholds-uninventoried', 'patient-facing-text-review', 'urgency-tiers-definition', 'urgent-vs-critical-boundaries', 'severity-percentage-rule', 'hb-high-critical']) assert.ok(ids.has(id), id);
  for (const d of CLINICAL_DECISIONS) { assert.equal(d.decision, null, d.id); assert.equal(d.approvedBy, null, d.id); }
  const engineering = new Map(ENGINEERING_NOTES.map((n) => [n.id, n]));
  for (const id of ['lab-flag-visibility', 'unrecognised-flagged-results', 'lab-flag-not-downgraded', 'paediatric-adult-rules', 'risk-score-labelling']) assert.ok(engineering.has(id), id);
  assert.match(engineering.get('paediatric-adult-rules').summary + engineering.get('paediatric-adult-rules').fix, /age is not printed|age cannot be detected|no age/i, 'the limit (age not on the report) is recorded');
});
