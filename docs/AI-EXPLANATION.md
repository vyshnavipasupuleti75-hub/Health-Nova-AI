

# AI explanation: how it works and how it fails safely

The report's plain-language explanation comes from Gemini (REST `generateContent`, no SDK) and is **always** checked before it is shown.
The rule-based text from the reference-range engine is the fallback, and the page says which one the patient is reading.

## Why the explanation used to be rejected
Symptom on the report page: "AI output rejected by safety check: response was not valid JSON (finishReason=MAX_TOKENS, 1319 characters)".
Cause, reproduced against the live provider with a synthetic report: the request allowed 1,500 output tokens, but Gemini "flash" models think before answering and the hidden thinking tokens
count against that limit (1,036 thinking + 460 visible tokens). The visible JSON was cut off, which is correctly rejected as invalid. The safety validator was not at fault.

## What the request does now (`backend/services/reportAI.js`)
- `maxOutputTokens` 4096 (a one-time compact retry uses 6144; the model allows far more), `thinkingConfig.thinkingBudget = 0`, JSON mime type and a `responseSchema`.
  Measured on the synthetic report: about 300-500 output tokens, 0 thinking tokens, 7-17 s instead of up to 40 s.
- The system instruction asks for a compact answer (2-4 sentences summary, 3-6 sentences explanation, at most 4 key points and 3 questions, each finding mentioned once).
- If the model rejects the thinking switch or the schema (HTTP 400 naming them), one plain retry is made without them. Temporary overload (HTTP 500/503) is retried at most twice with 2 s and 6 s waits.
- The finish reason is read first. `MAX_TOKENS` is never parsed as an answer: one bounded recovery call with a shorter prompt (only out-of-range values) is made; if that is also cut off the rule-based text is used.
  Any other non-`STOP` reason (SAFETY, RECITATION, ...) is a refusal and is not retried.
- Parsing is strict (`parseExplanation`): the whole answer must be a JSON object (one surrounding code fence is allowed); required fields and types are checked; nothing is extracted from the middle of other text.
- The safety validator (`validateAIExplanation`) is unchanged except for one added pattern against false reassurance ("routine", "nothing to worry about", "harmless" about findings).

## Status stored with each report (`analysis.aiExplanation`)
`used`, `outcome` (`generated` | `rejected` | `unavailable` | `disabled`), `failure` (`incomplete`, `invalid-format`, `safety-check`, `blocked`, `timeout`, `network`, `quota`, `overloaded`, `auth`, `empty`, `provider-error`, `disabled`),
`finishReason`, `attempts`, `recovered`. `reason` is a fixed, safe sentence; raw provider messages are never stored or shown.

## Logs
One content-free line per step, e.g. `[report:ID] ai provider=gemini model=... mode=full finish=STOP chars=1362 promptTokens=681 outputTokens=272 thoughtTokens=0 ms=10870`, then `parsed`, `safety` and the final `outcome` or `fallback`
(with `http=<status>` or `errorKind=<error class>` on failure). Never logged: keys, prompts, report values, answer text, raw provider messages.

## Reading the logs
- `fallback=incomplete` - the model was cut off twice (unusual now). `fallback=safety-check` - an answer was complete but unsafe. `fallback=network errorKind=UND_ERR_CONNECT_TIMEOUT` - this computer could not reach Google (internet/firewall/DNS).
- `fallback=quota` / `http=429` - the API quota is used up. `fallback=auth` - the key is missing, invalid or restricted.

## Tests
`backend/tests/aiExplanationRobustness.test.js` (mocked provider) and `backend/tests/geminiExplanation.test.js`; the optional live test is `GEMINI_LIVE_TEST=1 node --test tests/geminiExplanation.test.js` from `backend`.
`frontend/tests/aiStatus.test.js` covers the wording shown to patients.
