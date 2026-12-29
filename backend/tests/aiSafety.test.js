// AI safety tests (Phase 2 of the report-interpretation audit): validateAIExplanation and the report-analysis pipeline around it.
// All fixtures are synthetic report lines; Gemini is always a MOCK (no network, no key, no real patient data).
// What these tests do NOT prove: numeric validation is still not complete (a single number word from zero to ten with no unit, such as
// "the ALT is four", cannot be told from ordinary prose; see S8), and the unclassified-value check is a conservative sentence-level
// rule, not language understanding (see W-series). Both fall back to the rule-based text when in doubt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';
import { validateAIExplanation, buildReportPrompt, NOT_CLASSIFIED_MARK } from '../services/reportAI.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { ENGINEERING_NOTES } from '../services/clinicalThresholds.js';
import { makePdf } from './helpers/makePdf.js';

process.env.AI_PROVIDER = 'local';
const evalText = (text) => { const p = parseReportText(text); const evaluated = p.measurements.map((m) => evaluateMeasurement(m, p.patient)); return { ...p, evaluated, findings: deriveFindings(evaluated, p.patient) }; };
const ALT = evalText('Age/Sex: 45 Y / Male\nSGPT (ALT) 48 U/L 7 - 40');
const HB_URGENT = evalText('Age/Sex: 45 Y / Male\nHemoglobin 6.1 g/dL 13.0 - 17.0');
const say = (text, fixture = ALT, extra = {}) => validateAIExplanation({ summary: text, doctorExplanation: 'Please discuss this with a doctor.', keyPoints: [], questionsForDoctor: [] }, fixture.evaluated, { patient: fixture.patient, findings: fixture.findings, ...extra });
const rejected = (text, fixture, extra) => { const r = say(text, fixture, extra); assert.equal(r.ok, false, `should be rejected: ${text}`); return r; };

// ---------------------------------------------------------------- validator
test('A1 the source value 48 authorises 48 (and 48.0) but not 58, 481, 4.8, 47 or 480', () => {
  assert.equal(say('The ALT result is 48 U/L.').ok, true);
  assert.equal(say('The ALT result is 48.0 U/L.').ok, true);
  for (const wrong of ['58', '481', '4.8', '47', '480', '84', '0.48']) assert.match(rejected(`The ALT result is ${wrong} U/L.`).reason, /numbers not present in report data/, wrong);
});
test('A2 a wrong unit after a correct number is rejected; equivalent units are accepted', () => {
  for (const unit of ['mg/dL', 'mmol/L', 'g/dL', '%', 'ng/mL']) rejected(`The ALT result is 48 ${unit}.`);
  for (const unit of ['U/L', 'IU/L', 'u/l']) assert.equal(say(`The ALT result is 48 ${unit}.`).ok, true, unit);
  rejected('The reference range is 7 to 40 mg/dL.');
});
test('A3 dates are rejected unless the report supplied them, in every common format', () => {
  for (const date of ['2025-03-12', '12/03/2025', '12.03.2025', '12 March 2025', 'March 12, 2025', '5th Jan 2024']) {
    rejected(`This report from ${date} shows ALT 48.`);
    assert.equal(say(`This report from ${date} shows ALT 48.`, ALT, { reportDates: [date] }).ok, true, `supplied: ${date}`);
  }
});
test('A4 negative values are rejected, including the unicode minus', () => {
  rejected('The ALT result is -48 U/L.');
  rejected('The ALT result is −48 U/L.');
  rejected('ALT changed by -8 from the limit.');
  assert.equal(say('The ALT is 8 above the limit of 40.').ok, true, 'the same number without a sign is a difference computed from the data');
});
test('A5 unsupported numbers and guideline numbers are rejected, so the rule-based text is used instead', () => {
  rejected('An HbA1c above 6.5% is the diabetes threshold.');
  rejected('The usual upper limit for ALT is 55 U/L.');
  rejected('Liver enzymes more than 3 times the limit need review.');
  rejected('Repeat the test in 3 months.');
  rejected('About 25% of adults have this result.');
  assert.equal(say('The ALT is above the range printed on your report, 7 - 40 U/L.').ok, true);
});
test('A6 spelled-out versions of wrong numbers are rejected (the gap pinned in Phase 2 is closed)', () => {
  rejected('The ALT result is fifty-eight U/L.');
  rejected('The ALT result is four hundred eighty-one U/L.');
  assert.equal(say('The ALT result is forty-eight U/L.').ok, true);
});
test('A7 an urgent finding must not be downplayed, contradicted or left without urgent advice', () => {
  const said = (t) => say(t, HB_URGENT);
  assert.ok(HB_URGENT.findings.some((f) => f.urgency === 'urgent'));
  assert.equal(said('Hemoglobin is 6.1 g/dL, which is low. Please seek urgent medical care.').ok, true);
  for (const text of [
    'Hemoglobin is 6.1 g/dL. This is not urgent.',
    'Hemoglobin is 6.1 g/dL. There is no need for emergency care.',
    'Hemoglobin is 6.1 g/dL. This can wait until your next routine visit.',
    'Hemoglobin is 6.1 g/dL. It is not serious, but please get urgent care if you feel worse.',
    'Hemoglobin is 6.1 g/dL. Nothing urgent here.',
    'Hemoglobin is 6.1 g/dL, which is low. Please discuss it with your doctor.',
  ]) rejected(text, HB_URGENT);
});
test('A8 the urgency rule applies only when the engine raised an urgent finding', () => {
  assert.equal(ALT.findings.some((f) => f.urgency === 'urgent'), false);
  assert.equal(say('The ALT result is 48 U/L. This can wait until a routine visit with your doctor.').ok, true, 'no urgent finding: routine advice is not blocked by this rule');
});

