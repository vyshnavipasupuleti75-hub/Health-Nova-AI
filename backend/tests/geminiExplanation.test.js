// Deterministic tests of the Gemini explanation path with MOCKED responses (no network, no real key).
// They prove the four outcomes are told apart: generated / rejected / unavailable / disabled, and that only
// 'generated' counts as a Gemini success. The optional LIVE test at the bottom only runs with GEMINI_LIVE_TEST=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { generateReportExplanation, transcribeReportWithGemini, validateAIExplanation, buildReportPrompt, GEMINI_MAX_ATTEMPTS, GEMINI_BACKOFF_MS } from '../services/reportAI.js';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';


const live = false; // External provider calls are intentionally disabled in automated tests.
process.env.GEMINI_API_KEY = 'test-not-a-real-key';
process.env.AI_PROVIDER = 'gemini';

const LIVER = ['CITY DIAGNOSTIC LAB', 'Patient Name: Test Patient   Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE', 'LIVER FUNCTION TEST', 'Total Bilirubin 2.4 H mg/dL 0.3 - 1.2', 'Direct Bilirubin 1.1 H mg/dL 0 - 0.3', 'SGOT (AST) 140 H U/L < 40', 'SGPT (ALT) 180 H U/L < 41', 'Alkaline Phosphatase 160 H U/L 44 - 147', 'Total Protein 6.8 g/dL 6.0 - 8.3', 'Albumin 3.4 g/dL 3.5 - 5.2'];
const parsed = parseReportText(LIVER.join('\n'));
const evaluated = parsed.measurements.map((m) => evaluateMeasurement(m, parsed.patient));
const findings = deriveFindings(evaluated, parsed.patient);
const ML_OK = { status: 'ok', score: 0.81, pattern: 'resembles-ilpd-liver-patient-group' };
const input = { patient: parsed.patient, evaluated, findings, reportType: 'Liver', mlPrediction: ML_OK };

const GOOD = { summary: 'Your total bilirubin was 2.4 mg/dL, which is above the reference range. Several liver-related values are also raised. This can be seen with many conditions and is not a diagnosis.', doctorExplanation: 'The ALT of 180 U/L and AST of 140 U/L are above their ranges. An experimental research-dataset pattern match is also shown separately. Please discuss these results with a doctor who knows your history.', keyPoints: ['Bilirubin is above range'], questionsForDoctor: ['What could explain these liver values?'] };
const ok = (body) => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof body === 'string' ? body : JSON.stringify(body) }] } }] }) });
const http = (status, message = 'x') => async () => ({ ok: false, status, json: async () => ({ error: { message } }) });
const recorder = (impl) => { const calls = []; const sleeps = []; return { calls, sleeps, deps: { enabled: true, externalDataConsent: true, fetchImpl: async (...a) => { calls.push(a); return impl(calls.length)(...a); }, sleep: async (ms) => { sleeps.push(ms); } } }; };

test('GENERATED: a safe Gemini answer is accepted', async () => {
  const r = recorder(() => ok(GOOD));
  const out = await generateReportExplanation(input, 't', r.deps);
  assert.equal(out.outcome, 'generated');
  assert.equal(out.used, true);
  assert.equal(r.calls.length, 1);
  assert.match(out.summary, /2\.4 mg\/dL/);
});

test('request carries the API key in a header, not in the URL or prompt', async () => {
  const r = recorder(() => ok(GOOD));
  await generateReportExplanation(input, 't', r.deps);
  const [url, init] = r.calls[0];
  assert.ok(!url.includes(process.env.GEMINI_API_KEY));
  assert.equal(init.headers['x-goog-api-key'], process.env.GEMINI_API_KEY);
  assert.ok(!init.body.includes(process.env.GEMINI_API_KEY));
});

test('prompt: qualitative ML note only; no score, no accuracy, no diagnosis wording', () => {
  const prompt = buildReportPrompt(input);
  assert.match(prompt, /Experimental liver screening model/);
  assert.match(prompt, /not a diagnosis/);
  assert.match(prompt, /Do NOT quote any score, probability or accuracy/);
  assert.doesNotMatch(prompt, /0\.81|81 ?%|rocAuc|accuracy: ?\d/i);
  assert.doesNotMatch(buildReportPrompt({ ...input, mlPrediction: { status: 'unsupported' } }), /Experimental liver screening model/);
});

