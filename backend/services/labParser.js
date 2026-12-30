// Turns the text extracted from a medical report into structured measurements.
// It only records what is printed on the report (value, unit, reference range, flag);
// judging the values happens in clinicalRules.js.
import { ALIAS_INDEX, ANALYTE_BY_KEY, KNOWN_UNITS, normaliseUnit } from './labCatalog.js';
import { extractPatientName } from './patientName.js';

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const QUALITATIVE = /^(non[\s-]?reactive|reactive|positive|negative|not\s+detected|detected|nil|absent|present|trace|\+{1,4}|[1-4]\+)(?![a-z])/i;
const FLAG = /^(h|l|hh|ll|high|low|critical|crit|panic|abnormal|\*|↑|↓|\(h\)|\(l\))$/i;
// Flags a laboratory prints for a critical / extreme result. They are recorded as printed; this software gives them no meaning of its own.
export const LAB_ALERT_FLAGS = new Set(['HH', 'LL', 'CRIT', 'CRITICAL', 'PANIC']);
const normaliseFlag = (token) => token.replace(/[()]/g, '').toUpperCase();
export const hasLabAlert = (flags = []) => flags.some((f) => LAB_ALERT_FLAGS.has(String(f).toUpperCase()));
const FILLER_WORDS = new Set(['serum', 'plasma', 'level', 'levels', 'result', 'value', 'test', 'calculated', 'calc', 'by', 'method', 'whole', 's.', 'conc', 'concentration']);
const HEADER_WORDS = /profile|panel|function|routine|examination|urinalysis|urine|haematology|hematology|biochemistry|chemistry|count|vitals|vital signs|serology|investigations|thyroid|lipid|diabetes|liver|kidney|renal/i;
// When we are inside a urine section, these blood analytes refer to the urine sample instead.
const URINE_REMAP = { glucose_random: 'urine_glucose', glucose_fasting: 'urine_glucose', hemoglobin: 'urine_blood', wbc: 'urine_pus_cells', rbc: 'urine_rbc', albumin: 'urine_protein', total_protein: 'urine_protein' };

export function parseNumber(text) {
  if (text == null) return null;
  const raw = String(text).trim();
  // "11,800" -> 11800 (thousands separator); "1,9" -> 1.9 (decimal comma)
  const cleaned = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.');
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? value : null;
}

function normaliseLine(line) {
  return line
    .replace(/\$/g, '')
    .replace(/\\times\s*/gi, 'x')
    .replace(/\\wedge\s*/gi, '^')
    .replace(/[{}]/g, '')
    .replace(/[|]+/g, ' ')
    .replace(/[₂²]/g, '2').replace(/[₃³]/g, '3')
    .replace(/[–—−]/g, '-')
    .replace(/\t+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[•●▪*\-]\s*/, '')
    .trim();
}

function isSectionHeader(line) {
  if (/\d/.test(line.replace(/\b(t3|t4|b12|19-9|125|15-3|1st|2nd|3rd)\b/gi, ''))) return false;
  const words = line.split(' ');
  return words.length <= 6 && HEADER_WORDS.test(line);
}

export function parseReferenceRange(text = '') {
  const source = text.replace(/[–—−]/g, '-');
  let match = source.match(new RegExp(`(${NUMBER})\\s*(?:-|to)\\s*(${NUMBER})`, 'i'));
  if (match) return { low: parseNumber(match[1]), high: parseNumber(match[2]), text: match[0].trim() };
  match = source.match(new RegExp(`(?:<=?|≤|up\\s*to|upto|less\\s+than|below)\\s*(${NUMBER})`, 'i'));
  if (match) return { low: null, high: parseNumber(match[1]), text: match[0].trim() };
  match = source.match(new RegExp(`(?:>=?|≥|more\\s+than|greater\\s+than|above)\\s*(${NUMBER})`, 'i'));
  if (match) return { low: parseNumber(match[1]), high: null, text: match[0].trim() };
  return null;
}

