// Scoring of one report against its reviewer-verified label, and aggregation across reports.
// Everything is counted separately: finding the test, exact value, exact unit, printed range, abnormal classification (with abstentions),
// OCR failures, false positives, false negatives, and condition-level findings (against reviewer labels only).
import { normaliseUnit } from '../../services/labCatalog.js';
import { parseReportRangeText } from './rangeText.js';
import { CONDITION_VOCABULARY, NOT_IN_CATALOG } from './schema.js';

export const MIN_N = 30; // below this many items a percentage is not shown: only counts are
const ABSTAIN = new Set(['unknown', 'implausible', 'info']);
const sameNum = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)));

export function ocrState(extraction = {}, expectedInCatalog = 0) {
  if ((extraction.characters ?? 0) < 10) return 'no-text';
  if (String(extraction.method || '').includes('ocr') && extraction.ocrConfidence != null && extraction.ocrConfidence < 60) return 'low-confidence';
  if ((extraction.valuesFound ?? 0) === 0 && expectedInCatalog > 0) return 'zero-values';
  return 'ok';
}

export function scoreReport(label, analysis) {
  const inCat = label.tests.filter((t) => t.catalogKey !== NOT_IN_CATALOG);
  const byKey = new Map(analysis.measurements.map((m) => [m.key, m]));
  const seen = new Set();
  const s = {
    id: label.reportId, split: label.split, lab: label.lab, tags: label.tags,
    tests: label.tests.length, inCatalog: inCat.length, outOfCatalog: label.tests.length - inCat.length, extracted: analysis.measurements.length,
    detected: 0, missed: 0, valueOk: 0, unitOk: 0, rangeOk: 0, fullOk: 0,
    falsePositives: 0, unrecognisedLineWarning: (analysis.warnings || []).some((w) => /look like test results but could not be matched/.test(w)),
    assessable: 0, answered: 0, abstained: 0, correct3: 0, numericAnswered: 0,
    bin: { tp: 0, fp: 0, tn: 0, fn: 0 }, goldAbnormal: 0, goldAbnormalCaught: 0,
    ocr: ocrState(analysis.extraction, inCat.length), failures: [],
    conditions: null,
  };
  for (const t of inCat) {
    if (seen.has(t.catalogKey)) continue; seen.add(t.catalogKey);
    const m = byKey.get(t.catalogKey);
    const goldAbn = t.clinicianStatus === 'high' || t.clinicianStatus === 'low';
    if (t.clinicianStatus !== 'not-assessable') { s.assessable += 1; if (goldAbn) s.goldAbnormal += 1; }
    if (!m) { s.missed += 1; s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'missed' }); continue; }
    s.detected += 1;
    const qualitative = typeof t.qualitative === 'string' && t.qualitative && t.value == null;
    const valueOk = qualitative ? String(m.valueText || '').toLowerCase().replace(/\s+/g, '') === t.qualitative.toLowerCase().replace(/\s+/g, '') : sameNum(m.value, t.value) && (m.comparator || null) === (t.comparator || null);
    const unitOk = normaliseUnit(m.unit || '') === normaliseUnit(t.unit || '');
    let printed = m.referenceSource === 'report' ? parseReportRangeText(m.referenceRange) : null;
    const rangeOk = t.range == null ? printed == null : printed != null && sameNum(printed.low, t.range.low) && sameNum(printed.high, t.range.high);
    if (valueOk) s.valueOk += 1; else s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'value' });
    if (unitOk) s.unitOk += 1; else s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'unit' });
    if (rangeOk) s.rangeOk += 1; else s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'range' });
    if (valueOk && unitOk && rangeOk) s.fullOk += 1;
    if (t.clinicianStatus === 'not-assessable') continue;
    if (ABSTAIN.has(m.status)) { s.abstained += 1; continue; }
    s.answered += 1;
    const sysAbn = ['high', 'low', 'abnormal'].includes(m.status);
    if (goldAbn && sysAbn) { s.bin.tp += 1; s.goldAbnormalCaught += 1; } else if (!goldAbn && sysAbn) { s.bin.fp += 1; s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'status-false-alarm' }); } else if (!goldAbn && !sysAbn) s.bin.tn += 1; else { s.bin.fn += 1; s.failures.push({ reportId: s.id, catalogKey: t.catalogKey, kind: 'status-missed-abnormal' }); }
    if (!qualitative) { s.numericAnswered += 1; if (m.status === t.clinicianStatus) s.correct3 += 1; }
  }
  for (const m of analysis.measurements) if (!seen.has(m.key)) { s.falsePositives += 1; s.failures.push({ reportId: s.id, catalogKey: m.key, kind: 'false-positive' }); }

  if (label.conditions?.reviewed) {
    const gold = new Set(label.conditions.labels);
    const engine = new Set((analysis.possibleConditions || []).map((f) => f.id));
    const c = { tp: 0, fp: 0, fn: 0, tn: 0, otherLabels: gold.has('other') ? 1 : 0, perCondition: {}, primaryDetermined: analysis.primaryCondition?.status === 'determined', primaryInLabels: null, labelled: gold.size - (gold.has('other') ? 1 : 0) };
    for (const id of CONDITION_VOCABULARY) {
      const a = gold.has(id); const b = engine.has(id);
      const k = a && b ? 'tp' : !a && b ? 'fp' : a && !b ? 'fn' : 'tn'; c[k] += 1;
      if (k !== 'tn') { c.perCondition[id] = k; s.failures.push(...(k === 'tp' ? [] : [{ reportId: s.id, catalogKey: id, kind: `condition-${k === 'fp' ? 'false-positive' : 'missed'}` }])); }
    }
    if (c.primaryDetermined && c.labelled > 0) c.primaryInLabels = gold.has(analysis.primaryCondition.id);
    s.conditions = c;
  }
  return s;
}