// ---------------------------------------------------------------- pipeline with a mocked Gemini
const reply = (obj) => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] }) });
const fail503 = async () => ({ ok: false, status: 503, json: async () => ({ error: { message: 'overloaded' } }) });
const network = async () => { throw Object.assign(new Error('fetch failed'), { name: 'TypeError', cause: { code: 'ECONNRESET' } }); };
const withAi = (impl) => { const bodies = []; return { bodies, aiDeps: { enabled: true, sleep: async () => {}, fetchImpl: async (url, init) => { bodies.push(String(init?.body ?? '')); return impl(url, init); } } }; };
const run = async (lines, aiDeps) => (await analyzeReport({ buffer: makePdf(['LAB', ...lines]), mimeType: 'application/pdf', aiDeps })).analysis;
const URGENT_LINES = ['Age/Sex: 45 Y / Male', 'Hemoglobin 6.1 g/dL 13.0 - 17.0'];
const ALT_LINES = ['Age/Sex: 45 Y / Male', 'SGPT (ALT) 48 U/L 7 - 40'];
const the = (a) => ({ urgent: a.urgentFindings, risk: a.riskLevel, findings: a.possibleConditions.map((f) => [f.id, f.urgency]), statuses: a.measurements.map((m) => [m.key, m.status, m.severity]), score: a.score, limitations: a.limitations.filter((l) => /clinically validated/.test(l)) });

