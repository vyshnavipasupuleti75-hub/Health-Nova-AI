// Tests of the real-world evaluation TOOLING (backend/evaluation/real-world).
// The fixtures here are SYNTHETIC and carry provenance "synthetic-selftest"; the real-world mode refuses them, and nothing in this
// file says anything about accuracy on real reports. Real reports are never used by the automated tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { makePdf } from './helpers/makePdf.js';
import { makeReport } from './benchmark/generate.js';
import { blankLabel, validateLabel, splitFor, PROVENANCE } from '../evaluation/real-world/schema.js';
import { screenReport, screenText } from '../evaluation/real-world/screen.js';
import { scoreReport, aggregate, MIN_N } from '../evaluation/real-world/metrics.js';
import { runEvaluation, screenAll, ensureDirs, dirs, loadLabels } from '../evaluation/real-world/runner.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hn-rw-'));
const NOISE_WITH_IDENTIFIERS = /Sample collected|Printed|Phone|Lab No|Reg No|NABL|Dr\./;

/** A fully valid SELF-TEST label built from the synthetic generator's ground truth. */
function selftestLabel(reportId, seed) {
  const r = makeReport(seed);
  const label = {
    ...blankLabel(reportId), provenance: PROVENANCE.selftest, authorization: 'Synthetic self-test fixture produced by the test suite',
    deidentification: { method: 'synthetic - no patient', checkedBy: 'selftest', date: '2025-01-01' }, lab: 'LAB-S', tags: ['pdf-text'],
    patient: { age: r.patient.age, sex: r.patient.sex },
    tests: r.gold.map((g) => ({ printedName: g.key, catalogKey: g.key, value: g.printedValue, comparator: g.comparator || null, qualitative: null, unit: g.unit, range: g.range, printedFlag: null, clinicianStatus: g.label })),
    conditions: { reviewed: true, labels: r.goldConditions, notes: '' },
    review: { status: 'verified', reviewer: { id: 'selftest', role: 'clinician' }, date: '2025-01-01', secondReviewer: null },
  };
  const lines = r.lines.flatMap((l) => l.split('\n')).filter((l) => !NOISE_WITH_IDENTIFIERS.test(l)).map((l) => (/^(Patient Name|Name|Patient:)|\(F,|\(M,/.test(l) ? 'Patient Name: [REDACTED]   Age/Sex: 45 Y / Male' : l));
  return { label, pdf: makePdf(lines) };
}
const idWithSplit = (want, prefix = 'T') => { for (let i = 0; i < 500; i += 1) if (splitFor(`${prefix}${i}`) === want) return `${prefix}${i}`; throw new Error('no id'); };
function install(dataDir, id, seed, { corrupt } = {}) {
  const d = ensureDirs(dataDir); const { label, pdf } = selftestLabel(id, seed);
  fs.writeFileSync(path.join(d.labels, `${id}.json`), JSON.stringify(corrupt ? corrupt(label) : label));
  fs.writeFileSync(path.join(d.reports, `${id}.pdf`), pdf);
  return label;
}

// ---------------- data protection ----------------
test('screening flags identifiers by TYPE and COUNT only, and never returns the text it matched', async () => {
  const dirty = makePdf(['Patient Name: Zaphod Beeblebrox   Age/Sex: 45 Y / Male', 'DOB: 12/03/1980', 'Phone: 044 2345 6789', 'Email: zaphod@example.com', 'UHID 884422119', 'Hemoglobin 13.2 g/dL 12.0 - 15.5']);
  const r = await screenReport(dirty);
  assert.equal(r.passed, false);
  for (const type of ['identifier-field', 'date', 'phone-number', 'email']) assert.ok(r.findings[type] >= 1, `${type}: ${JSON.stringify(r.findings)}`);
  assert.ok(!JSON.stringify(r).match(/Zaphod|Beeblebrox|1980|2345|example\.com|884422119/), 'no matched text in the result');
});
test('screening passes a redacted report, and does not mistake reference ranges, big counts or the "TEST NAME" header for identifiers', async () => {
  const clean = makePdf(['Patient Name: [REDACTED]   Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE', 'Platelet Count 250000 cells/cumm 150000 - 410000', 'Total WBC Count 7200 cells/cumm 4000 - 11000', 'Hemoglobin 13.2 g/dL 12.0 - 15.5', 'TSH 2.35 uIU/mL 0.4 - 4.0']);
  const r = await screenReport(clean);
  assert.deepEqual(r.findings, {}); assert.equal(r.passed, true); assert.equal(r.manualVisualCheckRequired, true, 'a person must still check logos, photos and barcodes');
});
test('screening flags identifying file metadata', async () => {
  const pdf = makePdf(['Hemoglobin 13.2 g/dL 12.0 - 15.5']).toString('latin1').replace('%PDF-1.4\n', '%PDF-1.4\n% x\n').replace('/Type /Catalog', '/Type /Catalog /Author (Dr Someone) /Title (Report for Someone)');
  const r = await screenReport(Buffer.from(pdf, 'latin1'));
  assert.ok(Object.keys(r.findings).some((k) => k.startsWith('pdf-metadata')), JSON.stringify(r.findings));
});
test('screenText counts patterns without keeping them', () => {
  const c = screenText('Mr. Rahul Verma\nCall 98765 43210\n14-03-2024\nrahul@x.org');
  assert.ok(c['titled-name'] && c['date'] && c.email);
});

// ---------------- labels ----------------
test('a blank template is not scoreable and contains no system output (blind labelling)', () => {
  const t = blankLabel('R0001');
  assert.equal(t.review.status, 'draft'); assert.equal(t.tests.length, 1); assert.equal(t.tests[0].value, null);
  assert.ok(validateLabel(t).length > 5);
});
test('real-world mode rejects synthetic or unauthorised labels; self-test mode accepts only synthetic ones', () => {
  const { label } = selftestLabel(idWithSplit('dev'), 1);
  assert.deepEqual(validateLabel(label, { selftest: true }), []);
  assert.ok(validateLabel(label).some((e) => /provenance must be "real-deidentified"/.test(e)), 'synthetic data can never be scored as real');
  const real = { ...label, provenance: PROVENANCE.real };
  assert.deepEqual(validateLabel(real), []);
  assert.ok(validateLabel({ ...real, authorization: '' }).some((e) => /authorization/.test(e)));
  assert.ok(validateLabel({ ...real, review: { ...real.review, status: 'draft' } }).some((e) => /verified/.test(e)));
  assert.ok(validateLabel({ ...real, split: real.split === 'dev' ? 'final' : 'dev' }).some((e) => /split must be/.test(e)), 'the split cannot be hand-picked');
  assert.ok(validateLabel({ ...real, conditions: { reviewed: true, labels: [], notes: 'Seen 12/03/2024 by Dr. Rao' } }).some((e) => /identifier/.test(e)));
  assert.ok(validateLabel({ ...real, tests: [{ ...real.tests[0], catalogKey: 'not-a-key' }] }).some((e) => /catalogKey/.test(e)));
});
test('split assignment is deterministic and roughly 40/60', () => {
  assert.equal(splitFor('R0001'), splitFor('R0001'));
  const dev = Array.from({ length: 2000 }, (_, i) => splitFor(`R${i}`)).filter((s) => s === 'dev').length;
  assert.ok(dev > 700 && dev < 900, String(dev));
});

// ---------------- metrics ----------------
const analysis = (measurements, extra = {}) => ({ measurements, warnings: [], extraction: { characters: 500, method: 'pdf-text', valuesFound: measurements.length, ocrConfidence: null }, possibleConditions: [], primaryCondition: { status: 'undetermined' }, ...extra });
const m = (key, value, unit, status, range = null) => ({ key, value, valueText: String(value), comparator: null, unit, status, referenceRange: range, referenceSource: range ? 'report' : null });
const lt = (catalogKey, value, unit, clinicianStatus, range = null) => ({ printedName: catalogKey, catalogKey, value, comparator: null, qualitative: null, unit, range, printedFlag: null, clinicianStatus });

test('scoreReport counts every kind of error separately', () => {
  const label = { ...blankLabel('X1'), lab: 'LAB-T', tags: ['phone-photo'], tests: [
    lt('hemoglobin', 13.2, 'g/dL', 'normal', { low: 12, high: 15.5 }), lt('alt', 80, 'U/L', 'high', { low: null, high: 41 }), lt('tsh', 2.1, 'uIU/mL', 'normal'),
    lt('ferritin', 20, 'ng/mL', 'low'), lt('crp', 3, 'mg/L', 'normal'), { ...lt('x', 1, 'u', 'normal'), catalogKey: 'NOT_IN_CATALOG' },
  ], conditions: { reviewed: true, labels: ['liver-enzymes', 'anemia'], notes: '' } };
  const a = analysis([
    m('hemoglobin', 13.2, 'g/dL', 'normal', '12 - 15.5'),            // fully correct
    m('alt', 8.0, 'U/L', 'normal', '< 41'),                          // wrong value; and it calls an abnormal value normal
    m('tsh', 2.1, 'mIU/L', 'normal'),                                // unit differs in text but equivalent? mIU/L vs uIU/mL
    m('crp', 3, 'mg/L', 'high'),                                     // false alarm
    m('glucose_fasting', 90, 'mg/dL', 'normal'),                     // not on the report: false positive
  ], { possibleConditions: [{ id: 'anemia' }, { id: 'dyslipidemia' }] });
  const s = scoreReport(label, a);
  assert.deepEqual([s.inCatalog, s.outOfCatalog, s.detected, s.missed, s.falsePositives], [5, 1, 4, 1, 1]);
  assert.equal(s.valueOk, 3); assert.equal(s.fullOk >= 1, true);
  assert.deepEqual(s.bin, { tp: 0, fp: 1, tn: 2, fn: 1 });
  assert.equal(s.goldAbnormal, 2); assert.equal(s.goldAbnormalCaught, 0, 'ferritin missed and ALT called normal: no abnormal value caught');
  assert.deepEqual([s.conditions.tp, s.conditions.fp, s.conditions.fn], [1, 1, 1]);
  assert.ok(s.failures.some((f) => f.kind === 'missed' && f.catalogKey === 'ferritin'));
  assert.ok(s.failures.some((f) => f.kind === 'false-positive' && f.catalogKey === 'glucose_fasting'));
});
test('abstentions (unknown/implausible) are reported separately and are never counted as correct', () => {
  const label = { ...blankLabel('X2'), lab: 'LAB-T', tags: [], tests: [lt('hba1c', 8.4, '%', 'high', { low: 4, high: 5.6 })], conditions: { reviewed: false, labels: [], notes: '' } };
  const s = scoreReport(label, analysis([m('hba1c', 84, '%', 'implausible', '4.0 - 5.6')]));
  assert.equal(s.abstained, 1); assert.equal(s.answered, 0); assert.equal(s.goldAbnormalCaught, 0);
  assert.equal(s.valueOk, 0, 'the lost decimal point is an extraction error');
});
test('percentages are withheld below the minimum sample size; counts are always shown', () => {
  const label = { ...blankLabel('X3'), lab: 'LAB-T', tags: ['rotated'], tests: [lt('hemoglobin', 13.2, 'g/dL', 'normal')], conditions: { reviewed: false, labels: [], notes: '' } };
  const small = aggregate([scoreReport(label, analysis([m('hemoglobin', 13.2, 'g/dL', 'normal')]))]);
  assert.equal(small.extraction.fullRecord.value, null); assert.equal(small.extraction.fullRecord.n, 1); assert.match(small.extraction.fullRecord.note, /withheld/);
  const many = aggregate(Array.from({ length: MIN_N }, (_, i) => scoreReport({ ...label, reportId: `X${i}` }, analysis([m('hemoglobin', 13.2, 'g/dL', 'normal')]))));
  assert.equal(many.extraction.fullRecord.value, 0.0 + 1 - 0, 'all correct');
  assert.ok(Array.isArray(many.extraction.fullRecord.ci95) || many.extraction.fullRecord.ci95 === null);
});
test('condition scoring uses reviewer labels only; an ML prediction in the analysis has no effect', () => {
  const label = { ...blankLabel('X4'), lab: 'LAB-T', tags: [], tests: [lt('alt', 20, 'U/L', 'normal')], conditions: { reviewed: true, labels: [], notes: '' } };
  const s = scoreReport(label, analysis([m('alt', 20, 'U/L', 'normal')], { mlPrediction: { status: 'ok', prediction: 'liver patient', score: 0.99 } }));
  assert.deepEqual([s.conditions.tp, s.conditions.fp, s.conditions.fn], [0, 0, 0]);
  assert.match(aggregate([s]).conditions.reference, /never treated as a diagnosis/);
});

// ---------------- end-to-end workflow on self-test fixtures ----------------
test('workflow: only screened, verified, unchanged files are scored; results contain no report text; final split hides item failures and is logged', async () => {
  const dir = tmp();
  const devIds = [0, 1, 2].map((i) => idWithSplit('dev', `D${i}x`)); const finalId = idWithSplit('final', 'F');
  devIds.forEach((id, i) => install(dir, id, 100 + i)); install(dir, finalId, 200);
  const unscreened = idWithSplit('dev', 'U'); install(dir, unscreened, 300);
  const rows = await screenAll(dir);                               // screens all files
  assert.ok(rows.every((r) => r.passed), JSON.stringify(rows.filter((r) => !r.passed)));
  const d = dirs(dir);
  const rec = JSON.parse(fs.readFileSync(d.screening, 'utf8')); delete rec[`${unscreened}.pdf`]; fs.writeFileSync(d.screening, JSON.stringify(rec)); // pretend this one was never screened
  fs.appendFileSync(path.join(d.reports, `${devIds[2]}.pdf`), '\n% tampered after screening'); // changed after screening

  process.env.GEMINI_API_KEY = 'should-be-removed'; process.env.ML_SERVICE_URL = 'http://example.invalid'; process.env.ML_SERVICE_API_KEY = 'x';
  const { result, outFile } = await runEvaluation({ dataDir: dir, split: 'dev', selftest: true });
  assert.equal(process.env.GEMINI_API_KEY, undefined); assert.equal(process.env.ML_SERVICE_URL, undefined); assert.equal(process.env.ML_SERVICE_API_KEY, undefined, 'no external service can see report content');
  assert.equal(result.reportCount, 2, 'the unscreened and the tampered report were not scored');
  assert.ok(result.skipped.some((s) => /not screened/.test(s.reasons[0])) && result.skipped.some((s) => /changed since/.test(s.reasons[0])));
  assert.ok(Array.isArray(result.failures), 'dev shows item-level failures');
  const text = fs.readFileSync(outFile, 'utf8');
  assert.ok(!/CITY DIAGNOSTIC|SUNRISE|MedPlus|Hemoglobin|Haemoglobin|REDACTED/i.test(text), 'no report text in the result file');

  const first = await runEvaluation({ dataDir: dir, split: 'final', selftest: true });
  assert.equal(first.result.reportCount, 1); assert.equal(first.result.failures, undefined, 'final-split item failures are hidden'); assert.equal(first.result.finalUse.previousRuns, 0);
  fs.writeFileSync(d.finalLog, `${JSON.stringify({ at: 'earlier', codeHash: 'an-older-version', reports: 1 })}\n`);
  const second = await runEvaluation({ dataDir: dir, split: 'final', selftest: true });
  assert.equal(second.result.finalUse.codeChangedSinceLastFinalRun, true); assert.match(second.result.biasWarning, /no longer an unbiased estimate/);
});
test('workflow: real-world mode refuses self-test fixtures, and with no eligible report nothing is estimated', async () => {
  const dir = tmp(); const id = idWithSplit('dev', 'R'); install(dir, id, 7);
  await screenAll(dir);
  const { ok, rejected } = loadLabels(dir); assert.equal(ok.length, 0); assert.equal(rejected.length, 1);
  const { result } = await runEvaluation({ dataDir: dir, split: 'dev' });
  assert.equal(result.reportCount, 0); assert.equal(result.aggregate.extraction.fullRecord.value, null);
  assert.ok(result.skipped[0].reasons.some((r) => /provenance/.test(r)));
});
test('workflow: a file that fails the identifier screen is never scored', async () => {
  const dir = tmp(); const id = idWithSplit('dev', 'S'); const d = ensureDirs(dir); const { label } = selftestLabel(id, 9);
  fs.writeFileSync(path.join(d.labels, `${id}.json`), JSON.stringify(label));
  fs.writeFileSync(path.join(d.reports, `${id}.pdf`), makePdf(['Patient Name: Zaphod Beeblebrox', 'Phone: 044 2345 6789', 'Hemoglobin 13.2 g/dL 12.0 - 15.5']));
  const rows = await screenAll(dir); assert.equal(rows[0].passed, false);
  const { result } = await runEvaluation({ dataDir: dir, split: 'dev', selftest: true });
  assert.equal(result.reportCount, 0); assert.match(result.skipped[0].reasons[0], /identifier screen failed/);
  assert.ok(!JSON.stringify(result).includes('Zaphod'));
});
test('the data folder is git-ignored so reports and labels are never committed', () => {
  assert.match(fs.readFileSync(new URL('../evaluation/real-world/.gitignore', import.meta.url), 'utf8'), /^data\/$/m);
});
