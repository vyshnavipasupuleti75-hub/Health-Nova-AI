// Primary suspected condition: chosen from the values actually extracted from the uploaded report, never hardcoded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { selectPrimaryCondition, displayName, NO_CONDITION_MESSAGE } from '../services/primaryCondition.js';

process.env.AI_PROVIDER = 'local';
const header = ['CITY DIAGNOSTIC LAB', 'Patient Name: Test Patient   Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE'];
const run = async (lines) => (await analyzeReport({ buffer: makePdf([...header, ...lines]), mimeType: 'application/pdf' })).analysis.primaryCondition;

test('diabetes report: the condition comes first and its supporting values carry the report\'s own numbers, units and ranges', async () => {
  const pc = await run(['Fasting Blood Sugar 182 H mg/dL 70 - 100', 'Post Prandial Sugar 264 H mg/dL < 140', 'HbA1c 8.4 H % 4.0 - 5.6']);
  assert.equal(pc.status, 'determined');
  assert.equal(pc.name, 'Diabetes mellitus');
  const byName = Object.fromEntries(pc.supporting.map((m) => [m.key, m]));
  assert.equal(byName.hba1c.valueText, '8.4'); assert.equal(byName.hba1c.unit, '%'); assert.match(byName.hba1c.referenceRange, /4\.0/);
  assert.equal(byName.glucose_fasting.valueText, '182'); assert.equal(byName.glucose_fasting.unit, 'mg/dL');
  assert.equal(byName.glucose_pp.valueText, '264');
  assert.ok(pc.explanation.length > 20 && pc.nextSteps.length > 0);
});

test('values are taken from the report, not from a template: different numbers give different output', async () => {
  const a = await run(['HbA1c 7.2 H % 4.0 - 5.6', 'Fasting Blood Sugar 131 H mg/dL 70 - 100']);
  const b = await run(['HbA1c 11.9 H % 4.0 - 5.6', 'Fasting Blood Sugar 305 H mg/dL 70 - 100']);
  assert.equal(a.supporting.find((m) => m.key === 'hba1c').valueText, '7.2');
  assert.equal(b.supporting.find((m) => m.key === 'hba1c').valueText, '11.9');
  assert.ok(!JSON.stringify(a).includes('11.9') && !JSON.stringify(b).includes('7.2'));
});

test('the first abnormal value does not decide: a mildly raised ALT listed first does not outrank a clear diabetes pattern', async () => {
  const pc = await run(['SGPT (ALT) 50 H U/L < 41', 'Fasting Blood Sugar 190 H mg/dL 70 - 100', 'HbA1c 8.0 H % 4.0 - 5.6']);
  assert.equal(pc.name, 'Diabetes mellitus');
  assert.ok(pc.otherAbnormal.some((m) => m.key === 'alt') || pc.otherFindings.length, 'the ALT finding is still reported under other findings');
});

test('multiple abnormalities: one primary, the rest listed as other significant findings and alternatives', async () => {
  const pc = await run(['Random Blood Sugar 214 H mg/dL 70 - 140', 'Triglycerides 260 H mg/dL < 150', 'HDL Cholesterol 34 L mg/dL > 40', 'SGPT (ALT) 78 H U/L < 41']);
  assert.equal(pc.status, 'determined');
  const all = [pc.id, ...pc.otherFindings.map((f) => f.id)];
  assert.ok(all.includes('diabetes-range') && all.includes('dyslipidemia') && all.includes('liver-enzymes'), all.join());
  assert.ok(!pc.otherFindings.some((f) => f.id === pc.id), 'primary is not repeated in the others');
});

test('urgency outranks everything: an urgent candidate becomes primary', () => {
  const mk = (id, condition, urgency, evidenceLevel, keys) => ({ id, title: id, condition, urgency, evidenceLevel, explanation: 'x', keys, evidence: [], nextSteps: [] });
  const ms = [{ key: 'a', name: 'A', valueText: '1', status: 'high', severity: 'mild' }, { key: 'b', name: 'B', valueText: '2', status: 'high', severity: 'critical' }];
  assert.equal(selectPrimaryCondition({ findings: [mk('f1', 'Possible one', 'soon', 'strong', ['a']), mk('f2', 'Possible two', 'urgent', 'limited', ['b'])], measurements: ms }).id, 'f2');
  assert.equal(selectPrimaryCondition({ findings: [mk('f1', 'Possible one', 'soon', 'limited', ['a']), mk('f2', 'Possible two', 'soon', 'strong', ['b'])], measurements: ms }).id, 'f2');
  assert.equal(selectPrimaryCondition({ findings: [mk('f1', 'Possible one', 'soon', 'moderate', ['a']), mk('f2', 'Possible two', 'soon', 'moderate', ['b'])], measurements: ms }).id, 'f2', 'heavier supporting values win ties');
});