// ---------------------------------------------------------------------------------------------
// Several printed ranges (male / female, adult / child, age bands).
// parseReferenceRange keeps returning the first range for callers that want one. For a result line, parseRangeCandidates finds
// EVERY range and the demographic label attached to it; the one that applies is chosen later, with the patient's details
// (selectApplicableRange). A range is selected only when the report gives enough context to identify it; otherwise the
// result stays unclassified. "Adult" means 18 years or older and "child" under 18, matching the age limit already used by
// clinicalRules.evaluateMeasurement for the built-in adult ranges.
const YEARS = (n, unit) => (/^m/i.test(unit) ? n / 12 : /^w/i.test(unit) ? n / 52 : /^d/i.test(unit) ? n / 365 : n);
const AGE_BAND = /(?:(\d{1,3})\s*(?:-|to)\s*(\d{1,3})|(<=?|≤|under|below)\s*(\d{1,3})|(>=?|≥|above|over)\s*(\d{1,3})|(\d{1,3})\s*\+)\s*(years?|yrs?|y|months?|mos?|mo|weeks?|wks?|days?)\b\.?/gi;
const SEX_WORD = /(?<![A-Za-z])(male|males|man|men|female|females|woman|women)(?![A-Za-z])/gi;
const SEX_LETTER = /(?<![A-Za-z])([MF])(?=\s*[:)=])|\(\s*([MF])\s*\)/g;
const AGE_WORD = /(?<![A-Za-z])(adults?|child|children|paediatric|pediatric|infants?|newborns?|neonates?)(?![A-Za-z])/gi;
const RANGE_PATTERNS = [
  [new RegExp(`(${NUMBER})\\s*(?:-|to)\\s*(${NUMBER})`, 'gi'), (m) => ({ low: parseNumber(m[1]), high: parseNumber(m[2]) })],
  [new RegExp(`(?:<=?|≤|up\\s*to|upto|less\\s+than|below)\\s*(${NUMBER})`, 'gi'), (m) => ({ low: null, high: parseNumber(m[1]) })],
  [new RegExp(`(?:>=?|≥|more\\s+than|greater\\s+than|above)\\s*(${NUMBER})`, 'gi'), (m) => ({ low: parseNumber(m[1]), high: null })],
];

function ageBandOf(m) {
  const unit = m[8];
  if (m[1] != null) return { min: YEARS(Number(m[1]), unit), minInclusive: true, max: YEARS(Number(m[2]), unit), maxInclusive: true };
  if (m[3] != null) return { max: YEARS(Number(m[4]), unit), maxInclusive: /=|≤/.test(m[3]) };
  if (m[5] != null) return { min: YEARS(Number(m[6]), unit), minInclusive: /=|≥/.test(m[5]) };
  return { min: YEARS(Number(m[7]), unit), minInclusive: true };
}

function labelTokens(text) {
  const labels = [];
  const masked = text.replace(AGE_BAND, (...args) => {
    const all = args[0];
    const index = args[args.length - 2];
    labels.push({ index, end: index + all.length, age: ageBandOf(args.slice(0, 9)) });
    return ' '.repeat(all.length);
  });
  for (const m of masked.matchAll(SEX_WORD)) labels.push({ index: m.index, end: m.index + m[0].length, sex: /^(f|w)/i.test(m[1]) ? 'female' : 'male' });
  for (const m of masked.matchAll(SEX_LETTER)) labels.push({ index: m.index, end: m.index + m[0].length, sex: (m[1] || m[2]) === 'F' ? 'female' : 'male' });
  for (const m of masked.matchAll(AGE_WORD)) {
    const w = m[1].toLowerCase();
    const age = w.startsWith('adult') ? { min: 18, minInclusive: true } : /^(child|paed|ped)/.test(w) ? { max: 18, maxInclusive: false } : w.startsWith('infant') ? { max: 1, maxInclusive: false } : { max: 0.08, maxInclusive: true };
    labels.push({ index: m.index, end: m.index + m[0].length, age });
  }
  return { labels, masked };
}

