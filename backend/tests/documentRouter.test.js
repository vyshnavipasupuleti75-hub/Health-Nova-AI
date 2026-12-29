import test from 'node:test';
import assert from 'node:assert/strict';
import { routeDocument, UNSUPPORTED_MESSAGE } from '../services/documentRouter.js';

test('routes an image or PDF with extracted laboratory values to the existing lab pipeline', () => {
  assert.deepEqual(routeDocument({ fileType: 'application/pdf', text: 'Haemoglobin 12.5 g/dL', measurementCount: 1 }), {
    inputType: 'pdf', category: 'laboratory', pipeline: 'laboratory-report-v2', supported: true, message: null,
  });
  assert.equal(routeDocument({ fileType: 'image/png', measurementCount: 1 }).inputType, 'image');
});

test('routes pathology, radiology, screening and symptom documents away from the lab and disease models', () => {
  for (const [text, category] of [
    ['Histopathology report: biopsy specimen', 'pathology'],
    ['MRI brain radiology report', 'radiology'],
    ['Cervical screening result', 'screening'],
    ['Chief complaint: persistent cough', 'symptom-history'],
  ]) {
    const route = routeDocument({ fileType: 'application/pdf', text, measurementCount: 0 });
    assert.equal(route.category, category);
    assert.equal(route.supported, false);
    assert.equal(route.pipeline, null);
    assert.equal(route.message, UNSUPPORTED_MESSAGE);
  }
});

test('does not infer a supported pipeline for unknown or empty content', () => {
  const route = routeDocument({ fileType: 'image/jpeg', text: '', measurementCount: 0 });
  assert.equal(route.category, 'unknown');
  assert.equal(route.supported, false);
  assert.equal(route.message, 'Analysis is not available for this file type yet.');
});
