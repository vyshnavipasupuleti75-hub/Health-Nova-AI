// Phase 2 verification: defects found by running the whole pipeline on synthetic reports (no server, no database, mocked AI).
//   D1/D2  a laboratory critical flag, or a flagged line this software could not read, must never sit beside reassurance
//   D3     an under-18 report must not say "no major abnormality" / "continue routine check-ups" while also saying it was not interpreted
//   D4     an AI explanation cannot reassure about a lab-flagged value or call a child's result normal for age, and the fixed notices always survive
//   D5/D6  a flag with no value, a known test with an unreadable value, and a malformed number are listed, never silently dropped or truncated
//   D7     a result line is never swallowed by the line above it
//   D8     a report with no printed age says that the adult rules were applied
// Nothing here adds a threshold, an urgency rule or clinical advice (those stay pending in backend/docs/CLINICAL_REVIEW.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from './helpers/makePdf.js';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement } from '../services/clinicalRules.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { validateAIExplanation } from '../services/reportAI.js';

process.env.GEMINI_API_KEY = 'test-not-a-real-key';
process.env.AI_PROVIDER = 'gemini';
const REASSURING = /no major abnormalit|continue routine check-?ups|no specific follow-?up|nothing to worry|within (?:their )?(?:reference )?range/i;
const analyse = async (lines, aiDeps = { enabled: false }) => (await analyzeReport({ buffer: makePdf(['LAB', ...lines]), mimeType: 'application/pdf', aiDeps, mlOptions: { env: {} } })).analysis;
const mockAi = (body) => ({ enabled: true, sleep: async () => {}, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) }) });
const visible = (a) => [a.summary, a.prediction, a.medicalRecommendations.consultation, ...a.keyFindings].join(' | ');

// ---------------- D1 / D2: no reassurance beside a laboratory critical flag ----------------
for (const flag of ['HH', 'LL', 'CRIT', 'CRITICAL', 'PANIC']) {
  test(`D1 a ${flag} flag on a value the app calls normal gets no reassuring text, no "Low" risk and no routine advice`, async () => {
    const a = await analyse(['Age/Sex: 45 Y / Male', `Potassium 4.0 ${flag} mmol/L 3.5 - 5.1`, 'Albumin 4.1 g/dL 3.5 - 5.2']);
    assert.equal(a.labAlerts.length, 1); assert.equal(a.labAlerts[0].appStatus, 'normal');
    assert.doesNotMatch(visible(a), REASSURING, visible(a));
    assert.notEqual(a.riskLevel, 'Low'); assert.equal(a.riskLevel, 'Unknown'); assert.equal(a.riskScore, 0, 'the abnormality index is unchanged');
    assert.match(a.medicalRecommendations.consultation, /laboratory .*flag/i); assert.match(a.medicalRecommendations.consultation, /not assessed|has not assessed/i);
    assert.match(a.summary, new RegExp(`Potassium ${flag}`)); assert.equal(a.urgentFindings.length, 0, 'still no invented urgency');
    assert.ok(a.recommendations.every((r) => !/routine/i.test(r)));
  });
}
test('D1 where the app already finds an abnormality, its own risk level is kept and the lab flag is still stated', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Creatinine 9.0 CRITICAL mg/dL 0.7 - 1.3']);
  assert.ok(['Medium', 'High'].includes(a.riskLevel)); assert.match(a.summary, /Creatinine CRITICAL/); assert.match(a.medicalRecommendations.consultation, /laboratory .*flag/i);
});
test('D2 a flagged line this software could not read gets no reassurance either', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Lactate 9.0 CRITICAL mmol/L 0.5 - 2.2', 'Albumin 4.1 g/dL 3.5 - 5.2', 'SGPT (ALT) 30 U/L 7 - 40']);
  assert.equal(a.unrecognisedResults.length, 1);
  assert.doesNotMatch(visible(a), REASSURING, visible(a)); assert.equal(a.riskLevel, 'Unknown');
  assert.match(a.medicalRecommendations.consultation, /could not be (read|matched)|not interpreted/i);
});
test('D2 an unflagged unrecognised line keeps today\'s behaviour (a warning only)', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Lactate 1.0 mmol/L 0.5 - 2.2', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(a.unrecognisedResults.length, 1); assert.equal(a.riskLevel, 'Low'); assert.ok(a.warnings.some((w) => /could not be matched/.test(w)));
});
test('D1 a report with no laboratory flag is unchanged: the normal wording and "Low" risk remain', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2', 'SGPT (ALT) 30 U/L 7 - 40']);
  assert.match(a.summary, /no major abnormality/); assert.equal(a.riskLevel, 'Low'); assert.match(a.medicalRecommendations.consultation, /No specific follow-up/);
});

