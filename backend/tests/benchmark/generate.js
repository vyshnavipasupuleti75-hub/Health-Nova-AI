// Synthetic laboratory-report generator with INDEPENDENT ground truth.
// The expected extraction (test, printed value, printed unit, printed range) is what the generator wrote on the page, and the
// expected abnormal label / conditions are computed here from the TRUE value with published thresholds, never from the parser.
// No real patient data is used. Reports are reproducible from the seed.
//
// Analyte names, units and ranges are typical laboratory practice (conventional and SI units). Some name variants are
// deliberately unusual so alias coverage is measured honestly instead of assumed.

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// range: {all:[lo,hi]} or {M:[..],F:[..]}; null on one side = one-sided ("<200", ">40").
// alt: other printed units, f = printed value per canonical unit.
export const SPEC = [
  { key: 'hemoglobin', names: ['Hemoglobin', 'Haemoglobin (Hb)', 'Hb', 'Haemoglobin'], unit: 'g/dL', dec: 1, range: { M: [13.0, 17.0], F: [12.0, 15.5] }, alt: [{ unit: 'g/L', f: 10, dec: 0 }] },
  { key: 'wbc', names: ['Total WBC Count', 'WBC', 'Total Leucocyte Count', 'White Blood Cell Count'], unit: 'cells/cumm', dec: 0, range: { all: [4000, 11000] }, alt: [{ unit: 'x10^3/uL', f: 0.001, dec: 1 }, { unit: '10^9/L', f: 0.001, dec: 1 }] },
  { key: 'platelets', names: ['Platelet Count', 'Platelets'], unit: 'cells/cumm', dec: 0, range: { all: [150000, 410000] }, also: { all: [150000, 450000] }, alt: [{ unit: 'lakhs/cumm', f: 0.00001, dec: 2 }, { unit: 'x10^3/uL', f: 0.001, dec: 0 }] },
  { key: 'rbc', names: ['RBC Count', 'Total RBC Count', 'Red Blood Cell Count'], unit: 'mill/cumm', dec: 2, range: { M: [4.5, 5.9], F: [3.8, 5.2] }, also: { M: [4.5, 5.9], F: [4.0, 5.2] } },
  { key: 'hematocrit', names: ['PCV', 'Hematocrit', 'Haematocrit (PCV)'], unit: '%', dec: 1, range: { M: [40, 52], F: [36, 46] }, also: { M: [40, 52], F: [36, 48] } },
  { key: 'mcv', names: ['MCV', 'Mean Corpuscular Volume (MCV)'], unit: 'fL', dec: 1, range: { all: [80, 100] }, lowFactor: [0.65, 0.9] },
  { key: 'glucose_fasting', names: ['Fasting Blood Sugar', 'FBS', 'Glucose, Fasting', 'Fasting Plasma Glucose'], unit: 'mg/dL', dec: 0, range: { all: [70, 100] }, alt: [{ unit: 'mmol/L', f: 0.0555, dec: 1 }] },
  { key: 'glucose_pp', names: ['Post Prandial Blood Sugar', 'PPBS', 'Glucose, Post Prandial'], unit: 'mg/dL', dec: 0, range: { all: [70, 140] }, onlyHigh: true },
  { key: 'hba1c', names: ['HbA1c', 'Glycosylated Hemoglobin (HbA1c)', 'Glycated Hemoglobin'], unit: '%', dec: 1, range: { all: [4.0, 5.6] }, onlyHigh: true },
  { key: 'total_cholesterol', names: ['Total Cholesterol', 'Cholesterol - Total', 'Serum Cholesterol'], unit: 'mg/dL', dec: 0, range: { all: [null, 200] }, alt: [{ unit: 'mmol/L', f: 0.02586, dec: 2 }] },
  { key: 'ldl', names: ['LDL Cholesterol', 'LDL-C', 'Cholesterol - LDL'], unit: 'mg/dL', dec: 0, range: { all: [null, 100] }, also: { all: [null, 129] }, alt: [{ unit: 'mmol/L', f: 0.02586, dec: 2 }] },
  { key: 'hdl', names: ['HDL Cholesterol', 'HDL-C', 'Cholesterol - HDL'], unit: 'mg/dL', dec: 0, range: { M: [40, null], F: [50, null] }, onlyLow: true },
  { key: 'triglycerides', names: ['Triglycerides', 'Serum Triglycerides'], unit: 'mg/dL', dec: 0, range: { all: [null, 150] }, alt: [{ unit: 'mmol/L', f: 0.01129, dec: 2 }] },
  { key: 'creatinine', names: ['Creatinine', 'Serum Creatinine', 'S. Creatinine'], unit: 'mg/dL', dec: 2, range: { M: [0.7, 1.3], F: [0.6, 1.1] }, alt: [{ unit: 'umol/L', f: 88.4, dec: 0 }], onlyHigh: true },
  { key: 'urea', names: ['Blood Urea', 'Urea', 'Serum Urea'], unit: 'mg/dL', dec: 0, range: { all: [15, 40] }, alt: [{ unit: 'mmol/L', f: 0.1665, dec: 1 }], onlyHigh: true },
  { key: 'uric_acid', names: ['Uric Acid', 'Serum Uric Acid'], unit: 'mg/dL', dec: 1, range: { M: [3.5, 7.2], F: [2.6, 6.0] }, onlyHigh: true },
  { key: 'sodium', names: ['Sodium', 'Serum Sodium'], unit: 'mmol/L', dec: 0, range: { all: [135, 145] }, lowFactor: [0.88, 0.95] },
  { key: 'potassium', names: ['Potassium', 'Serum Potassium'], unit: 'mmol/L', dec: 1, range: { all: [3.5, 5.1] }, lowFactor: [0.7, 0.9] },
  { key: 'calcium', names: ['Calcium', 'Total Calcium', 'Serum Calcium'], unit: 'mg/dL', dec: 1, range: { all: [8.6, 10.2] }, also: { all: [8.5, 10.5] }, lowFactor: [0.75, 0.9], alt: [{ unit: 'mmol/L', f: 0.2495, dec: 2 }] },
  { key: 'bilirubin_total', names: ['Total Bilirubin', 'Bilirubin Total', 'T. Bilirubin', 'Bilirubin, Total'], unit: 'mg/dL', dec: 1, range: { all: [0.3, 1.2] }, alt: [{ unit: 'umol/L', f: 17.1, dec: 0 }], onlyHigh: true },
  { key: 'alt', names: ['SGPT (ALT)', 'ALT', 'SGPT', 'Alanine Aminotransferase (ALT)'], unit: 'U/L', dec: 0, range: { all: [null, 41] }, also: { all: [null, 55] }, onlyHigh: true },
  { key: 'ast', names: ['SGOT (AST)', 'AST', 'SGOT', 'Aspartate Aminotransferase (AST)'], unit: 'U/L', dec: 0, range: { all: [null, 40] }, onlyHigh: true },
  { key: 'alp', names: ['Alkaline Phosphatase', 'ALP', 'Alkaline Phosphatase (ALP)'], unit: 'U/L', dec: 0, range: { all: [44, 147] }, onlyHigh: true },
  { key: 'albumin', names: ['Albumin', 'Serum Albumin'], unit: 'g/dL', dec: 1, range: { all: [3.5, 5.2] }, alt: [{ unit: 'g/L', f: 10, dec: 0 }] },
  { key: 'total_protein', names: ['Total Protein', 'Serum Total Protein'], unit: 'g/dL', dec: 1, range: { all: [6.0, 8.3] } },
  { key: 'tsh', names: ['TSH', 'Thyroid Stimulating Hormone (TSH)', 'TSH (Ultrasensitive)'], unit: 'uIU/mL', dec: 2, range: { all: [0.4, 4.0] } },
  { key: 'ft4', names: ['Free T4', 'FT4', 'Free Thyroxine (FT4)'], unit: 'ng/dL', dec: 2, range: { all: [0.8, 1.8] }, alt: [{ unit: 'pmol/L', f: 12.87, dec: 1 }] },
  { key: 'ferritin', names: ['Ferritin', 'Serum Ferritin'], unit: 'ng/mL', dec: 0, range: { M: [24, 336], F: [11, 307] }, also: { M: [30, 400], F: [15, 150] } },
  { key: 'vitamin_d', names: ['Vitamin D (25-OH)', '25-Hydroxy Vitamin D', 'Vitamin D Total'], unit: 'ng/mL', dec: 1, range: { all: [30, 100] }, onlyLow: true },
  { key: 'vitamin_b12', names: ['Vitamin B12', 'Serum Vitamin B12'], unit: 'pg/mL', dec: 0, range: { all: [200, 900] }, onlyLow: true },
  { key: 'crp', names: ['CRP', 'C-Reactive Protein'], unit: 'mg/L', dec: 1, range: { all: [null, 5] }, onlyHigh: true },
  { key: 'esr', names: ['ESR', 'Erythrocyte Sedimentation Rate'], unit: 'mm/hr', dec: 0, range: { M: [0, 15], F: [0, 20] }, onlyHigh: true },
];
const BY_KEY = Object.fromEntries(SPEC.map((s) => [s.key, s]));

