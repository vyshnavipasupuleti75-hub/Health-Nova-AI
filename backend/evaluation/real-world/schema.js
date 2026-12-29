// Label schema, split assignment and validation for the real-world evaluation.
// A label file is written by a qualified reviewer from the DOCUMENT ITSELF (not from the system's output) and
// describes what is actually printed on one de-identified report.
import crypto from 'node:crypto';
import { ANALYTE_BY_KEY } from '../../services/labCatalog.js';

export const SCHEMA_VERSION = 1;
export const NOT_IN_CATALOG = 'NOT_IN_CATALOG';
export const CATALOG_KEYS = Object.keys(ANALYTE_BY_KEY).sort();
// Finding ids the rule engine can produce; a reviewer lists which of them the report reasonably supports as a possible finding.
export const CONDITION_VOCABULARY = ['diabetes-range', 'prediabetes-range', 'low-glucose', 'dyslipidemia', 'metabolic-syndrome-pattern', 'bp-crisis', 'bp-low', 'bp-high', 'troponin', 'natriuretic', 'liver-enzymes', 'bilirubin', 'albumin-low', 'hbsag', 'hcv', 'kidney-function', 'urea-high', 'uric-acid', 'proteinuria', 'anemia', 'hb-high', 'iron-low', 'vitamins-low', 'wbc-low', 'wbc-high', 'inflammation', 'eosinophils', 'platelets-high', 'platelets-low', 'clotting', 'tsh-high', 'tsh-low', 't4-only', 't4-no-tsh', 'electrolytes', 'vitals', 'infection-tests', 'uti-pattern', 'hematuria', 'glycosuria', 'tumour-markers', 'bmi'];
export const TAGS = ['pdf-text', 'scanned-pdf', 'scan-image', 'phone-photo', 'rotated', 'low-quality', 'multi-result-per-line', 'multi-column', 'wrapped-names', 'stamps-or-handwriting', 'si-units', 'conventional-units', 'no-printed-range', 'non-english-labels'];
export const STATUSES = ['high', 'low', 'normal', 'not-assessable'];
export const PROVENANCE = { real: 'real-deidentified', selftest: 'synthetic-selftest' };
export const DEV_SHARE = 40; // percent of reports assigned to the development split; the rest are the final test split

/** Fixed, hash-based assignment made when a report is registered: nobody (including the system's author) chooses which reports are "final". */
export function splitFor(reportId) {
  const n = parseInt(crypto.createHash('sha256').update(`hn-real-world:${reportId}`).digest('hex').slice(0, 8), 16) % 100;
  return n < DEV_SHARE ? 'dev' : 'final';
}

export function blankLabel(reportId) {
  return {
    schema: SCHEMA_VERSION, reportId, file: `${reportId}.pdf`, split: splitFor(reportId), provenance: PROVENANCE.real,
    authorization: '', // who authorised using this report for evaluation, and on what basis (reference only; no names)
    deidentification: { method: '', checkedBy: '', date: '' },
    lab: '', // pseudonymous laboratory code, e.g. LAB-A, so layouts can be grouped without naming the lab
    tags: [],
    patient: { age: null, sex: null },
    tests: [{ printedName: '', catalogKey: '', value: null, comparator: null, qualitative: null, unit: '', range: null, printedFlag: null, clinicianStatus: '' }],
    unreadable: [],
    conditions: { reviewed: false, labels: [], notes: '' },
    review: { status: 'draft', reviewer: { id: '', role: '' }, date: '', secondReviewer: null },
  };
}

// Identifier-looking strings must not appear anywhere in a label either (notes are the usual leak).
const IDENTIFIER = /[\w.+-]+@[\w-]+\.[\w.-]+|\b\d{10,}\b|(?<![\d.])\d{1,2}([/.-])\d{1,2}\1\d{2,4}(?!\d|\.\d)|\b\d{4}-\d{2}-\d{2}\b|\b(?:Mr|Mrs|Ms|Miss|Dr|MR|MRS|MS|DR)\.?\s+[A-Z][A-Za-z]+/;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const strings = (value, out = []) => { if (typeof value === 'string') out.push(value); else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out)); return out; };

