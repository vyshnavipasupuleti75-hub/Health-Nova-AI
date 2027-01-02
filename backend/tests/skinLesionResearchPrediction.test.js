import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { skinLesionPrediction } from '../controllers/skinLesionPredictionController.js';
import { validateModalityUpload } from '../services/modalityRouter.js';
import {
  predictSkinLesion,
  SKIN_CHECKPOINT_SHA256,
  SKIN_CLASSES,
  SKIN_DISCLAIMER,
  SKIN_MODEL_NAME,
  SKIN_MODEL_VERSION,
  SKIN_SCORE_MEANING,
  SKIN_UPLOAD_MAX_BYTES,
  validateSkinLesionUpload,
} from '../services/skinLesionPredictionClient.js';

const ENV = { ML_SERVICE_URL: 'http://private-ml.test/', ML_SERVICE_API_KEY: 'internal-test-key', ML_SERVICE_TIMEOUT_MS: '4000' };
const nativeFetch = globalThis.fetch;
const png = Buffer.from('synthetic image bytes');
const upload = (buffer = png, mimetype = 'image/png') => ({ buffer, mimetype, size: buffer.length });
const responseBody = {
  status: 'ok',
  modelName: SKIN_MODEL_NAME,
  modelVersion: SKIN_MODEL_VERSION,
  checkpointSha256: SKIN_CHECKPOINT_SHA256,
  prediction: { class: 'NV', label: SKIN_CLASSES.NV },
  researchScore: 0.73,
  classScores: { AKIEC: 0.02, BCC: 0.03, BKL: 0.04, DF: 0.02, MEL: 0.05, NV: 0.73, VASC: 0.11 },
  scoreMeaning: SKIN_SCORE_MEANING,
  classScoresMeaning: 'Raw uncalibrated softmax scores for the seven research classes; not clinical probabilities.',
  clinicalValidation: false,
  disclaimer: SKIN_DISCLAIMER,
};

test('modality router requires explicit modality and rejects cross-modality file types', () => {
  const image = upload(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(validateModalityUpload('chest_xray', image).ok, true);
  assert.equal(validateModalityUpload('cbc', image).status, 415);
  assert.equal(validateModalityUpload('pathology', upload(Buffer.from('%PDF-1.7'), 'application/pdf')).ok, true);
  assert.equal(validateModalityUpload('automatic_guess', image).status, 400);
});

function mockResponse(status, body) {
  return { status, json: async () => body };
}

function makeResponseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('upload validation enforces JPEG/PNG and the 10 MiB memory-buffer limit', () => {
  assert.equal(validateSkinLesionUpload(upload()).buffer, png);
  assert.throws(() => validateSkinLesionUpload(upload(png, 'application/pdf')), { status: 415 });
  assert.throws(() => validateSkinLesionUpload(upload(Buffer.alloc(0))), { status: 422 });
  const tooLarge = Buffer.alloc(SKIN_UPLOAD_MAX_BYTES + 1);
  assert.throws(() => validateSkinLesionUpload(upload(tooLarge)), { status: 413 });
});

test('proxy sends one image to the exact private FastAPI endpoint with the internal key', async () => {
  let sent;
  const result = await predictSkinLesion({
    file: upload(), env: ENV,
    fetchImpl: async (url, init) => { sent = { url, init }; return mockResponse(200, responseBody); },
  });
  assert.equal(sent.url, 'http://private-ml.test/v1/predict/skin-lesion');
  assert.equal(sent.init.method, 'POST');
  assert.equal(sent.init.headers['X-API-Key'], 'internal-test-key');
  assert.equal(sent.init.body.get('image').type, 'image/png');
  assert.equal(sent.init.body.get('image').name, 'skin-image');
  assert.equal(sent.init.body.has('report'), false);
  assert.equal(result.status, 'ok');
  assert.equal(result.clinicalValidation, false);
  assert.equal(result.prediction.class, 'NV');
  assert.equal(result.checkpointSha256, SKIN_CHECKPOINT_SHA256);
});

test('proxy maps FastAPI image errors to safe client errors', async () => {
  for (const [upstream, expected] of [[400, 400], [413, 413], [415, 415], [422, 422]]) {
    const result = await predictSkinLesion({ file: upload(), env: ENV, fetchImpl: async () => mockResponse(upstream, { detail: 'private upstream content' }) });
    assert.equal(result.status, 'invalid-input');
    assert.equal(result.statusCode, expected);
    assert.doesNotMatch(result.message, /private upstream content/);
  }
});

test('proxy returns unavailable for missing configuration, service errors, and timeouts', async () => {
  const unconfigured = await predictSkinLesion({ file: upload(), env: {}, fetchImpl: async () => { throw new Error('must not call'); } });
  assert.equal(unconfigured.status, 'unavailable');
  const down = await predictSkinLesion({ file: upload(), env: ENV, fetchImpl: async () => { throw new Error('private network detail'); } });
  assert.equal(down.status, 'unavailable');
  assert.doesNotMatch(down.message, /private network detail/);
  const timeout = await predictSkinLesion({
    file: upload(), env: { ...ENV, ML_SERVICE_TIMEOUT_MS: '5' },
    fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const error = new Error('aborted'); error.name = 'AbortError'; reject(error);
      }, { once: true });
    }),
  });
  assert.equal(timeout.status, 'unavailable');
  assert.ok(timeout.requestId);
});

