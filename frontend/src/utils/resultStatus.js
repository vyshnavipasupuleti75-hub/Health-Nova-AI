// How the report page words a result's status and the reasons to check it against the original report.
// The backend values ("unknown", "multiple-ranges", "unit-mismatch" ...) stay exactly as they are in the data; only the words shown
// to the reader are chosen here. A result with status "unknown" is NEVER shown as normal or abnormal: it says it could not be
// classified and gives the reason. No medical advice or threshold is added here.
export const STATUS_LABEL = { high: 'High', low: 'Low', abnormal: 'Positive', positive: 'Positive', negative: 'Negative', equivocal: 'Equivocal', reported: 'Reported', elevated: 'Elevated', normal: 'Normal', unknown: 'Not classified', info: 'Info', implausible: 'Check value' };

export const REVIEW_LABEL = {
  'unit-assumed': 'unit assumed', 'implausible-value': 'value looks wrong', 'flag-range-conflict': 'flag disagrees with range',
  'conflicting-duplicate': 'printed twice with different results', 'ambiguous-number': 'number can be read two ways',
  'printed-range-ignored': 'printed range not used', 'no-paediatric-range': 'no range for a child', 'read-by-ocr': 'read from an image',
  'multiple-ranges': 'several reference ranges printed', 'unit-mismatch': 'unit does not match this test',
  'lab-critical-flag': 'laboratory critical flag: needs review', 'paediatric-not-interpreted': 'under 18: not interpreted',
};

// The laboratory's own flag is shown as printed. Nothing here ranks it or says how urgent it is: that needs an approved policy.
export const LAB_ALERT_TITLE = 'The laboratory flagged results as critical or extreme';
export const LAB_ALERT_NOTE = 'These flags were printed by the laboratory. This software has not assessed how urgent they are and its own classification never overrides them. Please have each flagged result reviewed by a doctor, and follow the instructions on your report.';
export const UNRECOGNISED_TITLE = 'Results this software could not read as a known test';
export const UNRECOGNISED_NOTE = 'These lines look like results but were not matched to a test this software knows, so they were not interpreted. A flagged line requires review: check it against your original report and ask your doctor.';
export const PAEDIATRIC_TITLE = 'Under 18: not interpreted under validated age-specific rules';
export const PAEDIATRIC_NOTE = 'This software only has adult rules, so no conditions, urgency or risk level are given for this report. Values are compared only with the ranges printed on the report. A doctor needs to interpret the results.';
export const RISK_UNVALIDATED_NOTE = 'The risk level and abnormality index are an unvalidated software calculation, not a validated clinical risk score, not a probability and not a diagnosis.';

/** Wording for the laboratory flag beside a result; flagged results always say they need review. */
export const labFlagText = (item) => (item?.flagsPrinted?.length ? `Lab flag: ${item.flagsPrinted.join(' ')}${item.labAlert ? ' (critical flag: needs review)' : ''}` : null);
export const riskLabel = (level, paediatric = false) => (level && level !== 'Unknown' ? `${level} (unvalidated)` : paediatric ? 'Not assessed (under 18)' : 'Risk not assessed');

export const UNCLASSIFIED = {
  range: 'Unable to classify — the applicable reference range is unclear.',
  unit: 'Unable to classify — the required unit is missing or incompatible.',
  child: 'Unable to classify — no reference range was printed, and adult ranges are not applied to children.',
  none: 'Unable to classify — no reference range was available for this result.',
};

/** The sentence explaining why a result was not classified, or null when it was classified. Chosen from the review codes the backend sends. */
export function unclassifiedExplanation(item) {
  if (!item || item.status !== 'unknown') return null;
  const codes = new Set((item.reviewReasons || []).map((r) => r.code));
  if (codes.has('multiple-ranges')) return UNCLASSIFIED.range;
  if (codes.has('unit-mismatch') || codes.has('unit-assumed')) return UNCLASSIFIED.unit;
  if (codes.has('no-paediatric-range')) return UNCLASSIFIED.child;
  return UNCLASSIFIED.none;
}

export const statusText = (status) => STATUS_LABEL[status] || status;
export const reviewText = (code) => REVIEW_LABEL[code] || code;

export function reportSummaryCounts(measurements = []) {
  return measurements.reduce((counts, item) => {
    counts.analyzed += 1;
    if (item.status === 'normal') counts.normal += 1;
    else if (item.status === 'high') counts.high += 1;
    else if (item.status === 'low') counts.low += 1;
    return counts;
  }, { analyzed: 0, normal: 0, high: 0, low: 0 });
}

export function measurementExplanation(item) {
  if (!item) return 'Result unavailable; check the original report.';
  if (item.category === 'pathology') return item.comment || 'Finding transcribed from the pathology report; confirm its significance with a qualified clinician or pathologist.';
  if (item.status === 'unknown') return unclassifiedExplanation(item) || 'This result could not be compared with a reference range.';
  if (item.status === 'normal') return 'Within the reference range shown; this does not rule out disease.';
  if (item.status === 'high') return 'Above the reference range shown; discuss with your doctor.';
  if (item.status === 'low') return 'Below the reference range shown; discuss with your doctor.';
  if (item.status === 'abnormal') return 'The report marks this result abnormal; discuss it with your doctor.';
  return 'This result was not classified; check it against the original report.';
}

export const NOTHING_READ = 'No measurable values could be read from this file, so no condition has been suggested. Try the original laboratory PDF or a clear, well-lit photo of the full report.';
export const NONE_CLASSIFIED = 'Values were read from this file, but none could be classified, so no condition has been suggested. See the note beside each value and check them against your original report.';

/** The sentence for the "insufficient information" banner: values that were read but not classified are not "unreadable". */
export const insufficientBannerText = (measurements = []) => (measurements.length > 0 ? NONE_CLASSIFIED : NOTHING_READ);

// Where the page would otherwise say "no major abnormality" / "no out-of-range values", a laboratory flag, a flagged result the software could not read,
// or an under-18 patient means this software must not sound reassuring.
export const NO_FINDING_NEUTRAL = 'This software produced no possible finding for this report. That does not make the report reassuring: see the notes above, and review the report with a doctor.';
export const NO_OUT_OF_RANGE_NEUTRAL = 'No value is outside its printed reference range. See the notes above before drawing any conclusion from this.';
export const noReassurance = (data) => Boolean(data?.labAlerts?.length || data?.unrecognisedResults?.some((u) => u.flags?.length) || data?.paediatricNotInterpreted);
