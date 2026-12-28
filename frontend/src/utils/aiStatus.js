// Which explanation the patient is reading, and why, in safe wording.
// Raw provider messages and model names are never shown. Older saved reports only have an `outcome` and a free-text `reason`,
// so the failure kind is inferred from them without ever displaying that text.
export const AI_SUCCESS_NOTE = 'Written by an AI assistant from the values extracted from this report, then checked by a safety filter. AI text can contain mistakes.';
const RULE = 'Rule-based explanation from the reference-range engine.';

const NOTES = {
  disabled: `${RULE} The AI explanation feature is not enabled.`,
  incomplete: `${RULE} An AI explanation was started but was cut off before it was complete, so it was not used.`,
  'invalid-format': `${RULE} The AI response could not be read in the expected format, so it was not used.`,
  'safety-check': `${RULE} An AI explanation was generated but did not pass the safety checks, so it was not used.`,
  blocked: `${RULE} The AI service did not return an explanation for this report.`,
  timeout: `${RULE} The AI service took too long to respond.`,
  network: `${RULE} The AI service could not be reached because of a network problem.`,
  quota: `${RULE} The AI service is temporarily out of capacity.`,
  overloaded: `${RULE} The AI service is busy right now.`,
  unavailable: `${RULE} The AI service could not produce an explanation right now.`,
};

function failureOf(ai) {
  if (ai.failure && NOTES[ai.failure]) return ai.failure;
  const reason = String(ai.reason || '');
  if (ai.outcome === 'disabled') return 'disabled';
  if (ai.outcome === 'rejected') {
    if (/MAX_TOKENS|cut off|incomplete/i.test(reason)) return 'incomplete';
    if (/not valid JSON|missing fields|expected format/i.test(reason)) return 'invalid-format';
    return 'safety-check';
  }
  return 'unavailable';
}

/** @returns {null | {source: 'ai'|'rule', note: string, failure?: string}} */
export function aiStatusView(ai) {
  if (!ai || typeof ai !== 'object') return null;
  if (ai.used === true) return { source: 'ai', note: AI_SUCCESS_NOTE };
  const failure = failureOf(ai);
  return { source: 'rule', failure, note: NOTES[failure] };
}