/** Every printed range on the line with the sex / age label attached to it (before the range, or after it when no label precedes the first). */
export function parseRangeCandidates(text = '') {
  const source = String(text).replace(/[–—−]/g, '-');
  const { labels, masked } = labelTokens(source);
  const found = [];
  for (const [pattern, build] of RANGE_PATTERNS) {
    for (const m of masked.matchAll(pattern)) {
      if (found.some((f) => m.index < f.end && m.index + m[0].length > f.index)) continue; // a "13 - 17" is not also "< 17"
      found.push({ index: m.index, end: m.index + m[0].length, text: m[0].trim(), ...build(m) });
    }
  }
  found.sort((a, b) => a.index - b.index);
  // A later range directly followed by a unit is the same range in another unit: "0.7 - 1.3 (62 - 115 umol/L)".
  const ranges = found.filter((f, i) => i === 0 || !/^\s*\)?\s*[A-Za-zµμ%]/.test(masked.slice(f.end, f.end + 4)));
  const before = labels.some((l) => l.end <= (ranges[0]?.index ?? 0));
  return ranges.map((r, i) => {
    const start = before ? (i ? ranges[i - 1].end : 0) : r.end;
    const stop = before ? r.index : (ranges[i + 1]?.index ?? source.length);
    const mine = labels.filter((l) => l.index >= start && l.end <= stop).sort((a, b) => a.index - b.index);
    const group = { sex: null, age: null, text: mine.map((l) => source.slice(l.index, l.end).trim()).join(' ') };
    for (const l of mine) { if (l.sex) group.sex = l.sex; if (l.age) group.age = l.age; }
    return { low: r.low, high: r.high, text: r.text, group: group.sex || group.age ? group : null };
  });
}

const inBand = (age, band) => (band.min == null || (band.minInclusive ? age >= band.min : age > band.min)) && (band.max == null || (band.maxInclusive ? age <= band.max : age < band.max));

/**
 * Picks the printed range that applies to this patient. Returns { range } when exactly one range is verifiably applicable
 * (every label on it matches the patient's sex and age), otherwise { ambiguous: { reason, candidates } }. Nothing is guessed:
 * an unlabelled range, an unknown sex or age, or a band that covers none or several, all leave the result unclassified.
 */
export function selectApplicableRange(candidates = [], patient = {}) {
  const applies = (c) => c.group && (!c.group.sex || (patient.sex && patient.sex === c.group.sex)) && (!c.group.age || (patient.age != null && inBand(patient.age, c.group.age)));
  const matches = candidates.filter(applies);
  if (matches.length === 1) return { range: { low: matches[0].low, high: matches[0].high, text: matches[0].text } };
  const missing = (candidates.some((c) => c.group?.sex) && !patient.sex) || (candidates.some((c) => c.group?.age) && patient.age == null);
  const reason = matches.length > 1 ? 'several-apply' : missing ? 'patient-details-missing' : candidates.every((c) => !c.group) ? 'unlabelled' : 'none-apply';
  return { ambiguous: { reason, candidates: candidates.map((c) => ({ text: c.text, applies: c.group?.text || null })) } };
}

function stripFiller(rest) {
  let text = rest;
  for (let i = 0; i < 6; i += 1) {
    const before = text;
    text = text.replace(/^[\s:=,.]+/, '').replace(/^-(?!\s*\d)\s*/, '');
    text = text.replace(/^\(([^)]*[a-z][^)]*)\)\s*/i, ''); // "(SGOT)", "(Hexokinase)"
    const word = text.split(' ')[0]?.toLowerCase();
    if (word && FILLER_WORDS.has(word)) text = text.slice(word.length);
    if (text === before) break;
  }
  return text.trim();
}

