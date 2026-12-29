import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRateLimiter } from '../middleware/rateLimit.js';
import errorHandler from '../middleware/errorHandler.js';

test('rate limiter allows the configured request count and then returns 429', () => {
  let time = 1000;
  const limit = createRateLimiter({ windowMs: 1000, max: 2, now: () => time });
  const invoke = () => {
    let status;
    let payload;
    const headers = {};
    const res = { setHeader: (k, v) => { headers[k] = v; }, status: value => { status = value; return res; }, json: value => { payload = value; } };
    let proceeded = false;
    limit({ ip: 'synthetic-client' }, res, () => { proceeded = true; });
    return { status, payload, headers, proceeded };
  };
  assert.equal(invoke().proceeded, true);
  assert.equal(invoke().proceeded, true);
  const blocked = invoke();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.payload.code, 'RATE_LIMITED');
  assert.equal(blocked.headers['Retry-After'], '1');
  time += 1000;
  assert.equal(invoke().proceeded, true);
});

test('unexpected server errors return a generic message without leaking the exception', () => {
  let status;
  let body;
  const res = { status: value => { status = value; return res; }, json: value => { body = value; } };
  const oldError = console.error;
  console.error = () => {};
  try { errorHandler(new Error('private database connection string'), { method: 'GET', originalUrl: '/api/test' }, res, () => {}); }
  finally { console.error = oldError; }
  assert.equal(status, 500);
  assert.equal(body.message, 'Server error. Please try again later.');
  assert.doesNotMatch(JSON.stringify(body), /private database/);
});

test('sensitive files have no public static mount and file routes are behind auth', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [server, reports, users, controller] = await Promise.all([
    readFile(path.join(root, 'server.js'), 'utf8'),
    readFile(path.join(root, 'routes/reportRoutes.js'), 'utf8'),
    readFile(path.join(root, 'routes/userRoutes.js'), 'utf8'),
    readFile(path.join(root, 'controllers/reportController.js'), 'utf8'),
  ]);
  assert.doesNotMatch(server, /express\.static\([^\n]*uploads/);
  assert.match(reports, /router\.use\(auth\)/);
  assert.match(reports, /router\.get\('\/:id\/file',\s*downloadReportFile\)/);
  assert.match(users, /router\.use\(auth\)/);
  assert.match(users, /router\.get\('\/profile-picture',getProfilePicture\)/);
  assert.match(controller, /findOne\(\{_id:req\.params\.id,user:req\.user\._id\}\)/);
});
