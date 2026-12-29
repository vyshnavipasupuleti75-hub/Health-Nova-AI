// The analysis stores a printed range as text ("12.0 - 15.5", "< 200"); this turns it back into numbers for scoring.
import { parseReferenceRange } from '../../services/labParser.js';

export function parseReportRangeText(text) {
  if (!text) return null;
  const r = parseReferenceRange(String(text));
  return r ? { low: r.low, high: r.high } : null;
}