function matchAnalyte(line, inUrine) {
  const lower = line.toLowerCase();
  for (const { alias, analyte } of ALIAS_INDEX) {
    if (!lower.startsWith(alias)) continue;
    const next = lower.charAt(alias.length);
    if (next && !/[\s:(,=\-\[]/.test(next)) continue; // "hb" must not match "hba1c", "ldl" not "ldl/hdl"
    let target = analyte;
    if (inUrine && !analyte.urineContext) {
      if (!URINE_REMAP[analyte.key]) continue;
      target = ANALYTE_BY_KEY[URINE_REMAP[analyte.key]];
    }
    if (!inUrine && analyte.urineContext && !/urine|pus|leuk|hpf|\(urine\)/.test(alias)) continue;
    let rest = line.slice(alias.length);
    // "Glucose, Fasting 102" / "Blood Sugar (PP) 180" — checked before parentheses are stripped
    if (target.key === 'glucose_random') {
      const timing = rest.match(/^[\s:,.-]*\(?\s*(fasting|f|pp|post\s*prandial|random|r)\s*\)?[\s:,-]+/i);
      if (timing) {
        const word = timing[1].toLowerCase();
        target = ANALYTE_BY_KEY[word.startsWith('f') ? 'glucose_fasting' : word.startsWith('p') ? 'glucose_pp' : 'glucose_random'];
        rest = rest.slice(timing[0].length);
      }
    }
    rest = stripFiller(rest);
    const startsWithValue = /^([<>≤≥]=?\s*)?\d/.test(rest) || QUALITATIVE.test(rest);
    if (!startsWithValue) continue;
    return { analyte: target, label: line.slice(0, alias.length).trim(), rest };
  }
  return null;
}

function splitUnitAndTail(afterValue) {
  const tokens = afterValue.split(' ').filter(Boolean);
  const flags = [];
  const flagsPrinted = []; // the flag tokens exactly as printed on the report
  const unitTokens = [];
  let index = 0;
  for (; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (FLAG.test(token)) { flags.push(normaliseFlag(token)); flagsPrinted.push(token); continue; }
    if (/^(ref|ref\.|range|reference|normal|biological)[:.]?$|:$/i.test(token)) break; // "Ref: 0.3 - 1.2" is the range label, not part of the unit
    const looksLikeRange = /^[<>≤≥]/.test(token) || /^\d/.test(token) && !/^10[\^*e]/.test(token) || /^(up|upto|less|more|greater|below|above|-)$/i.test(token);
    if (looksLikeRange) break;
    const looksLikeUnit = /[a-zµμ%°/^]/i.test(token) && unitTokens.length < 2 && (unitTokens.length === 0 || token.startsWith('/') || unitTokens[0].endsWith('/') || /^x?10[\^*e]/i.test(unitTokens[0]));
    if (!looksLikeUnit) break;
    unitTokens.push(token);
  }
  const tail = tokens.slice(index).join(' ');
  const trailingFlags = tail.split(' ').filter((token) => FLAG.test(token) && (token.length <= 4 || /^(critical|panic)$/i.test(token)));
  return { unit: unitTokens.join(' '), flags: [...flags, ...trailingFlags.map(normaliseFlag)], flagsPrinted: [...flagsPrinted, ...trailingFlags], tail };
}

function toCanonical(analyte, value, unitNormalised) {
  if (value == null || !analyte.unit) return { canonicalValue: null, unitAssumed: false };
  const convert = (factor) => (typeof factor === 'function' ? factor(value) : value * factor);
  const inPlausible = (v) => !analyte.plausible || (v >= analyte.plausible[0] && v <= analyte.plausible[1]);
  if (unitNormalised && Object.prototype.hasOwnProperty.call(analyte.units, unitNormalised)) {
    return { canonicalValue: convert(analyte.units[unitNormalised]), unitAssumed: false };
  }
  // A recognised laboratory unit that belongs to a different kind of test ("glucose 90 g/dL") is a mismatch, not a missing unit:
  // it is never converted and never replaced by the usual unit.
  if (unitNormalised && KNOWN_UNITS.has(unitNormalised)) return { canonicalValue: null, unitAssumed: false, unitMismatch: true };
  // No (or unrecognised) unit: try the analyte's usual units and keep the first plausible one. The result is only an assumption:
  // evaluateMeasurement does not classify on an assumed unit unless the report prints its own range.
  for (const factor of analyte.guess || []) {
    const candidate = convert(factor);
    if (inPlausible(candidate)) return { canonicalValue: candidate, unitAssumed: true, unitAmbiguous: (analyte.guess || []).length > 1 };
  }
  // No usual unit gives a plausible value (e.g. OCR dropped a decimal point: BMI "228").
  return { canonicalValue: null, unitAssumed: false, implausible: Boolean(analyte.guess?.length) };
}

export function parseLine(rawLine, { inUrine = false } = {}) {
  const line = normaliseLine(rawLine);
  if (line.length < 3) return null;
  const matched = matchAnalyte(line, inUrine);
  if (!matched) return null;
  const { analyte, label, rest } = matched;
  const base = { key: analyte.key, name: analyte.name, category: analyte.category, label, rawLine: line };

  if (analyte.special === 'bp') {
    const bp = rest.match(/^(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (!bp) return null;
    const { tail } = splitUnitAndTail(rest.slice(bp[0].length).trim());
    return { ...base, systolic: Number(bp[1]), diastolic: Number(bp[2]), value: Number(bp[1]), valueText: `${bp[1]}/${bp[2]}`, unit: 'mmHg', canonicalUnit: 'mmHg', canonicalValue: Number(bp[1]), reportRange: null, flags: [], flagsPrinted: [], comment: tail.replace(/^mm\s*hg/i, '').trim() || null };
  }

  const qualitative = rest.match(QUALITATIVE);
  if (qualitative) {
    const word = qualitative[1].replace(/\s+/g, ' ');
    const tailTokens = rest.slice(qualitative[0].length).trim().split(' ').filter(Boolean);
    const flagsPrinted = tailTokens.filter((token) => FLAG.test(token));
    const flags = flagsPrinted.map(normaliseFlag);
    const expected = tailTokens.filter((token) => !FLAG.test(token) && !token.startsWith('/')).join(' ');
    return { ...base, qualitative: word, value: null, valueText: word, unit: '', reportRange: expected ? { low: null, high: null, text: expected } : null, flags, flagsPrinted, comment: null, canonicalValue: null, canonicalUnit: analyte.unit || null };
  }
  if (analyte.qualitative) return null;

  // Urine microscopy is often written as a range: "Pus cells 8-10 /hpf"
  if (analyte.unit === '/hpf') {
    const span = rest.match(/^(\d+)\s*-\s*(\d+)/);
    if (span) {
      const { unit, flags, flagsPrinted, tail } = splitUnitAndTail(rest.slice(span[0].length).trim());
      const value = Number(span[2]);
      return { ...base, value, valueText: `${span[1]}-${span[2]}`, comparator: null, unit: unit || '/hpf', unitNormalised: '/hpf', canonicalValue: value, canonicalUnit: '/hpf', unitAssumed: !unit, reportRange: parseReferenceRange(tail), flags, flagsPrinted, comment: null };
    }
  }

  const numeric = rest.match(new RegExp(`^([<>≤≥]=?)?\\s*(${NUMBER})`));
  if (!numeric) return null;
  // "1..0" and "4.5.2" are not numbers: reading only the first part would silently turn them into a different value.
  if (/^[.,][.,\d]/.test(rest.slice(numeric[0].length))) return null;
  const value = parseNumber(numeric[2]);
  const { unit, flags, flagsPrinted, tail } = splitUnitAndTail(rest.slice(numeric[0].length).trim());
  const unitNormalised = normaliseUnit(unit);
  const candidates = parseRangeCandidates(tail);
  const reportRange = candidates.length === 1 ? { low: candidates[0].low, high: candidates[0].high, text: candidates[0].text } : null;
  const reportRanges = candidates.length > 1 ? candidates : undefined; // several printed ranges: the applicable one is chosen per patient in evaluateMeasurement
  const comment = candidates.length ? null : (tail.replace(/\b(h|l)\b/gi, '').trim() || null);
  // "1,200" is 1200 with a thousands separator, but could be 1.2 with a decimal comma: say so when both readings are plausible.
  const alternative = /^\d{1,3},\d{3}$/.test(numeric[2]) && analyte.plausible && value / 1000 >= analyte.plausible[0] && value / 1000 <= analyte.plausible[1];
  return {
    ...base,
    ambiguousNumber: Boolean(alternative),
    value,
    valueText: `${numeric[1] || ''}${numeric[2]}`,
    comparator: numeric[1] || null,
    unit,
    unitNormalised,
    canonicalUnit: analyte.unit,
    ...toCanonical(analyte, value, unitNormalised),
    reportRange,
    ...(reportRanges ? { reportRanges } : {}),
    flags,
    flagsPrinted,
    comment,
  };
}

export function parsePatientDetails(text = '') {
  const patient = { age: null, sex: null, name: extractPatientName(text) };
  const combined = text.match(/(\d{1,3})\s*(?:y|yr|yrs|years?)\b\.?\s*(?:\/|,|-)?\s*(male|female|m|f)\b/i);
  if (combined) {
    patient.age = Number(combined[1]);
    patient.sex = combined[2].toLowerCase().startsWith('f') ? 'female' : 'male';
  }
  if (patient.age == null && !patient.sex) {
    // "(F, 45 years)" / "Female - 45 Y": sex first, then age
    const reversed = text.match(/\b(male|female|m|f)\b\s*[,/-]\s*(\d{1,3})\s*(?:y|yr|yrs|years?)\b/i);
    if (reversed) { patient.age = Number(reversed[2]); patient.sex = reversed[1].toLowerCase().startsWith('f') ? 'female' : 'male'; }
  }
  if (patient.age == null) {
    // "Sex/Age: Female / 34 Y"
    const sexAge = text.match(/\b(?:sex|gender)\s*\/\s*age\b[^a-z\n]{0,6}(male|female|m|f)\b[^\d\n]{0,6}(\d{1,3})/i);
    if (sexAge) { patient.age = Number(sexAge[2]); patient.sex = sexAge[1].toLowerCase().startsWith('f') ? 'female' : 'male'; }
  }
  if (patient.age == null) {
    const age = text.match(/\bage\b[^\d\n]{0,12}(\d{1,3})\s*(months?|mos?|weeks?|wks?|days?)?/i);
    if (age && Number(age[1]) < 120) {
      // "Age: 6 Months" is an infant, not a 6-year-old: store years as a fraction.
      const unit = (age[2] || '').toLowerCase();
      patient.age = !unit ? Number(age[1]) : Number((Number(age[1]) / (unit.startsWith('m') ? 12 : unit.startsWith('w') ? 52 : 365)).toFixed(2));
    }
  }
  if (!patient.sex) {
    const sex = text.match(/\b(?:sex|gender)\b[^a-z\n]{0,12}(male|female|m|f)\b/i);
    if (sex) patient.sex = sex[1].toLowerCase().startsWith('f') ? 'female' : 'male';
  }
  return patient;
}

// A table cell that wrapped ("Alanine Aminotransferase" / "(ALT) 30 U/L < 41") is one test split over two lines.
// The two lines are joined only when the joined text names a DIFFERENT test than the second line alone would,
// so a fragment such as "Cholesterol: 147" can never be read as total cholesterol when it is really "LDL Cholesterol".
function joinWrappedRows(lines, inUrineAt) {
  const rows = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1];
    const hasValueToken = (text) => text.split(' ').some((token) => /^[<>≤≥]?\d[\d,.]*$/.test(token)); // "25-Hydroxy" is a name, "25" is a value
    // A line that already reads as a complete result ("HIV Reactive") is never joined to the line below it: the join would swallow that result.
    if (next && !hasValueToken(line) && line.split(' ').length <= 6 && /\d/.test(next) && !parseLine(line, { inUrine: inUrineAt(i) })) {
      const joined = parseLine(`${line} ${next}`, { inUrine: inUrineAt(i) });
      if (joined && parseLine(next, { inUrine: inUrineAt(i) })?.key !== joined.key) { rows.push(`${line} ${next}`); i += 1; continue; }
    }
    rows.push(line);
  }
  return rows;
}

// Two-column layouts print two results on one line ("Hemoglobin 13.2 g/dL 12 - 15   MCV 85 fL 80 - 100").
// Split where BOTH halves parse as a complete result, so a range or unit is never attached to a neighbouring test.
function splitResultsOnLine(line, inUrine) {
  const tokens = line.split(' ');
  for (let i = 2; i < tokens.length - 1; i += 1) {
    const left = tokens.slice(0, i).join(' ');
    const right = tokens.slice(i).join(' ');
    if (!/\d/.test(left) || !matchAnalyte(right, inUrine)) continue;
    const first = parseLine(left, { inUrine });
    if (first && parseLine(right, { inUrine })) return [left, ...splitResultsOnLine(right, inUrine)];
  }
  return [line];
}

// A line that has a name, a number and a laboratory unit but matched no known test: probably a result the reader could not
// identify (unusual name, or an OCR misreading such as "Hernogiobin"). It is reported so the user can check it.
// A line where the laboratory itself printed a flag (H, HH, L, LL, CRITICAL ...) right after the number is treated as a result even
// when no unit is recognised, so a flagged result for a test this software does not know is never silently discarded.
const FLAG_WORD = String.raw`(?:HH|LL|H|L|critical|crit|panic|high|low|\(H\)|\(L\)|↑|↓|\*)`;
const UNIT_HINT = new RegExp(String.raw`\d\s*${FLAG_WORD}?\s*(?:mg\/dl|g\/dl|g\/l|u\/l|iu\/l|mmol\/l|umol\/l|µmol\/l|ng\/ml|pg\/ml|miu|uiu|fl|pg|%|cells|lakh|\/cumm|\/ul|\/µl|mm\/hr|mmhg)`, 'i');
const NOT_A_RESULT = /(?:page|collected|printed|phone|reg|lab no|ref by|method|age|sex)/i;
const NAME_START = /^[A-Za-z][A-Za-z .,()/-]{2,}/;
const NUMBER_TOKEN = /^[<>≤≥]?=?\d[\d,]*(?:\.\d+)?$/;
const CRITICAL_FLAG = /^(hh|ll|crit|critical|panic)$/i;
const UNIT_WORD = /(?:^|\s)(?:mg\/dl|g\/dl|g\/l|u\/l|iu\/l|mmol\/l|umol\/l|µmol\/l|ng\/ml|pg\/ml|miu\/l|uiu\/ml|fl|pg|%|cells\/cumm|\/cumm|\/ul|\/µl|mm\/hr|mmhg)(?=\s|$)/i;
const REFERENCE_TALK = /\b(normal|range|reference|ref|interpretation|note|notes|comment)\b/i;
const isFlagToken = (t) => FLAG.test(t) && t !== '*';
/** Flag tokens printed after the first number of a line (or after the name when no number is readable), normalised (HH, CRITICAL, H ...). */
function flagsAfterValue(line) {
  const tokens = line.split(' ');
  const at = tokens.findIndex((t) => NUMBER_TOKEN.test(t));
  // Before the first number only critical-level flags count ("Low density lipoprotein" is a name); after it any flag does.
  const before = tokens.slice(1, at < 0 ? tokens.length : at).filter((t) => CRITICAL_FLAG.test(t.replace(/[()]/g, '')));
  const after = at < 0 ? [] : tokens.slice(at + 1).filter((t) => FLAG.test(t));
  return [...before, ...after].map(normaliseFlag);
}
function startsWithKnownTest(line) {
  const lower = line.toLowerCase();
  return ALIAS_INDEX.some(({ alias }) => lower.startsWith(alias) && (!lower.charAt(alias.length) || /[\s:(,=\-\[]/.test(lower.charAt(alias.length))));
}
function looksLikeResult(line) {
  if (!NAME_START.test(line) || NOT_A_RESULT.test(line)) return false;
  if (UNIT_HINT.test(line)) return true;
  const tokens = line.split(' ');
  const at = tokens.findIndex((t) => NUMBER_TOKEN.test(t));
  if (at >= 1 && tokens.slice(at + 1).some(isFlagToken)) return true;
  // A critical-level flag with a unit or a range but no readable value ("Lactate CRITICAL mmol/L") is a result whose value was lost.
  if (tokens.slice(1).some((t) => CRITICAL_FLAG.test(t.replace(/[()]/g, ''))) && (UNIT_WORD.test(line) || /\d\s*-\s*\d/.test(line))) return true;
  // A test this software knows, with a unit or a flag but a value it cannot read ("Albumin ... g/dL"): never silently dropped.
  return startsWithKnownTest(line) && !REFERENCE_TALK.test(line) && (UNIT_WORD.test(line) || tokens.slice(1).some(isFlagToken));
}

export function parseReportText(text = '') {
  const measurements = [];
  const conflicts = [];
  const seen = new Set();
  const cleanedText = String(text)
    .replace(/\$/g, '')
    .replace(/\\times\s*/gi, 'x')
    .replace(/\\wedge\s*/gi, '^')
    .replace(/[{}]/g, '')
    .replace(/[|]+/g, ' ')
    .replace(/[ \t]{2,}/g, ' ');
  const lines = cleanedText.split(/\r?\n/).map(normaliseLine).filter(Boolean);
  // Which lines sit under a urine heading (needed because the same word, e.g. "glucose", means different tests).
  const urineAfter = []; let urine = false;
  for (const line of lines) { if (isSectionHeader(line)) urine = /urine|urinalysis/i.test(line); urineAfter.push(urine); }
  const unrecognised = [];
  const unrecognisedResults = []; // the same lines with the laboratory flag printed on them, so a flagged result is never silently dropped
  let inUrine = false;
  for (const line of joinWrappedRows(lines, (i) => urineAfter[i])) {
    if (isSectionHeader(line)) { inUrine = /urine|urinalysis/i.test(line); continue; }
    for (const segment of splitResultsOnLine(line, inUrine)) {
      const measurement = parseLine(segment, { inUrine });
      if (!measurement) {
        if (looksLikeResult(segment)) { const flags = flagsAfterValue(segment); unrecognised.push(segment); unrecognisedResults.push({ text: segment, flags, labAlert: hasLabAlert(flags) }); }
        continue;
      }
      // Keep the first occurrence of each test (later repeats are usually summary tables), but report a repeat that
      // disagrees with it: the reader must know two different results were printed.
      if (seen.has(measurement.key)) {
        const first = measurements.find((m) => m.key === measurement.key);
        if (first.valueText !== measurement.valueText || first.unitNormalised !== measurement.unitNormalised) conflicts.push({ key: first.key, name: first.name, kept: `${first.valueText}${first.unit ? ` ${first.unit}` : ''}`, other: `${measurement.valueText}${measurement.unit ? ` ${measurement.unit}` : ''}` });
        continue;
      }
      seen.add(measurement.key);
      measurements.push(measurement);
    }
  }
  return { patient: parsePatientDetails(cleanedText), measurements, conflicts, unrecognised, unrecognisedResults };
}
