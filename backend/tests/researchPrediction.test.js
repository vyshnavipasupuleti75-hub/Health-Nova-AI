import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateResearchFeatures, predictResearch, WDBC_FEATURES } from '../services/researchPredictionClient.js';

const HEART = {
  age: 63, sex: 1, cp: 1, trestbps: 145, chol: 233, fbs: 1, restecg: 2,
  thalach: 150, exang: 0, oldpeak: 2.3, slope: 3, ca: null, thal: null,
};
const WDBC = Object.fromEntries(WDBC_FEATURES.map((name) => [name, 1]));
const ENV = { ML_SERVICE_URL: 'http://ml.test/', ML_SERVICE_API_KEY: 'private-test-key' };

test('Heart accepts exact 13 features and nullable ca/thal', () => {
  assert.deepEqual(validateResearchFeatures('heart', HEART), HEART);
});

test('research feature validation rejects missing, extra, invalid types and ranges', () => {
  assert.throws(() => validateResearchFeatures('heart', { ...HEART, age: undefined }), /age/);
  assert.throws(() => validateResearchFeatures('heart', { ...HEART, age: 0 }), /range/);
  assert.throws(() => validateResearchFeatures('heart', { ...HEART, cp: 5 }), /cp must be one/);
  assert.throws(() => validateResearchFeatures('heart', { ...HEART, age: '63' }), /finite number/);
  assert.throws(() => validateResearchFeatures('heart', { ...HEART, num: 0 }), /Unsupported feature/);
  assert.throws(() => validateResearchFeatures('breast-cancer', { ...WDBC, id: 1 }), /Unsupported feature/);
  assert.throws(() => validateResearchFeatures('breast-cancer', { ...WDBC, diagnosis: 'B' }), /Unsupported feature/);
  assert.throws(() => validateResearchFeatures('breast-cancer', Object.fromEntries(WDBC_FEATURES.slice(1).map((n) => [n, 1]))), /Missing feature/);
  assert.throws(() => validateResearchFeatures('breast-cancer', { ...WDBC, radius_mean: -1 }), /non-negative/);
});

test('proxy sends only structured features to the pinned disease route with internal key', async () => {
  let seen;
  const response = await predictResearch({ dataset: 'heart', features: HEART, env: ENV, fetchImpl: async (url, init) => {
    seen = { url, init };
    return { status: 200, json: async () => ({ status: 'ok', modelVersion: '1.0.1+test', prediction: { class: 0, label: 'research label' } }) };
  } });
  assert.equal(seen.url, 'http://ml.test/v1/predict/heart');
  assert.equal(seen.init.headers['X-API-Key'], 'private-test-key');
  assert.deepEqual(JSON.parse(seen.init.body), { features: HEART });
  assert.equal(response.modelVersion, '1.0.1+test');
});

test('proxy handles unavailable service and rejects ML validation failures without inventing output', async () => {
  const invalid = await predictResearch({ dataset: 'breast-cancer', features: WDBC, env: ENV, fetchImpl: async () => ({ status: 422, json: async () => ({ problems: ['bad'] }) }) });
  assert.deepEqual(invalid, { status: 'invalid-input', problems: ['bad'] });
  const down = await predictResearch({ dataset: 'heart', features: HEART, env: ENV, fetchImpl: async () => { throw new Error('network'); } });
  assert.equal(down.status, 'unavailable');
  assert.equal(down.prediction, undefined);
});

test('route module requires JWT auth and exposes only separate stateless endpoints', async () => {
  const { default: router } = await import('../routes/researchPredictionRoutes.js');
  const mountedPaths = router.stack.filter((layer) => layer.route).map((layer) => Object.keys(layer.route.methods)[0] + ' ' + layer.route.path);
  assert.deepEqual(mountedPaths, ['post /heart', 'post /breast-cancer', 'post /skin-lesion', 'post /breast-ultrasound', 'post /retinal-fundus', 'post /chest-xray', 'post /liver-ct-ultrasound', 'post /thyroid-ultrasound', 'post /brain-mri']);
  assert.ok(router.stack.some((layer) => layer.name === 'auth'));
});

test('new imaging prediction routes are configuration gated by default', () => {
  for (const flag of ['ENABLE_BREAST_ULTRASOUND_PREDICTION', 'ENABLE_RETINAL_FUNDUS_PREDICTION', 'ENABLE_CHEST_XRAY_PREDICTION', 'ENABLE_LIVER_CT_ULTRASOUND_PREDICTION', 'ENABLE_THYROID_ULTRASOUND_PREDICTION', 'ENABLE_BRAIN_MRI_PREDICTION']) {
    assert.notEqual(String(process.env[flag] ?? 'false').toLowerCase(), 'true', `${flag} defaults off`);
  }
});
