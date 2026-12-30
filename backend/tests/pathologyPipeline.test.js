import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePathologyText } from '../services/pathologyParser.js';
import { routeDocument } from '../services/documentRouter.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { WDBC_FEATURES } from '../services/researchPredictionClient.js';
import { makePdf } from './helpers/makePdf.js';

const PATHOLOGY = `Synthetic Tissue Pathology Report
Patient Name: Sample Patient B Patient ID: TEST-CAN-002
Histopathology: Core needle biopsy
Histologic type: Invasive carcinoma of no special type
Tumor size: 2.1 cm
Histologic grade: Grade 2
Mitotic count: 5 per 10 HPF
Margins: Clear
Lymph node status: 0 of 3 involved
ER: Positive (90%)
PR: Positive (70%)
HER2: Equivocal (2+)
Ki-67: 25%`;

test('parses qualitative pathology/IHC findings and gives a grounded rule-based summary', async () => {
  const parsed = parsePathologyText(PATHOLOGY);
  assert.equal(parsed.patient.name, 'Sample Patient B');
  assert.equal(parsed.fields.length, 10);
  const byKey = Object.fromEntries(parsed.fields.map((item) => [item.key, item]));
  assert.equal(byKey.er.status, 'positive');
  assert.equal(byKey.pr.value, 70);
  assert.equal(byKey.her2.status, 'equivocal');
  assert.equal(byKey.ki67.status, 'elevated');
  assert.equal(byKey.grade.valueText, 'Grade 2');
  assert.equal(byKey.tumor_size.valueText, '2.1 cm');
  const route = routeDocument({ fileType: 'application/pdf', text: PATHOLOGY });
  assert.equal(route.category, 'pathology');
  assert.equal(route.supported, true);
  assert.equal(route.pipeline, 'pathology-report-v1');

  const result = await analyzeReport({
    buffer: makePdf(PATHOLOGY.split('\n')), mimeType: 'application/pdf', mlOptions: { env: {} }, aiDeps: { enabled: false },
  });
  assert.equal(result.analysis.measurements.length, 10);
  assert.equal(result.analysis.insufficientInformation, false);
  assert.equal(result.analysis.patient.name, 'Sample Patient B');
  assert.match(result.analysis.summary, /ER \(Estrogen receptor\): Positive \(90%\)/);
  assert.match(result.analysis.summary, /WDBC breast-cancer research model requires all 30/);
  assert.match(result.analysis.summary, /qualified clinician or pathologist/);
});

test('parses IHC and quantitative findings from pipe, tab, colon, and multiline tables', () => {
  const parsed = parsePathologyText(`Biomarker | Result
ER Status | Positive, 95%
Progesterone Receptor:\tNegative (0%)
HER-2/neu
Equivocal (2+)
Proliferation Index | 18%
Lesion size:\t14 mm
Lymph nodes
0/3
Histologic grade | Grade 1
Mitotic score: 2 per 10 HPF
Margins | Negative
Morphology | Invasive ductal carcinoma`);
  const byKey = Object.fromEntries(parsed.fields.map((item) => [item.key, item]));
  assert.equal(byKey.er.valueText, 'Positive, 95%');
  assert.equal(byKey.er.value, 95);
  assert.equal(byKey.pr.status, 'negative');
  assert.equal(byKey.pr.value, 0);
  assert.equal(byKey.her2.status, 'equivocal');
  assert.equal(byKey.her2.valueText, 'Equivocal (2+)');
  assert.equal(byKey.ki67.value, 18);
  assert.equal(byKey.ki67.status, 'reported');
  assert.equal(byKey.tumor_size.valueText, '14 mm');
  assert.equal(byKey.tumor_size.unit, 'mm');
  assert.equal(byKey.lymph_nodes.valueText, '0/3');
  assert.equal(byKey.grade.valueText, 'Grade 1');
  assert.equal(byKey.mitotic_count.valueText, '2 per 10 HPF');
  assert.equal(byKey.margins.valueText, 'Negative');
  assert.equal(byKey.histologic_type.valueText, 'Invasive ductal carcinoma');
});

test('flags Ki-67 above 20 percent as elevated and accepts HER2 score-only reporting', () => {
  const byKey = Object.fromEntries(parsePathologyText('Ki67 | 35%\nHER2 Status: 3+').fields.map((item) => [item.key, item]));
  assert.equal(byKey.ki67.status, 'elevated');
  assert.equal(byKey.her2.valueText, '3+');
});

test('only a complete set of named WDBC morphometry features reaches the breast-cancer research endpoint', async () => {
  const features = Object.fromEntries(WDBC_FEATURES.map((key, index) => [key, index + 0.1]));
  const featureText = Object.entries(features).map(([key, value]) => `${key}: ${value}`).join('\n');
  const route = routeDocument({ fileType: 'application/pdf', text: featureText });
  assert.equal(route.category, 'pathology');
  assert.equal(route.pipeline, 'wdbc-research-v1');
  let requested = null;
  const result = await analyzeReport({
    buffer: makePdf(featureText.split('\n')), mimeType: 'application/pdf', mlOptions: {
      env: { ML_SERVICE_URL: 'http://ml.test', ML_SERVICE_API_KEY: 'test-key' },
      fetchImpl: async (url, init) => { requested = { url, body: JSON.parse(init.body) }; return { status: 200, json: async () => ({ status: 'ok', modelVersion: 'test-model', prediction: { class: 0, label: 'research label' } }) }; },
    },
  });
  assert.equal(requested.url, 'http://ml.test/v1/predict/breast-cancer');
  assert.deepEqual(requested.body.features, features);
  assert.equal(result.analysis.researchPrediction.status, 'ok');
});

test('consented AI pathology explanation receives raw extracted text and structured marker JSON', async (t) => {
  const oldProvider = process.env.AI_PROVIDER;
  const oldKey = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (oldProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = oldProvider;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
  });
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'synthetic-test-key';
  let prompt = '';
  const response = {
    summary: 'The report records ER and PR as positive and HER2 as equivocal.',
    doctorExplanation: 'These are reported pathology findings and do not establish a diagnosis. A qualified clinician or pathologist should confirm them in the full clinical context.',
    keyPoints: ['The report lists the markers shown above.'], questionsForDoctor: [],
  };
  const result = await analyzeReport({
    buffer: makePdf(PATHOLOGY.split('\n')), mimeType: 'application/pdf', externalDataConsent: true, aiDeps: { maxAttempts: 1, fetchImpl: async (_url, init) => {
      prompt = JSON.parse(init.body).contents[0].parts[0].text;
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] }, finishReason: 'STOP' }] }) };
    } },
  });
  assert.equal(result.analysis.aiExplanation.used, true);
  assert.match(prompt, /Structured pathology findings \(JSON\)/);
  assert.match(prompt, /Raw extracted source text/);
  assert.match(prompt, /HER2: Equivocal \(2\+\)/);
  assert.match(prompt, /Tumor size: 2.1 cm/);
});
