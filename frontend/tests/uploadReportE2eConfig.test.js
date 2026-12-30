import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'browser/upload-report.browser.mjs'), 'utf8');

test('Upload Report browser harness requires guarded mode, exact disposable URI, local URLs, and backend handshake before writes', () => {
  assert.match(source, /validateE2eMongoConfig\(\{ mode: process\.env\.E2E_TEST_MODE, uri: process\.env\.MONGO_URI, atlasHost: process\.env\.E2E_ATLAS_HOST, username: process\.env\.E2E_MONGO_USERNAME \}\)/);
  assert.match(source, /safeOrigin\(APP_URL, 'localhost', '5175'\)/);
  assert.match(source, /safeOrigin\(API_URL, '127\.0\.0\.1', '5010'\)/);
  assert.ok(source.indexOf("fetch(`${API_URL}/health`)") < source.indexOf('await register(primary)'), 'guard handshake occurs before account creation');
  assert.ok(source.indexOf("fetch(`${API_URL}/ready`)") < source.indexOf('await register(primary)'), 'database readiness is checked before account creation');
});

test('browser E2E scope uses synthetic Upload Report flows and contains no Research Predictions paths', () => {
  for (const route of ['/upload', '/reports/upload', '/history', '/reports/']) assert.ok(source.includes(route), route);
  assert.match(source, /SYNTHETIC LAB/);
  assert.doesNotMatch(source, /research-predictions|Research Predictions|ml-service|model checkpoint/i);
});