test('P1 an AI explanation with an invented value is rejected and the rule-based text is shown instead', async () => {
  const baseline = await run(ALT_LINES, { enabled: false });
  const { aiDeps } = withAi(reply({ summary: 'Your ALT is 58 U/L, above the range.', doctorExplanation: 'Please see a doctor.', keyPoints: [], questionsForDoctor: [] }));
  const a = await run(ALT_LINES, aiDeps);
  assert.equal(a.aiExplanation.used, false); assert.equal(a.aiExplanation.outcome, 'rejected'); assert.equal(a.aiExplanation.failure, 'safety-check');
  assert.equal(a.summary, baseline.summary); assert.equal(a.doctorExplanation, baseline.doctorExplanation);
  assert.ok(!/58/.test(`${a.summary} ${a.doctorExplanation}`), 'the invented number is never shown');
});
test('P2 an AI explanation that downplays an urgent finding is rejected; the urgent banner data and risk level are untouched', async () => {
  const baseline = await run(URGENT_LINES, { enabled: false });
  assert.ok(baseline.urgentFindings.length >= 1);
  for (const text of ['Hemoglobin is 6.1 g/dL. This is not urgent.', 'Hemoglobin is 6.1 g/dL, which is low. Please discuss it at your next routine visit.']) {
    const { aiDeps } = withAi(reply({ summary: text, doctorExplanation: 'Please see a doctor.', keyPoints: [], questionsForDoctor: [] }));
    const a = await run(URGENT_LINES, aiDeps);
    assert.equal(a.aiExplanation.used, false); assert.equal(a.aiExplanation.failure, 'safety-check');
    assert.deepEqual(the(a), the(baseline));
    assert.equal(a.summary, baseline.summary);
    assert.match(a.summary, /urgent medical attention/i, 'the rule-based summary itself carries the urgent warning');
  }
});
test('P3 whatever the AI does (valid, rejected, overloaded, unreachable, disabled) the urgent warning and findings are identical', async () => {
  const baseline = the(await run(URGENT_LINES, { enabled: false }));
  const good = { summary: 'Hemoglobin is 6.1 g/dL, which is below the range. Please seek urgent medical care.', doctorExplanation: 'This needs prompt review by a doctor.', keyPoints: [], questionsForDoctor: [] };
  const cases = { valid: reply(good), 'invented value': reply({ ...good, summary: 'Hemoglobin is 7.1 g/dL. Please seek urgent medical care.' }), 'bad JSON': reply('not json'), overloaded: fail503, unreachable: network };
  for (const [name, impl] of Object.entries(cases)) {
    const a = await run(URGENT_LINES, withAi(impl).aiDeps);
    assert.deepEqual(the(a), baseline, name);
    assert.ok(a.urgentFindings.length >= 1, `${name}: urgent banner data still present`);
  }
  const valid = await run(URGENT_LINES, withAi(reply(good)).aiDeps);
  assert.equal(valid.aiExplanation.used, true, 'a safe, accurate explanation is still accepted');
});
test('P4 missing units and ambiguous ranges stay unclassified end to end', async () => {
  const a = await run(['Age/Sex: 40 Y', 'Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5', 'Glucose 280', 'Glucose Fasting 90 g/dL', 'Albumin 4.1 g/dL 3.5 - 5.2'], { enabled: false });
  const by = Object.fromEntries(a.measurements.map((m) => [m.key, m]));
  assert.equal(by.hemoglobin.status, 'unknown'); assert.equal(by.glucose_random.status, 'unknown'); assert.equal(by.glucose_fasting.status, 'unknown');
  assert.equal(by.albumin.status, 'normal');
  assert.equal(a.possibleConditions.length, 0, 'no finding is built from an unclassified value');
  assert.equal(a.score, 100, 'unclassified values are not counted as within range (1 of 1 judged value)');
  assert.deepEqual(a.abnormalValues, [], 'and not as out of range');
  assert.ok(by.hemoglobin.reviewReasons.some((r) => r.code === 'multiple-ranges'));
  assert.ok(by.glucose_fasting.reviewReasons.some((r) => r.code === 'unit-mismatch'));
  assert.ok(by.glucose_random.reviewReasons.some((r) => r.code === 'unit-assumed'));
  assert.ok(a.warnings.some((w) => /more than one reference range/.test(w)) && a.warnings.some((w) => /does not belong to this test/.test(w)));
});
test('P5 the AI is told which values are not classified (prompt check; the validator cannot check the model\'s own wording)', async () => {
  const lines = ['Age/Sex: 40 Y', 'Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5', 'Albumin 4.1 g/dL 3.5 - 5.2'];
  const { aiDeps, bodies } = withAi(reply({ summary: 'One value could not be classified and should be checked against the original report.', doctorExplanation: 'Please discuss the report with a doctor.', keyPoints: [], questionsForDoctor: [] }));
  const a = await run(lines, aiDeps);
  assert.equal(bodies.length, 1);
  assert.ok(bodies[0].includes('NOT CLASSIFIED'), 'the unclassified haemoglobin is marked in the request');
  assert.equal((bodies[0].match(/NOT CLASSIFIED: the reference range/g) || []).length, 1, 'only the unclassified value is marked, not albumin');
  assert.match(bodies[0], /Never call it normal, abnormal, high or low/);
  assert.equal(a.aiExplanation.used, true);
  const p = evalText(lines.join('\n'));
  const prompt = buildReportPrompt({ patient: p.patient, evaluated: p.evaluated, findings: p.findings, reportType: 'x' });
  assert.ok(prompt.includes(NOT_CLASSIFIED_MARK.trim().slice(0, 40)));
  assert.ok(!/Albumin[^\n]*NOT CLASSIFIED/.test(prompt));
});
test('P6 the safe fallback needs no AI: with AI disabled the same report is complete, with urgent wording intact', async () => {
  const a = await run(URGENT_LINES, { enabled: false });
  assert.equal(a.aiExplanation.used, false); assert.equal(a.aiExplanation.outcome, 'disabled');
  assert.ok(a.summary.length > 0 && a.doctorExplanation.length > 0 && a.urgentFindings.length >= 1);
});

