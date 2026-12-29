// Backend <-> ML service contract tests. The unit tests use a fake fetch; the integration test talks to a
// REAL running ML service and only runs when ML_INTEGRATION_URL and ML_INTEGRATION_KEY are set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { buildReportPrompt } from '../services/reportAI.js';
import { buildMlFeatures, predictLiver, getModelPerformance, isMlEnabled, _resetMlCacheForTests } from '../services/mlClient.js';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement } from '../services/clinicalRules.js';

process.env.AI_PROVIDER = 'local';
const ENV = { ML_SERVICE_URL: 'http://ml.test', ML_SERVICE_API_KEY: 'k', ML_SERVICE_TIMEOUT_MS: '200' };
const header = ['CITY DIAGNOSTIC LAB', 'Patient Name: Test Patient   Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE'];
const LIVER_FULL = [...header, 'LIVER FUNCTION TEST', 'Total Bilirubin 2.4 H mg/dL 0.3 - 1.2', 'Direct Bilirubin 1.1 H mg/dL 0 - 0.3', 'SGOT (AST) 140 H U/L < 40', 'SGPT (ALT) 180 H U/L < 41', 'Alkaline Phosphatase 160 H U/L 44 - 147', 'Total Protein 6.8 g/dL 6.0 - 8.3', 'Albumin 3.4 g/dL 3.5 - 5.2'];
const LIVER_PARTIAL = [...header, 'Total Bilirubin 2.4 H mg/dL 0.3 - 1.2', 'SGOT (AST) 140 H U/L < 40', 'SGPT (ALT) 180 H U/L < 41'];
const NO_LIVER = [...header, 'Hemoglobin 14.6 g/dL 13.0 - 17.0', 'Fasting Blood Sugar 88 mg/dL 70 - 100'];

const evaluate = (lines) => {
  const parsed = parseReportText(lines.join('\n'));
  return { evaluated: parsed.measurements.map((m) => evaluateMeasurement(m, parsed.patient)), patient: parsed.patient };
};
const reply = (status, body) => async () => ({ status, json: async () => body });

test('features come only from exactly-read report values', () => {
  const { evaluated, patient } = evaluate(LIVER_FULL);
  const { features, missing } = buildMlFeatures(evaluated, patient);
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(features).sort(), ['age', 'albumin', 'alp', 'alt', 'ast', 'direct_bilirubin', 'sex', 'albumin', 'total_bilirubin', 'total_protein'].filter((v, i, a) => a.indexOf(v) === i).sort());
  assert.equal(features.sex, 'Male');
  assert.equal(features.age, 45);
  assert.equal(features.alt, 180);
});

test('missing liver values are named, never defaulted', async () => {
  const { evaluated, patient } = evaluate(LIVER_PARTIAL);
  let called = false;
  const result = await predictLiver({ evaluated, patient, env: ENV, fetchImpl: async () => { called = true; } });
  assert.equal(result.status, 'unsupported');
  assert.equal(called, false, 'the service must not be called with incomplete features');
  for (const name of ['direct bilirubin', 'ALP', 'total protein', 'albumin']) assert.ok(result.missing.includes(name), name);
});

test('a report without liver tests is out of scope', async () => {
  const { evaluated, patient } = evaluate(NO_LIVER);
  assert.equal((await predictLiver({ evaluated, patient, env: ENV, fetchImpl: async () => assert.fail('no call') })).status, 'out-of-scope');
});

test('disabled when not configured', async () => {
  const { evaluated, patient } = evaluate(LIVER_FULL);
  assert.equal(isMlEnabled({}), false);
  assert.equal((await predictLiver({ evaluated, patient, env: {} })).status, 'disabled');
});

test('sends the key and returns the service answer unchanged', async () => {
  const { evaluated, patient } = evaluate(LIVER_FULL);
  let seen;
  const answer = { status: 'ok', score: 0.8, pattern: 'resembles-ilpd-liver-patient-group' };
  const result = await predictLiver({ evaluated, patient, env: ENV, fetchImpl: async (url, init) => { seen = { url, init }; return { status: 200, json: async () => answer }; } });
  assert.deepEqual(result, answer);
  assert.equal(seen.url, 'http://ml.test/v1/predict');
  assert.equal(seen.init.headers['X-API-Key'], 'k');
});

