import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReportText } from '../services/labParser.js';
import { routeDocument } from '../services/documentRouter.js';
import { analyzeReport } from '../services/reportAnalysis.js';
import { makePdf } from './helpers/makePdf.js';

test('parses a LaTeX-unit pipe CBC table and routes it as a laboratory report despite cancer notes', async () => {
  const text = String.raw`Patient name: Sample Patient B Patient ID: TEST-CAN-002
Cancer screening context: biopsy follow-up note
Complete Blood Count | Test | Result | Unit | Reference range
Hemoglobin | 13.2 | $g/dL$ | 12.0 - 16.0
Total WBC count | 7.5 | $\times10^{\wedge}3/uL$ | 4.0 - 11.0
Platelet count | 250 | $\times10^{\wedge}3/uL$ | 150 - 450
RBC count | 4.8 | $\times10^{\wedge}6/uL$ | 4.0 - 5.5
Hematocrit (PCV) | 42 | % | 36 - 48
MCV | 87 | fL | 80 - 100
MCH | 29 | pg | 27 - 33
MCHC | 33 | $g/dL$ | 32 - 36
Neutrophils | 60 | % | 40 - 75
Lymphocytes | 30 | % | 20 - 40
Monocytes | 6 | % | 2 - 10
Eosinophils | 3 | % | 1 - 6
Basophils | 1 | % | 0 - 2`;
  const parsed = parseReportText(text);
  assert.equal(parsed.patient.name, 'Sample Patient B');
  assert.equal(parsed.measurements.length, 13, JSON.stringify(parsed.unrecognised));
  assert.deepEqual(parsed.measurements.map((m) => m.key), [
    'hemoglobin', 'wbc', 'platelets', 'rbc', 'hematocrit', 'mcv', 'mch', 'mchc',
    'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils',
  ]);
  const route = routeDocument({ fileType: 'application/pdf', text, measurementCount: parsed.measurements.length });
  assert.equal(route.category, 'laboratory');
  assert.equal(route.supported, true);
  const result = await analyzeReport({
    buffer: makePdf(text.split('\n')), mimeType: 'application/pdf', aiDeps: { enabled: false }, mlOptions: { env: {} },
  });
  assert.equal(result.analysis.measurements.length, 13);
  assert.notEqual(result.analysis.prediction, 'Insufficient information');
  assert.equal(result.analysis.patient.name, 'Sample Patient B');
});