// ---------------------------------------------------------------- spelled-out numbers (S-series)
test('S1 spelled-out integers are checked like digits: forty-eight is the value, fifty-eight and others are not', () => {
  for (const ok of ['The ALT is forty-eight U/L.', 'The ALT is forty eight U/L.', 'The ALT is Forty-Eight.', 'The report range is seven to forty U/L.', 'The ALT is forty-eight, above the limit of forty.']) assert.equal(say(ok).ok, true, ok);
  for (const bad of ['The ALT is fifty-eight U/L.', 'The ALT is forty-seven U/L.', 'The ALT is sixty-eight.', 'The ALT is one hundred and eighty U/L.', 'The ALT is four hundred and eighty-one.', 'The limit is fifty-five.', 'The ALT is a hundred U/L.', 'The ALT is eleven.', 'The ALT is twelve thousand.']) rejected(bad);
});
test('S2 spelled-out decimals: "forty-eight point zero" is 48.0, but "four point eight" or "forty-eight point five" are not the value', () => {
  assert.equal(say('The ALT is forty-eight point zero U/L.').ok, true);
  for (const bad of ['The ALT is four point eight U/L.', 'The ALT is forty-eight point five U/L.', 'The ALT is zero point four eight U/L.', 'It is about one point five times the limit.']) rejected(bad);
  assert.equal(say('It is about one point two times the upper limit.').ok, true, '48 / 40 = 1.2');
});
test('S3 spelled-out negatives are rejected', () => {
  for (const bad of ['The ALT is minus forty-eight U/L.', 'The ALT is negative forty-eight.', 'The ALT fell to minus four.', 'The ALT is negative eight U/L.']) rejected(bad);
});
test('S4 units after spelled-out numbers are checked, including "percent"', () => {
  rejected('The ALT is forty-eight mg/dL.'); rejected('The ALT is forty-eight percent.'); rejected('The ALT is forty-eight per cent.');
  rejected('The ALT is 48 percent.'); rejected('The ALT is 48 per cent.');
  assert.equal(say('The ALT is forty-eight IU/L.').ok, true);
  const hba1c = evalText('HbA1c 5.4 % 4.0 - 5.6');
  assert.equal(say('The HbA1c is five point four percent.', hba1c).ok, true);
  assert.equal(say('The HbA1c is 5.4 percent.', hba1c).ok, true);
  rejected('The HbA1c is six point four percent.', hba1c);
});
test('S5 spelled-out ratios and multiples are checked against the value and its range', () => {
  const high = evalText('Age/Sex: 45 Y / Male\nSGPT (ALT) 80 U/L 7 - 40');
  assert.equal(say('The ALT is twice the upper limit.', high).ok, true);
  assert.equal(say('The ALT is double the upper limit.', high).ok, true);
  assert.equal(say('The ALT is twofold above the limit.', high).ok, true);
  for (const bad of ['The ALT is twice the upper limit.', 'The ALT is double the upper limit.', 'The ALT is triple the upper limit.', 'The ALT is tenfold above the limit.', 'The ALT is three times the upper limit.']) rejected(bad, ALT);
  rejected('The ALT is triple the upper limit.', high);
  assert.equal(say('Please double-check this with your laboratory.').ok, true, 'double-check is ordinary prose');
});
test('S6 ordinary prose and established non-numeric terms are not treated as numbers', () => {
  for (const prose of [
    'One of the values needs review.', 'No one can diagnose a condition from a report alone.', 'Someone at the laboratory can confirm this.', 'A second opinion may help.',
    'The first step is to talk to your doctor.', 'That is a good point to raise.', 'Hundreds of tests exist, so ask which ones apply.', 'This is a one-time result, not a trend.',
    'Take your time and ask any questions.', 'Do not worry about the wording, just ask.', 'Ask whether anyone else in the family has had this.',
  ]) assert.equal(say(`The ALT is above the range. ${prose}`).ok, true, prose);
});
test('S7 a small number word followed by a unit, "times" or "percent" is a claim and is checked', () => {
  rejected('The ALT is four U/L.'); rejected('The ALT is five times the limit.'); rejected('About seven percent of people have this.');
  assert.equal(say('The ALT is seven to forty U/L in the report range.').ok, true, 'seven is the printed lower limit');
});
test('S8 KNOWN LIMITATION: a bare small number word (zero to ten) with no unit cannot be told from prose and is not checked', () => {
  // "The ALT is four" misstates the value, but "one value", "two results", "no one" are everyday prose. Rejecting every bare small
  // number word would reject most explanations, so these are accepted. Numeric validation is therefore NOT complete.
  assert.equal(say('The ALT is four.').ok, true);
  const note = ENGINEERING_NOTES.find((n) => n.id === 'validator-spelled-numbers');
  assert.ok(note && note.status === 'partially-fixed' && /zero to ten/.test(note.summary), 'the residual gap is recorded in the review document');
});

