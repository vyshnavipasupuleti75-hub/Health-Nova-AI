// Reproducible extraction / interpretation tests with independently known answers.
//   npm test                      runs everything here
//   node tests/benchmark/run.js dev|stress-dev|heldout|stress-heldout [--errors]   prints the full metrics
// The ground truth comes from the generator's own specification (what it printed on the page) and published thresholds
// applied to the true values; it never comes from the parser. No real patient data is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSet } from './benchmark/generate.js';
import { evaluate } from './benchmark/evaluate.js';
import { SETS } from './benchmark/run.js';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { extractReportText, ReportFileError } from '../services/reportExtraction.js';
import { parseReportText, parsePatientDetails } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';

process.env.AI_PROVIDER = 'local';
const header = ['CITY DIAGNOSTIC LAB', 'Patient Name: Test Patient   Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE'];
const analyze = async (lines, overrides = {}) => (await analyzeReport({ buffer: makePdf(lines), mimeType: 'application/pdf', ...overrides }));
const evalText = (text) => { const p = parseReportText(text); return { ...p, evaluated: p.measurements.map((m) => evaluateMeasurement(m, p.patient)) }; };

// ---------------- benchmark gates (all four tiers) ----------------
for (const name of Object.keys(SETS)) {
  test(`benchmark ${name}: extraction, abnormal classification and condition rules meet the gates`, () => {
    const m = evaluate(generateSet(...SETS[name]));
    assert.ok(m.extraction.goldItems > 1000, 'enough items for a meaningful estimate');
    assert.ok(m.extraction.fullRecordAccuracy >= 0.97, `full-record extraction ${m.extraction.fullRecordAccuracy}`);
    assert.equal(m.extraction.spuriousItems, 0, 'no value is invented from noise lines');
    assert.ok(m.extraction.valueAccuracy >= 0.999, 'a value is never altered');
    assert.ok(m.abnormal.accuracy >= 0.97 && m.abnormal.recall >= 0.97 && m.abnormal.specificity >= 0.97, JSON.stringify([m.abnormal.accuracy, m.abnormal.recall, m.abnormal.specificity]));
    assert.ok(m.abnormal.accuracy > m.abnormal.baselines.printedFlagsOnly.accuracy + 0.1, 'clearly better than trusting printed flags only');
    assert.ok(m.patient.sexAccuracy >= 0.97 && m.patient.ageAccuracy >= 0.97, 'patient age and sex are read');
    assert.ok(m.conditions.recall >= 0.97 && m.conditions.precision >= 0.95, JSON.stringify([m.conditions.recall, m.conditions.precision]));
  });
}

