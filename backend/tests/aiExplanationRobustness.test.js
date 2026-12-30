// Robustness of the AI explanation path: truncation (MAX_TOKENS), malformed / empty / mistyped output, provider failures,
// request configuration, safe logging, and preservation of the extracted lab values. All provider answers are MOCKED:
// no network, no real key, no API credits. Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from './helpers/makePdf.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeReport } from '../services/reportAnalysis.js';
import {
  generateReportExplanation, parseExplanation, validateAIExplanation, buildReportPrompt, systemInstruction, transcribeReportWithGemini,
  EXPLANATION_MAX_OUTPUT_TOKENS, RECOVERY_MAX_OUTPUT_TOKENS, FAILURE_TEXT, RESPONSE_SCHEMA,
} from '../services/reportAI.js';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';

const KEY = 'test-not-a-real-key-123';
process.env.GEMINI_API_KEY = KEY;
process.env.AI_PROVIDER = 'gemini';
delete process.env.GEMINI_MODEL;

// The synthetic report from the task description (supplied reference ranges are printed on it).
const REPORT = ['Patient Name: [REDACTED]   Age/Sex: 45 Y / Male', 'Hemoglobin 11.2 L g/dL 13.0 - 17.0', 'Total WBC Count 7.4 x10^3/uL 4.0 - 11.0', 'Platelet Count 250 x10^3/uL 150 - 410', 'Fasting Blood Sugar 108 H mg/dL 70 - 100', 'Total Bilirubin 0.8 mg/dL 0.3 - 1.2', 'SGPT (ALT) 48 H U/L < 41', 'SGOT (AST) 32 U/L < 40', 'Creatinine 0.9 mg/dL 0.7 - 1.3'];
const parsed = parseReportText(REPORT.join('\n'));
const evaluated = parsed.measurements.map((m) => evaluateMeasurement(m, parsed.patient));
const findings = deriveFindings(evaluated, parsed.patient);
const input = { patient: parsed.patient, evaluated, findings, reportType: 'Multi-panel report', mlPrediction: null };

const GOOD = { summary: 'Your haemoglobin of 11.2 g/dL is below the reference range, and your fasting glucose of 108 mg/dL and ALT of 48 U/L are above theirs. The other values are within range.', doctorExplanation: 'A low haemoglobin may indicate anaemia, but this needs more tests. A glucose slightly above range and a mildly raised ALT can be seen with many causes. None of this is a diagnosis. Please discuss these results with a doctor.', keyPoints: ['Haemoglobin is below range.', 'Fasting glucose is above range.', 'ALT is above range.'], questionsForDoctor: ['Which tests should be repeated?'] };
const reply = (body, finishReason = 'STOP', extra = {}) => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason, content: { parts: [{ text: typeof body === 'string' ? body : JSON.stringify(body) }] } }], usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 300, thoughtsTokenCount: 0 }, ...extra }) });
const http = (status, message = 'x') => async () => ({ ok: false, status, json: async () => ({ error: { message } }) });
const recorder = (impl) => { const calls = []; const sleeps = []; return { calls, sleeps, body: (i) => JSON.parse(calls[i][1].body), deps: { enabled: true, externalDataConsent: true, fetchImpl: async (...a) => { calls.push(a); return impl(calls.length)(...a); }, sleep: async (ms) => { sleeps.push(ms); } } }; };
const run = (impl, inp = input) => { const r = recorder(impl); return generateReportExplanation(inp, 'rid', r.deps).then((out) => ({ out, r })); };
const quiet = async (fn) => { const logs = []; const orig = ['log', 'info', 'warn', 'error'].map((k) => [k, console[k]]); for (const [k] of orig) console[k] = (...a) => logs.push(a.join(' ')); try { return { value: await fn(), logs }; } finally { for (const [k, f] of orig) console[k] = f; } };

