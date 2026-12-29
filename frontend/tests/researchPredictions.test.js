import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import api from '../src/services/api.js';
import {
  HEART_FIELD_CATEGORIES, HEART_FIELD_RANGES, WDBC_FEATURES,
  predictBreastCancer, predictHeartDisease, researchPredictionError, validateResearchFeatures,
} from '../src/services/researchPredictions.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const heartValues = {
  age: '63', sex: '1', cp: '1', trestbps: '145', chol: '233', fbs: '1', restecg: '2',
  thalach: '150', exang: '0', oldpeak: '2.3', slope: '3', ca: '', thal: '',
};
const wdbcValues = Object.fromEntries(WDBC_FEATURES.map((name) => [name, '1.25']));

test('Heart form accepts 13 exact features and converts optional ca/thal blanks to null', () => {
  const result = validateResearchFeatures('heart', heartValues);
  assert.deepEqual(result.errors, {});
  assert.equal(Object.keys(result.features).length, 13);
  assert.equal(result.features.ca, null);
  assert.equal(result.features.thal, null);
  assert.equal(result.features.age, 63);
  assert.deepEqual(Object.keys(HEART_FIELD_CATEGORIES), ['sex', 'cp', 'fbs', 'restecg', 'exang', 'slope', 'ca', 'thal']);
  assert.deepEqual(Object.keys(HEART_FIELD_RANGES), ['age', 'trestbps', 'chol', 'thalach', 'oldpeak']);
});

test('Heart form rejects missing values, invalid ranges, types, categorical values, and unknown features', () => {
  assert.ok(validateResearchFeatures('heart', { ...heartValues, age: '' }).errors.age);
  assert.ok(validateResearchFeatures('heart', { ...heartValues, age: '121' }).errors.age);
  assert.ok(validateResearchFeatures('heart', { ...heartValues, age: 'not-a-number' }).errors.age);
  assert.ok(validateResearchFeatures('heart', { ...heartValues, cp: '5' }).errors.cp);
  assert.match(validateResearchFeatures('heart', { ...heartValues, num: '1' }).errors.form, /Unsupported feature/);
});

test('WDBC form requires exactly 30 numeric, non-negative measurements and rejects non-tabular fields', () => {
  const result = validateResearchFeatures('breast-cancer', wdbcValues);
  assert.deepEqual(result.errors, {});
  assert.equal(Object.keys(result.features).length, 30);
  assert.deepEqual(Object.keys(result.features), WDBC_FEATURES);
  assert.ok(validateResearchFeatures('breast-cancer', { ...wdbcValues, radius_mean: '' }).errors.radius_mean);
  assert.ok(validateResearchFeatures('breast-cancer', { ...wdbcValues, radius_mean: '-1' }).errors.radius_mean);
  assert.match(validateResearchFeatures('breast-cancer', { ...wdbcValues, id: '123' }).errors.form, /Unsupported feature/);
  assert.match(validateResearchFeatures('breast-cancer', { ...wdbcValues, diagnosis: 'M' }).errors.form, /Unsupported feature/);
  assert.match(validateResearchFeatures('breast-cancer', { ...wdbcValues, image: 'data' }).errors.form, /Unsupported feature/);
});

