// Reads the PATIENT's name from the report text, exactly as printed. Rule-based only: nothing is guessed, generated or taken from
// the account profile or the file name. Returns null when the report has no clearly labelled patient name.
//
// A name is accepted only from a patient label ("Patient Name", "Name of Patient", "Pt. Name", "Patient's Name", "Client Name",
// or a plain "Name:" / "Patient:" at the start of a line near the top). Labels such as Doctor Name, Referred By, Test Name,
// Lab/Hospital Name, Collected By are never read, and values that look like a doctor, a laboratory, a placeholder or a number are rejected.

const SPECIFIC = /\b(?:patient['’]?s?\s*name|name\s+of\s+(?:the\s+)?patient|pt\.?\s*name|client\s*name)\b\s*(?:[:=\-–—]|\.(?=\s))?\s*/i;
const GENERIC = /^\s*[•●▪*\-]?\s*(?:name|patient)\s*[:=\-–—]\s*/i;
const LABEL_ONLY = /^\s*(?:patient['’]?s?\s*name|name\s+of\s+(?:the\s+)?patient|pt\.?\s*name)\s*[:=\-–—]?\s*$/i;
// Where the name ends: two or more spaces, a tab, the next field label, a bracket, or the first token containing a digit.
const STOP = /\s{2,}|\t|\s*[|(\[]|\s+(?:patient\s+id|age|sex|gender|dob|d\.o\.b\.?|date|uhid|mrn|reg(?:istration)?|lab|ref(?:erred)?|collected|phone|mobile|contact|visit|bill|report(?:ed)?|barcode|specimen|order|id|years?|yrs?)\b|\s+\S*\d/i;
const PLACEHOLDER = /^(?:n\/?a|na|nil|none|null|undefined|unknown|patient|name|test|sample|redacted|anonymi[sz]ed|not\s+(?:available|provided|stated|mentioned)|x{2,}|\*+|-+|_+|\.+)$/i;
const NOT_A_PERSON = /\b(?:lab|laboratory|laboratories|diagnostics?|hospital|clinic|centre|center|pathology|healthcare|pvt|ltd|limited|institute|medical|report)\b/i;
const DOCTOR = /^\s*(?:dr|doctor|prof|consultant)\b\.?/i;

function clean(raw) {
  if (!raw) return null;
  let value = ` ${raw}`.split(/\s+patient\s+id\b/i)[0].split(STOP)[0].replace(/^[\s:=\-–—]+/, '').replace(/[\s,;:|\-–—]+$/, '');
  if (value.length < 2 || value.length > 60) return null;
  if (/\d/.test(value) || /redacted|\[.*\]|^\W+$/i.test(value) || PLACEHOLDER.test(value)) return null;
  if (DOCTOR.test(value) || NOT_A_PERSON.test(value)) return null;
  if (/\.(?:pdf|png|jpe?g|tiff?|heic|txt|docx?)$/i.test(value) || /[_\\/@]/.test(value)) return null; // a file name or path is never a person
  const letters = (value.match(/\p{L}/gu) || []).length;
  if (letters < 2 || letters / value.replace(/\s/g, '').length < 0.8) return null;
  if (value.includes(':')) return null; // swallowed another field label
  return value;
}

export function extractPatientName(text) {
  const lines = String(text ?? '').split(/\r?\n/).slice(0, 80);
  // 1. Explicit patient labels win, anywhere in the first lines.
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (LABEL_ONLY.test(line)) { // label on its own line, value on the next
      const next = (lines.slice(i + 1).find((l) => l.trim()) || '');
      if (!/[:=]/.test(next)) { const name = clean(next.trim()); if (name) return name; }
      continue;
    }
    const m = line.match(SPECIFIC);
    if (m) { const name = clean(line.slice(m.index + m[0].length)); if (name) return name; }
  }
  // 2. A plain "Name:" or "Patient:" at the start of a line near the top of the report.
  for (const line of lines.slice(0, 30)) {
    const m = line.match(GENERIC);
    if (m) { const name = clean(line.slice(m[0].length)); if (name) return name; }
  }
  return null;
}

/** For reports saved before names were extracted: derive it from the stored text for the response only. Never writes to the database. */
export function withPatientName(analysis, extractedText) {
  if (!analysis || typeof analysis !== 'object' || !analysis.engineVersion) return analysis;
  if (analysis.patient && analysis.patient.name !== undefined) return analysis;
  return { ...analysis, patient: { ...(analysis.patient || {}), name: extractedText ? extractPatientName(extractedText) : null } };
}