// ---------------- request configuration ----------------
test('the request uses a generous output budget, switches thinking off, constrains the answer with a schema and asks for compact output', async () => {
  const { r } = await run(() => reply(GOOD));
  const cfg = r.body(0).generationConfig;
  assert.equal(cfg.maxOutputTokens, EXPLANATION_MAX_OUTPUT_TOKENS); assert.ok(cfg.maxOutputTokens >= 4096 && cfg.maxOutputTokens <= 65536, 'above the old 1,500 and within the model limit');
  assert.deepEqual(cfg.thinkingConfig, { thinkingBudget: 0 }, 'hidden thinking tokens must not consume the output budget');
  assert.equal(cfg.responseMimeType, 'application/json'); assert.deepEqual(cfg.responseSchema, RESPONSE_SCHEMA);
  assert.deepEqual(RESPONSE_SCHEMA.required, ['summary', 'doctorExplanation', 'keyPoints', 'questionsForDoctor']);
  const system = r.body(0).systemInstruction.parts[0].text;
  assert.match(system, /2-4 sentences/); assert.match(system, /max 4/); assert.match(system, /do not repeat the same point/i);
  assert.match(system, /not automatically a disease/); assert.match(system, /requires clinical correlation/); assert.match(system, /Never reassure/);
  assert.match(system, /Do not recommend, name, start, stop, or dose any medication/); assert.match(system, /Never invent/);
});
test('the request never contains the API key and the model is the configured one', async () => {
  const { r } = await run(() => reply(GOOD));
  const [url, init] = r.calls[0];
  assert.ok(!url.includes(KEY) && !init.body.includes(KEY)); assert.equal(init.headers['x-goog-api-key'], KEY);
  assert.match(url, /models\/gemini-flash-latest:generateContent$/);
});

// ---------------- truncation ----------------
test('MAX_TOKENS then a compact retry that completes: GENERATED, recovered, exactly two calls, the retry is shorter and focused', async () => {
  const partial = '{"summary": "Your haemoglobin of 11.2 g/dL is below the reference range and';
  const { out, r } = await run((n) => (n === 1 ? reply(partial, 'MAX_TOKENS') : reply(GOOD)));
  assert.equal(out.outcome, 'generated'); assert.equal(out.recovered, true); assert.equal(out.attempts, 2); assert.equal(r.calls.length, 2);
  const [first, second] = [r.body(0), r.body(1)];
  assert.equal(second.generationConfig.maxOutputTokens, RECOVERY_MAX_OUTPUT_TOKENS);
  assert.ok(second.contents[0].parts[0].text.length < first.contents[0].parts[0].text.length, 'the retry prompt is shorter');
  assert.match(second.contents[0].parts[0].text, /Values outside the reference range \(5 other values were within range\)/);
  assert.match(second.systemInstruction.parts[0].text, /2 sentences/);
  assert.deepEqual(r.sleeps, [], 'no waiting between the two');
});
test('a MAX_TOKENS answer is never accepted, even when its text happens to be valid JSON', async () => {
  const { out, r } = await run((n) => (n === 1 ? reply(GOOD, 'MAX_TOKENS') : reply('{"summary":"x"', 'MAX_TOKENS')));
  assert.equal(out.outcome, 'rejected'); assert.equal(out.failure, 'incomplete'); assert.equal(out.used, false); assert.equal(r.calls.length, 2);
});
test('MAX_TOKENS with no visible text at all is handled the same way (thinking used the whole budget)', async () => {
  const { out, r } = await run((n) => (n === 1 ? reply('', 'MAX_TOKENS') : reply(GOOD)));
  assert.equal(out.outcome, 'generated'); assert.equal(r.calls.length, 2);
});
test('truncation is bounded: two MAX_TOKENS answers give the fallback after exactly two calls, never a loop', async () => {
  const { out, r } = await run(() => reply('{"summary": "cut', 'MAX_TOKENS'));
  assert.equal(out.outcome, 'rejected'); assert.equal(out.failure, 'incomplete'); assert.equal(out.reason, FAILURE_TEXT.incomplete); assert.equal(r.calls.length, 2); assert.equal(out.finishReason, 'MAX_TOKENS');
});
test('truncated or malformed JSON that the provider reports as finished (STOP) is rejected without a retry', async () => {
  for (const text of ['{"summary": "Your haemoglobin', '{"summary": "a", "doctorExplanation": }', 'Here is the explanation: {"summary":"a"}', '{"summary":"a","doctorExplanation":"b"} trailing words']) {
    const { out, r } = await run(() => reply(text));
    assert.equal(out.outcome, 'rejected', text); assert.equal(out.failure, 'invalid-format', text); assert.equal(r.calls.length, 1, text);
  }
});

