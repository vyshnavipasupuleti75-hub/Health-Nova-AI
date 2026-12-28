import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validators, validateAll, LIMITS } from '../src/utils/profileValidation.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, '../src', rel), 'utf8');

// ---------------- profile validation ----------------
test('only the full name is required; every other field accepts an empty value', () => {
  assert.notEqual(validators.name(''), true);
  assert.notEqual(validators.name('   '), true);
  assert.notEqual(validators.name('A'), true);
  assert.equal(validators.name('Asha Rao'), true);
  for (const f of ['phone', 'emergencyContact', 'age', 'height', 'weight', 'dateOfBirth', 'gender', 'bloodGroup', 'address', 'medicalConditions']) {
    for (const empty of ['', null, undefined, '  ']) assert.equal(validators[f](empty), true, `${f} accepts empty`);
  }
});

test('phone numbers: formats and digit counts', () => {
  for (const ok of ['+91 98765 43210', '9876543210', '(040) 2345-6789', '+1-202-555-0143']) assert.equal(validators.phone(ok), true, ok);
  for (const bad of ['abc', '12345', '+91 98765 43210 12345 6789', '98765#4321']) assert.notEqual(validators.phone(bad), true, bad);
  assert.match(validators.emergencyContact('abc'), /Emergency contact/);
});

test('age, height and weight enforce numeric ranges', () => {
  assert.equal(validators.age('45'), true); assert.equal(validators.age(45), true);
  assert.match(validators.age('0'), /between 1 and 120/); assert.match(validators.age('121'), /between 1 and 120/);
  assert.match(validators.age('4.5'), /whole number/); assert.match(validators.age('abc'), /must be a number/);
  assert.equal(validators.height('170.5'), true); assert.match(validators.height('20'), /30 and 250/); assert.match(validators.height('300'), /30 and 250/);
  assert.equal(validators.weight('65.2'), true); assert.match(validators.weight('1'), /2 and 500/); assert.match(validators.weight('900'), /2 and 500/);
});

test('date of birth: valid, not future, not before 1900', () => {
  assert.equal(validators.dateOfBirth('1990-05-17'), true);
  assert.match(validators.dateOfBirth('2999-01-01'), /future/);
  assert.match(validators.dateOfBirth('1850-01-01'), /after 1900/);
  assert.match(validators.dateOfBirth('17/05/1990'), /valid date/);
  assert.match(validators.dateOfBirth('2024-13-45'), /valid date/);
});

test('gender and blood group only accept the listed options; long text is limited', () => {
  assert.equal(validators.gender('Female'), true); assert.notEqual(validators.gender('x'), true);
  assert.equal(validators.bloodGroup('AB+'), true); assert.notEqual(validators.bloodGroup('C+'), true);
  assert.equal(validators.address('a'.repeat(LIMITS.address)), true); assert.notEqual(validators.address('a'.repeat(LIMITS.address + 1)), true);
  assert.notEqual(validators.medicalConditions('a'.repeat(LIMITS.medicalConditions + 1)), true);
});

test('validateAll returns an error map for every invalid field and nothing for a valid profile', () => {
  assert.deepEqual(validateAll({ name: 'Asha Rao', phone: '+91 98765 43210', age: '30', gender: 'Female', bloodGroup: 'O+', height: '165', weight: '58', dateOfBirth: '1995-01-02' }), {});
  const errs = validateAll({ name: '', phone: 'abc', age: '500', height: '5', weight: 'x' });
  assert.deepEqual(Object.keys(errs).sort(), ['age', 'height', 'name', 'phone', 'weight']);
});

// ---------------- Profile page contract ----------------
test('Profile page has every requested field, required/optional markers and unsaved-change protection', () => {
  const src = read('pages/Profile/Profile.jsx');
  for (const label of ['Full Name', 'Email Address', 'Phone Number', 'Age', 'Gender', 'Blood Group', 'Height (cm)', 'Weight (kg)', 'Emergency Contact', 'Date of Birth', 'Address', 'Medical Conditions']) assert.ok(src.includes(`label="${label}"`), label);
  assert.match(src, /getProfile\(\)/, 'loads the saved profile when the page opens');
  assert.match(src, /updateProfile\(payload\)/, 'saves through the existing API');
  assert.match(src, /beforeunload/, 'warns before losing unsaved changes');
  assert.match(src, /Profile details updated successfully/, 'success message');
  assert.match(src, /Optional/); assert.match(src, /className="req"/);
  assert.match(src, /reset\(formDefaults\(response\.data\)\)/, 'form re-synced with what the server stored');
  assert.doesNotMatch(src, /console\.(log|info|warn|error)/, 'no logging of profile data');
});

// ---------------- Settings page contract ----------------
test('Settings page: "Send test notification" and its UI code are gone', () => {
  const src = read('pages/Settings/Settings.jsx');
  for (const gone of ['Send test notification', 'sendTestNotification', 'FiSend', 'settings-test', 'setTesting']) assert.ok(!src.includes(gone), `removed: ${gone}`);
  const css = read('styles/settings.css');
  assert.ok(!css.includes('settings-test'), 'orphan CSS removed');
  assert.ok(css.includes('.link-btn'), 'shared .link-btn style kept (used by other pages)');
});

test('Settings page keeps every real setting and the notification machinery', () => {
  const src = read('pages/Settings/Settings.jsx');
  for (const keep of ['Health notifications', 'Drink water reminders', 'Reminder interval', 'Preferred language', 'Dark mode', 'requestNotificationPermission', 'ensurePushSubscription', 'notificationPermission', 'updateSettings', 'intervalMinutes', 'Save Settings', 'role="switch"']) assert.ok(src.includes(keep), keep);
  assert.ok(read('services/notifications.js').includes('sendTestNotification'), 'service function kept for future use');
  assert.ok(fs.existsSync(path.join(here, '../src/utils/notifications.js')));
});