const THEMES = {
  diabetes: ['hba1c', 'glucose_fasting', 'glucose_pp'], lipids: ['total_cholesterol', 'ldl', 'hdl', 'triglycerides'], anaemia: ['hemoglobin', 'mcv', 'rbc', 'hematocrit', 'ferritin'],
  liver: ['alt', 'ast', 'alp', 'bilirubin_total', 'albumin', 'total_protein'], kidney: ['creatinine', 'urea', 'uric_acid', 'sodium', 'potassium'], thyroid: ['tsh', 'ft4'], infection: ['wbc', 'crp', 'esr', 'platelets'],
};
const FLAGS = ['H', 'L'];
const NAMES = ['Asha Rao', 'John Mathew', 'Priya Nair', 'Mohammed Khan', 'Linda Evans', 'Chen Wei', 'Sara Ahmed', 'R. Kumar'];
const NOISE = ['Sample collected on 12/03/2024 09:30', 'Page 1 of 2', 'Dr. A. Kumar MD (Pathology) Reg No 45821', 'Lab No: 2210045   Ref By: Dr. Rao', 'Method: Hexokinase / Spectrophotometry', 'NABL Accredited Lab ID TC-5678', 'Printed on 14-03-2024 17:42', 'Please correlate clinically', 'Phone: 044 2345 6789'];
const SECTION = { diabetes: 'DIABETES PROFILE', lipids: 'LIPID PROFILE', anaemia: 'COMPLETE BLOOD COUNT', liver: 'LIVER FUNCTION TEST', kidney: 'KIDNEY FUNCTION TEST', thyroid: 'THYROID PROFILE', infection: 'INFLAMMATION MARKERS' };

