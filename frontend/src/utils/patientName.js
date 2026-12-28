// The patient's name as shown on the report page. It comes ONLY from the name extracted from the uploaded report
// (analysis.patient.name). It is never the file name, never the signed-in user's profile name, and never invented.
// Anything missing, empty, whitespace-only or placeholder-like is shown as exactly "None".
export const NO_NAME = 'None';
const PLACEHOLDER = /^(?:none|null|undefined|unknown|n\/?a|na|nil|patient|name|\[?redacted\]?|-+|_+|\.+)$/i;
const FILE_LIKE = /\.(?:pdf|png|jpe?g|tiff?|heic|txt)$/i;

export function displayPatientName(value, fileName) {
  if (typeof value !== 'string') return NO_NAME;
  const name = value.trim();
  if (!name || PLACEHOLDER.test(name) || FILE_LIKE.test(name)) return NO_NAME;
  const file = typeof fileName === 'string' ? fileName.trim().toLowerCase() : '';
  if (file && (name.toLowerCase() === file || name.toLowerCase() === file.replace(/\.[^.]+$/, ''))) return NO_NAME;
  return name;
}