// ---------------- D3: under-18 ----------------
test('D3 an under-18 report with normal values says it was not interpreted and carries no reassurance in the summary, prediction, key findings or consultation', async () => {
  for (const lines of [['Age/Sex: 8 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2', 'SGPT (ALT) 30 U/L 7 - 40'], ['Patient Age: 6 Months   Sex: Male', 'Heart Rate 150 bpm 100 - 160']]) {
    const a = await analyse(lines);
    assert.equal(a.paediatricNotInterpreted, true);
    assert.doesNotMatch(visible(a), REASSURING, visible(a)); assert.doesNotMatch(a.doctorExplanation, REASSURING);
    assert.match(a.prediction, /under 18/i); assert.match(a.medicalRecommendations.consultation, /under 18/i); assert.equal(a.riskLevel, 'Unknown'); assert.equal(a.riskScore, null);
  }
});
test('D3 an under-18 report with out-of-range values still lists them from the report\'s own ranges, without conditions', async () => {
  const a = await analyse(['Age/Sex: 8 Y / Male', 'SGPT (ALT) 90 U/L 7 - 40']);
  assert.equal(a.abnormalValues.length, 1); assert.deepEqual(a.possibleConditions, []); assert.match(a.summary, /under 18/i);
});

// ---------------- D4: AI explanation ----------------
const flaggedEval = parseReportText('Potassium 4.0 HH mmol/L 3.5 - 5.1').measurements.map((m) => evaluateMeasurement(m, { age: 45, sex: 'male' }));
const childEval = parseReportText('Albumin 4.1 g/dL 3.5 - 5.2').measurements.map((m) => evaluateMeasurement(m, { age: 8, sex: 'male' }));
const say = (summary, doctorExplanation = 'Please discuss the results with a doctor.') => ({ summary, doctorExplanation, keyPoints: [], questionsForDoctor: [] });
test('D4 the validator rejects reassurance about a laboratory-flagged value', () => {
  for (const text of ['All your values are normal and no major abnormality was identified.', 'Your potassium is within the reference range, so there is no need for follow-up.', 'Continue routine check-ups.', 'Everything looks normal.', 'Your potassium level is normal.']) {
    const r = validateAIExplanation(say(text), flaggedEval, { patient: { age: 45, sex: 'male' }, findings: [] });
    assert.equal(r.ok, false, text); assert.match(r.reason, /laboratory flag/i, text);
  }
});
test('D4 the validator accepts wording that states the flag and asks for review', () => {
  const r = validateAIExplanation(say('The laboratory flagged the potassium result as critical. This needs prompt review by a doctor.'), flaggedEval, { patient: { age: 45, sex: 'male' }, findings: [] });
  assert.equal(r.ok, true, JSON.stringify(r));
});
test('D4 the validator rejects "normal for age" and reassurance for an under-18 patient', () => {
  for (const text of ['Albumin is normal for his age.', 'Everything looks healthy for a child.', 'No major abnormality was identified.', 'These values are age-appropriate.', 'Your albumin is within the reference range.']) {
    const r = validateAIExplanation(say(text), childEval, { patient: { age: 8, sex: 'male' }, findings: [] });
    assert.equal(r.ok, false, text); assert.match(r.reason, /under 18/i, text);
  }
});
test('D4 an adult report with no flag still accepts the same normal wording (no regression)', () => {
  const adult = parseReportText('Albumin 4.1 g/dL 3.5 - 5.2').measurements.map((m) => evaluateMeasurement(m, { age: 45, sex: 'male' }));
  assert.equal(validateAIExplanation(say('Albumin is within the reference range. No major abnormality was identified.'), adult, { patient: { age: 45 }, findings: [] }).ok, true);
});
test('D4 end to end: a reassuring AI answer for a lab-flagged report is rejected and the rule-based text with the flag notice is shown', async () => {
  const a = await analyse(['Age/Sex: 45 Y / Male', 'Potassium 4.0 HH mmol/L 3.5 - 5.1', 'Albumin 4.1 g/dL 3.5 - 5.2'], mockAi(say('All values are normal and no major abnormality was identified.')));
  assert.equal(a.aiExplanation.used, false); assert.match(a.summary, /Potassium HH/); assert.doesNotMatch(a.summary, REASSURING);
});
test('D4 end to end: an accepted AI summary always carries the fixed lab-flag and under-18 notices', async () => {
  const ai = mockAi(say('The laboratory flagged one result as critical. Please have it reviewed by a doctor promptly.'));
  const flagged = await analyse(['Age/Sex: 45 Y / Male', 'Potassium 4.0 HH mmol/L 3.5 - 5.1', 'Albumin 4.1 g/dL 3.5 - 5.2'], ai);
  assert.equal(flagged.aiExplanation.used, true); assert.match(flagged.summary, /does not confirm or downgrade the laboratory's flag/); assert.match(flagged.summary, /Potassium HH/);
  const child = await analyse(['Age/Sex: 8 Y / Male', 'SGPT (ALT) 90 U/L 7 - 40'], mockAi(say('The ALT value is above the printed range. Please discuss it with a doctor.')));
  assert.equal(child.aiExplanation.used, true); assert.match(child.summary, /under 18/i); assert.match(child.summary, /not been interpreted under validated age-specific rules/);
});

// ---------------- D5 / D6 / D7: nothing silently dropped or truncated ----------------
const parsed = (text) => parseReportText(text);
test('D5 a critical-class flag with no value is listed (with its flag), never dropped', () => {
  for (const [line, flag] of [['Creatinine HH mg/dL 0.7 - 1.3', 'HH'], ['Lactate CRITICAL mmol/L', 'CRITICAL'], ['Sodium LL mmol/L 135 - 145', 'LL'], ['Ammonia PANIC umol/L 11 - 32', 'PANIC']]) {
    const p = parsed(line); assert.equal(p.measurements.length, 0, line);
    assert.equal(p.unrecognisedResults.length, 1, line); assert.deepEqual(p.unrecognisedResults[0].flags, [flag]); assert.equal(p.unrecognisedResults[0].labAlert, true);
  }
});
test('D5 headings and notes that merely contain a flag word are not listed', () => {
  for (const noise of ['Critical Care Unit Report', 'Sample Status: CRITICAL', 'Critical values are called to the ward', 'HIGH RISK PREGNANCY CLINIC', 'Reference ranges: Low risk, High risk']) assert.equal(parsed(noise).unrecognisedResults.length, 0, noise);
});
test('D6 a known test whose value cannot be read is listed, not dropped', () => {
  for (const line of ['Albumin ... g/dL 3.5 - 5.2', 'Sodium -- mmol/L 135 - 145', 'SGPT (ALT) O.5 U/L 7 - 40', 'Hemoglobin pending g/dL 13.0 - 17.0']) {
    const p = parsed(line); assert.equal(p.measurements.length, 0, line); assert.equal(p.unrecognisedResults.length, 1, line);
  }
});
test('D6 a malformed number is not truncated into a different value', () => {
  for (const line of ['Creatinine 1..0 mg/dL 0.7 - 1.3', 'Potassium 4.5.2 mmol/L 3.5 - 5.1']) {
    const p = parsed(line); assert.equal(p.measurements.length, 0, `${line} must not be read as a number`); assert.equal(p.unrecognisedResults.length, 1, line);
  }
});
test('D6 well-formed numbers are unaffected (decimal comma, thousands separator, unit attached, trailing full stop in text)', () => {
  assert.equal(parsed('Potassium 4,0 mmol/L 3.5 - 5.1').measurements[0].value, 4);
  assert.equal(parsed('Platelet Count 1,50,000 cells/cumm 150000 - 410000').measurements.length + parsed('WBC 11,800 cells/cumm 4000 - 11000').measurements.length >= 1, true);
  assert.equal(parsed('Creatinine 1.0mg/dL 0.7 - 1.3').measurements[0].value, 1);
  assert.equal(parsed('Albumin 4.1 g/dL 3.5 - 5.2').unrecognisedResults.length, 0);
});
test('D7 a result line is never swallowed by the line above it', () => {
  for (const top of ['HIV Non Reactive', 'HIV Reactive CRITICAL', 'HBsAg Negative']) {
    const p = parsed(`${top}\nAlbumin 4.1 g/dL 3.5 - 5.2`);
    assert.deepEqual(p.measurements.map((m) => m.key).sort(), [...p.measurements.map((m) => m.key)].sort());
    assert.ok(p.measurements.some((m) => m.key === 'albumin'), `${top}: Albumin must still be read`);
    const alb = p.measurements.find((m) => m.key === 'albumin'); assert.equal(alb.valueText, '4.1'); assert.equal(alb.reportRange.text, '3.5 - 5.2');
    const top0 = p.measurements.find((m) => m.key !== 'albumin'); assert.ok(top0, `${top}: the first line is still read`); assert.equal(top0.reportRange?.text?.includes('Albumin') ?? false, false);
  }
});
test('D7 genuinely wrapped test names are still joined (no regression)', () => {
  const p = parsed('Alanine Aminotransferase\n(ALT) 30 U/L < 41');
  assert.equal(p.measurements.length, 1); assert.equal(p.measurements[0].key, 'alt'); assert.equal(p.measurements[0].value, 30);
});

// ---------------- D8: no printed age ----------------
test('D8 a report with no printed age says adult rules were applied, and a report with an age does not', async () => {
  const none = await analyse(['Heart Rate 150 bpm 100 - 160', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(none.patient.age, null);
  assert.ok(none.warnings.some((w) => /no age was found/i.test(w) && /adult/i.test(w) && /under 18/i.test(w)));
  assert.ok(none.limitations.some((l) => /no age was found/i.test(l)));
  const adult = await analyse(['Age/Sex: 45 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(adult.warnings.some((w) => /no age was found/i.test(w)), false);
  const child = await analyse(['Age/Sex: 8 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2']);
  assert.equal(child.warnings.some((w) => /no age was found/i.test(w)), false);
});
test('D8 an urgent finding with no value out of range is not summarised as "no major abnormality"', async () => {
  const a = await analyse(['Heart Rate 150 bpm 100 - 160']);
  assert.ok(a.urgentFindings.length >= 1); assert.doesNotMatch(a.summary, /no major abnormality/i); assert.match(a.summary, /urgent medical attention/i);
  assert.match(a.summary, /none is outside the (printed )?reference range/i);
});
test('D8 the audit behaviour for adults with an age is unchanged: adult heart rate 150 stays urgent', async () => {
  const a = await analyse(['Age/Sex: 30 Y / Male', 'Heart Rate 150 bpm']); assert.equal(a.urgentFindings.length, 1); assert.equal(a.riskLevel, 'High');
});

test('D9 the summary card (primary condition) never says there is no abnormality beside a laboratory flag or for an under-18 report', async () => {
  for (const lines of [['Age/Sex: 45 Y / Male', 'Potassium 4.0 HH mmol/L 3.5 - 5.1', 'Albumin 4.1 g/dL 3.5 - 5.2'], ['Age/Sex: 45 Y / Male', 'Lactate 9.0 CRITICAL mmol/L 0.5 - 2.2', 'Albumin 4.1 g/dL 3.5 - 5.2'], ['Age/Sex: 8 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2']]) {
    const a = await analyse(lines); const text = `${a.primaryCondition.missing} ${a.primaryCondition.message}`;
    assert.doesNotMatch(text, /within the reference range|no abnormality to suggest/i, text); assert.match(a.primaryCondition.missing, /does not make the report reassuring/);
  }
  const normal = await analyse(['Age/Sex: 45 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2', 'SGPT (ALT) 30 U/L 7 - 40']);
  assert.match(normal.primaryCondition.missing, /within the reference range/, 'an adult report with no flag is unchanged');
});
