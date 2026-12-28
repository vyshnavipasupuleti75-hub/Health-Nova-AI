import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparisonRows, prfRows, trainValRows, confusionCells, selectedFamily, pct, metricRows } from '../src/utils/modelPerformance.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const card = {
  selectedModel: 'random_forest',
  models: {
    random_forest: { label: 'Random Forest', train: { rocAuc: 1, recall: 0.9, f1: 0.9 }, validation: { rocAuc: 0.75, recall: 0.7, f1: 0.75 }, test: { accuracy: 0.65, rocAuc: 0.73, specificity: 0.5, balancedAccuracy: 0.6, precision: 0.78, recall: 0.71, f1: 0.74, confusionMatrix: { tn: 17, fp: 16, fn: 23, tp: 58 } } },
    xgboost: { label: 'XGBoost', train: { rocAuc: 0.86, recall: 0.65, f1: 0.77 }, validation: { rocAuc: 0.73, recall: 0.58, f1: 0.68 }, test: { accuracy: 0.67, rocAuc: 0.77, specificity: null, balancedAccuracy: 0.7, precision: 0.92, recall: 0.59, f1: 0.72, confusionMatrix: { tn: 29, fp: 4, fn: 33, tp: 48 } } },
  },
};

test('chart rows contain exactly the card values (x100), nothing invented', () => {
  const rows = comparisonRows(card);
  assert.equal(rows.find((r) => r.name === 'Accuracy')['Random Forest'], 65);
  assert.equal(rows.find((r) => r.name === 'ROC-AUC').XGBoost, 77);
  assert.equal(rows.find((r) => r.name === 'Specificity').XGBoost, null, 'null metric stays null, not 0');
  assert.equal(prfRows(card).find((r) => r.name.startsWith('Recall')).XGBoost, 59);
});

test('train vs validation only uses metrics recorded on both splits', () => {
  const { rows, series } = trainValRows(card);
  assert.equal(rows.find((r) => r.name === 'ROC-AUC')['Random Forest train'], 100);
  assert.equal(series.length, 4);
  const partial = structuredClone(card); delete partial.models.xgboost.train;
  assert.deepEqual(trainValRows(partial).series, ['Random Forest train', 'Random Forest validation']);
});

test('confusion matrix requires four real integer counts', () => {
  assert.deepEqual(confusionCells(card.models.random_forest), { tn: 17, fp: 16, fn: 23, tp: 58, total: 114 });
  assert.equal(confusionCells({ test: { confusionMatrix: { tn: 1, fp: 'x' } } }), null);
  assert.equal(confusionCells(undefined), null);
});

test('empty or missing card produces no rows and no crash', () => {
  assert.deepEqual(comparisonRows(null), []);
  assert.equal(selectedFamily({}), null);
  assert.equal(pct(null), '—');
  assert.equal(pct(0.6579), '65.8%');
});

// ---- UI regression: the two presentation badges must not exist anywhere in the frontend source ----------
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])); }
test('"Routine follow-up" and "Limited evidence" labels are absent from the frontend source', () => {
  for (const file of walk(path.join(here, '../src')).filter((f) => /\.(jsx?|css)$/.test(f))) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /routine follow-?up/i, file);
    assert.doesNotMatch(text, /limited evidence/i, file);
  }
});

test('urgent and strong-evidence tags remain; removed badges and sections are not rendered by the report view', () => {
  const view = fs.readFileSync(path.join(here, '../src/components/ReportAnalysisView.jsx'), 'utf8');
  for (const label of ['Seek care urgently', 'urgentFindings']) assert.ok(view.includes(label), label);
  for (const gone of ['See a doctor soon', 'Moderate supporting evidence', 'Strong supporting evidence', 'evidenceLabel', 'educational interpretation', 'analysis-disclaimer', 'data.disclaimer', 'ModelPerformance', 'AI Model Performance']) assert.ok(!view.includes(gone), `removed from the report view: ${gone}`);
  assert.ok(!view.includes('MlPredictionCard') && !/Experimental screening estimate/.test(view), 'the experimental estimate card is not rendered on the report page');
});

test('the removed texts do not appear anywhere in the rendered frontend source (components kept for future use are not mounted)', () => {
  const mounted = walk(path.join(here, '../src')).filter((f) => /\.jsx$/.test(f) && !/ModelPerformance\.jsx$/.test(f));
  for (const file of mounted) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /see a doctor soon|moderate supporting evidence|strong supporting evidence|educational interpretation/i, file);
    assert.doesNotMatch(text, /import\s+ModelPerformance\b/, `${file} must not mount the performance section`);
  }
});

