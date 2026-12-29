// Scores the real parsing + interpretation code against the generator's independent ground truth.
import { parseReportText } from '../../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../../services/clinicalRules.js';
import { selectPrimaryCondition } from '../../services/primaryCondition.js';

export function wilson(k, n, z = 1.96) {
  if (!n) return [null, null];
  const p = k / n; const d = 1 + (z * z) / n; const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
const ratio = (k, n) => (n ? k / n : null);
export function binaryMetrics(tp, fp, tn, fn) {
  const n = tp + fp + tn + fn;
  const accuracy = ratio(tp + tn, n);
  return { n, tp, fp, tn, fn, accuracy, accuracyCI95: wilson(tp + tn, n), precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), specificity: ratio(tn, tn + fp),
    f1: tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null };
}

const compactUnit = (u) => String(u || '').toLowerCase().replace(/\s+/g, '').replace(/µ/g, 'u');
const same = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a)));

export function evaluate(reports, { parse = parseReportText } = {}) {
  const ext = { goldItems: 0, detected: 0, valueOk: 0, unitOk: 0, rangeOk: 0, rangeItems: 0, fullOk: 0, spurious: 0, parsedItems: 0 };
  const cls = { tp: 0, fp: 0, tn: 0, fn: 0, three: 0, items: 0, undetectedAsMiss: 0 };
  const base = { majority: 0, flagsOnly: { tp: 0, fp: 0, tn: 0, fn: 0 } };
  const cond = { tp: 0, fp: 0, tn: 0, fn: 0, reportsWithGold: 0, primaryInGold: 0, reportsWithEngine: 0, exactSet: 0, reports: 0 };
  const errors = { missed: [], wrongValue: [], wrongUnit: [], wrongRange: [], spurious: [], status: [], conditions: [] };
  const byGroup = {}; const pat = { n: 0, age: 0, sex: 0 };
  const group = (name, ok) => { (byGroup[name] ||= { n: 0, ok: 0 }); byGroup[name].n += 1; if (ok) byGroup[name].ok += 1; };

  for (const rep of reports) {
    const parsed = parse(rep.lines.join('\n'));
    const patient = { ...parsed.patient };
    pat.n += 1; if (patient.age === rep.patient.age) pat.age += 1; if (patient.sex === rep.patient.sex) pat.sex += 1;
    const evaluated = parsed.measurements.map((m) => evaluateMeasurement(m, patient));
    const byKey = Object.fromEntries(evaluated.map((e) => [e.key, e]));
    const goldKeys = new Set(rep.gold.map((g) => g.key));
    ext.parsedItems += evaluated.length;
    for (const e of evaluated) if (!goldKeys.has(e.key)) { ext.spurious += 1; errors.spurious.push({ seed: rep.seed, key: e.key, raw: e.rawLine }); }

    for (const g of rep.gold) {
      ext.goldItems += 1; cls.items += 1;
      const e = byKey[g.key];
      const goldAbn = g.label !== 'normal';
      base.majority += goldAbn ? 0 : 1;
      const flagPred = g.flagPrinted;
      if (goldAbn) base.flagsOnly[flagPred ? 'tp' : 'fn'] += 1; else base.flagsOnly.tn += 1;
      if (!e) { ext.detected += 0; errors.missed.push({ seed: rep.seed, key: g.key }); cls[goldAbn ? 'fn' : 'fp'] += 0; cls.undetectedAsMiss += 1; if (goldAbn) cls.fn += 1; else cls.fp += 0; cls.tn += goldAbn ? 0 : 0; group(`sex:${rep.sex}`, false); continue; }
      ext.detected += 1;
      const vOk = same(e.value, g.printedValue); const uOk = compactUnit(e.unit) === compactUnit(g.unit);
      let rOk = true;
      if (g.hasRange) { ext.rangeItems += 1; rOk = Boolean(e.reportRange) && same(e.reportRange.low, g.range.low) && same(e.reportRange.high, g.range.high); if (rOk) ext.rangeOk += 1; else errors.wrongRange.push({ seed: rep.seed, key: g.key, got: e.reportRange?.text, want: g.range }); }
      else rOk = !e.reportRange;
      if (vOk) ext.valueOk += 1; else errors.wrongValue.push({ seed: rep.seed, key: g.key, got: e.value, want: g.printedValue, raw: e.rawLine });
      if (uOk) ext.unitOk += 1; else errors.wrongUnit.push({ seed: rep.seed, key: g.key, got: e.unit, want: g.unit });
      if (vOk && uOk && rOk) ext.fullOk += 1;
      const pred = e.status === 'high' || e.status === 'low' ? e.status : e.status === 'normal' ? 'normal' : 'unknown';
      const predAbn = pred === 'high' || pred === 'low';
      if (goldAbn && predAbn) cls.tp += 1; else if (!goldAbn && predAbn) cls.fp += 1; else if (!goldAbn && !predAbn) cls.tn += 1; else cls.fn += 1;
      if (pred === g.label) cls.three += 1; else errors.status.push({ seed: rep.seed, key: g.key, gold: g.label, got: e.status, value: g.printedValue, unit: g.unit, range: g.range, sex: rep.sex, rangePrinted: g.hasRange, flag: g.flagPrinted });
      group(g.hasRange ? 'range printed' : g.flagPrinted ? 'flag only' : 'no range/flag (default adult range)', pred === g.label);
      group(`sex:${rep.sex}`, pred === g.label);
    }
    // Conditions
    const findings = deriveFindings(evaluated, patient);
    const engine = new Set(findings.map((f) => f.id));
    const gold = new Set(rep.goldConditions);
    cond.reports += 1;
    for (const id of new Set([...gold, ...[...engine].filter((x) => ['diabetes-range', 'prediabetes-range', 'dyslipidemia', 'anemia', 'liver-enzymes', 'tsh-high', 'wbc-high'].includes(x))])) {
      const a = gold.has(id); const b = engine.has(id);
      if (a && b) cond.tp += 1; else if (!a && b) { cond.fp += 1; errors.conditions.push({ seed: rep.seed, kind: 'false-positive', id }); } else if (a && !b) { cond.fn += 1; errors.conditions.push({ seed: rep.seed, kind: 'missed', id }); }
    }
    const considered = ['diabetes-range', 'prediabetes-range', 'dyslipidemia', 'anemia', 'liver-enzymes', 'tsh-high', 'wbc-high'];
    const universe = considered.length; const decided = considered.filter((x) => gold.has(x) || engine.has(x)).length; cond.tn += universe - decided;
    if (gold.size) { cond.reportsWithGold += 1; }
    const primary = selectPrimaryCondition({ findings, measurements: evaluated.map((e) => ({ key: e.key, name: e.name, valueText: e.valueText, unit: e.unit, referenceRange: e.rangeUsed?.text, status: e.status, severity: e.severity })) });
    if (primary.status === 'determined') { cond.reportsWithEngine += 1; }
    if (gold.size && primary.status === 'determined' && gold.has(primary.id)) cond.primaryInGold += 1;
    const consideredEngine = new Set([...engine].filter((x) => considered.includes(x)));
    if (consideredEngine.size === gold.size && [...gold].every((x) => consideredEngine.has(x))) cond.exactSet += 1;
  }

  const classification = binaryMetrics(cls.tp, cls.fp, cls.tn, cls.fn);
  const allAbn = cls.tp + cls.fn; const all = cls.items;
  return {
    reports: reports.length,
    patient: { ageAccuracy: ratio(pat.age, pat.n), sexAccuracy: ratio(pat.sex, pat.n) },
    extraction: {
      goldItems: ext.goldItems, detectionRecall: ratio(ext.detected, ext.goldItems), detectionRecallCI95: wilson(ext.detected, ext.goldItems),
      precision: ratio(ext.detected, ext.parsedItems), spuriousItems: ext.spurious,
      valueAccuracy: ratio(ext.valueOk, ext.detected), unitAccuracy: ratio(ext.unitOk, ext.detected), rangeAccuracy: ratio(ext.rangeOk, ext.rangeItems),
      fullRecordAccuracy: ratio(ext.fullOk, ext.goldItems), fullRecordCI95: wilson(ext.fullOk, ext.goldItems),
    },
    abnormal: { ...classification, threeClassAccuracy: ratio(cls.three, cls.items), endToEndAccuracy: ratio(cls.tp + cls.tn, all), goldAbnormal: allAbn, goldNormal: all - allAbn,
      baselines: { alwaysNormalAccuracy: ratio(base.majority, all), printedFlagsOnly: binaryMetrics(base.flagsOnly.tp, base.flagsOnly.fp, base.flagsOnly.tn, base.flagsOnly.fn) } },
    conditions: { ...binaryMetrics(cond.tp, cond.fp, cond.tn, cond.fn), reports: cond.reports, reportsWithGoldCondition: cond.reportsWithGold, primaryInGold: ratio(cond.primaryInGold, cond.reportsWithGold), exactSetMatch: ratio(cond.exactSet, cond.reports) },
    byGroup: Object.fromEntries(Object.entries(byGroup).map(([k, v]) => [k, { n: v.n, accuracy: v.ok / v.n }])),
    errors,
  };
}