// ---------------- strict parsing ----------------
test('parseExplanation: exact JSON, or one code fence around exactly the JSON, is accepted; nothing is "found" inside other text', () => {
  assert.equal(parseExplanation(JSON.stringify(GOOD)).ok, true);
  assert.equal(parseExplanation('```json\n' + JSON.stringify(GOOD) + '\n```').ok, true);
  assert.equal(parseExplanation('text before ' + JSON.stringify(GOOD)).ok, false);
  assert.equal(parseExplanation(JSON.stringify(GOOD) + ' and {"another": 1}').ok, false);
});
test('parseExplanation: required fields, types and shapes', () => {
  const bad = ['', '   ', '[]', '"just a string"', '42', 'null', JSON.stringify({ summary: 'a' }), JSON.stringify({ ...GOOD, summary: '' }), JSON.stringify({ ...GOOD, summary: 7 }), JSON.stringify({ ...GOOD, doctorExplanation: ['a'] }),
    JSON.stringify({ ...GOOD, keyPoints: 'one string' }), JSON.stringify({ ...GOOD, keyPoints: ['ok', 5] }), JSON.stringify({ ...GOOD, questionsForDoctor: { a: 1 } }), JSON.stringify({ ...GOOD, summary: 'x'.repeat(1501) })];
  for (const text of bad) assert.equal(parseExplanation(text).ok, false, text.slice(0, 40));
  const optional = parseExplanation(JSON.stringify({ summary: 'a b.', doctorExplanation: 'c d.' }));
  assert.equal(optional.ok, true); assert.deepEqual(optional.value.keyPoints, []);
  const extra = parseExplanation(JSON.stringify({ ...GOOD, unexpected: 'ignored', keyPoints: Array(9).fill('p') }));
  assert.equal(extra.value.keyPoints.length, 6); assert.equal('unexpected' in extra.value, false);
});
test('empty, wrongly shaped and blocked provider answers fall back safely', async () => {
  const shapes = { 'no candidates': async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) }), 'null body': async () => ({ ok: true, status: 200, json: async () => null }),
    'candidate without content': async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP' }] }) }), 'empty text': reply('') };
  for (const [name, impl] of Object.entries(shapes)) { const { out } = await run(() => impl); assert.equal(out.used, false, name); assert.ok(['unavailable', 'rejected'].includes(out.outcome), name); assert.ok(FAILURE_TEXT[out.failure], name); }
  const blocked = await run(() => async () => ({ ok: true, status: 200, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) }));
  assert.equal(blocked.out.outcome, 'rejected'); assert.equal(blocked.out.failure, 'blocked'); assert.equal(blocked.r.calls.length, 1);
  for (const reason of ['SAFETY', 'RECITATION', 'OTHER', 'BLOCKLIST']) { const x = await run(() => reply(GOOD, reason)); assert.equal(x.out.failure, 'blocked', reason); assert.equal(x.out.used, false); assert.equal(x.r.calls.length, 1); }
});

// ---------------- safety validation is still in force ----------------
test('a complete, well-formed answer still has to pass the medical safety validator', async () => {
  const unsafe = [
    { ...GOOD, summary: 'You have diabetes and your haemoglobin is 11.2 g/dL.' },
    { ...GOOD, doctorExplanation: 'Take 500 mg daily to fix this.' },
    { ...GOOD, summary: 'Your ferritin was 412.5 ng/mL and haemoglobin 11.2 g/dL.' },
    { ...GOOD, doctorExplanation: 'These findings are routine and nothing to worry about.' },
  ];
  for (const body of unsafe) { const { out } = await run(() => reply(body)); assert.equal(out.outcome, 'rejected'); assert.equal(out.failure, 'safety-check'); assert.equal(out.used, false); }
  assert.equal(validateAIExplanation(GOOD, evaluated).ok, true, 'a valid educational explanation of the synthetic report is accepted');
  assert.equal(validateAIExplanation({ ...GOOD, summary: 'No major abnormality was identified in the available values.' }, evaluated).ok, true);
});

