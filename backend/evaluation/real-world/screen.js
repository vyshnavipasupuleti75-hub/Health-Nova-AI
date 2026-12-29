// De-identification SCREEN for a report file. It looks for identifier patterns in the text layer / OCR text and in file metadata.
// It reports only the TYPE and COUNT of what it found, never the matched text, and never writes extracted text anywhere.
// A clean screen is necessary but not sufficient: logos, photographs, stamps, signatures and barcodes cannot be checked automatically,
// so a person must also confirm the visual de-identification (recorded as deidentification.checkedBy in the label).
import crypto from 'node:crypto';
import { extractReportText } from '../../services/reportExtraction.js';

const REDACTED = /^\W*(?:\[?(?:redacted|removed|anonymi[sz]ed|deleted|xxx+|n\/a)\]?|\*{3,}|-{3,}|_{3,}|█+)/i;
const FIELD = /\b(patient\s*name|(?<!test\s)name|mr|mrs|ms|miss|dr|referred\s*by|ref\s*by|consultant|doctor|address|dob|date\s*of\s*birth|uhid|mrn|reg(?:istration)?\.?\s*no|lab\s*no|sample\s*(?:id|no)|barcode|accession|aadhaar|passport|ssn|insurance|policy)\b\.?\s*[:#.-]?\s*(\S.*)?$/i;
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
const PATTERNS = [
  ['email', /[\w.+-]+@[\w-]+\.[\w.-]+/g],
  ['url', /\bhttps?:\/\/\S+|\bwww\.\S+/gi],
  ['phone-number', /(?<![\d.])(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-])\d{3,5}[\s-]\d{3,5}(?![\d.])|(?<![\d.])\d{10}(?![\d.])|\+\d[\d\s-]{8,}\d/g],
  // d/m/y with the SAME separator both times, so a printed range such as "12.0-15.5" is not mistaken for a date
  ['date', new RegExp(`(?<![\\d.])\\d{1,2}([/.-])\\d{1,2}\\1\\d{2,4}(?!\\d|\\.\\d)|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}[\\s-]${MONTH}[\\s,-]+\\d{2,4}\\b|\\b${MONTH}\\s+\\d{1,2},?\\s+\\d{4}\\b`, 'gi')],
  ['long-number', /(?<![\d.,])\d{8,}(?![\d.,])/g],
  ['titled-name', /\b(?:Mr|Mrs|Ms|Miss|Dr|MR|MRS|MS|DR)\.?\s+[A-Z][A-Za-z]+/g],
];

export function screenText(text) {
  const counts = {};
  const bump = (type, n = 1) => { counts[type] = (counts[type] || 0) + n; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    for (const [type, re] of PATTERNS) { const m = line.match(re); if (m) bump(type, m.length); }
    const field = line.match(FIELD);
    if (field && field[2] && !REDACTED.test(field[2].trim())) bump('identifier-field');
  }
  return counts;
}

function metadataFindings(buffer, fileType) {
  const counts = {};
  const head = buffer.toString('latin1');
  if (fileType === 'application/pdf') {
    for (const key of ['Author', 'Title', 'Subject', 'Keywords']) { const m = head.match(new RegExp(`/${key}\\s*\\(([^)]{1,200})\\)`)); if (m && m[1].trim() && !REDACTED.test(m[1].trim())) counts[`pdf-metadata-${key.toLowerCase()}`] = 1; }
    if (/<x:xmpmeta/i.test(head) && /<dc:creator|<dc:title|<pdf:Author/i.test(head)) counts['pdf-xmp-metadata'] = 1;
  } else if (/Exif\0\0|GPS/.test(head.slice(0, 65536)) && /Exif\0\0/.test(head.slice(0, 65536))) counts['image-exif-metadata'] = 1; // device, time and sometimes location
  return counts;
}

export async function screenReport(buffer) {
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  let extraction;
  try { extraction = await extractReportText(buffer); } catch (error) { return { sha256, passed: false, findings: { 'unreadable-file': 1 }, method: null, manualVisualCheckRequired: true, error: error.message }; }
  const findings = { ...screenText(extraction.text), ...metadataFindings(buffer, extraction.fileType) };
  return { sha256, passed: Object.keys(findings).length === 0, findings, method: extraction.method, manualVisualCheckRequired: true };
}
