// Chooses the "primary suspected condition" shown first in the Medical Summary.
// Input is only what the pipeline already derived from the uploaded report: the rule-based findings
// (clinicalRules.deriveFindings) and the evaluated measurements. Nothing here is hardcoded per disease, the
// ML models are never consulted, and a condition is only named when a rule found one backed by values in THIS report.
//
// Ranking among named candidates: urgency, then strength of evidence, then total severity of the supporting values,
// then the rule order. It is NOT "the first abnormal value".
export const NO_CONDITION_MESSAGE = 'No primary condition could be determined from the available report data';

const URGENCY_RANK = { urgent: 0, soon: 1, routine: 2 };
const EVIDENCE_RANK = { strong: 0, moderate: 1, limited: 2 };
const SEVERITY_WEIGHT = { critical: 40, marked: 20, moderate: 10, mild: 4 };
const ABNORMAL = new Set(['high', 'low', 'abnormal']);

const DIRECTION = { high: 'Elevated', low: 'Low', abnormal: 'Positive' };

/** "ALT" + printed label "SGPT" -> "ALT (SGPT)"; the label is only added when the report used a different name. */
function testName(m) {
  const tokens = (t) => String(t || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const have = new Set(tokens(m.name));
  const label = String(m.label || '').trim();
  return label && !tokens(label).some((t) => have.has(t)) ? `${m.name} (${label})` : m.name;
}

/** Headline for a laboratory abnormality, built from the report's own abnormal values: "Elevated ALT (SGPT)". */
export function abnormalHeadline(rows) {
  const parts = rows.slice(0, 2).map((m) => `${DIRECTION[m.status] || 'Abnormal'} ${testName(m)}`);
  const more = rows.length - parts.length;
  return parts.join(' and ') + (more > 0 ? ` and ${more} more abnormal value${more === 1 ? '' : 's'}` : '');
}

const bySeverity = (rows) => [...rows].sort((a, b) => (SEVERITY_WEIGHT[b.severity] || 0) - (SEVERITY_WEIGHT[a.severity] || 0));

/** "Possible diabetes mellitus" -> "Diabetes mellitus" (the "suspected" qualifier is shown separately). */
export function displayName(condition) {
  const name = String(condition || '').replace(/^possible\s+/i, '').replace(/\s*\(cause not determined\)\s*$/i, '').trim();
  return name ? name[0].toUpperCase() + name.slice(1) : '';
}

const pickMeasurement = (m) => ({ key: m.key, name: m.name, label: m.label || null, valueText: m.valueText, unit: m.unit || '', referenceRange: m.referenceRange || null, status: m.status, severity: m.severity });
const weightOf = (supporting) => supporting.reduce((sum, m) => sum + (SEVERITY_WEIGHT[m.severity] || 0), 0);

function supportingFor(finding, byKey) {
  const rows = (finding.keys || []).map((k) => byKey.get(k)).filter(Boolean).map(pickMeasurement);
  return rows.sort((a, b) => (SEVERITY_WEIGHT[b.severity] || 0) - (SEVERITY_WEIGHT[a.severity] || 0));
}

export function selectPrimaryCondition({ findings = [], measurements = [], insufficient = false, paediatric = false, flagged = false } = {}) {
  const byKey = new Map(measurements.map((m) => [m.key, m]));
  const judged = measurements.filter((m) => ['normal', 'high', 'low', 'abnormal'].includes(m.status));
  const abnormal = measurements.filter((m) => ABNORMAL.has(m.status));

  if (insufficient || !judged.length) {
    // Values that were read but could not be classified are not "unreadable": say what actually happened.
    const readButUnclassified = measurements.some((m) => m.status === 'unknown');
    const missing = paediatric
      ? 'The patient is under 18 and the adult-only rules in this software were not applied, so nothing was classified. Paediatric interpretation needs age-specific reference ranges and a doctor.'
      : readButUnclassified
      ? 'Values were read from this file, but none could be classified (several reference ranges, or a missing or incompatible unit). Check each value against the original report.'
      : 'No measurable laboratory values or vital signs could be read from this file. Upload the original laboratory PDF or a clear photo of the full report.';
    return { status: 'insufficient', name: null, message: NO_CONDITION_MESSAGE, missing, supporting: [], otherFindings: [], otherAbnormal: [], alsoConsidered: [], nextSteps: [] };
  }

  const candidates = findings.map((f, index) => ({ f, index, supporting: supportingFor(f, byKey) })).filter((c) => c.f.condition);
  candidates.sort((a, b) => (URGENCY_RANK[a.f.urgency] ?? 2) - (URGENCY_RANK[b.f.urgency] ?? 2)
    || (EVIDENCE_RANK[a.f.evidenceLevel] ?? 2) - (EVIDENCE_RANK[b.f.evidenceLevel] ?? 2)
    || weightOf(b.supporting) - weightOf(a.supporting)
    || a.index - b.index);

  const top = candidates[0];
  const used = new Set(top ? top.supporting.map((m) => m.key) : []);
  const otherFindings = findings.filter((f) => !top || f.id !== top.f.id).map((f) => ({ id: f.id, title: f.title, condition: f.condition && f.classification !== 'laboratory-abnormality' ? displayName(f.condition) : null, urgency: f.urgency, evidence: f.evidence || [] }));
  const otherAbnormal = abnormal.filter((m) => !used.has(m.key)).map(pickMeasurement);

  if (!top) {
    const missing = !abnormal.length && (flagged || paediatric)
      ? 'No value that could be classified is outside its printed reference range, but this does not make the report reassuring: see the notes about the laboratory flag or the patient\'s age. A doctor needs to review the report.'
      : abnormal.length
      ? `${abnormal.length === 1 ? 'One value is' : `${abnormal.length} values are`} outside the reference range (${abnormal.slice(0, 5).map((m) => m.name).join(', ')}${abnormal.length > 5 ? ', …' : ''}) but ${abnormal.length === 1 ? 'does' : 'do'} not form a recognised pattern on ${abnormal.length === 1 ? 'its' : 'their'} own. A doctor would need related tests, your symptoms and your history to interpret ${abnormal.length === 1 ? 'it' : 'them'}.`
      : `All ${judged.length} interpretable value${judged.length === 1 ? ' is' : 's are'} within the reference range, so there is no abnormality to suggest a condition. Conditions that these tests do not measure cannot be ruled in or out.`;
    const lead = bySeverity(abnormal.map(pickMeasurement));
    const shown = lead.slice(0, 3);
    return { status: 'undetermined', name: null, message: NO_CONDITION_MESSAGE, headline: shown.length ? abnormalHeadline(shown) : null, classification: shown.length ? 'laboratory-abnormality' : null, missing, supporting: shown, otherFindings: otherFindings.filter((o) => { const keys = findings.find((f) => f.id === o.id)?.keys || []; return !keys.length || !keys.every((k) => shown.some((m) => m.key === k)); }), otherAbnormal: lead.slice(3), alsoConsidered: [], nextSteps: [] };
  }

  const labOnly = top.f.classification === 'laboratory-abnormality';
  const abnormalSupport = bySeverity(top.supporting.filter((m) => ABNORMAL.has(m.status)));
  return {
    status: 'determined',
    id: top.f.id,
    name: labOnly ? (abnormalSupport.length ? abnormalHeadline(abnormalSupport) : top.f.title) : displayName(top.f.condition),
    title: top.f.title,
    urgency: top.f.urgency,
    evidenceLevel: top.f.evidenceLevel,
    explanation: top.f.explanation,
    supporting: top.supporting,
    evidence: top.f.evidence || [],
    alsoConsidered: candidates.slice(1).map((c) => ({ id: c.f.id, name: displayName(c.f.condition) })),
    otherFindings,
    otherAbnormal,
    nextSteps: top.f.nextSteps || [],
    findingStatus: top.f.status || null,
    classification: top.f.classification || null,
    contradictory: top.f.contradictory || [],
    missingEvidence: top.f.missing || [],
  };
}
