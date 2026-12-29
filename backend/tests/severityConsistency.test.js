// Severity consistency and the clinical-review records (Phase 2).
// The haemoglobin tests PIN today's behaviour so the divergence is visible and cannot change unnoticed. They are not an endorsement of
// either scale: which one is right is a clinical decision (see CLINICAL_DECISIONS in clinicalThresholds.js and docs/CLINICAL_REVIEW.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseReportText } from '../services/labParser.js';
import { evaluateMeasurement, deriveFindings } from '../services/clinicalRules.js';
import { THRESHOLDS, CLINICAL_DECISIONS, ENGINEERING_NOTES, REVIEW_NOTES, renderReviewDocument, isClinicallyApproved } from '../services/clinicalThresholds.js';

const run = (text, patient = { sex: 'male', age: 40 }) => {
  const evaluated = parseReportText(text).measurements.map((m) => evaluateMeasurement(m, patient));
  const anemia = deriveFindings(evaluated, patient).find((f) => f.id === 'anemia');
  return { card: evaluated[0], anemia, level: anemia && /\((\w+)\)$/.exec(anemia.title)?.[1] };
};

test('H1 the result card and the anaemia finding use different scales, so the same value can be labelled differently', () => {
  // 9.9 g/dL against a printed 12.0 - 15.5: the card says "mild" (17% below the range), the finding says "moderate" (fixed limit below 10).
  const a = run('Hemoglobin 9.9 g/dL 12.0 - 15.5');
  assert.equal(a.card.severity, 'mild'); assert.equal(a.level, 'moderate');
  assert.notEqual(a.card.severity, a.level);
});
test('H2 the card label depends on which range the report prints; the finding does not', () => {
  const wide = run('Hemoglobin 9.9 g/dL 12.0 - 15.5');
  const narrow = run('Hemoglobin 9.9 g/dL 14.0 - 17.0');
  assert.equal(wide.card.severity, 'mild'); assert.equal(narrow.card.severity, 'moderate');
  assert.equal(wide.level, 'moderate'); assert.equal(narrow.level, 'moderate');
});
test('H3 the two scales also use different words for the same band ("marked" on the card, "severe" in the finding)', () => {
  const a = run('Hemoglobin 7.9 g/dL 12.0 - 15.5');
  assert.equal(a.card.severity, 'marked'); assert.equal(a.level, 'severe');
  assert.equal(a.anemia.urgency, 'soon');
});
test('H4 where both use fixed limits they agree: below 7 is critical on the card and urgent in the finding', () => {
  const a = run('Hemoglobin 6.5 g/dL 12.0 - 15.5');
  assert.equal(a.card.severity, 'critical'); assert.equal(a.anemia.urgency, 'urgent'); assert.equal(a.level, 'severe');
});
test('H5 the divergence is recorded as an open clinical decision, with nothing decided or approved', () => {
  const d = CLINICAL_DECISIONS.find((x) => x.id === 'hemoglobin-severity-wording');
  assert.ok(d); assert.equal(d.decision, null); assert.equal(d.approvedBy, null); assert.equal(d.category, 'clinical-decision');
  assert.match(d.question, /Which severity scale/);
});

