import test from 'node:test';
import assert from 'node:assert/strict';
import { getChatReply } from '../services/chatService.js';
import { generateAIReply } from '../services/aiService.js';
import { chat } from '../controllers/chatController.js';
import { getRuleBasedHealthFallback } from '../services/chatService.js';
import jwt from 'jsonwebtoken';
import auth from '../middleware/auth.js';
import User from '../models/User.js';

function responseRecorder() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test('chat auth requires Bearer format and distinguishes expired sessions', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  const previousFind = User.findById;
  process.env.JWT_SECRET = 'chat-test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
    User.findById = previousFind;
  });
  const run = async (authorization) => {
    const req = { get: () => authorization };
    const res = responseRecorder();
    let nextCalled = false;
    await auth(req, res, () => { nextCalled = true; });
    return { res, nextCalled };
  };
  assert.equal((await run(undefined)).res.body.code, 'AUTH_REQUIRED');
  assert.equal((await run('Basic abc')).res.body.code, 'AUTH_INVALID');
  const expired = jwt.sign({ id: 'user-id' }, process.env.JWT_SECRET, { expiresIn: -1 });
  const result = await run(`Bearer ${expired}`);
  assert.equal(result.res.statusCode, 401);
  assert.equal(result.res.body.code, 'AUTH_EXPIRED');
  assert.equal(result.nextCalled, false);
  User.findById = () => ({ select: async () => ({ _id: 'user-id' }) });
  const valid = jwt.sign({ id: 'user-id' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  assert.equal((await run(`Bearer ${valid}`)).nextCalled, true);
});

test('chat greetings and social replies are complete in both supported languages', async () => {
  const greeting = await generateAIReply({ message: 'Hi', language: 'en' });
  assert.match(greeting.reply, /Hi! 👋 I'm Nova/);
  assert.equal(greeting.complete, true);
  assert.match(getChatReply('Good morning', 'en').reply, /Good morning/);
  assert.match(getChatReply('ధన్యవాదాలు', 'te').reply, /స్వాగతం|సంతోషం/);
  assert.match(getChatReply('Hi', 'te').reply, /హాయ్/);
});

test('health guidance handles hair fall, diabetes, chest pain, and Telugu', () => {
  assert.match(getChatReply('How can I control hair fall?', 'en').reply, /dermatologist/);
  assert.match(getChatReply('What causes diabetes?', 'en').reply, /blood glucose/);
  assert.match(getChatReply('What causes heart pain?', 'en').reply, /emergency/i);
  assert.match(getChatReply('ఛాతి నొప్పి ఉంది', 'te').reply, /అత్యవసర/);
  assert.match(getChatReply('మధుమేహం అంటే ఏమిటి', 'te').reply, /గ్లూకోజ్/);
});

test('labelled local health fallback supports recognized English and Telugu topics only', () => {
  const hair = getRuleBasedHealthFallback('how to control hair fall', 'en');
  assert.equal(hair.provider, 'local-fallback');
  assert.match(hair.reply, /dermatologist/);
  const diabetes = getRuleBasedHealthFallback('What causes diabetes?', 'en');
  assert.match(diabetes.reply, /blood glucose/);
  const telugu = getRuleBasedHealthFallback('జుట్టు రాలడం ఎలా తగ్గించాలి?', 'te');
  assert.equal(telugu.language, 'te');
  assert.match(telugu.reply, /జుట్టు/);
  const translated = getRuleBasedHealthFallback('What causes diabetes?', 'te');
  assert.equal(translated.language, 'te');
  assert.match(translated.reply, /మధుమేహం|గ్లూకోజ్/);
  assert.equal(getRuleBasedHealthFallback('What is the capital of France?', 'en'), null);
});

test('local fallback escalates chest and breathing emergencies without diagnosing', () => {
  const chest = getRuleBasedHealthFallback('What could cause chest pain?', 'en');
  assert.match(chest.reply, /emergency services immediately/i);
  assert.doesNotMatch(chest.reply, /you have|diagnosed with/i);
  const telugu = getRuleBasedHealthFallback('ఛాతి నొప్పి ఉంది', 'te');
  assert.equal(telugu.language, 'te');
  assert.match(telugu.reply, /అత్యవసర/);
  assert.match(getRuleBasedHealthFallback('I cannot breathe', 'en').reply, /emergency services immediately/i);
});

test('Gemini output continues MAX_TOKENS responses and identifies a still incomplete result', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.AI_PROVIDER;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
  });
  let call = 0;
  globalThis.fetch = async () => {
    call += 1;
    const candidate = call < 2
      ? { finishReason: 'MAX_TOKENS', content: { role: 'model', parts: [{ text: 'The first part' }] } }
      : { finishReason: 'STOP', content: { role: 'model', parts: [{ text: ' and the conclusion.' }] } };
    return { ok: true, status: 200, json: async () => ({ candidates: [candidate] }) };
  };
  const continued = await generateAIReply({ message: 'Explain this', language: 'en' });
  assert.equal(continued.reply, 'The first part\nand the conclusion.');
  assert.equal(continued.complete, true);
  assert.equal(call, 2);

  call = 0;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: `chunk${++call}` }] } }] }) });
  const bounded = await generateAIReply({ message: 'Explain this', language: 'en' });
  assert.equal(call, 3);
  assert.equal(bounded.complete, false);
  assert.match(bounded.reply, /may be incomplete/);
});

