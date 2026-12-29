// The patient's name is read from the report text only, exactly as printed; doctors, labs and file names are never mistaken for it.
// Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makePdf } from './helpers/makePdf.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { extractPatientName, withPatientName } from '../services/patientName.js';
import { parsePatientDetails, parseReportText } from '../services/labParser.js';
import { buildReportPrompt } from '../services/reportAI.js';

process.env.AI_PROVIDER = 'local';
const VALUES = ['Hemoglobin 11.2 L g/dL 13.0 - 17.0', 'Fasting Blood Sugar 108 H mg/dL 70 - 100', 'SGPT (ALT) 48 H U/L < 41', 'Creatinine 0.9 mg/dL 0.7 - 1.3'];
const analyze = async (lines) => analyzeReport({ buffer: makePdf(lines), mimeType: 'application/pdf', mlOptions: { env: {} }, aiDeps: { enabled: false } });

test('"Patient Name: Ravi Kumar" is extracted and stored with the analysis', async () => {
  const { analysis } = await analyze(['CITY DIAGNOSTIC LAB', 'Patient Name: Ravi Kumar   Age/Sex: 45 Y / Male', ...VALUES]);
  assert.equal(analysis.patient.name, 'Ravi Kumar');
  assert.equal(analysis.patient.age, 45); assert.equal(analysis.patient.sex, 'male');
});