const fix = (v, d) => Number(v).toFixed(d);
const pick = (r, list) => list[Math.floor(r() * list.length)];
const between = (r, a, b) => a + r() * (b - a);

function rangeFor(spec, sex) { return spec.range.all || spec.range[sex] || spec.range.M; }

// Returns the TRUE canonical value and its gold label (normal/high/low) with a clear margin from the limits.
function makeValue(r, spec, sex, want, printRanges = true) {
  let [lo, hi] = rangeFor(spec, sex);
  if (!printRanges && spec.also) {
    // No printed range: stay clear of the zone where two published reference conventions disagree.
    const [lo2, hi2] = spec.also.all || spec.also[sex] || spec.also.M;
    if (want === 'normal') { lo = lo == null ? null : Math.max(lo, lo2 ?? lo); hi = hi == null ? null : Math.min(hi, hi2 ?? hi); }
    else { lo = lo == null ? null : Math.min(lo, lo2 ?? lo); hi = hi == null ? null : Math.max(hi, hi2 ?? hi); }
  }
  const span = lo != null && hi != null ? hi - lo : (hi ?? lo);
  if (want === 'normal') {
    if (lo != null && hi != null) return { v: between(r, lo + 0.2 * span, hi - 0.2 * span), label: 'normal' };
    if (hi != null) return { v: between(r, 0.45 * hi, 0.85 * hi), label: 'normal' };
    return { v: between(r, 1.2 * lo, 1.7 * lo), label: 'normal' };
  }
  const canHigh = hi != null && !spec.onlyLow; const canLow = lo != null && !spec.onlyHigh;
  const high = canHigh && (!canLow || r() < 0.6);
  if (high) return { v: hi + (lo != null ? between(r, 0.25, 1.0) * span : between(r, 0.2, 1.2) * hi), label: 'high' };
  const [f1, f2] = spec.lowFactor || [0.45, 0.8]; return { v: lo * between(r, f1, f2), label: 'low' };
}