// ---------------- aggregation ----------------
const rate = (k, n) => ({ k, n, value: n >= MIN_N ? k / n : null, note: n >= MIN_N ? undefined : `n=${n} is below ${MIN_N}: percentage withheld` });
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Cluster (report-level) bootstrap: tests within one report are correlated, so reports are resampled, not individual tests. */
export function clusterCI(scores, num, den, B = 1000) {
  const usable = scores.filter((s) => den(s) > 0);
  if (usable.length < 10) return null;
  const r = rng(12345); const vals = [];
  for (let b = 0; b < B; b += 1) { let k = 0; let n = 0; for (let i = 0; i < usable.length; i += 1) { const s = usable[Math.floor(r() * usable.length)]; k += num(s); n += den(s); } if (n) vals.push(k / n); }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(0.025 * vals.length)], vals[Math.floor(0.975 * vals.length)]];
}
const sum = (scores, f) => scores.reduce((a, s) => a + f(s), 0);

export function aggregate(scores) {
  const t = (f) => sum(scores, f);
  const inCat = t((s) => s.inCatalog); const detected = t((s) => s.detected);
  const bin = { tp: t((s) => s.bin.tp), fp: t((s) => s.bin.fp), tn: t((s) => s.bin.tn), fn: t((s) => s.bin.fn) };
  const answered = t((s) => s.answered); const assessable = t((s) => s.assessable);
  const out = {
    reports: scores.length, labs: [...new Set(scores.map((s) => s.lab))].length,
    coverage: { printedTests: t((s) => s.tests), inCatalog: inCat, outOfCatalog: t((s) => s.outOfCatalog), share: rate(inCat, t((s) => s.tests)) },
    extraction: {
      detectionRecall: { ...rate(detected, inCat), ci95: clusterCI(scores, (s) => s.detected, (s) => s.inCatalog) },
      falseNegatives: t((s) => s.missed),
      falsePositives: t((s) => s.falsePositives), reportsWithUnrecognisedLineWarning: t((s) => (s.unrecognisedLineWarning ? 1 : 0)),
      exactValue: rate(t((s) => s.valueOk), detected), exactUnit: rate(t((s) => s.unitOk), detected), printedRange: rate(t((s) => s.rangeOk), detected),
      fullRecord: { ...rate(t((s) => s.fullOk), inCat), ci95: clusterCI(scores, (s) => s.fullOk, (s) => s.inCatalog), definition: 'denominator = every in-catalog printed test; a missed test counts as wrong' },
      falsePositiveRate: rate(t((s) => s.falsePositives), t((s) => s.extracted)),
    },
    abnormal: {
      assessable, answered, abstained: t((s) => s.abstained), abstentionRate: rate(t((s) => s.abstained), detected),
      confusion: bin,
      accuracyAnswered: rate(bin.tp + bin.tn, answered),
      sensitivityEndToEnd: rate(t((s) => s.goldAbnormalCaught), t((s) => s.goldAbnormal)),
      specificityAnswered: rate(bin.tn, bin.tn + bin.fp), precisionAnswered: rate(bin.tp, bin.tp + bin.fp),
      threeClassAccuracyNumeric: rate(t((s) => s.correct3), t((s) => s.numericAnswered)),
    },
    ocr: Object.fromEntries(['ok', 'no-text', 'low-confidence', 'zero-values'].map((k) => [k, t((s) => (s.ocr === k ? 1 : 0))])),
    byTag: {}, byLab: {},
  };
  const group = (key, list) => ({ reports: list.length, inCatalog: sum(list, (s) => s.inCatalog), fullRecord: rate(sum(list, (s) => s.fullOk), sum(list, (s) => s.inCatalog)), ocrFailures: sum(list, (s) => (s.ocr === 'ok' ? 0 : 1)) });
  for (const tag of new Set(scores.flatMap((s) => s.tags))) out.byTag[tag] = group(tag, scores.filter((s) => s.tags.includes(tag)));
  for (const lab of new Set(scores.map((s) => s.lab))) out.byLab[lab] = group(lab, scores.filter((s) => s.lab === lab));
  const cond = scores.filter((s) => s.conditions);
  if (cond.length) {
    const c = { tp: sum(cond, (s) => s.conditions.tp), fp: sum(cond, (s) => s.conditions.fp), fn: sum(cond, (s) => s.conditions.fn) };
    const withLabels = cond.filter((s) => s.conditions.labelled > 0);
    out.conditions = {
      reviewedReports: cond.length, reportsWithAnyReviewerCondition: withLabels.length, reviewerLabelsOutsideVocabulary: sum(cond, (s) => s.conditions.otherLabels),
      truePositives: c.tp, falsePositives: c.fp, falseNegatives: c.fn,
      precision: rate(c.tp, c.tp + c.fp), recall: rate(c.tp, c.tp + c.fn),
      primaryInReviewerLabels: rate(sum(withLabels, (s) => (s.conditions.primaryInLabels ? 1 : 0)), sum(withLabels, (s) => (s.conditions.primaryDetermined ? 1 : 0))),
      reference: 'reviewer-verified labels only; the ML liver model is disabled during evaluation and is never treated as a diagnosis',
    };
  }
  return out;
}