test('proxy rejects malformed, non-finite, or mismatched ML success responses', async () => {
  for (const body of [null, { ...responseBody, researchScore: NaN }, { ...responseBody, clinicalValidation: true }, { ...responseBody, checkpointSha256: 'wrong' }, { ...responseBody, classScores: { ...responseBody.classScores, OTHER: 0 } }]) {
    const result = await predictSkinLesion({ file: upload(), env: ENV, fetchImpl: async () => mockResponse(200, body) });
    assert.equal(result.status, 'unavailable');
    assert.ok(result.requestId);
  }
  const invalidJson = await predictSkinLesion({ file: upload(), env: ENV, fetchImpl: async () => ({ status: 200, json: async () => { throw new Error('bad json'); } }) });
  assert.equal(invalidJson.status, 'unavailable');
});

test('proxy accepts valid class scores in any JSON property order and emits checkpoint order', async () => {
  const reorderedScores = Object.fromEntries(Object.entries(responseBody.classScores).reverse());
  const result = await predictSkinLesion({
    file: upload(), env: ENV,
    fetchImpl: async () => mockResponse(200, { ...responseBody, classScores: reorderedScores }),
  });
  assert.equal(result.status, 'ok');
  assert.deepEqual(Object.keys(result.classScores), Object.keys(SKIN_CLASSES));
});

test('proxy rejects a valid MIME declaration when upstream detects invalid image bytes', async () => {
  const result = await predictSkinLesion({
    file: upload(Buffer.from('not an image'), 'image/png'), env: ENV,
    fetchImpl: async () => mockResponse(415, { detail: 'private decoder failure' }),
  });
  assert.equal(result.status, 'invalid-input');
  assert.equal(result.statusCode, 415);
  assert.doesNotMatch(result.message, /private decoder failure/);
});

test('proxy masks unexpected internal server errors', async () => {
  const result = await predictSkinLesion({
    file: upload(), env: ENV,
    fetchImpl: async () => mockResponse(500, { detail: 'C:\\private\\checkpoint.pt and internal host' }),
  });
  assert.equal(result.status, 'unavailable');
  assert.doesNotMatch(result.message, /checkpoint|internal host|private/);
});

test('controller returns safe status codes for validation and unavailable outcomes', async () => {
  const bad = makeResponseRecorder();
  const enabledEnv = { ENABLE_SKIN_LESION_PREDICTION: 'true' };
  await skinLesionPrediction(async () => ({ status: 'invalid-input', statusCode: 415, message: 'Only images.' }), enabledEnv)({ file: upload() }, bad);
  assert.equal(bad.statusCode, 415);
  const unavailable = makeResponseRecorder();
  await skinLesionPrediction(async () => ({ status: 'unavailable', message: 'Unavailable.', requestId: 'request-id' }), enabledEnv)({ file: upload() }, unavailable);
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.body.requestId, 'request-id');
  const missing = makeResponseRecorder();
  await skinLesionPrediction(async () => { throw new Error('must not call'); }, enabledEnv)({}, missing);
  assert.equal(missing.statusCode, 400);
  const disabled = makeResponseRecorder();
  await skinLesionPrediction(async () => { throw new Error('Python must not be called'); }, {})({ file: upload() }, disabled);
  assert.equal(disabled.statusCode, 503);
  assert.match(disabled.body.message, /disabled/i);
});