export function goldConditions(truth, sex) {
  const t = (k) => truth[k]?.v; const has = (k) => t(k) != null; const g = new Set();
  const diabetes = (has('hba1c') && t('hba1c') >= 6.5) || (has('glucose_fasting') && t('glucose_fasting') >= 126) || (has('glucose_pp') && t('glucose_pp') >= 200);
  if (diabetes) g.add('diabetes-range');
  else if ((has('hba1c') && t('hba1c') >= 5.7) || (has('glucose_fasting') && t('glucose_fasting') >= 100) || (has('glucose_pp') && t('glucose_pp') >= 140)) g.add('prediabetes-range');
  if ((has('total_cholesterol') && t('total_cholesterol') >= 200) || (has('ldl') && t('ldl') >= 130) || (has('triglycerides') && t('triglycerides') >= 150) || (has('hdl') && t('hdl') < (sex === 'F' ? 50 : 40))) g.add('dyslipidemia');
  if (has('hemoglobin') && t('hemoglobin') < (sex === 'F' ? 12 : 13)) g.add('anemia');
  if ((has('alt') && t('alt') > 41) || (has('ast') && t('ast') > 40) || (has('alp') && t('alp') > 147)) g.add('liver-enzymes'); // standard liver-enzyme panel: ALT, AST, ALP
  if (has('tsh') && t('tsh') > 4.0) g.add('tsh-high');
  if (has('wbc') && t('wbc') > 11000) g.add('wbc-high');
  return g;
}

