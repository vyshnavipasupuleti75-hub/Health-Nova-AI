// Adds the context a clinician would ask for to every rule-derived finding:
//   classification  - "laboratory-abnormality" (a value outside range, cause unknown) or "possible-condition"
//   status          - "suspected" (strong, multi-value support) or "requires-confirmation"; a finding is NEVER "confirmed"
//   supporting      - the actual values (with units and reference ranges) that triggered the rule
//   contradictory   - related tests that ARE in the report and are within range (they argue against the pattern)
//   missing         - related tests that are NOT in the report, and the confirmation still needed
// Everything is derived from the same report values; nothing is added from outside the report.
const RELATED = {
  'diabetes-range': ['hba1c', 'glucose_fasting', 'glucose_pp', 'glucose_random'],
  'prediabetes-range': ['hba1c', 'glucose_fasting', 'glucose_pp', 'glucose_random'],
  'low-glucose': ['glucose_fasting', 'glucose_random', 'glucose_pp', 'hba1c'],
  dyslipidemia: ['total_cholesterol', 'ldl', 'hdl', 'triglycerides'],
  anemia: ['hemoglobin', 'mcv', 'rbc', 'ferritin', 'hematocrit'],
  'iron-low': ['ferritin', 'iron', 'hemoglobin'],
  'liver-enzymes': ['alt', 'ast', 'alp', 'ggt', 'bilirubin_total', 'albumin'],
  bilirubin: ['bilirubin_total', 'bilirubin_direct', 'alt', 'ast', 'alp'],
  'kidney-function': ['creatinine', 'egfr', 'urea'],
  'uric-acid': ['uric_acid', 'creatinine'],
  'tsh-high': ['tsh', 'ft4', 'ft3'],
  'tsh-low': ['tsh', 'ft4', 'ft3'],
  'wbc-high': ['wbc', 'neutrophils', 'crp', 'esr'],
  inflammation: ['crp', 'esr', 'wbc'],
  'platelets-low': ['platelets', 'hemoglobin', 'wbc'],
  'platelets-high': ['platelets', 'ferritin', 'crp'],
};
const NAMES = { hba1c: 'HbA1c', glucose_fasting: 'fasting glucose', glucose_pp: 'post-meal glucose', glucose_random: 'random glucose', total_cholesterol: 'total cholesterol', ldl: 'LDL cholesterol', hdl: 'HDL cholesterol', triglycerides: 'triglycerides', hemoglobin: 'haemoglobin', mcv: 'MCV', rbc: 'red cell count', ferritin: 'ferritin', hematocrit: 'haematocrit', iron: 'serum iron', alt: 'ALT', ast: 'AST', alp: 'ALP', ggt: 'GGT', bilirubin_total: 'total bilirubin', bilirubin_direct: 'direct bilirubin', albumin: 'albumin', creatinine: 'creatinine', egfr: 'eGFR', urea: 'urea', uric_acid: 'uric acid', tsh: 'TSH', ft4: 'free T4', ft3: 'free T3', wbc: 'white cell count', neutrophils: 'neutrophils', crp: 'CRP', esr: 'ESR', platelets: 'platelet count' };
const line = (e) => `${e.name}: ${e.valueText}${e.unit ? ` ${e.unit}` : ''}${e.rangeUsed?.text ? ` (reference ${e.rangeUsed.text})` : ''}`;

// Findings in the same family that point in opposite directions (e.g. low AND high glucose results in one report).
const OPPOSING = [[['low-glucose'], ['diabetes-range', 'prediabetes-range']]];
// A normal MCV describes normocytic anaemia; it does not argue against the low haemoglobin finding.
const COMPATIBLE_NORMAL = { anemia: new Set(['mcv']) };

export function enrichFindings(findings, evaluated) {
  const enriched = enrichEach(findings, evaluated);
  const ids = new Set(findings.map((f) => f.id));
  for (const [sideA, sideB] of OPPOSING) {
    if (!sideA.some((i) => ids.has(i)) || !sideB.some((i) => ids.has(i))) continue;
    for (const f of enriched.filter((x) => sideA.includes(x.id) || sideB.includes(x.id))) {
      const other = enriched.find((x) => (sideA.includes(f.id) ? sideB : sideA).includes(x.id));
      f.contradictory = [...f.contradictory, `The same report also shows "${other.title}". These results point in different directions, so this interpretation is uncertain and needs a clinician's review.`];
      if (f.status === 'suspected') f.status = 'requires-confirmation';
    }
  }
  return enriched;
}

function enrichEach(findings, evaluated) {
  const byKey = new Map(evaluated.map((e) => [e.key, e]));
  const usable = (k) => { const e = byKey.get(k); return e && !['implausible', 'unknown', 'info'].includes(e.status) ? e : null; };
  return findings.map((f) => {
    const named = Boolean(f.condition) && !/\(cause not determined\)/i.test(f.condition);
    const related = RELATED[f.id] || f.keys || [];
    const trigger = new Set(f.keys || []);
    const contradictory = related.filter((k) => !trigger.has(k) && !COMPATIBLE_NORMAL[f.id]?.has(k) && usable(k)?.status === 'normal').map((k) => `${line(usable(k))} is within range, which does not fit this pattern as well`);
    const missing = related.filter((k) => !byKey.has(k)).map((k) => NAMES[k] || k);
    const notes = [];
    if (missing.length) notes.push(`Not in this report: ${missing.join(', ')}.`);
    if (f.evidenceLevel !== 'strong') notes.push('A single abnormal result is not enough on its own; confirmation by repeat or additional testing is needed.');
    return {
      ...f,
      classification: named ? 'possible-condition' : 'laboratory-abnormality',
      status: named && f.evidenceLevel === 'strong' ? 'suspected' : 'requires-confirmation',
      supporting: (f.keys || []).map((k) => byKey.get(k)).filter(Boolean).filter((e) => ['high', 'low', 'abnormal'].includes(e.status))
        .map((e) => ({ key: e.key, name: e.name, valueText: e.valueText, unit: e.unit || '', referenceRange: e.rangeUsed?.text || null, status: e.status })),
      contradictory,
      missing: notes,
    };
  });
}

