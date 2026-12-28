// Patient-facing wording of "Performance Metrics" and of the experimental estimate card: exact text, no internals, no invented numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildView, HEADING, NOT_ESTABLISHED, UNAVAILABLE } from '../src/utils/performanceView.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (rel) => fs.readFileSync(path.join(here, '../src', rel), 'utf8');
const INTERNALS = /random forest|xgboost|gradient|ensemble|algorithm|roc-?auc|\bauc\b|ilpd|\buci\b|hyperparameter|validation split|model card|model version|cross-?validation|scikit|decision threshold|model selection|training set|trained on/i;

const pick = (percent, k, n) => ({ percent, k, n });
const ESTABLISHED = { status: 'established', basis: { reports: 120, laboratories: 6, date: '2026-01-15' },
  extraction: { fullRecord: { ...pick(91.5, 1098, 1200), ci95: [89.1, 93.4] }, exactValue: pick(95.2, 1100, 1155), exactUnit: pick(97.1, 1121, 1155) },
  abnormal: { sensitivity: pick(93.4, 380, 407), specificity: pick(96.3, 700, 727), answered: 1134, abstained: 21 },
  conditions: { reports: 60, precision: pick(82, 41, 50), recall: pick(78.2, 43, 55) } };

test('exact heading and the exact "not established" sentence; no percentage whenever results are not established', () => {
  assert.equal(HEADING, 'Performance Metrics');
  assert.equal(NOT_ESTABLISHED, 'Real-world performance not yet established');
  for (const data of [undefined, null, {}, { status: 'not-established' }, { status: 'established' }, { status: 'established', basis: {} }]) {
    const v = buildView('done', data);
    assert.equal(v.kind, 'not-established'); assert.equal(v.message, NOT_ESTABLISHED); assert.equal(v.groups, undefined);
    assert.doesNotMatch(JSON.stringify(v), /\d+(\.\d)?%/);
  }
  assert.equal(buildView('error').message, UNAVAILABLE); assert.doesNotMatch(JSON.stringify(buildView('error')), /\d%/);
  assert.equal(buildView('loading').kind, 'loading');
});

test('established results keep extraction, abnormal classification and condition-level evaluation clearly separate', () => {
  const v = buildView('done', ESTABLISHED);
  assert.deepEqual(v.groups.map((g) => g.title), ['Reading values from reports', 'Abnormal-result classification', 'Condition-level findings']);
  const all = Object.fromEntries(v.groups.flatMap((g) => g.rows.map((r) => [r.label, r])));
  assert.equal(all['Tests read completely and correctly'].valueText, '91.5%');
  assert.match(all['Tests read completely and correctly'].detail, /1098 of 1200 tests · 95% interval 89\.1–93\.4%/);
  assert.equal(all['Abnormal results detected'].valueText, '93.4%'); assert.equal(all['Normal results kept normal'].valueText, '96.3%');
  assert.equal(all['Flagged conditions that clinicians agreed with'].valueText, '82.0%');
  assert.equal(v.basis, 'Based on 120 de-identified, clinician-verified reports from 6 laboratories (evaluated 2026-01-15).');
});

test('values come from the data: changing the input changes the output, and invalid numbers are never shown', () => {
  const changed = structuredClone(ESTABLISHED); changed.extraction.fullRecord.percent = 77.7;
  assert.equal(buildView('done', changed).groups[0].rows[0].valueText, '77.7%');
  for (const bad of [{ percent: 140, k: 1, n: 1 }, { percent: NaN, k: 1, n: 1 }, { percent: 50, k: 1.5, n: 2 }, null]) {
    const broken = structuredClone(ESTABLISHED); broken.extraction.exactUnit = bad;
    const row = buildView('done', broken).groups[0].rows[2];
    assert.equal(row.valueText, 'Not yet evaluated'); assert.equal(row.percent, null);
  }
  const noConditions = buildView('done', { ...ESTABLISHED, conditions: null }).groups[2].rows[0];
  assert.equal(noConditions.valueText, 'Not yet evaluated', 'a missing condition-level evaluation is stated, not filled in');
});

test('nothing patient-facing in the section reveals model names, algorithms, selection details or internals', () => {
  const rendered = JSON.stringify(buildView('done', ESTABLISHED)) + JSON.stringify(buildView('done', {})) + JSON.stringify(buildView('error'));
  assert.doesNotMatch(rendered, INTERNALS);
  for (const f of ['components/PerformanceMetrics.jsx', 'utils/performanceView.js']) assert.doesNotMatch(src(f).replace(/\/\/.*$/gm, ''), INTERNALS, f);
});

test('the removed explanatory text and the old section title are gone, and the old research-metrics chart is not mounted', () => {
  const view = src('components/ReportAnalysisView.jsx');
  const all = view + src('components/PerformanceMetrics.jsx') + src('utils/performanceView.js') + src('components/MlPredictionCard.jsx');
  for (const gone of ['For context', 'Evaluation metrics from', 'ML Model Performance', 'Models used', 'Independent test-set evaluation', 'always predicting the most common class']) assert.ok(!all.includes(gone), gone);
  assert.doesNotMatch(view, /<PerformanceMetrics|<MlMetrics|<MlCharts|<ModelPerformance/, 'no research or performance section is mounted on the report page');
});

test('the experimental estimate card shows no model name, version, dataset, raw score or probability wording', () => {
  const card = src('components/MlPredictionCard.jsx');
  const body = card.replace(/\/\/.*$/gm, '').replace(/'resembles-[a-z-]+'/g, "'<internal pattern id, never displayed>'");
  assert.doesNotMatch(body, /modelName|modelVersion|datasetName|\.score|toFixed|Model score|score\b/);
  assert.doesNotMatch(body, INTERNALS);
  assert.match(body, /not a diagnosis/); assert.match(body, /Clinical confirmation by a doctor/); assert.match(body, /not the chance that you have a liver condition/);
});

test('uncertain readings are marked for manual review in the values table', () => {
  const view = src('components/ReportAnalysisView.jsx');
  assert.match(view, /reviewReasons/); assert.match(view, /Check original/);
});

test('the Performance Metrics component only talks to the authenticated report API', () => {
  const c = src('components/PerformanceMetrics.jsx');
  assert.match(c, /getEvaluationSummary/); assert.doesNotMatch(c, /fetch\(|8001|ML_SERVICE|X-API-Key|getModelPerformance/);
  assert.match(src('services/reports.js'), /reports\/evaluation-summary/);
});