test('REJECTED: diagnostic wording, quoted score, model-as-diagnosis, invented numbers, bad JSON, missing fields', async () => {
  const cases = {
    diagnosis: { ...GOOD, summary: 'You have hepatitis. Total bilirubin was 2.4 mg/dL.' },
    medication: { ...GOOD, doctorExplanation: 'Take 500 mg daily to treat this.' },
    quotedScore: { ...GOOD, doctorExplanation: 'The model gives a score of 0.81 for your liver values.' },
    quotedPercent: { ...GOOD, doctorExplanation: 'The research model suggests an 81% match to liver patients.' },
    quotedAccuracy: { ...GOOD, doctorExplanation: 'The model has an accuracy of about two thirds.' },
    modelDiagnoses: { ...GOOD, doctorExplanation: 'The model confirmed that you have liver disease.' },
    inventedValue: { ...GOOD, summary: 'Your ferritin was 412.5 ng/mL and bilirubin 2.4 mg/dL.' },
    missingFields: { keyPoints: [] },
  };
  for (const [name, body] of Object.entries(cases)) {
    const out = await generateReportExplanation(input, 't', recorder(() => ok(body)).deps);
    assert.equal(out.outcome, 'rejected', name);
    assert.equal(out.used, false, name);
    // A well-formed answer that fails the validator is a safety rejection; one without the required fields is a format rejection.
    assert.equal(out.failure, name === 'missingFields' ? 'invalid-format' : 'safety-check', name);
    assert.match(out.reason, name === 'missingFields' ? /expected format/ : /safety checks/, name);
  }
  const bad = await generateReportExplanation(input, 't', recorder(() => ok('this is not json')).deps);
  assert.equal(bad.outcome, 'rejected');
  assert.equal(bad.failure, 'invalid-format');
  assert.match(bad.reason, /expected format/);
});

test('ML-specific rules apply only when an ML result exists', () => {
  const text = { ...GOOD, doctorExplanation: 'In general, the accuracy of one test is limited.' };
  assert.equal(validateAIExplanation(text, evaluated, { mlPrediction: ML_OK }).ok, false);
  assert.equal(validateAIExplanation(text, evaluated, { mlPrediction: null }).ok, true);
});

test('UNAVAILABLE: empty/malformed Gemini response', async () => {
  for (const impl of [() => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) }), () => async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } })]) {
    const out = await generateReportExplanation(input, 't', recorder(impl).deps);
    assert.equal(out.outcome, 'unavailable');
    assert.equal(out.used, false);
  }
});

test('UNAVAILABLE after bounded retries on overload (503): exactly 3 attempts with 2 s then 6 s backoff', async () => {
  const r = recorder(() => http(503, 'This model is currently experiencing high demand.'));
  const out = await generateReportExplanation(input, 't', r.deps);
  assert.equal(out.outcome, 'unavailable');
  assert.equal(out.used, false);
  assert.equal(out.failure, 'overloaded');
  assert.match(out.reason, /busy right now/);
  assert.doesNotMatch(out.reason, /high demand|experiencing/, 'the raw provider message is not exposed');
  assert.equal(r.calls.length, GEMINI_MAX_ATTEMPTS);
  assert.deepEqual(r.sleeps, GEMINI_BACKOFF_MS);
  assert.equal(out.attempts, GEMINI_MAX_ATTEMPTS);
});

test('overload that recovers: 503 then success is GENERATED after one backoff', async () => {
  const r = recorder((n) => (n === 1 ? http(503) : ok(GOOD)));
  const out = await generateReportExplanation(input, 't', r.deps);
  assert.equal(out.outcome, 'generated');
  assert.equal(r.calls.length, 2);
  assert.deepEqual(r.sleeps, [2000]);
});

test('quota (429), auth (403), bad request (400) and timeouts are NOT retried', async () => {
  for (const impl of [() => http(429, 'quota'), () => http(403, 'denied'), () => http(400, 'bad')]) {
    const r = recorder(impl);
    const out = await generateReportExplanation(input, 't', r.deps);
    assert.equal(out.outcome, 'unavailable');
    assert.equal(r.calls.length, 1);
    assert.deepEqual(r.sleeps, []);
  }
  const timeout = recorder(() => async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); });
  const out = await generateReportExplanation(input, 't', timeout.deps);
  assert.equal(out.outcome, 'unavailable');
  assert.equal(timeout.calls.length, 1);
});

