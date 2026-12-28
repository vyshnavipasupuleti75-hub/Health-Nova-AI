// What the "Performance Metrics" section shows, as plain data. Numbers appear ONLY when the backend reports an
// "established" real-world evaluation; every other state shows a sentence and no percentage.
export const HEADING = 'Performance Metrics';
export const NOT_ESTABLISHED = 'Real-world performance not yet established';
export const UNAVAILABLE = 'Performance information is currently unavailable.';
export const NOT_EVALUATED = 'Not yet evaluated';

const valid = (m) => m && typeof m.percent === 'number' && Number.isFinite(m.percent) && m.percent >= 0 && m.percent <= 100 && Number.isInteger(m.k) && Number.isInteger(m.n);
const row = (label, m, what, interval) => (valid(m)
  ? { label, percent: m.percent, valueText: `${m.percent.toFixed(1)}%`, detail: `${m.k} of ${m.n} ${what}${interval ? ` · 95% interval ${interval[0].toFixed(1)}–${interval[1].toFixed(1)}%` : ''}` }
  : { label, percent: null, valueText: NOT_EVALUATED, detail: '' });

export function buildView(phase, data) {
  if (phase === 'loading') return { kind: 'loading', heading: HEADING };
  if (phase === 'error') return { kind: 'error', heading: HEADING, message: UNAVAILABLE };
  if (data?.status !== 'established' || !data.basis || !data.extraction || !data.abnormal) return { kind: 'not-established', heading: HEADING, message: NOT_ESTABLISHED };
  const { extraction: e, abnormal: a, conditions: c, basis: b } = data;
  return {
    kind: 'established', heading: HEADING,
    groups: [
      { title: 'Reading values from reports', rows: [row('Tests read completely and correctly', e.fullRecord, 'tests', e.fullRecord?.ci95), row('Values read exactly', e.exactValue, 'found tests'), row('Units read exactly', e.exactUnit, 'found tests')] },
      { title: 'Abnormal-result classification', rows: [row('Abnormal results detected', a.sensitivity, 'abnormal results'), row('Normal results kept normal', a.specificity, 'normal results')] },
      { title: 'Condition-level findings', rows: c ? [row('Flagged conditions that clinicians agreed with', c.precision, 'flagged'), row('Clinician-identified conditions that were flagged', c.recall, 'identified')] : [row('Condition-level evaluation', null, '')] },
    ],
    basis: `Based on ${b.reports} de-identified, clinician-verified reports from ${b.laboratories} laboratories (evaluated ${b.date}).`,
  };
}