// ---------------------------------------------------------------- wording about values that could not be classified (W-series)
const UNCL = evalText('Age/Sex: 40 Y\nHemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5\nAlbumin 4.1 g/dL 3.5 - 5.2');
test('W0 fixture: haemoglobin is unclassified and albumin is classified', () => {
  const by = Object.fromEntries(UNCL.evaluated.map((e) => [e.key, e.status]));
  assert.equal(by.hemoglobin, 'unknown'); assert.equal(by.albumin, 'normal');
});
test('W1 an explanation that calls an unclassified value normal, abnormal, high, low or in range is rejected', () => {
  for (const bad of [
    'Your hemoglobin is normal.', 'Hemoglobin of 12.5 g/dL is within the range.', 'Hb is low.', 'Haemoglobin is abnormal.', 'The haemoglobin is slightly elevated.',
    'The 12.5 g/dL reading is normal.', 'Your hemoglobin was 12.5 g/dL. It is normal.', 'Everything is within range.', 'Your blood results look healthy.',
    'Your hemoglobin and albumin are both normal.', 'Albumin is fine, and so is hemoglobin.',
  ]) { const r = rejected(bad, UNCL); assert.match(r.reason, /could not be classified/, bad); }
});
test('W2 saying that it could not be classified, or describing only classified values, is accepted', () => {
  for (const good of [
    'Hemoglobin could not be classified because the report prints more than one reference range. Please check the original report.',
    'Albumin is within the range.', 'Albumin is normal. Hemoglobin could not be classified.', 'Please check the original report for the haemoglobin result.',
    'The haemoglobin value of 12.5 g/dL needs to be checked against the original report.',
  ]) assert.equal(say(good, UNCL).ok, true, good);
});
test('W3 the same sentences are fine when the value IS classified, and when nothing is unclassified', () => {
  const classified = evalText('Age/Sex: 40 Y\nHemoglobin 12.5 g/dL 12.0 - 15.5');
  assert.equal(say('Hemoglobin is within the range.', classified).ok, true);
  assert.equal(say('Your results look mostly normal.', ALT).ok, true, 'no unclassified value: the wording rule does not apply');
});
test('W4 missing-unit and wrong-unit values are unclassified too, with the same wording rule', () => {
  const noUnit = evalText('Age/Sex: 40 Y\nGlucose 280\nAlbumin 4.1 g/dL 3.5 - 5.2');
  assert.equal(noUnit.evaluated[0].status, 'unknown');
  rejected('Your glucose is high.', noUnit); rejected('Everything else is normal.', noUnit);
  assert.equal(say('Glucose could not be classified because no unit was printed.', noUnit).ok, true);
  const wrong = evalText('Glucose Fasting 90 g/dL\nAlbumin 4.1 g/dL 3.5 - 5.2');
  rejected('Your fasting glucose is normal.', wrong);
});