// ---------------- provider failures and timeouts ----------------
test('provider failures map to safe codes and safe sentences; raw provider messages are never exposed', async () => {
  const cases = [[429, 'RESOURCE_EXHAUSTED: quota for project 12345', 'quota'], [403, 'API key not valid. key=ABCDEF', 'auth'], [404, 'models/x is not found', 'provider-error'], [400, 'Request contains an invalid argument', 'provider-error']];
  for (const [status, message, failure] of cases) {
    const { out, r } = await run(() => http(status, message));
    assert.equal(out.outcome, 'unavailable'); assert.equal(out.failure, failure); assert.equal(out.reason, FAILURE_TEXT[failure]); assert.equal(r.calls.length, 1);
    assert.doesNotMatch(JSON.stringify(out), /12345|ABCDEF|invalid argument|not found|RESOURCE_EXHAUSTED/);
  }
  const t = await run(() => async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); });
  assert.equal(t.out.failure, 'timeout'); assert.equal(t.r.calls.length, 1); assert.doesNotMatch(JSON.stringify(t.out), /aborted/);
  const n = await run(() => async () => { throw new Error('getaddrinfo ENOTFOUND generativelanguage.googleapis.com'); });
  assert.equal(n.out.outcome, 'unavailable'); assert.doesNotMatch(JSON.stringify(n.out), /ENOTFOUND|googleapis/);
});
test('a model that rejects the thinking switch or schema gets exactly one plain retry, with no waiting', async () => {
  const { out, r } = await run((n) => (n === 1 ? http(400, 'Thinking budget is not supported for this model') : reply(GOOD)));
  assert.equal(out.outcome, 'generated'); assert.equal(r.calls.length, 2); assert.deepEqual(r.sleeps, []);
  const retry = r.body(1).generationConfig;
  assert.equal(retry.thinkingConfig, undefined); assert.equal(retry.responseSchema, undefined); assert.ok(retry.maxOutputTokens >= EXPLANATION_MAX_OUTPUT_TOKENS, 'without thinking control the budget is not reduced');
  const again = await run(() => http(400, 'Thinking budget is not supported for this model'));
  assert.equal(again.r.calls.length, 2, 'the plain retry is attempted once, never repeated'); assert.equal(again.out.outcome, 'unavailable');
});

// ---------------- logging ----------------
test('diagnostic logs contain ids, status words and counts only: no key, prompt, values, answer text or raw provider message', async () => {
  const { logs } = await quiet(async () => { await run(() => reply(GOOD)); await run((n) => (n === 1 ? reply('{"summary": "Your haemoglobin 11.2', 'MAX_TOKENS') : reply({ ...GOOD, summary: 'You have diabetes.' }))); await run(() => http(503, 'SECRET-PROVIDER-DETAIL hemoglobin 11.2')); });
  const text = logs.join('\n');
  assert.match(text, /\[report:rid\] ai provider=gemini model=gemini-flash-latest mode=full finish=STOP/);
  assert.match(text, /finish=MAX_TOKENS/); assert.match(text, /mode=compact/); assert.match(text, /safety=passed/); assert.match(text, /safety=rejected:unsafe-wording/); assert.match(text, /outcome=generated/); assert.match(text, /fallback=(safety-check|overloaded)/);
  assert.match(text, /promptTokens=400 outputTokens=300 thoughtTokens=0/);
  for (const forbidden of [KEY, 'SECRET-PROVIDER-DETAIL', 'haemoglobin', 'hemoglobin', 'Hemoglobin', 'bilirubin', '11.2', 'Patient', 'REDACTED', 'Values extracted', 'x-goog-api-key']) assert.ok(!text.includes(forbidden), `log leaks "${forbidden}"`);
});