test('service errors, 422s and timeouts never throw and never invent a prediction', async () => {
  const { evaluated, patient } = evaluate(LIVER_FULL);
  assert.equal((await predictLiver({ evaluated, patient, env: ENV, fetchImpl: reply(500, {}) })).status, 'unavailable');
  assert.equal((await predictLiver({ evaluated, patient, env: ENV, fetchImpl: reply(503, {}) })).status, 'unavailable');
  assert.equal((await predictLiver({ evaluated, patient, env: ENV, fetchImpl: async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }); } })).status, 'unavailable');
  const slow = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  assert.equal((await predictLiver({ evaluated, patient, env: ENV, fetchImpl: slow })).status, 'unavailable');
  const rejected = await predictLiver({ evaluated, patient, env: ENV, fetchImpl: reply(422, { status: 'invalid-input', problems: ['Albumin is implausible'] }) });
  assert.equal(rejected.status, 'unsupported');
  assert.match(rejected.message, /Albumin is implausible/);
  for (const r of [await predictLiver({ evaluated, patient, env: ENV, fetchImpl: reply(500, {}) })]) assert.equal(r.score, undefined);
});

test('report analysis still succeeds when the ML service is down', async () => {
  const { analysis } = await analyzeReport({ buffer: makePdf(LIVER_FULL), mimeType: 'application/pdf', mlOptions: { env: ENV, fetchImpl: async () => { throw new Error('down'); } } });
  assert.equal(analysis.mlPrediction.status, 'unavailable');
  assert.ok(analysis.measurements.length >= 7);
  assert.ok(analysis.possibleConditions.length > 0, 'rule engine unaffected');
});

test('model performance: unavailable / not trained / ok are distinguished and cached', async () => {
  _resetMlCacheForTests();
  assert.equal((await getModelPerformance({ env: {} })).status, 'disabled');
  assert.equal((await getModelPerformance({ env: ENV, fetchImpl: reply(503, {}) })).status, 'not-trained');
  assert.equal((await getModelPerformance({ env: ENV, fetchImpl: async () => { throw new Error('down'); } })).status, 'unavailable');
  let calls = 0;
  const ok = async () => { calls++; return { status: 200, json: async () => ({ models: { random_forest: {} } }) }; };
  assert.equal((await getModelPerformance({ env: ENV, fetchImpl: ok, now: 1000 })).status, 'ok');
  await getModelPerformance({ env: ENV, fetchImpl: ok, now: 2000 });
  assert.equal(calls, 1, 'second call served from cache');
  _resetMlCacheForTests();
});

test('the Gemini prompt carries only a qualitative model note, never a score', () => {
  const base = { patient: {}, evaluated: [], findings: [], reportType: 'Liver' };
  const withMl = buildReportPrompt({ ...base, mlPrediction: { status: 'ok', score: 0.8123, pattern: 'resembles-ilpd-liver-patient-group' } });
  assert.match(withMl, /Experimental liver screening model/);
  assert.doesNotMatch(withMl, /0\.8123|81/);
  assert.doesNotMatch(buildReportPrompt({ ...base, mlPrediction: { status: 'unavailable' } }), /Experimental liver screening model/);
});

const live = process.env.ML_INTEGRATION_URL && process.env.ML_INTEGRATION_KEY;
test('INTEGRATION: real ML service predicts from a parsed PDF report', { skip: !live && 'set ML_INTEGRATION_URL and ML_INTEGRATION_KEY' }, async () => {
  const env = { ML_SERVICE_URL: process.env.ML_INTEGRATION_URL, ML_SERVICE_API_KEY: process.env.ML_INTEGRATION_KEY };
  const { analysis } = await analyzeReport({ buffer: makePdf(LIVER_FULL), mimeType: 'application/pdf', mlOptions: { env } });
  assert.equal(analysis.mlPrediction.status, 'ok');
  assert.ok(analysis.mlPrediction.score >= 0 && analysis.mlPrediction.score <= 1);
  const wrongKey = await predictLiver({ ...evaluate(LIVER_FULL), env: { ...env, ML_SERVICE_API_KEY: 'wrong' } });
  assert.equal(wrongKey.status, 'unavailable');
  const perf = await getModelPerformance({ env, now: Date.now() + 10 ** 9 });
  assert.equal(perf.status, 'ok');
  assert.ok(perf.card.models.random_forest.test.confusionMatrix);
  console.log('integration prediction:', analysis.mlPrediction.pattern, 'model', analysis.mlPrediction.modelVersion);
});

test('partial configuration (URL without key) stays disabled and warns once', async () => {
  const { evaluated, patient } = evaluate(LIVER_FULL);
  const warnings = [];
  const original = console.warn; console.warn = (m) => warnings.push(m);
  try {
    for (let i = 0; i < 2; i++) assert.equal((await predictLiver({ evaluated, patient, env: { ML_SERVICE_URL: 'http://x' }, fetchImpl: async () => assert.fail('no call') })).status, 'disabled');
  } finally { console.warn = original; }
  assert.equal(warnings.filter((w) => /must both be set/.test(w)).length, 1);
});
