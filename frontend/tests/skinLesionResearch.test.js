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
globalThis.File = dom.window.File;
globalThis.FormData = dom.window.FormData;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: dom.window.localStorage });

const { cleanup, fireEvent, render, screen, waitFor } = await import('@testing-library/react');
const RESULT = {
  status: 'ok',
  modelName: 'HAM10000 seven-class MobileNetV2',
  modelVersion: 'ham10000-mobilenetv2-e1-epoch8',
  checkpointSha256: '70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229',
  prediction: { class: 'MEL', label: 'Melanoma' },
  researchScore: 0.6132,
  scoreMeaning: 'Raw uncalibrated softmax model score; not a clinical probability.',
  clinicalValidation: false,
  disclaimer: 'Research-only output from a model that is not clinically validated. It does not confirm or rule out cancer and is not a diagnosis. Consult a qualified clinician for medical interpretation.',
};

let vite;
let api;
let Page;
let service;
let originalAdapter;
let originalCreateObjectURL;
let originalRevokeObjectURL;
let nextObjectUrl = 0;

before(async () => {
  originalCreateObjectURL = URL.createObjectURL;
  originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = () => `blob:skin-test-${++nextObjectUrl}`;
  URL.revokeObjectURL = () => {};
  vite = await createServer({ configFile: path.join(here, '../vite.config.js'), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  api = (await vite.ssrLoadModule('/src/services/api.js')).default;
  Page = (await vite.ssrLoadModule('/src/pages/ResearchPredictions/SkinLesionResearch.jsx')).default;
  service = await vite.ssrLoadModule('/src/services/skinLesionResearch.js');
  originalAdapter = api.defaults.adapter;
});

afterEach(() => {
  cleanup();
  if (api) api.defaults.adapter = originalAdapter;
  localStorage.clear();
});

after(async () => {
  if (vite) await vite.close();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  dom.window.close();
});

function renderPage() {
  return render(React.createElement(MemoryRouter, null, React.createElement(Page)));
}

function imageFile(name = 'lesion.jpg', type = 'image/jpeg', contents = 'synthetic image bytes') {
  return new File([contents], name, { type });
}

function successfulAdapter(requests = []) {
  return async (config) => {
    requests.push(config);
    return { data: RESULT, status: 200, statusText: 'OK', headers: {}, config };
  };
}

test('selection validation accepts JPEG/PNG and rejects empty, unsupported and over-10-MiB files', () => {
  assert.equal(service.validateSkinImageSelection(imageFile('lesion.jpg', 'image/jpeg')), null);
  assert.equal(service.validateSkinImageSelection(imageFile('lesion.png', 'image/png')), null);
  assert.match(service.validateSkinImageSelection(imageFile('report.pdf', 'application/pdf')), /JPEG or PNG/);
  assert.match(service.validateSkinImageSelection(imageFile('empty.png', 'image/png', '')), /empty/);
  const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' });
  assert.match(service.validateSkinImageSelection(large), /10 MiB/);
});

test('selecting a supported image shows a preview and replacement/removal clear the selected image', () => {
  renderPage();
  const input = screen.getByLabelText(/select jpeg or png image/i);
  fireEvent.change(input, { target: { files: [imageFile('first.jpg')] } });
  assert.equal(screen.getByAltText(/preview of selected skin image/i).getAttribute('src'), 'blob:skin-test-1');
  assert.match(screen.getByText('first.jpg').textContent, /first\.jpg/);

  fireEvent.change(input, { target: { files: [imageFile('replacement.png', 'image/png')] } });
  assert.equal(screen.getByAltText(/preview of selected skin image/i).getAttribute('src'), 'blob:skin-test-2');
  assert.ok(screen.getByText('replacement.png'));
  fireEvent.click(screen.getByRole('button', { name: /remove image and result/i }));
  assert.equal(screen.queryByAltText(/preview of selected skin image/i), null);
  assert.equal(screen.getByRole('button', { name: /run research image analysis/i }).disabled, true);
});

test('unsupported and oversized selections are rejected without submitting', () => {
  const requests = [];
  api.defaults.adapter = successfulAdapter(requests);
  renderPage();
  const input = screen.getByLabelText(/select jpeg or png image/i);
  fireEvent.change(input, { target: { files: [imageFile('scan.pdf', 'application/pdf')] } });
  assert.match(screen.getByRole('alert').textContent, /JPEG or PNG/);
  assert.equal(screen.queryByAltText(/preview of selected skin image/i), null);
  const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.jpg', { type: 'image/jpeg' });
  fireEvent.change(input, { target: { files: [large] } });
  assert.match(screen.getByRole('alert').textContent, /10 MiB/);
  assert.equal(requests.length, 0);
});

test('authenticated submission uses multipart image, shows loading, and renders the validated research result', async () => {
  const requests = [];
  api.defaults.adapter = async (config) => new Promise((resolve) => {
    requests.push(config);
    setTimeout(() => resolve({ data: RESULT, status: 200, statusText: 'OK', headers: {}, config }), 20);
  });
  localStorage.setItem('token', 'synthetic-ui-test-token');
  renderPage();
  fireEvent.change(screen.getByLabelText(/select jpeg or png image/i), { target: { files: [imageFile()] } });
  fireEvent.click(screen.getByRole('button', { name: /run research image analysis/i }));
  assert.ok(screen.getByRole('button', { name: /analyzing image/i }));
  const result = await screen.findByRole('region', { name: /skin image research result/i });
  assert.match(result.textContent, /MEL — Melanoma/);
  assert.match(result.textContent, /0\.6132/);
  assert.match(result.textContent, /ham10000-mobilenetv2-e1-epoch8/);
  assert.match(result.textContent, /70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229/);
  assert.match(result.textContent, /clinical validationfalse/i);
  assert.match(result.textContent, /not clinically validated/i);
  assert.match(result.textContent, /does not confirm or rule out cancer/i);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/research-predictions/skin-lesion');
  assert.equal(requests[0].headers.get('Authorization'), 'Bearer synthetic-ui-test-token');
  assert.equal(requests[0].data.get('image').name, 'lesion.jpg');
  assert.equal(localStorage.getItem('skinLesionResult'), null);
  fireEvent.click(screen.getByRole('button', { name: /clear image and result/i }));
  assert.equal(screen.queryByRole('region', { name: /skin image research result/i }), null);
});

test('unauthenticated and unavailable API errors show safe errors and no result', async () => {
  api.defaults.adapter = async (config) => {
    const error = new Error('mock request error');
    error.config = config;
    error.response = { status: 401, data: { message: 'JWT details must not be rendered' }, headers: {}, config };
    throw error;
  };
  renderPage();
  fireEvent.change(screen.getByLabelText(/select jpeg or png image/i), { target: { files: [imageFile()] } });
  fireEvent.click(screen.getByRole('button', { name: /run research image analysis/i }));
  const alert = await screen.findByRole('alert');
  assert.match(alert.textContent, /Sign-in required/);
  assert.doesNotMatch(alert.textContent, /JWT details/);
  assert.equal(screen.queryByRole('region', { name: /skin image research result/i }), null);

  api.defaults.adapter = async (config) => {
    const error = new Error('upstream details');
    error.config = config;
    error.response = { status: 503, data: { message: 'private FastAPI address' }, headers: {}, config };
    throw error;
  };
  fireEvent.change(screen.getByLabelText(/select jpeg or png image/i), { target: { files: [imageFile('retry.png', 'image/png')] } });
  fireEvent.click(screen.getByRole('button', { name: /run research image analysis/i }));
  const unavailable = await screen.findByRole('alert');
  await waitFor(() => assert.match(unavailable.textContent, /Research service unavailable/));
  assert.doesNotMatch(unavailable.textContent, /private FastAPI address|upstream details/);
});

test('an invalid success payload is withheld instead of displayed as a model prediction', async () => {
  api.defaults.adapter = async (config) => ({ data: { ...RESULT, clinicalValidation: true }, status: 200, statusText: 'OK', headers: {}, config });
  renderPage();
  fireEvent.change(screen.getByLabelText(/select jpeg or png image/i), { target: { files: [imageFile()] } });
  fireEvent.click(screen.getByRole('button', { name: /run research image analysis/i }));
  const alert = await screen.findByRole('alert');
  assert.match(alert.textContent, /could not be verified/i);
  assert.equal(screen.queryByRole('region', { name: /skin image research result/i }), null);
});