// ---------------- extracted values, saving and history ----------------
const analyze = (aiImpl) => analyzeReport({ buffer: makePdf(REPORT), mimeType: 'application/pdf', mlOptions: { env: {} }, externalDataConsent: Boolean(aiImpl), aiDeps: aiImpl ? recorder(aiImpl).deps : { enabled: false } });
test('synthetic report: values, units, ranges and statuses are extracted correctly and do not depend on the AI', async () => {
  const { analysis } = await analyze(null);
  const row = Object.fromEntries(analysis.measurements.map((m) => [m.key, [m.value, m.unit, m.status, m.referenceRange]]));
  assert.deepEqual(row.hemoglobin, [11.2, 'g/dL', 'low', '13.0 - 17.0']);
  assert.deepEqual(row.glucose_fasting, [108, 'mg/dL', 'high', '70 - 100']);
  assert.deepEqual(row.alt, [48, 'U/L', 'high', '< 41']);
  assert.deepEqual([row.ast[0], row.ast[2]], [32, 'normal']); assert.deepEqual([row.bilirubin_total[0], row.bilirubin_total[2]], [0.8, 'normal']);
  assert.deepEqual([row.creatinine[0], row.creatinine[2]], [0.9, 'normal']); assert.equal(row.wbc[2], 'normal'); assert.equal(row.platelets[2], 'normal');
  assert.equal(analysis.measurements.length, 8);
});
test('synthetic CBC PDF: all 13 printed values, units and ranges are extracted exactly', async () => {
  const pdfPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads/4fd85ff2-1796-4118-b47f-237760822f9e.upload');
  const buffer = await fs.readFile(pdfPath);
  const { analysis } = await analyzeReport({ buffer, mimeType: 'application/pdf', originalName: 'synthetic-cbc.pdf', mlOptions: { env: {} } });
  const got = Object.fromEntries(analysis.measurements.map((m) => [m.key, [m.valueText, m.unit, m.referenceRange]]));
  assert.equal(analysis.measurements.length, 13);
  assert.deepEqual(got, {
    hemoglobin: ['14.2', 'g/dL', '13.0-17.0'], rbc: ['4.8', '×10n/μL', '4.5-5.9'], hematocrit: ['43', '%', '40-50'],
    mcv: ['89', 'fL', '80-100'], mch: ['29.6', 'pg', '27-33'], mchc: ['33.2', 'g/dL', '32-36'],
    wbc: ['7.4', '×103/μL', '4.0-11.0'], platelets: ['250', '×103/μL', '150-450'], neutrophils: ['60', '%', '40-75'],
    lymphocytes: ['30', '%', '20-40'], monocytes: ['6', '%', '2-10'], eosinophils: ['3', '%', '1-6'], basophils: ['1', '%', '0-2'],
  });
  assert.ok(analysis.limitations.some((line) => /not clinically validated.*do not rule out disease/i.test(line)));
});
test('every AI outcome leaves the extracted values, findings, rule-based text and primary condition identical', async () => {
  const baseline = (await analyze(null)).analysis;
  const variants = { generated: () => reply(GOOD), truncated: () => reply('{"summary": "cut', 'MAX_TOKENS'), malformed: () => reply('nope'), unsafe: () => reply({ ...GOOD, summary: 'You have anaemia.' }), down: () => http(503) };
  for (const [name, impl] of Object.entries(variants)) {
    const { analysis } = await analyze(impl);
    assert.deepEqual(analysis.measurements, baseline.measurements, name);
    assert.deepEqual(analysis.possibleConditions, baseline.possibleConditions, name); assert.deepEqual(analysis.primaryCondition, baseline.primaryCondition, name);
    assert.equal(analysis.ruleBasedSummary, baseline.ruleBasedSummary, name);
    if (name === 'generated') { assert.equal(analysis.aiExplanation.used, true); assert.equal(analysis.summary, GOOD.summary); }
    else { assert.equal(analysis.aiExplanation.used, false, name); assert.equal(analysis.summary, baseline.ruleBasedSummary, `${name}: rule-based text shown, not labelled as AI`); }
  }
});
test('the stored analysis is saveable and small: failure codes and counts are kept, but no prompt, answer text, key or raw provider message', async () => {
  for (const impl of [() => reply(GOOD), () => reply('{"summary": "cut', 'MAX_TOKENS'), () => http(429, 'RAW-QUOTA-MESSAGE')]) {
    const { analysis } = await analyze(impl);
    const stored = JSON.parse(JSON.stringify(analysis));
    assert.deepEqual(stored.aiExplanation, JSON.parse(JSON.stringify(analysis.aiExplanation)));
    const text = JSON.stringify(stored.aiExplanation);
    assert.ok(!/Values extracted from the uploaded report|RAW-QUOTA-MESSAGE|x-goog|test-not-a-real-key/.test(text), text);
    assert.ok(typeof stored.aiExplanation.outcome === 'string' && typeof stored.aiExplanation.used === 'boolean');
    assert.ok(stored.aiExplanation.used || FAILURE_TEXT[stored.aiExplanation.failure]);
  }
  const { analysis } = await analyze(() => reply('{"summary": "cut', 'MAX_TOKENS'));
  assert.deepEqual([analysis.aiExplanation.outcome, analysis.aiExplanation.failure, analysis.aiExplanation.finishReason, analysis.aiExplanation.attempts], ['rejected', 'incomplete', 'MAX_TOKENS', 2]);
});
test('the compact prompt keeps every out-of-range value and drops only the normal ones', () => {
  const full = buildReportPrompt(input); const compact = buildReportPrompt(input, { compact: true });
  for (const needle of ['11.2', '108', '48']) { assert.ok(full.includes(needle) && compact.includes(needle), needle); }
  assert.ok(full.includes('0.9') && !compact.includes('Creatinine'), 'normal values are only in the full prompt');
  assert.match(systemInstruction({ compact: true }), /max 3, one short sentence each/);
});
test('transcription also turns thinking off and has a larger output budget, so a long report is not cut short', async () => {
  const r = recorder(() => reply('Hemoglobin 11.2 g/dL 13.0 - 17.0'));
  const text = await transcribeReportWithGemini(Buffer.from('x'), 'image/png', 'rid', r.deps);
  assert.equal(text, 'Hemoglobin 11.2 g/dL 13.0 - 17.0');
  const cfg = r.body(0).generationConfig; assert.deepEqual(cfg.thinkingConfig, { thinkingBudget: 0 }); assert.ok(cfg.maxOutputTokens >= 8192);
});