export function makeReport(seed, { stress = false } = {}) {
  const r = rng(seed);
  const sex = r() < 0.5 ? 'M' : 'F';
  const age = Math.round(between(r, 19, 82));
  const themes = [...new Set([pick(r, Object.keys(THEMES)), r() < 0.5 ? pick(r, Object.keys(THEMES)) : null].filter(Boolean))];
  const printRanges = r() < 0.65; const printFlags = r() < 0.55; const useSI = r() < 0.3;
  const keys = new Set();
  for (const t of themes) for (const k of THEMES[t]) if (r() < 0.9) keys.add(k);
  const extra = SPEC.filter((s) => !keys.has(s.key)); for (let i = 0; i < 2 + Math.floor(r() * 3); i += 1) keys.add(pick(r, extra).key);
  const themed = new Set(themes.flatMap((t) => THEMES[t]));

  const gold = []; const truth = {}; const lines = [];
  lines.push(pick(r, ['CITY DIAGNOSTIC LAB', 'Sunrise Pathology Laboratories', 'MedPlus Clinical Lab']));
  const sexWord = sex === 'M' ? 'Male' : 'Female'; const pname = pick(r, NAMES);
  lines.push(pick(r, [`Patient Name: ${pname}   Age/Sex: ${age} Y / ${sexWord}`, `Name: ${pname}  Age: ${age} Years  Sex: ${sexWord}`, `Patient: ${pname}   ${age}Y/${sex}`, `Name : ${pname}
Gender: ${sexWord}   Age: ${age} yrs`, `${pname} (${sex}, ${age} years)`]));
  if (r() < 0.6) lines.push(pick(r, NOISE));
  const layout = Math.floor(r() * 6);
  let currentSection = null;
  for (const spec of SPEC.filter((s) => keys.has(s.key))) {
    const theme = themes.find((t) => THEMES[t].includes(spec.key));
    if (theme && theme !== currentSection) { currentSection = theme; if (r() < 0.8) lines.push(SECTION[theme]); }
    const abnormalProbability = themed.has(spec.key) ? 0.7 : 0.05;
    const { v, label } = makeValue(r, spec, sex, r() < abnormalProbability ? 'abnormal' : 'normal', printRanges);
    const si = useSI && spec.alt ? pick(r, spec.alt) : null;
    const unit = si ? si.unit : spec.unit; const f = si ? si.f : 1; const dec = si ? si.dec : spec.dec;
    let printedValue = fix(v * f, dec);
    let shownValue = printedValue; let cmp = '';
    truth[spec.key] = { v: Number(printedValue) / f, label }; // the lab's printed number is the truth, not the unrounded draw
    const [lo, hi] = rangeFor(spec, sex);
    let rangeText = null; let goldRange = null;
    if (printRanges) {
      const L = lo != null ? fix(lo * f, dec) : null; const H = hi != null ? fix(hi * f, dec) : null;
      if (L != null && H != null) { rangeText = pick(r, [`${L} - ${H}`, `${L}-${H}`, `${L} to ${H}`]); goldRange = { low: Number(L), high: Number(H) }; }
      else if (H != null) { rangeText = pick(r, [`< ${H}`, `<${H}`, `Less than ${H}`]); goldRange = { low: null, high: Number(H) }; }
      else { rangeText = pick(r, [`> ${L}`, `>${L}`]); goldRange = { low: Number(L), high: null }; }
    }
    const flag = printFlags && label !== 'normal' ? (label === 'high' ? 'H' : 'L') : null;
    const name = pick(r, spec.names);
    if (stress) {
      if (spec.key === 'crp' && label === 'normal' && r() < 0.5) { shownValue = '<1.0'; cmp = '<'; printedValue = '1.0'; }
      else if (dec > 0 && dec <= 2 && r() < 0.2) shownValue = printedValue.replace('.', ',');
      else if (dec === 0 && Number(printedValue) >= 1000 && r() < 0.5) shownValue = Number(printedValue).toLocaleString('en-US');
    }
    const parts = { name, val: shownValue, unit, range: rangeText && stress && r() < 0.15 ? `${rangeText} ${unit}` : rangeText, flag };
    let text = formatLine(layout, parts);
    if (stress && r() < 0.1 && name.includes(' ')) { const w = name.split(' '); text = `${w.slice(0, -1).join(' ')}
${w[w.length - 1]}${text.slice(name.length)}`; }
    lines.push(text);
    gold.push({ key: spec.key, comparator: cmp, wrapped: text.includes('\n'), printedValue: Number(printedValue), unit, range: goldRange, label, hasRange: Boolean(rangeText), flagPrinted: Boolean(flag) });
    if (r() < 0.12) lines.push(pick(r, NOISE));
  }
  lines.push(pick(r, NOISE), '*** End of Report ***');
  if (stress) for (let i = lines.length - 3; i > 3; i -= 1) if (r() < 0.15 && !lines[i].includes('\n') && !lines[i - 1].includes('\n') && gold.some((g) => lines[i].length > 12) && /\d/.test(lines[i]) && /\d/.test(lines[i - 1]) && !/Page|Sample|Printed|Phone|Lab No|Reg No|NABL/.test(lines[i] + lines[i - 1])) { lines.splice(i - 1, 2, `${lines[i - 1]}     ${lines[i]}`); i -= 1; }
  return { seed, patient: { age, sex: sex === 'M' ? 'male' : 'female' }, sex, age, lines, gold, truth, goldConditions: [...goldConditions(truth, sex)], printRanges, printFlags, useSI };
}

function formatLine(layout, { name, val, unit, range, flag }) {
  const f = flag ? ` ${flag}` : '';
  switch (layout) {
    case 0: return `${name} ${val}${f} ${unit}${range ? ` ${range}` : ''}`;
    case 1: return `${name} ${val} ${unit}${range ? ` ${range}` : ''}${f}`;
    case 2: return `${name} : ${val}${f} ${unit}${range ? ` (${range})` : ''}`;
    case 3: return `${name}    ${val}${f}    ${unit}${range ? `    ${range}` : ''}`;
    case 4: return `${name}: ${val}${f} ${unit}${range ? ` Ref: ${range}` : ''}`;
    default: return `${name} ${val} ${unit}${range ? ` [${range}]` : ''}${f}`;
  }
}

export const generateSet = (startSeed, n, opts) => Array.from({ length: n }, (_, i) => makeReport(startSeed + i, opts));
export { BY_KEY, FLAGS };