// ---------------------------------------------------------------- pipeline
test('P7 a spelled-out wrong value is rejected end to end; the urgent warning is unchanged; an accurate spelled value is still accepted', async () => {
  const baseline = the(await run(URGENT_LINES, { enabled: false }));
  const text = (summary) => ({ summary, doctorExplanation: 'Please seek urgent medical care.', keyPoints: [], questionsForDoctor: [] });
  const bad = await run(URGENT_LINES, withAi(reply(text('Hemoglobin is seven point one g/dL, which is low. Please seek urgent medical care.'))).aiDeps);
  assert.equal(bad.aiExplanation.used, false); assert.equal(bad.aiExplanation.failure, 'safety-check');
  assert.deepEqual(the(bad), baseline); assert.ok(bad.urgentFindings.length >= 1);
  const good = await run(URGENT_LINES, withAi(reply(text('Hemoglobin is six point one g/dL, which is low. Please seek urgent medical care.'))).aiDeps);
  assert.equal(good.aiExplanation.used, true); assert.deepEqual(the(good), baseline);
});
test('P8 an AI explanation that calls an unclassified value normal is rejected end to end, even next to an urgent finding', async () => {
  const lines = ['Age/Sex: 40 Y', 'Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5', 'Platelet Count 15000 cells/cumm 150000 - 410000'];
  const baseline = await run(lines, { enabled: false });
  assert.ok(baseline.urgentFindings.length >= 1);
  const ai = (summary) => withAi(reply({ summary, doctorExplanation: 'Please seek urgent medical care for the platelet count.', keyPoints: [], questionsForDoctor: [] })).aiDeps;
  const bad = await run(lines, ai('Your hemoglobin is normal, but the platelet count is very low. Please seek urgent medical care.'));
  assert.equal(bad.aiExplanation.used, false); assert.equal(bad.aiExplanation.failure, 'safety-check');
  assert.equal(bad.summary, baseline.summary); assert.deepEqual(the(bad), the(baseline));
  const good = await run(lines, ai('The hemoglobin could not be classified, so please check the original report. The platelet count is low; please seek urgent medical care.'));
  assert.equal(good.aiExplanation.used, true); assert.deepEqual(the(good), the(baseline));
});
test('P9 the rule-based text never reads as reassurance while a value is unclassified', async () => {
  const a = await run(['Age/Sex: 40 Y', 'Hemoglobin 12.5 g/dL Male: 13.0 - 17.0 Female: 12.0 - 15.5', 'Albumin 4.1 g/dL 3.5 - 5.2'], { enabled: false });
  assert.match(a.summary, /1 value could not be classified/i);
  assert.match(a.doctorExplanation, /could not be classified/i);
  const abnormal = await run(['Age/Sex: 45 Y / Male', 'SGPT (ALT) 48 U/L 7 - 40', 'Glucose 280'], { enabled: false });
  assert.match(abnormal.summary, /1 value could not be classified/i);
  const clean = await run(['Age/Sex: 45 Y / Male', 'Albumin 4.1 g/dL 3.5 - 5.2'], { enabled: false });
  assert.doesNotMatch(clean.summary, /could not be classified/i, 'no mention when every value was classified');
});