test('other clearly labelled formats are read exactly as printed (spelling, capitals, spacing, titles, punctuation)', () => {
  const cases = {
    'PATIENT NAME : RAVI KUMAR': 'RAVI KUMAR', "Name of Patient: Anita D'Souza": "Anita D'Souza", 'Pt. Name - Mohammed Al-Farsi': 'Mohammed Al-Farsi',
    "Patient's Name: Li Wei Age: 45": 'Li Wei', 'Name: Mr. Ravi Kumar': 'Mr. Ravi Kumar', 'Patient: Asha Rao   45Y/F': 'Asha Rao', 'Name : priya nair': 'priya nair',
    'Patient Name Ravi Kumar': 'Ravi Kumar', 'Client Name: Sara Ahmed': 'Sara Ahmed', 'Name: Zoë Müller': 'Zoë Müller',
    'Lab Name: City Lab Patient Name: Ravi Kumar Age/Sex: 45 Y': 'Ravi Kumar', 'Patient Name\nRavi Kumar\nAge: 45': 'Ravi Kumar',
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(extractPatientName(text), want, text);
});

test('no name in the report gives null (which the page shows as "None")', async () => {
  const { analysis } = await analyze(['CITY DIAGNOSTIC LAB', 'Age/Sex: 45 Y / Male', 'TEST NAME RESULT UNIT REF. RANGE', ...VALUES]);
  assert.equal(analysis.patient.name, null);
  for (const text of ['TEST NAME RESULT UNIT REF. RANGE', 'Patient Name Age Sex', 'Patient Name:', 'Patient Name:    ', '']) assert.equal(extractPatientName(text), null, JSON.stringify(text));
  assert.equal(extractPatientName(undefined), null); assert.equal(extractPatientName(null), null);
});

test('placeholders, redactions, numbers and file names are not names', () => {
  for (const v of ['[REDACTED]', 'N/A', 'NA', 'Unknown', 'Nil', 'None', 'null', 'undefined', 'XXXX', '-----', '12345', 'raw_medical_report.pdf', 'Patient']) assert.equal(extractPatientName(`Patient Name: ${v}`), null, v);
});

test('a doctor, laboratory, hospital or staff name is never taken as the patient name', async () => {
  const noPatient = ['Referred By: Dr. Anil Mehta', 'Doctor Name: Dr. Anil Mehta', 'Consultant: Dr. Rao', 'Reported by: Sunita Rao', 'Collected By: Sunita Rao', 'Lab Name: City Diagnostic Lab', 'Hospital Name: Apollo Hospital', 'Pathologist Name: Dr. S. Iyer', 'Test Name: Hemoglobin', 'Patient Name: Dr. Anil Mehta', 'Patient Name: City Diagnostic Lab'];
  for (const line of noPatient) assert.equal(extractPatientName(line), null, line);
  const text = ['Referred By: Dr. Anil Mehta', 'Doctor Name: Dr. Anil Mehta', 'Lab Name: City Diagnostic Lab', 'Patient Name: Priya Nair', 'Reported by: Sunita Rao'].join('\n');
  assert.equal(extractPatientName(text), 'Priya Nair', 'the patient field wins over every other name');
  const { analysis } = await analyze(['Referred By: Dr. Anil Mehta', 'Collected By: Sunita Rao', ...VALUES]);
  assert.equal(analysis.patient.name, null);
});

test('an explicit patient field beats a generic "Name:" line, wherever it appears', () => {
  assert.equal(extractPatientName('Name: Reception Desk\nPatient Name: Ravi Kumar'), 'Ravi Kumar');
  assert.equal(extractPatientName('Name: Ravi Kumar'), 'Ravi Kumar');
});

test('the name is not used for anything else: not in the AI prompt, not in the generated text, and no medical result changes', async () => {
  const named = await analyze(['Patient Name: Ravi Kumar   Age/Sex: 45 Y / Male', ...VALUES]);
  const unnamed = await analyze(['Age/Sex: 45 Y / Male', ...VALUES]);
  const a = named.analysis; const b = unnamed.analysis;
  for (const key of ['measurements', 'possibleConditions', 'primaryCondition', 'riskLevel', 'riskScore', 'score', 'keyFindings', 'abnormalValues', 'risks', 'summary', 'doctorExplanation', 'recommendations']) assert.deepEqual(a[key], b[key], key);
  assert.deepEqual({ ...a.patient, name: null }, b.patient);
  const parsed = parseReportText(['Patient Name: Ravi Kumar   Age/Sex: 45 Y / Male', ...VALUES].join('\n'));
  assert.ok(!buildReportPrompt({ patient: parsed.patient, evaluated: [], findings: [], reportType: 'x' }).includes('Ravi'), 'the AI prompt never contains the patient name');
  const { patient, ...interpretation } = a;
  assert.ok(!JSON.stringify(interpretation).includes('Ravi Kumar'));
});

test('the name survives serialisation as stored in the database and returned by the API', async () => {
  const { analysis } = await analyze(['Patient Name: Ravi Kumar', ...VALUES]);
  const stored = JSON.parse(JSON.stringify(analysis));
  assert.equal(stored.patient.name, 'Ravi Kumar');
  assert.deepEqual(withPatientName(stored, 'Patient Name: Someone Else'), stored, 'an existing name is never overwritten');
});

test('older saved reports (no name field) are handled safely: derived for the response only, otherwise null, never mutated', () => {
  const legacy = { engineVersion: '2.0.0', patient: { age: 45, sex: 'male' }, measurements: [{ key: 'hemoglobin', value: 11.2 }] };
  const frozen = JSON.parse(JSON.stringify(legacy));
  const withText = withPatientName(legacy, 'Patient Name: Ravi Kumar   Age/Sex: 45 Y / Male\nHemoglobin 11.2 g/dL');
  assert.equal(withText.patient.name, 'Ravi Kumar'); assert.equal(withText.patient.age, 45); assert.deepEqual(withText.measurements, legacy.measurements);
  assert.deepEqual(legacy, frozen, 'the stored record is not changed');
  assert.equal(withPatientName(legacy, 'Age: 45 Sex: Male').patient.name, null, 'no name in the stored text');
  assert.equal(withPatientName(legacy, undefined).patient.name, null, 'no stored text');
  assert.equal(withPatientName({ engineVersion: '2.0.0' }, 'Patient Name: Ravi Kumar').patient.name, 'Ravi Kumar', 'no patient block at all');
  const demo = { summary: 'example', measurements: [] };
  assert.equal(withPatientName(demo, 'Patient Name: Ravi Kumar'), demo, 'pre-engine demo reports are left alone');
  assert.equal(withPatientName(null, 'x'), null); assert.equal(withPatientName(undefined, 'x'), undefined);
});

test('patient details parsing still returns age and sex alongside the name', () => {
  assert.deepEqual(parsePatientDetails('Patient Name: Ravi Kumar   Age/Sex: 45 Y / Male'), { age: 45, sex: 'male', name: 'Ravi Kumar' });
  assert.deepEqual(parsePatientDetails('Age/Sex: 30 Y / Female'), { age: 30, sex: 'female', name: null });
});

test('the controller applies the helper when a saved report is opened', () => {
  const src = fs.readFileSync(new URL('../controllers/reportController.js', import.meta.url), 'utf8');
  assert.match(src, /withPatientName\(out\.analysis,out\.extractedText\)/);
  assert.match(src, /export async function getReport[\s\S]*?withPatientName/);
});