test('a network failure (e.g. connect timeout) is its own safe status; only the error class is logged, never the message', async () => {
  const boom = () => async () => { throw Object.assign(new TypeError('fetch failed: connect to 142.250.1.1 timed out'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT', message: 'Connect Timeout Error (attempted address: 142.250.1.1:443)' } }); };
  const { value, logs } = await quiet(() => run(boom));
  assert.equal(value.out.outcome, 'unavailable'); assert.equal(value.out.failure, 'network'); assert.equal(value.out.reason, FAILURE_TEXT.network); assert.equal(value.r.calls.length, 1, 'no automatic retry for a network failure');
  assert.doesNotMatch(JSON.stringify(value.out), /142\.250|Connect Timeout|fetch failed/);
  const text = logs.join('\n'); assert.match(text, /fallback=network errorKind=UND_ERR_CONNECT_TIMEOUT/); assert.doesNotMatch(text, /142\.250|attempted address/);
});
test('HTTP failures log only the status code', async () => {
  const { logs } = await quiet(() => run(() => http(404, 'models/secret-name is not found')));
  assert.match(logs.join('\n'), /fallback=provider-error http=404/); assert.doesNotMatch(logs.join('\n'), /secret-name/);
});

test('a successful explanation stores how it finished (finishReason STOP, number of provider calls) but not the prompt or the key', async () => {
  const { analysis } = await analyze(() => reply(GOOD));
  assert.deepEqual([analysis.aiExplanation.used, analysis.aiExplanation.finishReason, analysis.aiExplanation.attempts, analysis.aiExplanation.recovered], [true, 'STOP', 1, false]);
  assert.doesNotMatch(JSON.stringify(analysis.aiExplanation), /Values extracted|test-not-a-real-key/);
});