test('authenticated API services call the two backend routes and return the response schema', async () => {
  const originalAdapter = api.defaults.adapter;
  const originalStorage = globalThis.localStorage;
  const requests = [];
  globalThis.localStorage = { getItem: (key) => key === 'token' ? 'test-jwt-token' : null, removeItem() {} };
  api.defaults.adapter = async (config) => {
    requests.push(config);
    return {
      data: { status: 'ok', modelName: 'Research model', modelVersion: '1.0.1+test', prediction: { class: 1, label: 'research label' }, researchScore: 0.61, scoreMeaning: 'Uncalibrated research-model score.', limitations: ['Research only'], disclaimer: 'Not a diagnosis.' },
      status: 200, statusText: 'OK', headers: {}, config,
    };
  };
  try {
    const heart = await predictHeartDisease(validateResearchFeatures('heart', heartValues).features);
    const wdbc = await predictBreastCancer(validateResearchFeatures('breast-cancer', wdbcValues).features);
    assert.equal(heart.data.status, 'ok');
    assert.equal(heart.data.prediction.label, 'research label');
    assert.equal(requests[0].url, '/research-predictions/heart');
    assert.equal(requests[1].url, '/research-predictions/breast-cancer');
    for (const config of requests) assert.equal(config.headers.get('Authorization'), 'Bearer test-jwt-token');
    assert.equal(JSON.parse(requests[0].data).features.ca, null);
    assert.equal(Object.keys(JSON.parse(requests[1].data).features).length, 30);
  } finally {
    api.defaults.adapter = originalAdapter;
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});

test('form request errors map to validation, authentication, network and server states', () => {
  assert.equal(researchPredictionError({ response: { status: 422, data: { problems: ['bad feature'] } } }).title, 'Input not accepted');
  assert.equal(researchPredictionError({ response: { status: 401 } }).title, 'Sign-in required');
  assert.equal(researchPredictionError({ response: { status: 503 } }).title, 'Prediction service unavailable');
  assert.equal(researchPredictionError({ code: 'ERR_NETWORK' }).title, 'Connection problem');
});

test('both forms render their complete accessible field sets and the shared result/error states', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(here, '../vite.config.js'), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  try {
    const heartModule = await server.ssrLoadModule('/src/pages/ResearchPredictions/HeartResearchPrediction.jsx');
    const breastModule = await server.ssrLoadModule('/src/pages/ResearchPredictions/BreastCancerResearchPrediction.jsx');
    const heartMarkup = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(heartModule.default)));
    const breastMarkup = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(breastModule.default)));
    assert.equal((heartMarkup.match(/type="number"/g) || []).length, 5);
    assert.equal((heartMarkup.match(/<select/g) || []).length, 8);
    assert.equal((breastMarkup.match(/type="number"/g) || []).length, 30);
    assert.match(heartMarkup, /Heart Disease Research Prediction/);
    assert.match(breastMarkup, /Breast Cancer Research Prediction/);
    assert.match(heartMarkup, /aria-label="Research prediction safety notice"/);
    assert.match(breastMarkup, /not clinically validated/);
  } finally { await server.close(); }

  const formSource = fs.readFileSync(path.join(here, '../src/pages/ResearchPredictions/ResearchPredictionForm.jsx'), 'utf8');
  assert.match(formSource, /status === 'loading'/);
  assert.match(formSource, /status === 'success'/);
  assert.match(formSource, /status === 'error'/);
  assert.match(formSource, /researchScore/);
  assert.match(formSource, /scoreMeaning/);
  assert.match(formSource, /result\.limitations/);
  assert.match(formSource, /result\.disclaimer/);
  assert.match(formSource, /type="submit"/);
});

test('dashboard routes and navigation expose research separately from upload, report analysis and chatbot', () => {
  const app = fs.readFileSync(path.join(here, '../src/App.jsx'), 'utf8');
  const layout = fs.readFileSync(path.join(here, '../src/layouts/DashboardLayout.jsx'), 'utf8');
  const upload = fs.readFileSync(path.join(here, '../src/pages/Upload/Upload.jsx'), 'utf8');
  const skinPage = fs.readFileSync(path.join(here, '../src/pages/ResearchPredictions/SkinLesionResearch.jsx'), 'utf8');
  const chat = fs.readFileSync(path.join(here, '../src/components/ChatPanel.jsx'), 'utf8');
  assert.match(app, /path="\/research-predictions\/heart"/);
  assert.match(app, /path="\/research-predictions\/breast-cancer"/);
  assert.match(app, /path="\/research-predictions\/skin-lesion"/);
  assert.match(layout, /'Research Predictions'/);
  assert.doesNotMatch(upload, /research-predictions/);
  assert.doesNotMatch(skinPage, /uploadReport|\/reports\/upload/);
  assert.doesNotMatch(chat, /research-predictions/);
});