// ---------------- hand-written edge cases (expected results written by hand) ----------------
test('range-less values use the patient\'s sex: haemoglobin 12.5 is normal for a woman and low for a man', () => {
  assert.equal(evalText('Age/Sex: 30 Y / Female\nHemoglobin 12.5 g/dL').evaluated[0].status, 'normal');
  assert.equal(evalText('Age/Sex: 30 Y / Male\nHemoglobin 12.5 g/dL').evaluated[0].status, 'low');
});
test('values exactly on a reference limit are normal, not abnormal', () => {
  const s = evalText('Hemoglobin 12.0 g/dL 12.0 - 15.5\nAlbumin 5.2 g/dL 3.5 - 5.2').evaluated.map((e) => e.status);
  assert.deepEqual(s, ['normal', 'normal']);
});
test('inequality values keep their value and comparator', () => {
  const [crp, bili] = evalText('CRP <0.5 mg/L < 5\nBilirubin Direct >2.0 mg/dL 0 - 0.3').evaluated;
  assert.equal(crp.value, 0.5); assert.equal(crp.comparator, '<'); assert.equal(crp.status, 'normal');
  assert.equal(bili.value, 2); assert.equal(bili.comparator, '>'); assert.equal(bili.status, 'high');
});
test('decimal comma, thousands separator and SI units are read correctly', () => {
  const r = parseReportText('Hemoglobin 13,2 g/dL 12.0 - 15.5\nTotal WBC Count 11,800 cells/cumm 4000 - 11000\nCreatinine 106 umol/L 62 - 106').measurements;
  assert.deepEqual(r.map((m) => m.value), [13.2, 11800, 106]);
});
test('a reference range is never assigned to the neighbouring test', () => {
  const [glu, urea] = parseReportText('Fasting Blood Sugar 95 mg/dL\nBlood Urea 30 mg/dL 15 - 40').measurements;
  assert.equal(glu.reportRange, null); assert.equal(urea.reportRange.high, 40);
});
test('two results on one line and a wrapped test name are both read as the right tests', () => {
  const two = parseReportText('Hemoglobin 13.2 g/dL 12.0 - 15.5   MCV 85 fL 80 - 100').measurements;
  assert.deepEqual(two.map((m) => [m.key, m.value, m.reportRange.high]), [['hemoglobin', 13.2, 15.5], ['mcv', 85, 100]]);
  const wrapped = parseReportText('LDL\nCholesterol: 147 H mg/dL Ref: < 100').measurements;
  assert.deepEqual(wrapped.map((m) => m.key), ['ldl'], 'a fragment must not become total cholesterol');
});
test('"Ref:" is a label, not part of the unit', () => {
  assert.equal(parseReportText('Total WBC Count 7.2 x10^3/uL Ref: 4.0 - 11.0').measurements[0].unit, 'x10^3/uL');
});
test('patient age and sex are read from common header formats, and months are not years', () => {
  assert.deepEqual(parsePatientDetails('Asha Rao (F, 45 years)'), { age: 45, sex: 'female', name: null });
  assert.deepEqual(parsePatientDetails('Sex/Age: Female / 34 Y'), { age: 34, sex: 'female', name: null });
  assert.equal(parsePatientDetails('Age: 6 Months Sex: Male').age, 0.5);
});
test('garbage, unreadable text and OCR-style fragments never produce invented values', async () => {
  assert.deepEqual(parseReportText('qwe zxc 12 asd\nl3.2 g/dL Hb\n#### 99 ###\nhemoglobin\nPatient is advised rest').measurements, []);
  const { analysis } = await analyze(['Clinic note', 'Patient complained of headache.', 'Advised rest.']);
  assert.equal(analysis.insufficientInformation, true); assert.equal(analysis.primaryCondition.status, 'insufficient');
  assert.equal(analysis.measurements.length, 0); assert.equal(analysis.possibleConditions.length, 0);
});
test('a conflicting repeated result is flagged for review, not silently dropped', async () => {
  const { analysis } = await analyze([...header, 'Hemoglobin 13.2 g/dL 12.0 - 15.5', 'Hemoglobin 9.1 g/dL 12.0 - 15.5']);
  assert.ok(analysis.warnings.some((w) => /more than once with different results \(13\.2 g\/dL and 9\.1 g\/dL\)/.test(w)), analysis.warnings.join('|'));
});
test('a printed flag that contradicts the printed range is flagged for review', async () => {
  const { analysis } = await analyze([...header, 'Hemoglobin 13.2 H g/dL 12.0 - 15.5']);
  assert.ok(analysis.warnings.some((w) => /marks this value "High" but it is within the printed reference range/.test(w)));
  assert.equal(analysis.measurements[0].status, 'normal', 'the printed range decides; the flag does not silently override it');
});
test('children: adult ranges are not applied to values without a printed range', async () => {
  const { analysis } = await analyze(['Age: 6 Years Sex: Male', 'Creatinine 0.4 mg/dL']);
  assert.equal(analysis.measurements[0].status, 'unknown'); assert.ok(analysis.warnings.some((w) => /under 18/.test(w)));
  const printed = evalText('Age: 6 Years Sex: Male\nCreatinine 0.4 mg/dL 0.2 - 0.6').evaluated[0];
  assert.equal(printed.status, 'normal', 'a range printed by the laboratory is still used');
});
test('potentially critical values are escalated as urgent', async () => {
  const { analysis } = await analyze([...header, 'Potassium 6.4 mmol/L 3.5 - 5.1', 'Hemoglobin 6.1 g/dL 13 - 17', 'Platelet Count 15000 cells/cumm 150000 - 410000', 'Fasting Blood Sugar 38 mg/dL 70 - 100']);
  const urgent = analysis.possibleConditions.filter((f) => f.urgency === 'urgent').map((f) => f.id);
  for (const id of ['electrolytes', 'anemia', 'platelets-low', 'low-glucose']) assert.ok(urgent.includes(id), `${id} urgent: ${urgent}`);
  assert.ok(analysis.urgentFindings.length >= 4);
});
test('one abnormal value does not become a disease: an isolated high haemoglobin gives no named condition', async () => {
  const { analysis } = await analyze([...header, 'Hemoglobin 19.4 H g/dL 13.0 - 17.0', 'Fasting Blood Sugar 90 mg/dL 70 - 100']);
  assert.equal(analysis.primaryCondition.status, 'undetermined'); assert.equal(analysis.primaryCondition.name, null);
});
test('every possible condition says what supports it, what argues against it, what is missing, and is never "confirmed"', async () => {
  const { analysis } = await analyze([...header, 'Fasting Blood Sugar 132 H mg/dL 70 - 100', 'HbA1c 5.4 % 4.0 - 5.6']);
  const f = analysis.possibleConditions.find((x) => x.id === 'diabetes-range');
  assert.deepEqual(f.supporting.map((s) => [s.key, s.valueText, s.unit, s.referenceRange]), [['glucose_fasting', '132', 'mg/dL', '70 - 100']]);
  assert.ok(f.contradictory.some((c) => /HbA1c: 5\.4 %.*within range/.test(c)));
  assert.ok(f.missing.some((m) => /post-meal glucose/.test(m)) && f.missing.some((m) => /confirmation/.test(m)));
  assert.equal(f.status, 'requires-confirmation'); assert.equal(f.classification, 'possible-condition');
  for (const g of analysis.possibleConditions) assert.ok(!/confirmed/i.test(g.status) && ['suspected', 'requires-confirmation'].includes(g.status));
});
test('opposing results in one report (low and high glucose) are stated as conflicting evidence', async () => {
  const { analysis } = await analyze([...header, 'Fasting Blood Sugar 58 L mg/dL 70 - 100', 'Post Prandial Sugar 260 H mg/dL < 140', 'HbA1c 8.1 H % 4.0 - 5.6']);
  assert.ok(analysis.primaryCondition.contradictory.some((c) => /point in different directions/.test(c)));
  assert.equal(analysis.primaryCondition.findingStatus, 'requires-confirmation');
});

