import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { E2E_DATABASE_NAME, E2E_DATABASE_USERNAME, validateE2eMongoConfig } from '../e2e/safetyGuard.js';

const ATLAS_HOST = 'cluster0.synthetic.mongodb.net';
const atlasUri = (host = ATLAS_HOST, database = E2E_DATABASE_NAME, user = E2E_DATABASE_USERNAME, options = 'retryWrites=true&w=majority&appName=HealthNova-E2E') =>
  `mongodb+srv://${encodeURIComponent(user)}:placeholder@${host}/${database}${options ? `?${options}` : ''}`;
const config = (overrides = {}) => ({ mode: '1', uri: atlasUri(), atlasHost: ATLAS_HOST, username: E2E_DATABASE_USERNAME, ...overrides });

test('accepts an Atlas SRV URI only for the approved host, disposable database, and dedicated username', () => {
  assert.deepEqual(validateE2eMongoConfig(config()), { database: E2E_DATABASE_NAME, host: ATLAS_HOST, username: E2E_DATABASE_USERNAME });
});

test('refuses missing, disabled, or unexpected E2E mode and missing required Atlas settings', () => {
  for (const mode of [undefined, '', '0', 'true', 'yes']) assert.throws(() => validateE2eMongoConfig(config({ mode })), /E2E_TEST_MODE/);
  assert.throws(() => validateE2eMongoConfig(config({ uri: undefined })), /explicit disposable E2E Atlas URI/);
  assert.throws(() => validateE2eMongoConfig(config({ atlasHost: undefined })), /specific approved MongoDB Atlas host/);
  assert.throws(() => validateE2eMongoConfig(config({ username: undefined })), /dedicated E2E Atlas database username/);
});

test('rejects wrong, malformed, remote non-Atlas, and mismatched Atlas hosts', () => {
  assert.throws(() => validateE2eMongoConfig(config({ atlasHost: 'cluster.example.com' })), /approved MongoDB Atlas host/);
  assert.throws(() => validateE2eMongoConfig(config({ uri: atlasUri('other.synthetic.mongodb.net') })), /does not match the approved Atlas host/);
  assert.throws(() => validateE2eMongoConfig(config({ uri: 'mongodb://127.0.0.1:27018/healthnova_e2e_disposable' })), /Atlas mongodb\+srv/);
  assert.throws(() => validateE2eMongoConfig(config({ uri: 'mongodb+srv://cluster.remote.example/healthnova_e2e_disposable' })), /does not match the approved Atlas host/);
  assert.throws(() => validateE2eMongoConfig(config({ atlasHost: 'cluster0..mongodb.net' })), /approved MongoDB Atlas host/);
});

test('rejects every database other than the exact disposable E2E database', () => {
  for (const database of ['health_nova_ai', 'admin', 'production', 'healthnova_e2e_disposable_extra']) {
    assert.throws(() => validateE2eMongoConfig(config({ uri: atlasUri(ATLAS_HOST, database) })), /must use database healthnova_e2e_disposable/);
  }
});

test('rejects URI usernames other than the dedicated E2E user and invalid username configuration', () => {
  assert.throws(() => validateE2eMongoConfig(config({ uri: atlasUri(ATLAS_HOST, E2E_DATABASE_NAME, 'production_admin') })), /dedicated database user/);
  assert.throws(() => validateE2eMongoConfig(config({ username: 'production_admin' })), /dedicated E2E Atlas database username/);
  assert.throws(() => validateE2eMongoConfig(config({ uri: `mongodb+srv://${E2E_DATABASE_USERNAME}@${ATLAS_HOST}/${E2E_DATABASE_NAME}` })), /dedicated database user/);
});

test('rejects unapproved, duplicate, and malformed Atlas URI options', () => {
  for (const options of ['replicaSet=prod', 'retryWrites=false', 'w=1', 'retryWrites=true&retryWrites=true', 'appName=other', 'authSource=production']) {
    assert.throws(() => validateE2eMongoConfig(config({ uri: atlasUri(ATLAS_HOST, E2E_DATABASE_NAME, E2E_DATABASE_USERNAME, options) })), /unapproved option/);
  }
  assert.throws(() => validateE2eMongoConfig(config({ uri: `${atlasUri()}#production` })), /fragments are not allowed/);
});

test('backend skips backend/.env entirely in E2E mode and validates before database startup', async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const server = await fs.readFile(path.resolve(here, '../server.js'), 'utf8');
  const initialGuard = server.indexOf('validateE2eMongoConfig({ mode: process.env.E2E_TEST_MODE, uri: process.env.MONGO_URI, atlasHost: process.env.E2E_ATLAS_HOST, username: process.env.E2E_MONGO_USERNAME })');
  const dotenvLoad = server.indexOf('dotenv.config(');
  const databaseConnect = server.indexOf('connectDB();');
  assert.ok(initialGuard >= 0 && initialGuard < dotenvLoad, 'E2E configuration is validated before the normal dotenv branch');
  assert.match(server, /if \(e2eRequested\) \{[\s\S]*?\} else \{\s*dotenv\.config\(\{ path: path\.join\(backendDirectory, '\.env'\) \}\);\s*\}/, 'backend/.env loads only outside E2E mode');
  assert.ok(databaseConnect > initialGuard, 'database connection starts only after guard validation');
  assert.match(server, /e2eTestMode: true, e2eDatabase: 'healthnova_e2e_disposable'/, 'browser preflight can confirm the guarded backend mode');
});
