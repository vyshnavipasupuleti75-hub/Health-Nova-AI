import test from 'node:test';
import assert from 'node:assert/strict';
import readinessRoutes, { createReadinessHandler } from '../routes/readinessRoutes.js';

const cases = [
  { readyState: 0, database: 'disconnected', statusCode: 503, status: 'not-ready' },
  { readyState: 1, database: 'connected', statusCode: 200, status: 'ready' },
  { readyState: 2, database: 'connecting', statusCode: 503, status: 'not-ready' },
  { readyState: 3, database: 'disconnecting', statusCode: 503, status: 'not-ready' },
];

for (const expected of cases) {
  test(`readiness reports Mongoose state ${expected.readyState} as ${expected.database}`, () => {
    const connection = { readyState: expected.readyState };
    let responseStatus;
    let responseBody;
    const res = {
      status(value) { responseStatus = value; return this; },
      json(value) { responseBody = value; return this; },
    };

    createReadinessHandler(connection)({}, res);

    assert.equal(responseStatus, expected.statusCode);
    assert.deepEqual(responseBody, { status: expected.status, database: expected.database });
    assert.doesNotMatch(JSON.stringify(responseBody), /mongodb(?:\+srv)?:\/\/|password|credential|driver error/i);
  });
}

test('readiness router exposes GET /ready', () => {
  const route = readinessRoutes.stack.find((layer) => layer.route?.path === '/ready');
  assert.ok(route);
  assert.equal(route.route.methods.get, true);
});