test('DISABLED: no key / local provider never calls the network', async () => {
  const r = recorder(() => assert.fail('must not call'));
  const out = await generateReportExplanation(input, 't', { ...r.deps, enabled: false });
  assert.equal(out.outcome, 'disabled');
  assert.equal(r.calls.length, 0);
});

test('report analysis stays local unless a user explicitly consents to external processing', async () => {
  const r = recorder(() => assert.fail('Gemini must not be called without consent'));
  const { analysis } = await analyzeReport({ buffer: makePdf(LIVER), mimeType: 'application/pdf', aiDeps: r.deps, mlOptions: { env: {} } });
  assert.equal(r.calls.length, 0);
  assert.equal(analysis.aiExplanation.used, false);
  assert.equal(analysis.aiExplanation.failure, 'consent-required');
  assert.equal(analysis.extraction.externalDataConsent, false);
});

test('the direct Gemini transcription helper also refuses to send report bytes without consent', async () => {
  const r = recorder(() => assert.fail('report bytes must not be sent without consent'));
  const text = await transcribeReportWithGemini(Buffer.from('synthetic report'), 'application/pdf', 't', { ...r.deps, externalDataConsent: false });
  assert.equal(text, null);
  assert.equal(r.calls.length, 0);
});

test('explicit consent permits only the existing synthetic report explanation path', async () => {
  const r = recorder(() => ok(GOOD));
  const { analysis } = await analyzeReport({ buffer: makePdf(LIVER), mimeType: 'application/pdf', externalDataConsent: true, aiDeps: r.deps, mlOptions: { env: {} } });
  assert.equal(r.calls.length, 1);
  assert.equal(analysis.aiExplanation.used, true);
  assert.equal(analysis.extraction.externalDataConsent, true);
});

test('FALLBACK: with explicit consent, when Gemini is unavailable or rejected the report still completes with rule-based text', async () => {
  for (const [label, impl, outcome] of [['overload', () => http(503), 'unavailable'], ['unsafe', () => ok({ ...GOOD, summary: 'You have hepatitis.' }), 'rejected']]) {
    const r = recorder(impl);
    const { analysis } = await analyzeReport({ buffer: makePdf(LIVER), mimeType: 'application/pdf', externalDataConsent: true, aiDeps: r.deps, mlOptions: { env: {} } });
    assert.equal(analysis.aiExplanation.used, false, label);
    assert.equal(analysis.aiExplanation.outcome, outcome, label);
    assert.equal(analysis.summary, analysis.ruleBasedSummary, `${label}: rule-based summary shown`);
    assert.ok(analysis.possibleConditions.length > 0 && analysis.measurements.length >= 7, label);
    assert.doesNotMatch(analysis.summary, /you have hepatitis/i);
  }
  const { analysis } = await analyzeReport({ buffer: makePdf(LIVER), mimeType: 'application/pdf', externalDataConsent: true, aiDeps: recorder(() => ok(GOOD)).deps, mlOptions: { env: {} } });
  assert.equal(analysis.aiExplanation.outcome, 'generated');
  assert.equal(analysis.summary, GOOD.summary);
});


test('LIVE: external Gemini requests are disabled in automated tests', { skip: !live && 'Automated tests do not transmit report data to external services.' }, async () => {
  const out = await generateReportExplanation(input, 'live');
  console.log(`LIVE outcome=${out.outcome} attempts=${out.attempts ?? 1} ${out.used ? 'model=' + out.model : out.reason}`);
  assert.equal(out.outcome, 'generated', `Gemini did not produce an accepted answer: ${out.outcome} (${out.reason})`);
});

test('REJECTED reason explains truncated output (finishReason) without repeating the content', async () => {
  const truncated = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"summary": "Your total bilirubin was 2.4 mg/dL and' }] } }] }) });
  const r = recorder(() => truncated);
  const out = await generateReportExplanation(input, 't', r.deps);
  assert.equal(out.outcome, 'rejected');
  assert.equal(out.failure, 'incomplete');
  assert.equal(out.finishReason, 'MAX_TOKENS');
  assert.match(out.reason, /cut off before it was complete/);
  assert.doesNotMatch(out.reason, /bilirubin/);
  assert.equal(r.calls.length, 2, 'one bounded recovery attempt, then the fallback');
});
