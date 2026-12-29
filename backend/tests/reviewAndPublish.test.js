// Uncertain readings are marked for manual review; performance numbers are published only from eligible real-world results;
// the evaluation CLI behaves safely (no data, wrong command, other working directory). Synthetic fixtures and constructed objects only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport, reviewReasonsFor } from '../services/reportAnalysis.js';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement } from '../services/clinicalRules.js';
import { eligibility, loadPublished, publishLatestFinal, MIN_REPORTS, MIN_LABS, PUBLISHED_DIR } from '../evaluation/real-world/publish.js';
import { getEvaluationSummary } from '../services/evaluationSummary.js';

process.env.AI_PROVIDER = 'local';
const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, '../evaluation/real-world/cli.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hn-pub-'));
const analyze = async (lines) => (await analyzeReport({ buffer: makePdf(lines), mimeType: 'application/pdf' })).analysis;
const header = ['Patient Name: [REDACTED]   Age/Sex: 45 Y / Male'];
const codes = (m) => m.reviewReasons.map((r) => r.code);

// ---------------- manual review instead of silent guesses ----------------
test('every kind of uncertain reading is marked for manual review, and a clean value is not', async () => {
  const a = await analyze([...header, 'Hemoglobin 13.2 H g/dL 12.0 - 15.5', 'Total WBC Count 7200', 'Total WBC Count 9100', 'Serum Uric Acid 1,200 mg/dL 3.5 - 7.2', 'HbA1c 84 % 4.0 - 5.6', 'Fasting Blood Sugar 95 mg/dL 70 - 100', 'Calcium 9.5 mg/dL 8.6 - 10.2']);
  const by = Object.fromEntries(a.measurements.map((m) => [m.key, m]));
  assert.ok(codes(by.hemoglobin).includes('flag-range-conflict'));
  assert.ok(codes(by.wbc).includes('unit-assumed') && codes(by.wbc).includes('conflicting-duplicate'));
  assert.ok(codes(by.uric_acid).includes('ambiguous-number'));
  assert.ok(codes(by.hba1c).includes('implausible-value'));
  assert.deepEqual(codes(by.glucose_fasting), []); assert.deepEqual(codes(by.calcium), []);
  assert.equal(a.reviewCount, a.measurements.filter((m) => m.reviewReasons.length).length);
});
test('a printed range that does not fit the value is not used silently', async () => {
  const a = await analyze([...header, 'Total WBC Count 7200 cells/cumm 4 - 11']);
  assert.ok(codes(a.measurements[0]).includes('printed-range-ignored'));
  assert.ok(a.warnings.some((w) => /does not fit this value/.test(w)));
});
test('an uncertain value is never turned into an abnormal finding: implausible values are not interpreted', async () => {
  const a = await analyze([...header, 'HbA1c 84 H % 4.0 - 5.6', 'Fasting Blood Sugar 90 mg/dL 70 - 100']);
  assert.equal(a.measurements.find((m) => m.key === 'hba1c').status, 'implausible');
  assert.ok(!a.possibleConditions.some((f) => /diabetes/.test(f.id)), 'no diabetes finding from a value that may be a misread decimal');
});
test('values read from an image carry a read-by-image review reason and an image-reading warning', () => {
  const e = evaluateMeasurement(parseReportText('HbA1c 8.4 H % 4.0-5.6').measurements[0], {});
  assert.ok(reviewReasonsFor(e, new Set(), 'ocr').some((r) => r.code === 'read-by-ocr'));
  assert.deepEqual(reviewReasonsFor(e, new Set(), 'pdf-text'), []);
});
test('missing information is stated: few values and absent related tests are called out, never filled in', async () => {
  const a = await analyze([...header, 'Fasting Blood Sugar 132 H mg/dL 70 - 100']);
  assert.ok(a.limitations.some((l) => /Very few values/.test(l)));
  const f = a.possibleConditions.find((x) => x.id === 'diabetes-range');
  assert.ok(f.missing.some((m) => /Not in this report: .*HbA1c/.test(m)));
  assert.equal(a.measurements.length, 1, 'no value was added');
});

// ---------------- published performance results ----------------
const good = () => ({ split: 'final', selftest: false, biasWarning: null, reportCount: MIN_REPORTS, generatedAt: '2026-02-01T10:00:00Z', codeHash: 'abc',
  aggregate: { labs: MIN_LABS, extraction: { fullRecord: { k: 900, n: 1000, value: 0.9, ci95: [0.87, 0.92] }, exactValue: { k: 950, n: 1000, value: 0.95 }, exactUnit: { k: 990, n: 1000, value: 0.99 } },
    abnormal: { sensitivityEndToEnd: { k: 90, n: 100, value: 0.9 }, specificityAnswered: { k: 280, n: 300, value: 0.9333 }, answered: 400, abstained: 5 },
    conditions: { reviewedReports: 60, precision: { k: 40, n: 50, value: 0.8 }, recall: { k: 40, n: 55, value: 0.727 } } } });

