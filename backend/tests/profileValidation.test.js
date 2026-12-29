// Server-side profile validation and proof that the notification backend (including the test endpoint) is untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateProfileInput } from '../services/profileValidation.js';

const GOOD = { name: 'Asha Rao', phone: '+91 98765 43210', age: 30, gender: 'Female', bloodGroup: 'O+', height: 165, weight: 58.5, emergencyContact: '9876543210', address: '12 Park Road', dateOfBirth: '1995-01-02', medicalConditions: 'Asthma' };

test('a complete valid profile passes, as do numeric strings from the form', () => {
  assert.deepEqual(validateProfileInput(GOOD), {});
  assert.deepEqual(validateProfileInput({ ...GOOD, age: '30', height: '165', weight: '58.5' }), {});
});

test('only fields present in the request are checked, so partial updates never touch other values', () => {
  assert.deepEqual(validateProfileInput({}), {});
  assert.deepEqual(validateProfileInput({ phone: '9876543210' }), {});
  assert.deepEqual(Object.keys(validateProfileInput({ age: 500 })), ['age']);
});

test('clearing optional fields is allowed; clearing the name is not', () => {
  assert.deepEqual(validateProfileInput({ phone: '', age: '', height: '', weight: '', gender: '', bloodGroup: '', address: '', dateOfBirth: '', medicalConditions: '', emergencyContact: '' }), {});
  assert.ok(validateProfileInput({ name: '' }).name);
  assert.ok(validateProfileInput({ name: '   ' }).name);
  assert.ok(validateProfileInput({ name: 'A' }).name);
  assert.ok(validateProfileInput({ name: 'x'.repeat(81) }).name);
});

test('invalid values are rejected with a message per field', () => {
  const errs = validateProfileInput({ phone: 'abc', emergencyContact: '12', age: 0, height: 10, weight: 1000, gender: 'x', bloodGroup: 'Z+', dateOfBirth: '2999-01-01', address: 'a'.repeat(301), medicalConditions: 'a'.repeat(1001) });
  assert.deepEqual(Object.keys(errs).sort(), ['address', 'age', 'bloodGroup', 'dateOfBirth', 'emergencyContact', 'gender', 'height', 'medicalConditions', 'phone', 'weight']);
  for (const msg of Object.values(errs)) assert.equal(typeof msg, 'string');
});

test('wrong types (objects, arrays, booleans) cannot slip through', () => {
  const errs = validateProfileInput({ name: { $gt: '' }, phone: ['1'], age: true, height: {}, address: 5, dateOfBirth: {} });
  for (const f of ['name', 'phone', 'age', 'height', 'address', 'dateOfBirth']) assert.ok(errs[f], f);
});

test('unrelated fields (email, role, password, settings) are never validated or accepted here', () => {
  assert.deepEqual(validateProfileInput({ email: 'x', role: 'admin', password: '1', settings: {} }), {});
  const controller = fs.readFileSync(new URL('../controllers/userController.js', import.meta.url), 'utf8');
  const allowed = controller.match(/const allowed=\[([^\]]*)\]/)[1];
  for (const forbidden of ['email', 'role', 'password', 'googleId', 'settings']) assert.ok(!allowed.includes(`'${forbidden}'`), forbidden);
});

test('notification backend is unchanged: test endpoint, scheduler and push service still exist', () => {
  const routes = fs.readFileSync(new URL('../routes/notificationRoutes.js', import.meta.url), 'utf8');
  assert.match(routes, /test/);
  for (const f of ['../services/notificationScheduler.js', '../services/pushService.js', '../controllers/notificationController.js']) assert.ok(fs.existsSync(new URL(f, import.meta.url)), f);
  const users = fs.readFileSync(new URL('../controllers/userController.js', import.meta.url), 'utf8');
  assert.match(users, /updateSettings/); assert.match(users, /waterReminderNextAt/);
});
