// Turns the ML service's model card into chart-ready rows. Pure functions, no invented numbers:
// every value comes from the card; a metric that is missing or null stays missing (null), never 0.
export const pct = (v, digits = 1) => (typeof v === 'number' && Number.isFinite(v) ? `${(v * 100).toFixed(digits)}%` : '—');
export const num3 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(3) : '—');
const val = (v) => (typeof v === 'number' && Number.isFinite(v) ? Number((v * 100).toFixed(1)) : null);

const familyEntries = (card) => Object.entries(card?.models || {}).map(([key, m]) => ({ key, label: m.label || key, ...m }));

/** Graph 1: overall quality (test set), one row per metric, one column per model. */
export function comparisonRows(card) {
  const fams = familyEntries(card).filter((f) => f.test);
  return [['Accuracy', 'accuracy'], ['ROC-AUC', 'rocAuc'], ['Specificity', 'specificity'], ['Balanced accuracy', 'balancedAccuracy']]
    .map(([name, k]) => ({ name, ...Object.fromEntries(fams.map((f) => [f.label, val(f.test[k])])) }))
    .filter((row) => Object.entries(row).some(([k, v]) => k !== 'name' && v !== null));
}

/** Graph 3: precision / recall / F1 (test set). */
export function prfRows(card) {
  const fams = familyEntries(card).filter((f) => f.test);
  return [['Precision', 'precision'], ['Recall (sensitivity)', 'recall'], ['F1-score', 'f1']]
    .map(([name, k]) => ({ name, ...Object.fromEntries(fams.map((f) => [f.label, val(f.test[k])])) }));
}

/** Graph 4: train vs validation, only for metrics recorded on both splits. */
export function trainValRows(card) {
  const fams = familyEntries(card).filter((f) => f.train && f.validation);
  const rows = [];
  for (const [name, k] of [['ROC-AUC', 'rocAuc'], ['Recall', 'recall'], ['F1-score', 'f1']]) {
    const row = { name };
    for (const f of fams) { row[`${f.label} train`] = val(f.train[k]); row[`${f.label} validation`] = val(f.validation[k]); }
    if (fams.every((f) => f.train[k] != null && f.validation[k] != null)) rows.push(row);
  }
  return { rows, series: fams.flatMap((f) => [`${f.label} train`, `${f.label} validation`]) };
}

export function confusionCells(model) {
  const c = model?.test?.confusionMatrix;
  if (!c || ![c.tn, c.fp, c.fn, c.tp].every(Number.isInteger)) return null;
  const total = c.tn + c.fp + c.fn + c.tp;
  return { ...c, total };
}

export function selectedFamily(card) {
  const key = card?.selectedModel;
  return key && card.models?.[key] ? { key, ...card.models[key] } : null;
}

export const formatDate = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };

/** Compact metric rows for one model's TEST-set results. Values come straight from the model card;
 *  a missing/null metric gets no value and no bar. `bar` is the 0-1 value used as a bar fraction (all six metrics are 0-1 scores). */
export const METRIC_DEFS = [['accuracy', 'Accuracy'], ['precision', 'Precision'], ['recall', 'Recall'], ['specificity', 'Specificity'], ['f1', 'F1-score'], ['rocAuc', 'ROC-AUC']];
export function metricRows(model) {
  const test = model?.test;
  return METRIC_DEFS.map(([key, label]) => {
    const v = test?.[key];
    const ok = typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
    return { key, label, value: ok ? v : null, display: ok ? (key === 'rocAuc' ? num3(v) : pct(v)) : '—', bar: ok ? v : null };
  });
}

const unit = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? Number(v.toFixed(3)) : null);
const modelsWithTest = (card) => familyEntries(card).filter((f) => f.test);

/** Chart: the six test-set metrics side by side, one series per model. All values stay on the card's own 0-1 scale. */
export function metricComparisonRows(card) {
  const fams = modelsWithTest(card);
  return METRIC_DEFS.map(([k, name]) => ({ name, ...Object.fromEntries(fams.map((f) => [f.label, unit(f.test[k])])) }))
    .filter((row) => Object.entries(row).some(([key, v]) => key !== 'name' && v !== null));
}

/** Chart: train vs validation per model. A metric is included only when both splits recorded it. */
export function trainValidationByModel(card) {
  return familyEntries(card).filter((f) => f.train && f.validation).map((f) => ({
    key: f.key, label: f.label,
    rows: [['accuracy', 'Accuracy'], ['recall', 'Recall'], ['f1', 'F1-score'], ['rocAuc', 'ROC-AUC']]
      .map(([k, name]) => ({ name, Training: unit(f.train[k]), Validation: unit(f.validation[k]) }))
      .filter((r) => r.Training !== null && r.Validation !== null),
  })).filter((m) => m.rows.length);
}

/** Everything the minimal "ML Model Performance" section shows, derived only from the model card.
 *  Headline = the selected model's TEST-set value of the card's own selection metric (ROC-AUC). Returns null when that is not available. */
export function summaryView(card) {
  const sel = selectedFamily(card);
  const rows = metricRows(sel);
  const auc = rows.find((r) => r.key === 'rocAuc');
  if (!sel || !auc || auc.value === null) return null;
  const bars = ['rocAuc', 'accuracy', 'recall', 'specificity'].map((k) => rows.find((r) => r.key === k)).filter((r) => r && r.value !== null)
    .map((r) => ({ key: r.key, name: r.key === 'rocAuc' ? 'ROC-AUC' : r.key === 'recall' ? 'Sensitivity' : r.label, value: Number((r.value * 100).toFixed(1)), display: pct(r.value), primary: r.key === 'rocAuc' }));
  const base = card.majorityClassBaseline?.accuracy;
  const acc = sel.test?.accuracy;
  const baselineNote = typeof base === 'number' && typeof acc === 'number' && acc < base
    ? `For context, always predicting the most common class would score ${pct(base)} accuracy on this test set, so accuracy alone overstates what the model adds.` : null;
  return {
    bars, baselineNote,
    primary: { display: pct(auc.value), label: 'ROC-AUC', caption: 'How well results separate liver-patient records from others in the research dataset. Not accuracy, and not a patient’s risk.' },
  };
}