export function validateLabel(label, { selftest = false } = {}) {
  const errors = [];
  const err = (m) => errors.push(m);
  if (!label || typeof label !== 'object') return ['label is not an object'];
  if (label.schema !== SCHEMA_VERSION) err(`schema must be ${SCHEMA_VERSION}`);
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(label.reportId || '')) err('reportId must be a pseudonymous code (letters, digits, - _), not a name or number from the report');
  const wantProvenance = selftest ? PROVENANCE.selftest : PROVENANCE.real;
  if (label.provenance !== wantProvenance) err(`provenance must be "${wantProvenance}"${selftest ? '' : ' (synthetic or unverified reports are never accepted as real-world data)'}`);
  if (typeof label.authorization !== 'string' || label.authorization.trim().length < 10) err('authorization must state who authorised use of this report (reference only, no names)');
  const d = label.deidentification || {};
  if (!d.method || !d.checkedBy || !/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) err('deidentification needs method, checkedBy and date (YYYY-MM-DD)');
  if (label.split !== splitFor(label.reportId)) err(`split must be "${splitFor(label.reportId)}" (assigned automatically from reportId; do not change it)`);
  if (!label.lab || !/^[A-Za-z0-9_-]{2,20}$/.test(label.lab)) err('lab must be a pseudonymous code such as LAB-A');
  if (!Array.isArray(label.tags) || label.tags.some((t) => !TAGS.includes(t))) err(`tags must come from: ${TAGS.join(', ')}`);
  if (label.patient?.age != null && !(isNum(label.patient.age) && label.patient.age >= 0 && label.patient.age < 120)) err('patient.age must be a number or null');
  if (label.patient?.sex != null && !['male', 'female'].includes(label.patient.sex)) err('patient.sex must be male, female or null');
  if (!Array.isArray(label.tests) || !label.tests.length) err('tests must list every test printed on the report');
  (label.tests || []).forEach((t, i) => {
    const at = `tests[${i}]`;
    if (!t.printedName) err(`${at}.printedName is required`);
    if (t.catalogKey !== NOT_IN_CATALOG && !CATALOG_KEYS.includes(t.catalogKey)) err(`${at}.catalogKey must be ${NOT_IN_CATALOG} or one of: node evaluation/real-world/cli.js keys`);
    if (!isNum(t.value) && !(typeof t.qualitative === 'string' && t.qualitative)) err(`${at} needs a numeric value or a qualitative result`);
    if (t.comparator != null && !['<', '>', '<=', '>='].includes(t.comparator)) err(`${at}.comparator must be <, >, <=, >= or null`);
    if (typeof t.unit !== 'string') err(`${at}.unit must be a string (empty if none printed)`);
    if (t.range != null && !(t.range && (t.range.low == null || isNum(t.range.low)) && (t.range.high == null || isNum(t.range.high)) && (t.range.low != null || t.range.high != null))) err(`${at}.range must be null or {low, high} with at least one number`);
    if (!STATUSES.includes(t.clinicianStatus)) err(`${at}.clinicianStatus must be one of ${STATUSES.join(', ')}`);
  });
  const c = label.conditions || {};
  if (typeof c.reviewed !== 'boolean') err('conditions.reviewed must be true or false');
  if (c.reviewed && (!Array.isArray(c.labels) || c.labels.some((x) => ![...CONDITION_VOCABULARY, 'other'].includes(x)))) err(`conditions.labels must come from the vocabulary (or "other"); empty means the reviewer found no supported condition`);
  const r = label.review || {};
  if (r.status !== 'verified') err('review.status must be "verified" (draft labels are never scored)');
  if (!r.reviewer?.id || !['clinician', 'laboratory-professional'].includes(r.reviewer?.role)) err('review.reviewer needs id (pseudonym) and role clinician|laboratory-professional');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) err('review.date must be YYYY-MM-DD');
  if (strings({ ...label, reportId: undefined, file: undefined, lab: undefined, deidentification: undefined, review: undefined }).some((s) => IDENTIFIER.test(s))) err('a text field contains something that looks like an identifier (email, date, long number, titled name); remove it');
  return errors;
}