test('only an eligible real-world final result can be published', () => {
  assert.equal(eligibility(good()).eligible, true);
  const bad = [[{ split: 'dev' }, /final-split/], [{ selftest: true }, /self-test/], [{ biasWarning: 'x' }, /independent/], [{ reportCount: MIN_REPORTS - 1 }, /at least/]];
  for (const [patch, re] of bad) { const r = eligibility({ ...good(), ...patch }); assert.equal(r.eligible, false); assert.match(r.reasons.join(' '), re); }
  const fewLabs = good(); fewLabs.aggregate.labs = MIN_LABS - 1; assert.equal(eligibility(fewLabs).eligible, false);
  assert.equal(eligibility(null).eligible, false);
});
test('publish writes aggregates only, loadPublished shows them, and any edit or ineligibility turns back into "not established"', () => {
  const data = tmp(); const out = tmp(); fs.mkdirSync(path.join(data, 'results'), { recursive: true });
  const result = { ...good(), perReport: [{ id: 'R1' }], skipped: [{ label: 'R9' }] };
  fs.writeFileSync(path.join(data, 'results', 'final-2026-02-01.json'), JSON.stringify(result));
  const p = publishLatestFinal({ dataDir: data, outDir: out });
  assert.equal(p.published, true);
  assert.ok(!fs.readFileSync(path.join(out, 'result.json'), 'utf8').includes('perReport'), 'no per-report rows are published');
  const v = loadPublished(out);
  assert.equal(v.status, 'established'); assert.equal(v.extraction.fullRecord.percent, 90); assert.deepEqual(v.extraction.fullRecord.ci95, [87, 92]); assert.equal(v.abnormal.specificity.percent, 93.3);
  assert.deepEqual(v.basis, { reports: MIN_REPORTS, laboratories: MIN_LABS, date: '2026-02-01' });
  // someone edits the published numbers by hand
  const file = path.join(out, 'result.json'); const edited = JSON.parse(fs.readFileSync(file, 'utf8')); edited.aggregate.extraction.fullRecord.value = 0.99; fs.writeFileSync(file, JSON.stringify(edited, null, 2));
  assert.equal(loadPublished(out).status, 'not-established');
  assert.equal(loadPublished(tmp()).status, 'not-established', 'nothing published');
});
test('an ineligible latest result is refused with the reasons', () => {
  const data = tmp(); fs.mkdirSync(path.join(data, 'results'), { recursive: true });
  fs.writeFileSync(path.join(data, 'results', 'final-x.json'), JSON.stringify({ ...good(), reportCount: 12 }));
  const p = publishLatestFinal({ dataDir: data, outDir: tmp() }); assert.equal(p.published, false); assert.match(p.reasons.join(' '), /at least 100/);
  assert.equal(publishLatestFinal({ dataDir: tmp(), outDir: tmp() }).published, false);
});
test('nothing is published in the repository today, so the app shows "not established" (no synthetic or research figure is ever served)', () => {
  assert.equal(fs.existsSync(PUBLISHED_DIR), false, 'no published result may exist until real evaluation data does');
  assert.deepEqual(getEvaluationSummary(), { status: 'not-established' });
});
test('the evaluation-summary route is registered before the /:id route and is behind authentication', () => {
  const routes = fs.readFileSync(path.resolve(here, '../routes/reportRoutes.js'), 'utf8');
  assert.ok(routes.indexOf("'/evaluation-summary'") > 0 && routes.indexOf("'/evaluation-summary'") < routes.indexOf("'/:id'"));
  assert.ok(routes.indexOf('router.use(auth)') < routes.indexOf("'/evaluation-summary'"));
});

// ---------------- the evaluation CLI, run as a real process ----------------
const cli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
test('CLI: status works from any working directory and never needs real data', () => {
  const data = tmp();
  for (const cwd of [path.resolve(here, '..'), path.resolve(here, '../..'), os.tmpdir()]) {
    const r = cli(['status', '--data', data], cwd);
    assert.equal(r.status, 0, `${cwd}: ${r.stderr}`); assert.match(r.stdout, /"reportFiles": 0/); assert.match(r.stdout, /Still needed/);
  }
});
test('CLI: an empty data set never produces an accuracy figure (exit code 3, "nothing was estimated")', () => {
  const data = tmp();
  for (const split of ['dev', 'final']) {
    const r = cli(['evaluate', '--split', split, '--data', data]);
    assert.equal(r.status, 3); assert.match(r.stdout, /Nothing was estimated/); assert.doesNotMatch(r.stdout, /\d+(\.\d)?%/);
  }
  const p = cli(['publish', '--data', data]); assert.equal(p.status, 3); assert.match(p.stdout, /Real-world performance not yet established/);
  assert.equal(cli(['validate', '--data', data]).status, 0); assert.equal(cli(['screen', '--data', data]).status, 0);
});
test('CLI: an unknown command or pasted "a | b | c" line shows clear usage and a non-zero exit; help exits 0', () => {
  const u = cli(['statuss']); assert.equal(u.status, 2); assert.match(u.stderr, /Unknown command: "statuss"/); assert.match(u.stdout, /npm run eval:status/); assert.match(u.stdout, /PowerShell pipe/);
  assert.equal(cli(['help']).status, 0); assert.equal(cli([]).status, 0);
});
test('CLI: template creates a blank, unverified label once and refuses to overwrite', () => {
  const data = tmp();
  const a = cli(['template', 'R0042', '--data', data]); assert.equal(a.status, 0);
  const label = JSON.parse(fs.readFileSync(path.join(data, 'labels', 'R0042.json'), 'utf8'));
  assert.equal(label.review.status, 'draft'); assert.equal(label.tests[0].value, null);
  assert.equal(cli(['template', 'R0042', '--data', data]).status, 2, 'never overwrites a label');
  assert.equal(cli(['validate', '--data', data]).status, 1, 'a blank draft is rejected, not scored');
});
test('npm shortcuts exist for every documented command', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(here, '../package.json'), 'utf8'));
  for (const s of ['eval:status', 'eval:keys', 'eval:screen', 'eval:template', 'eval:validate', 'eval:dev', 'eval:final', 'eval:publish']) assert.match(pkg.scripts[s], /evaluation\/real-world\/cli\.js/);
});