test('Gemini safety blocks are not presented as complete answers', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }] }) });
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
  });
  await assert.rejects(generateAIReply({ message: 'question', language: 'en' }), /blocked this response/);
});

test('Gemini 503 overload retries once on the configured fallback model', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  process.env.GEMINI_MODEL = 'gemini-primary'; process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback';
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
    if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
  });
  const requestedModels = [];
  globalThis.fetch = async (url) => {
    requestedModels.push(decodeURIComponent(new URL(url).pathname.split('/')[3].split(':')[0]));
    if (requestedModels.length <= 2) return { ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'private provider detail' } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Use gentle hair care and consult a clinician for persistent loss.' }] } }] }) };
  };
  const result = await generateAIReply({ message: 'how to control hair fall', language: 'en' });
  assert.equal(result.provider, 'gemini');
  assert.equal(result.complete, true);
  assert.match(result.reply, /gentle hair care/);
  assert.deepEqual(requestedModels, ['gemini-primary', 'gemini-primary', 'gemini-fallback']);
});

test('Gemini overload remains a structured, safe provider error after fallback is exhausted', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  process.env.GEMINI_MODEL = 'gemini-primary'; process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback';
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'private provider detail' } }) });
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
    if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
  });
  await assert.rejects(generateAIReply({ message: 'health question', language: 'en' }), (error) => {
    assert.equal(error.status, 503);
    assert.equal(error.providerCode, 'UNAVAILABLE');
    assert.equal(error.publicCode, 'AI_PROVIDER_BUSY');
    assert.doesNotMatch(error.message, /private provider detail/);
    return true;
  });
});

test('Gemini quota exhaustion is classified separately and does not trigger model failover', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  process.env.GEMINI_MODEL = 'gemini-primary'; process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback';
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: false, status: 429, json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'private quota detail' } }) };
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
    if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
  });
  await assert.rejects(generateAIReply({ message: 'health question', language: 'en' }), (error) => {
    assert.equal(error.status, 429);
    assert.equal(error.publicCode, 'AI_QUOTA_EXCEEDED');
    return true;
  });
  assert.equal(calls, 1);
});

test('chat controller returns safe, actionable Gemini overload diagnostics', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  process.env.GEMINI_MODEL = 'gemini-primary'; process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback';
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'private provider detail' } }) });
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
    if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
  });
  const req = { get: () => 'request-test', body: { message: 'What is the capital of France?', language: 'en' }, user: { _id: 'test-user' } };
  const res = responseRecorder();
  await chat(req, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'AI_PROVIDER_BUSY');
  assert.match(res.body.message, /Gemini is temporarily busy/);
  assert.deepEqual(res.body.diagnostic, { provider: 'gemini', status: 503, code: 'UNAVAILABLE' });
  assert.doesNotMatch(JSON.stringify(res.body), /private provider detail/);
});

test('chat controller labels the local rule-based answer after Gemini exhaustion', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key'; delete process.env.AI_PROVIDER;
  process.env.GEMINI_MODEL = 'gemini-primary'; process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback';
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE' } }) });
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = originalProvider;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
    if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
  });
  const req = { get: () => 'fallback-test', body: { message: 'how to control hair fall', language: 'en' }, user: { _id: 'test-user' } };
  const res = responseRecorder();
  await chat(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.provider, 'local-fallback');
  assert.match(res.body.label, /not AI-generated or a diagnosis/);
  assert.match(res.body.label, /temporarily busy/);
  assert.match(res.body.reply, /dermatologist/);
  assert.deepEqual(res.body.providerFailure, { provider: 'gemini', status: 503, code: 'UNAVAILABLE' });
});