test('the ML/performance building blocks are preserved for future use', () => {
  for (const f of ['components/ModelPerformance.jsx', 'utils/modelPerformance.js']) assert.ok(fs.existsSync(path.join(here, '../src', f)), f);
  assert.match(fs.readFileSync(path.join(here, '../src/services/reports.js'), 'utf8'), /getModelPerformance/);
});

test('the report view contains no hardcoded percentages for model metrics', () => {
  for (const f of ['ModelPerformance.jsx', 'MlPredictionCard.jsx', 'MlMetrics.jsx']) {
    const text = fs.readFileSync(path.join(here, '../src/components', f), 'utf8');
    assert.doesNotMatch(text.replaceAll('95% CI', ''), /\b\d{2}(\.\d+)?\s*%/, `${f} must not hardcode percentages`);
  }
});

// ---- compact "ML Model Performance" section -------------------------------------------------------------
const cardDir = path.join(here, '../../ml-service/models');
const realCard = JSON.parse(fs.readFileSync(path.join(cardDir, JSON.parse(fs.readFileSync(path.join(cardDir, 'current.json'), 'utf8')).version, 'model_card.json'), 'utf8'));

test('metricRows shows exactly the model-card test metrics (formatted), in the required order', () => {
  for (const key of ['random_forest', 'xgboost']) {
    const rows = metricRows(realCard.models[key]);
    assert.deepEqual(rows.map((r) => r.label), ['Accuracy', 'Precision', 'Recall', 'Specificity', 'F1-score', 'ROC-AUC']);
    for (const r of rows) {
      const raw = realCard.models[key].test[r.key];
      assert.equal(r.value, raw);
      assert.equal(r.display, r.key === 'rocAuc' ? raw.toFixed(3) : `${(raw * 100).toFixed(1)}%`);
      assert.equal(r.bar, raw, 'bar fraction equals the real metric');
    }
  }
});

test('the figures quoted in the task match the real model card (verification, not a source of values)', () => {
  const shown = (k) => Object.fromEntries(metricRows(realCard.models[k]).map((r) => [r.label, r.display]));
  assert.deepEqual(shown('random_forest'), { Accuracy: '65.8%', Precision: '78.4%', Recall: '71.6%', Specificity: '51.5%', 'F1-score': '74.8%', 'ROC-AUC': '0.733' });
  assert.deepEqual(shown('xgboost'), { Accuracy: '67.5%', Precision: '92.3%', Recall: '59.3%', Specificity: '87.9%', 'F1-score': '72.2%', 'ROC-AUC': '0.776' });
});

test('missing or invalid metrics are shown as unavailable with no bar, never as zero', () => {
  const rows = metricRows({ test: { accuracy: 0.5, precision: null, recall: 'x', specificity: 1.4, f1: NaN } });
  assert.equal(rows[0].display, '50.0%');
  for (const r of rows.slice(1)) { assert.equal(r.display, '—'); assert.equal(r.bar, null); }
  assert.ok(metricRows(undefined).every((r) => r.display === '—' && r.bar === null));
});

// ---------------- chart data ----------------
import { metricComparisonRows, trainValidationByModel } from '../src/utils/modelPerformance.js';
test('chart rows come only from the card; missing metrics stay null and incomplete splits are skipped', () => {
  const c = { models: { a: { label: 'A', train: { accuracy: 0.9, f1: 0.8 }, validation: { accuracy: 0.7, f1: null }, test: { accuracy: 0.6, rocAuc: 0.7 } }, b: { label: 'B', test: { accuracy: 0.5 } } } };
  const rows = metricComparisonRows(c);
  assert.deepEqual(rows.map((r) => r.name), ['Accuracy', 'ROC-AUC']);
  assert.equal(rows[0].A, 0.6); assert.equal(rows[0].B, 0.5); assert.equal(rows[1].B, null, 'B has no ROC-AUC: stays null, not 0');
  const tv = trainValidationByModel(c);
  assert.equal(tv.length, 1, 'B has no train/validation split so no chart'); assert.deepEqual(tv[0].rows, [{ name: 'Accuracy', Training: 0.9, Validation: 0.7 }]);
  assert.deepEqual(metricComparisonRows({}), []); assert.deepEqual(trainValidationByModel(null), []);
});
test('MlCharts (kept, unmounted) has no numeric metric literals; the section now uses the minimal summary view', () => {
  const src = fs.readFileSync(path.join(here, '../src/components/MlCharts.jsx'), 'utf8');
  assert.ok(!/\b0\.[5-9]\d\b/.test(src.replace(/ticks=\{\[[^\]]*\]\}/, '')), 'no hardcoded metric values');
  assert.doesNotMatch(fs.readFileSync(path.join(here, '../src/components/ReportAnalysisView.jsx'), 'utf8'), /<MlCharts|<MlMetrics|<ModelPerformance/);
});