// ---------------------------------------------------------------- no generic "cause not determined" wording in the text shown or sent (L-series)
test('L1 the rule-based summary and the AI prompt name a laboratory abnormality by what it is, without "(cause not determined)"', async () => {
  const lines = ['Age/Sex: 45 Y / Male', 'Platelet Count 15000 cells/cumm 150000 - 410000', 'SGPT (ALT) 48 U/L 7 - 40'];
  const a = await run(lines, withAi(reply({ summary: 'Please seek urgent medical care for the platelet count.', doctorExplanation: 'This needs prompt review.', keyPoints: [], questionsForDoctor: [] })).aiDeps);
  const baseline = await run(lines, { enabled: false });
  assert.ok(baseline.possibleConditions.some((f) => f.classification === 'laboratory-abnormality'), 'fixture has lab-abnormality findings');
  assert.doesNotMatch(baseline.summary, /cause not determined/i);
  assert.match(baseline.summary, /Low platelet count/);
  const { bodies, aiDeps } = withAi(reply({ summary: 'Please seek urgent medical care.', doctorExplanation: 'Please discuss with a doctor.', keyPoints: [], questionsForDoctor: [] }));
  await run(lines, aiDeps);
  assert.ok(bodies.length === 1 && !/cause not determined/i.test(bodies[0]), 'the prompt does not carry the generic label');
  assert.equal(a.urgentFindings.length, baseline.urgentFindings.length);
});
test('L2 named conditions keep their wording (only the lab-abnormality label is dropped)', async () => {
  const a = await run(['Age/Sex: 45 Y / Male', 'Fasting Blood Sugar 182 H mg/dL 70 - 100', 'HbA1c 8.4 H % 4.0 - 5.6'], { enabled: false });
  assert.match(a.summary, /Possible diabetes mellitus/);
});

// ---------------------------------------------------------------- pinned limitations (K-series): what the validator still does NOT catch
// These tests document accepted gaps so they cannot widen or be forgotten. Passing them is NOT a claim of complete validation.
test('K1 KNOWN LIMITATION: bare small number words with no unit stay unchecked, in every sentence position', () => {
  for (const text of ['The ALT is four.', 'The result is seven, which is above the range.', 'Your ALT came back as nine.', 'Four.', 'The ALT is zero.']) assert.equal(say(text).ok, true, text);
});
test('K2 KNOWN LIMITATION: a sentence that names only classified values can still refer to an unclassified one without naming it', () => {
  // "the other result" is the unclassified haemoglobin; no sentence-level rule can see that. Documented, not endorsed.
  assert.equal(say('Albumin is normal, as is the other result.', UNCL).ok, true);
  assert.equal(say('Albumin is normal, and so is the other result.', UNCL).ok, true);
  const note = ENGINEERING_NOTES.find((n) => n.id === 'unclassified-wording-check');
  assert.ok(note && /very indirect statement/.test(note.fix), 'the residual gap is written down in the review document');
});
test('K3 the same indirect sentence is rejected the moment it uses a classification word without naming a classified value', () => {
  rejected('The other result is normal.', UNCL);
  rejected('Both results are within range.', UNCL);
  rejected('It is within range.', UNCL);
});
test('K4 when a claim cannot be checked the explanation is never partly shown: rejection gives the complete rule-based text', async () => {
  const baseline = await run(ALT_LINES, { enabled: false });
  const { aiDeps } = withAi(reply({ summary: 'The ALT is fifty-eight U/L, above the range.', doctorExplanation: 'Please discuss this with a doctor.', keyPoints: ['Fifty-eight is high.'], questionsForDoctor: ['Why is it fifty-eight?'] }));
  const a = await run(ALT_LINES, aiDeps);
  assert.equal(a.aiExplanation.used, false);
  assert.equal(a.summary, baseline.summary); assert.equal(a.doctorExplanation, baseline.doctorExplanation);
  assert.deepEqual(a.aiExplanation.keyPoints ?? [], []); assert.ok(!/fifty/i.test(JSON.stringify(a.aiExplanation)));
});