test('a finding without a named condition is never promoted to a disease', () => {
  const f = { id: 'x', title: 'Raised urea', condition: null, urgency: 'urgent', evidenceLevel: 'strong', keys: ['a'], evidence: [], nextSteps: [] };
  const pc = selectPrimaryCondition({ findings: [f], measurements: [{ key: 'a', name: 'Urea', valueText: '99', status: 'high', severity: 'marked' }] });
  assert.equal(pc.status, 'undetermined'); assert.equal(pc.name, null);
  assert.equal(pc.headline, 'Elevated Urea', 'reported as the abnormal value, not as a disease'); assert.equal(pc.supporting[0].valueText, '99');
  assert.ok(!pc.otherFindings.some((o) => o.id === 'x'), 'the same value is not listed twice');
});

test('normal report: states that no primary condition can be determined and why', async () => {
  const pc = await run(['Hemoglobin 14.6 g/dL 13.0 - 17.0', 'Fasting Blood Sugar 88 mg/dL 70 - 100', 'HbA1c 5.1 % 4.0 - 5.6']);
  assert.equal(pc.status, 'undetermined'); assert.equal(pc.message, NO_CONDITION_MESSAGE);
  assert.equal(pc.message, 'No primary condition could be determined from the available report data');
  assert.match(pc.missing, /within the reference range/); assert.equal(pc.name, null);
});

test('an isolated abnormal value with no recognised pattern is reported, not turned into a disease', async () => {
  const pc = await run(['Hemoglobin 19.4 H g/dL 13.0 - 17.0', 'Fasting Blood Sugar 90 mg/dL 70 - 100']);
  assert.equal(pc.status, 'undetermined'); assert.match(pc.missing, /do(es)? not form a recognised pattern/);
  assert.ok(pc.otherFindings.length + pc.otherAbnormal.length > 0);
});

test('no readable values: insufficient, nothing invented', async () => {
  const analysis = (await analyzeReport({ buffer: makePdf(['Clinic note', 'Patient complained of headache for two days.', 'Advised rest. Report attached separately.']), mimeType: 'application/pdf' })).analysis;
  assert.equal(analysis.primaryCondition.status, 'insufficient'); assert.equal(analysis.primaryCondition.name, null);
  assert.match(analysis.primaryCondition.missing, /No measurable/);
});

test('liver-panel report: the condition comes from the lab rules; the ML model is not consulted for it', async () => {
  const lines = ['Total Bilirubin 2.4 H mg/dL 0.3 - 1.2', 'SGOT (AST) 140 H U/L < 40', 'SGPT (ALT) 180 H U/L < 41', 'Alkaline Phosphatase 160 H U/L 44 - 147', 'Albumin 4.0 g/dL 3.5 - 5.2', 'Total Protein 7.0 g/dL 6.0 - 8.3'];
  const pc = await run(lines);
  assert.equal(pc.status, 'determined'); assert.match(pc.name, /^(Elevated|Low) /); assert.doesNotMatch(JSON.stringify(pc), /cause not determined/i);
  assert.ok(pc.supporting.every((m) => m.referenceRange), 'each abnormal value carries its reference range');
  const src = fs.readFileSync(new URL('../services/primaryCondition.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /import .*mlClient|mlPrediction|predictLiver|random.?forest|xgboost/i);
});

test('displayName drops the "Possible" prefix only', () => {
  assert.equal(displayName('Possible diabetes mellitus'), 'Diabetes mellitus');
  assert.equal(displayName('Hypotension'), 'Hypotension');
  assert.equal(displayName(null), '');
});

test('an isolated raised ALT is headlined by the test itself, with its value and range, and no disease is assigned', async () => {
  const pc = await run(['SGPT (ALT) 78 H U/L < 41', 'SGOT (AST) 30 U/L < 40', 'Total Bilirubin 0.8 mg/dL 0.3 - 1.2', 'Albumin 4.2 g/dL 3.5 - 5.2']);
  assert.equal(pc.status, 'determined'); assert.equal(pc.classification, 'laboratory-abnormality');
  assert.match(pc.name, /^Elevated ALT/); assert.doesNotMatch(pc.name, /fatty|hepatitis|cause not determined/i);
  assert.deepEqual(pc.supporting.map((m) => [m.key, m.valueText, m.unit]), [['alt', '78', 'U/L']]);
  assert.match(pc.supporting[0].referenceRange, /41/);
  assert.ok(pc.contradictory.some((c) => /AST/.test(c)), 'normal related markers are reported as not fitting a wider liver pattern');
});

test('the headline follows the report: a different abnormal test gives a different headline', async () => {
  assert.match((await run(['Platelet Count 90000 L /cumm 150000 - 410000'])).name, /^Low Platelet/i);
  assert.match((await run(['Platelet Count 620000 H /cumm 150000 - 410000'])).name, /^Elevated Platelet/i);
});

test('the dashboard "main finding" and the summary headline come from the same source', async () => {
  const a = (await analyzeReport({ buffer: makePdf([...header, 'SGPT (ALT) 78 H U/L < 41']), mimeType: 'application/pdf' })).analysis;
  assert.ok(a.prediction.startsWith(a.primaryCondition.name)); assert.doesNotMatch(a.prediction, /cause not determined/i);
});