test('Express skin route requires JWT, forwards valid requests, and rejects invalid/oversized uploads', async (t) => {
  const imagingFlags = ['ENABLE_BREAST_ULTRASOUND_PREDICTION','ENABLE_RETINAL_FUNDUS_PREDICTION','ENABLE_CHEST_XRAY_PREDICTION','ENABLE_LIVER_CT_ULTRASOUND_PREDICTION','ENABLE_THYROID_ULTRASOUND_PREDICTION','ENABLE_BRAIN_MRI_PREDICTION'];
  const oldEnv = { JWT_SECRET: process.env.JWT_SECRET, ML_SERVICE_URL: process.env.ML_SERVICE_URL, ML_SERVICE_API_KEY: process.env.ML_SERVICE_API_KEY, ML_SERVICE_TIMEOUT_MS: process.env.ML_SERVICE_TIMEOUT_MS, ENABLE_SKIN_LESION_PREDICTION: process.env.ENABLE_SKIN_LESION_PREDICTION, ...Object.fromEntries(imagingFlags.map((flag) => [flag, process.env[flag]])) };
  const oldFetch = globalThis.fetch;
  const oldFindById = User.findById;
  const userId = `skin-test-${Date.now()}-${Math.random()}`;
  process.env.JWT_SECRET = 'skin-route-test-secret';
  process.env.ML_SERVICE_URL = ENV.ML_SERVICE_URL;
  process.env.ML_SERVICE_API_KEY = ENV.ML_SERVICE_API_KEY;
  process.env.ML_SERVICE_TIMEOUT_MS = ENV.ML_SERVICE_TIMEOUT_MS;
  process.env.ENABLE_SKIN_LESION_PREDICTION = 'true';
  User.findById = () => ({ select: async () => ({ _id: userId }) });

  const app = express();
  const { default: routes } = await import('../routes/researchPredictionRoutes.js');
  app.use('/api/research-predictions', routes);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/research-predictions/skin-lesion`;
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
  const call = async (form, authenticated = true) => {
    const headers = authenticated ? { Authorization: `Bearer ${token}` } : {};
    return nativeFetch(base, { method: 'POST', headers, ...(form ? { body: form } : {}) });
  };

  for (const [path, flag] of [['breast-ultrasound','ENABLE_BREAST_ULTRASOUND_PREDICTION'],['retinal-fundus','ENABLE_RETINAL_FUNDUS_PREDICTION'],['chest-xray', 'ENABLE_CHEST_XRAY_PREDICTION'],['liver-ct-ultrasound','ENABLE_LIVER_CT_ULTRASOUND_PREDICTION'],['thyroid-ultrasound','ENABLE_THYROID_ULTRASOUND_PREDICTION'], ['brain-mri', 'ENABLE_BRAIN_MRI_PREDICTION']]) {
    process.env[flag] = 'false';
    const response = await nativeFetch(base.replace('/skin-lesion', `/${path}`), { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 503);
    assert.match((await response.json()).disclaimer, /not a medical diagnosis/i);
  }

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    User.findById = oldFindById;
    globalThis.fetch = oldFetch;
    for (const [name, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });

  const unauthenticatedForm = new FormData();
  unauthenticatedForm.append('image', new Blob([png], { type: 'image/png' }), 'ignored.png');
  assert.equal((await call(unauthenticatedForm, false)).status, 401);

  const invalidJwt = jwt.sign({ id: userId }, 'different-test-secret');
  const invalidAuth = await nativeFetch(base, {
    method: 'POST', headers: { Authorization: `Bearer ${invalidJwt}` },
  });
  assert.equal(invalidAuth.status, 401);
  assert.equal((await invalidAuth.json()).code, 'AUTH_INVALID');

  const expiredJwt = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: -1 });
  const expiredAuth = await nativeFetch(base, {
    method: 'POST', headers: { Authorization: `Bearer ${expiredJwt}` },
  });
  assert.equal(expiredAuth.status, 401);
  assert.equal((await expiredAuth.json()).code, 'AUTH_EXPIRED');

  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'http://private-ml.test/v1/predict/skin-lesion');
    assert.equal(init.headers['X-API-Key'], 'internal-test-key');
    const image = init.body.get('image');
    if (image.size === 0) return new Response(JSON.stringify({ detail: 'empty image rejected' }), { status: 422 });
    return new Response(JSON.stringify(responseBody), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const validForm = new FormData();
  validForm.append('image', new Blob([png], { type: 'image/png' }), 'private-filename.png');
  const valid = await call(validForm);
  assert.equal(valid.status, 200, await valid.clone().text());
  const validBody = await valid.json();
  assert.equal(validBody.clinicalValidation, false);
  assert.equal(validBody.prediction.class, 'NV');
  assert.equal(validBody.requestId, undefined);

  const missingImage = await call(null);
  assert.equal(missingImage.status, 400);

  const invalidForm = new FormData();
  invalidForm.append('image', new Blob([png], { type: 'application/pdf' }), 'document.pdf');
  assert.equal((await call(invalidForm)).status, 415);
  const largeForm = new FormData();
  largeForm.append('image', new Blob([Buffer.alloc(SKIN_UPLOAD_MAX_BYTES + 1)], { type: 'image/png' }), 'large.png');
  assert.equal((await call(largeForm)).status, 413);

});