// ---------------- file handling and robustness ----------------
test('empty, text, truncated, wrong-type and corrupt image files are rejected cleanly and never crash the process', async () => {
  const bad = {
    empty: Buffer.alloc(0), text: Buffer.from('hello world this is not a pdf'), zip: Buffer.from('PK\u0003\u0004aaaaaaaaaaaa'),
    truncatedPdf: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog'),
    truncatedPng: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0]), truncatedJpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]),
  };
  for (const [name, buffer] of Object.entries(bad)) {
    const expectedStatus = name === 'empty' ? 400 : name.startsWith('truncated') ? 422 : 415;
    await assert.rejects(() => extractReportText(buffer), (e) => e instanceof ReportFileError && e.status === expectedStatus, name);
  }
});
test('the PDF path gives the same measurements as the plain text it was made from', async () => {
  const reports = generateSet(5000, 25);
  for (const r of reports) {
    const lines = r.lines.flatMap((l) => l.split('\n'));
    const direct = parseReportText(lines.join('\n')).measurements.map((m) => [m.key, m.value, m.unit]);
    const viaPdf = parseReportText((await extractReportText(makePdf(lines))).text).measurements.map((m) => [m.key, m.value, m.unit]);
    assert.deepEqual(viaPdf, direct, `seed ${r.seed}`);
  }
});
test('privacy: analysing a named patient writes nothing identifying to the logs, and the source text stays separate from the interpretation', async () => {
  const seen = [];
  const originals = ['log', 'info', 'warn', 'error'].map((k) => [k, console[k]]);
  for (const [k] of originals) console[k] = (...a) => seen.push(a.join(' '));
  let result;
  try { result = await analyze(['Patient Name: Zaphod Beeblebrox   Age/Sex: 45 Y / Male', 'Hemoglobin 13.2 g/dL 12.0 - 15.5', 'HbA1c 7.9 H % 4.0 - 5.6']); } finally { for (const [k, fn] of originals) console[k] = fn; }
  assert.ok(!seen.join('\n').match(/Zaphod|Beeblebrox|13\.2|7\.9/), 'no name or lab value in logs');
  assert.match(result.extractedText, /Zaphod Beeblebrox/, 'the original text is kept unchanged');
  // The extracted name now lives in analysis.patient.name (by design) and nowhere else: not in any generated interpretation.
  const { patient, ...interpretation } = result.analysis;
  assert.equal(patient.name, 'Zaphod Beeblebrox');
  assert.ok(!JSON.stringify(interpretation).includes('Beeblebrox'), 'the generated interpretation does not repeat the patient name');
  for (const m of result.analysis.measurements) assert.ok(result.extractedText.includes(m.rawLine.split(' ')[0]), 'each value traces back to a line of the source');
});

test('a result-like line that matches no known test (e.g. an OCR misreading) is flagged for review, and ordinary noise is not', async () => {
  const p = parseReportText('Hernogiobin 9.8Lg/dL13.0- 17.0\nHbA1c 8.4 H % 4.0-5.6\nSample collected on 12/03/2024 09:30\nPhone: 044 2345 6789');
  assert.deepEqual(p.measurements.map((m) => m.key), ['hba1c']);
  assert.equal(p.unrecognised.length, 1);
  const { analysis } = await analyze([...header, 'Hernogiobin 9.8Lg/dL13.0- 17.0', 'HbA1c 8.4 H % 4.0-5.6']);
  assert.ok(analysis.warnings.some((w) => /look like test results but could not be matched/.test(w)));
  assert.equal(analysis.measurements.length, 1, 'the unmatched line is not turned into a value');
});
test('an OCR value that lost its decimal point is marked implausible instead of being interpreted', () => {
  const e = evalText('HbA1c 84 H % 4.0-5.6').evaluated[0];
  assert.equal(e.status, 'implausible');
});