test('D1 every open item is a clinical decision, nothing is decided, and none is mixed up with engineering items', () => {
  assert.equal(REVIEW_NOTES, CLINICAL_DECISIONS, 'the Phase 1 name still points at the same list');
  assert.ok(CLINICAL_DECISIONS.length >= 11);
  for (const d of CLINICAL_DECISIONS) {
    assert.equal(d.category, 'clinical-decision', d.id); assert.equal(d.decision, null, d.id); assert.equal(d.approvedBy, null, d.id);
    assert.ok(d.currentBehaviour && d.question, `${d.id} says what happens today and what is asked`);
  }
  for (const n of ENGINEERING_NOTES) assert.match(n.category, /^(engineering|design)/, n.id);
  const ids = [...CLINICAL_DECISIONS, ...ENGINEERING_NOTES].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique across both lists');
});
test('D2 the nine escalation questions the project owner listed are all present', () => {
  const have = new Set(CLINICAL_DECISIONS.map((d) => d.id));
  for (const id of ['wbc-low-critical', 'wbc-high-critical', 'anc-critical', 'platelets-high-critical', 'triglycerides-critical', 'inr-critical', 'heart-rate-low-critical', 'respiratory-rate-low-critical', 'temperature-low-critical', 'bp-low-critical']) assert.ok(have.has(id), id);
});
test('D3 each decision points at real inventory entries, and still describes what the engine really does', () => {
  const known = new Set(THRESHOLDS.map((t) => t.id));
  for (const d of CLINICAL_DECISIONS.filter((x) => x.thresholds)) for (const id of d.thresholds) assert.ok(known.has(id), `${d.id} -> ${id}`);
  for (const d of CLINICAL_DECISIONS.filter((x) => x.probe)) {
    const p = { sex: 'male', age: 40 };
    const evaluated = parseReportText(d.probe).measurements.map((m) => evaluateMeasurement(m, p));
    assert.ok(evaluated.some((e) => e.severity === 'critical'), `${d.id}: still critical`);
    assert.equal(deriveFindings(evaluated, p).some((f) => f.urgency === 'urgent'), d.urgentFinding, `${d.id}: urgency record matches the engine`);
  }
});
test('D4 the thresholds are unchanged by this phase and none is claimed as approved', () => {
  const at = (id) => THRESHOLDS.find((t) => t.id === id).value;
  assert.deepEqual([at('anc.criticalLow'), at('platelets.criticalHigh'), at('triglycerides.criticalHigh'), at('inr.criticalHigh'), at('heart_rate.criticalLow'), at('respiratory_rate.criticalLow'), at('temperature.criticalLow'), at('wbc.criticalLow'), at('wbc.criticalHigh')], [500, 1000000, 1000, 5, 40, 8, 35, 2000, 30000]);
  assert.equal(THRESHOLDS.some(isClinicallyApproved), false);
});
test('D5 docs/CLINICAL_REVIEW.md is generated from the data and is in sync with it', () => {
  const file = fs.readFileSync(new URL('../docs/CLINICAL_REVIEW.md', import.meta.url), 'utf8');
  assert.equal(file, renderReviewDocument(), 'regenerate with: node -e "import(\'./services/clinicalThresholds.js\').then(m=>require(\'fs\').writeFileSync(\'docs/CLINICAL_REVIEW.md\',m.renderReviewDocument()))"');
  assert.match(file, /no cut-off in this software has a verified source or a clinician sign-off/i);
  for (const d of CLINICAL_DECISIONS) assert.ok(file.includes(d.id), d.id);
});

test('D6 CLINICAL_REVIEW.md: every approval field is blank, every source is "none", and the open limitations are stated', () => {
  const file = fs.readFileSync(new URL('../docs/CLINICAL_REVIEW.md', import.meta.url), 'utf8');
  const section = (title) => file.slice(file.indexOf(title), file.indexOf('\n## ', file.indexOf(title) + 3) === -1 ? undefined : file.indexOf('\n## ', file.indexOf(title) + 3));
  const rows = (text) => text.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ID') && !l.startsWith('|---')).map((l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()));
  const decisions = rows(section('## A.'));
  assert.equal(decisions.length, CLINICAL_DECISIONS.length);
  for (const r of decisions) { assert.equal(r.length, 5, r[0]); assert.equal(r[3], '', `${r[0]}: decision is blank`); assert.equal(r[4], '', `${r[0]}: approver is blank`); }
  const inventory = rows(section('## C.'));
  assert.equal(inventory.length, THRESHOLDS.length);
  for (const r of inventory) { assert.equal(r[5], 'none', `${r[0]}: no source is claimed`); assert.equal(r[6], 'none', `${r[0]}: no sign-off is claimed`); }
  assert.match(file, /0 approved/);
  assert.doesNotMatch(file, /approved by [A-Z][a-z]+|signed off by|dr\.? [A-Z]/i, 'no invented approver');
  const engineering = rows(section('## B.')).map((r) => r[0]);
  for (const id of ['validator-spelled-numbers', 'unclassified-wording-check']) assert.ok(engineering.includes(id), id);
  assert.match(file, /zero to ten/); assert.match(file, /does not read meaning/);
});
