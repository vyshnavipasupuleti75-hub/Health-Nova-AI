// The patient name on the report page: shown exactly as extracted from the report, otherwise exactly "None".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayPatientName, NO_NAME } from '../src/utils/patientName.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const view = fs.readFileSync(path.join(here, '../src/components/ReportAnalysisView.jsx'), 'utf8');

test('an extracted name is shown exactly as extracted: spelling, capitalisation and spacing', () => {
  for (const name of ['Ravi Kumar', 'RAVI KUMAR', 'ravi kumar', 'Anita D\'Souza', 'Mohammed Al-Farsi', 'Mr. Ravi Kumar', 'Li Wei', 'Zoë Müller']) assert.equal(displayPatientName(name, 'report.pdf'), name);
  assert.equal(displayPatientName('  Ravi Kumar  ', 'report.pdf'), 'Ravi Kumar', 'only surrounding whitespace is trimmed');
  assert.equal(displayPatientName('Ravi  Kumar', 'x.pdf'), 'Ravi  Kumar', 'inner spacing is not rewritten');
});

test('a missing, null, empty or whitespace-only name is exactly "None"', () => {
  assert.equal(NO_NAME, 'None');
  for (const v of [undefined, null, '', ' ', '   ', '\n\t', 0, false, {}, [], NaN]) assert.equal(displayPatientName(v, 'a.pdf'), 'None', JSON.stringify(v));
});

test('placeholders are never shown: Unknown, N/A, Patient, undefined, null are "None"', () => {
  for (const v of ['Unknown', 'unknown', 'N/A', 'n/a', 'NA', 'Patient', 'patient', 'undefined', 'null', 'None', 'none', 'Name', '[REDACTED]', '-', '---', '.']) assert.equal(displayPatientName(v, 'a.pdf'), 'None', v);
});

test('the uploaded file name is never shown as the patient name', () => {
  assert.equal(displayPatientName('raw_medical_report.pdf', 'raw_medical_report.pdf'), 'None');
  assert.equal(displayPatientName('raw_medical_report', 'raw_medical_report.pdf'), 'None');
  assert.equal(displayPatientName('Scan 2024.JPG', 'something-else.pdf'), 'None', 'anything shaped like a file name is rejected');
  assert.equal(displayPatientName(undefined, 'raw_medical_report.pdf'), 'None');
});

test('the report page takes the name from the report data only: not the profile, not the file name, no "HealthNova Patient" fallback', () => {
  assert.match(view, /displayPatientName\(data\.patient\?\.name,report\?\.originalName\)/);
  assert.doesNotMatch(view, /user\.name|authUser\.name|HealthNova Patient/);
  const heading = view.match(/<h2 title=\{patientName\}>[\s\S]*?<\/h2>/)[0];
  assert.match(heading, /\{patientName\}/); assert.doesNotMatch(heading, /originalName/);
  const tile = view.match(/<small>Patient<\/small><b>[\s\S]*?<\/b>/)[0];
  assert.match(tile, /\{patientName\}/); assert.doesNotMatch(tile, /originalName|user\./);
});

test('the file name is still shown, but only as a labelled secondary line', () => {
  assert.match(view, /<p className="patient-file">[\s\S]*?File: <span>\{report\?\.originalName\|\|'Latest Medical Report'\}<\/span><\/p>/);
});

test('the Performance Metrics section is gone from the report page and the core report sections remain', () => {
  assert.doesNotMatch(view, /PerformanceMetrics|Performance Metrics/);
  for (const kept of ['Medical Summary', 'PATIENT SUMMARY', 'Tests analyzed', 'Within range', 'Above range', 'Below range', 'Possible Findings', 'Values Read From Your Report', 'Out-of-Range Values']) assert.ok(view.includes(kept), kept);
  assert.match(view, /data\.measurements\.map/); assert.match(view, /data\.abnormalValues\.map/);
});
