import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { JSDOM } from 'jsdom';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: dom.window.localStorage });

const { cleanup, fireEvent, render, screen, waitFor } = await import('@testing-library/react');

const HEART_VALUES = {
  age: '63', sex: '1', cp: '1', trestbps: '145', chol: '233', fbs: '1', restecg: '2',
  thalach: '150', exang: '0', oldpeak: '2.3', slope: '3', ca: '', thal: '',
};
const WDBC_VALUES = Object.fromEntries([
  'radius', 'texture', 'perimeter', 'area', 'smoothness', 'compactness', 'concavity', 'concave_points', 'symmetry', 'fractal_dimension',
].flatMap((measure) => ['mean', 'se', 'worst'].map((stat) => [`${measure}_${stat}`, '1.25'])));
const FIXTURE_RESULT = {
  status: 'ok',
  modelName: 'Synthetic test fixture',
  modelVersion: '1.0.1+interaction-test',
  prediction: { class: 1, label: 'Synthetic research result' },
  researchScore: 0.7312,
  scoreMeaning: 'Uncalibrated research-model score; not a clinical probability, diagnosis, or assurance that disease is absent.',
  limitations: ['Synthetic fixture only.'],
  disclaimer: 'Educational research output only. Not a diagnosis and not clinically validated.',
};

let vite;
let api;
let HeartForm;
let BreastCancerForm;
let originalAdapter;

before(async () => {
  vite = await createServer({
    configFile: path.join(here, '../vite.config.js'),
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  api = (await vite.ssrLoadModule('/src/services/api.js')).default;
  HeartForm = (await vite.ssrLoadModule('/src/pages/ResearchPredictions/HeartResearchPrediction.jsx')).default;
  BreastCancerForm = (await vite.ssrLoadModule('/src/pages/ResearchPredictions/BreastCancerResearchPrediction.jsx')).default;
  originalAdapter = api.defaults.adapter;
});

afterEach(() => {
  cleanup();
  if (api) api.defaults.adapter = originalAdapter;
  localStorage.clear();
});

after(async () => {
  if (vite) await vite.close();
  dom.window.close();
});

function setFormValues(values) {
  for (const [name, value] of Object.entries(values)) {
    const field = document.getElementById(`research-${name}`);
    assert.ok(field, `expected field ${name} to be rendered`);
    fireEvent.change(field, { target: { value } });
  }
}

function renderForm(Form) {
  return render(React.createElement(
    MemoryRouter,
    null,
    React.createElement(Form),
  ));
}

function successfulAdapter(requests) {
  return async (config) => {
    requests.push(config);
    return {
      data: FIXTURE_RESULT,
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };
}

function failedAdapter(status, data) {
  return async (config) => {
    const response = { data, status, statusText: 'Mock failure', headers: {}, config };
    const error = new Error('Mocked request failure');
    error.config = config;
    error.response = response;
    error.code = status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST';
    throw error;
  };
}

test('Heart form submits through the mocked API and renders the research result', async () => {
  const requests = [];
  api.defaults.adapter = successfulAdapter(requests);
  localStorage.setItem('token', 'synthetic-ui-test-token');
  renderForm(HeartForm);
  setFormValues(HEART_VALUES);
  fireEvent.click(screen.getByRole('button', { name: /run research prediction/i }));

  const result = await screen.findByRole('status');
  assert.ok(result.textContent.includes('Synthetic research result'));
  assert.ok(result.textContent.includes('1.0.1+interaction-test'));
  assert.ok(result.textContent.includes('0.7312'));
  assert.ok(result.textContent.includes('Research score'));
  assert.ok(result.textContent.includes('uncalibrated'));
  assert.ok(result.textContent.includes('not a clinical probability'));
  assert.ok(result.textContent.includes('Synthetic fixture only.'));
  assert.ok(result.textContent.includes('Educational research output only.'));
  assert.match(result.textContent, /not a diagnosis/i);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/research-predictions/heart');
  assert.equal(requests[0].headers.get('Authorization'), 'Bearer synthetic-ui-test-token');
  assert.equal(JSON.parse(requests[0].data).features.ca, null);
});

test('Breast Cancer form submits through the mocked API and renders the research result', async () => {
  const requests = [];
  api.defaults.adapter = successfulAdapter(requests);
  localStorage.setItem('token', 'synthetic-ui-test-token');
  renderForm(BreastCancerForm);
  setFormValues(WDBC_VALUES);
  fireEvent.click(screen.getByRole('button', { name: /run research prediction/i }));

  const result = await screen.findByRole('status');
  assert.ok(result.textContent.includes('Synthetic research result'));
  assert.ok(result.textContent.includes('1.0.1+interaction-test'));
  assert.ok(result.textContent.includes('0.7312'));
  assert.ok(result.textContent.includes('Research score'));
  assert.ok(result.textContent.includes('uncalibrated'));
  assert.ok(result.textContent.includes('not a clinical probability'));
  assert.ok(result.textContent.includes('Synthetic fixture only.'));
  assert.ok(result.textContent.includes('Educational research output only.'));
  assert.match(result.textContent, /not a diagnosis/i);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/research-predictions/breast-cancer');
  assert.equal(requests[0].headers.get('Authorization'), 'Bearer synthetic-ui-test-token');
  assert.equal(Object.keys(JSON.parse(requests[0].data).features).length, 30);
});

const errorCases = [
  { name: '401 authentication', status: 401, data: { message: 'expired session' }, title: 'Sign-in required', message: /sign in again/i },
  { name: '422 validation', status: 422, data: { problems: ['Mock feature rejected.'] }, title: 'Input not accepted', message: /Mock feature rejected\./ },
  { name: '500 server', status: 500, data: { message: 'Mock prediction service failure.' }, title: 'Prediction service unavailable', message: /Mock prediction service failure\./ },
  { name: 'network', network: true, title: 'Connection problem', message: /Could not reach Health-Nova-AI/ },
];

for (const FormCase of [
  { disease: 'Heart', component: 'heart', values: HEART_VALUES },
  { disease: 'Breast Cancer', component: 'breast-cancer', values: WDBC_VALUES },
]) {
  for (const errorCase of errorCases) {
    test(`${FormCase.disease} form renders ${errorCase.name} errors`, async () => {
      const Form = FormCase.component === 'heart' ? HeartForm : BreastCancerForm;
      api.defaults.adapter = errorCase.network
        ? async () => { const error = new Error('mock network failure'); error.code = 'ERR_NETWORK'; throw error; }
        : failedAdapter(errorCase.status, errorCase.data);
      renderForm(Form);
      setFormValues(FormCase.values);
      fireEvent.click(screen.getByRole('button', { name: /run research prediction/i }));

      const alert = await screen.findByRole('alert');
      await waitFor(() => assert.ok(alert.textContent.includes(errorCase.title)));
      assert.match(alert.textContent, errorCase.message);
      assert.equal(screen.queryByRole('status'), null);
    });
  }
}
