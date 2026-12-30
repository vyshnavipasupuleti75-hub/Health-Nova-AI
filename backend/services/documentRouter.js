import { parsePathologyText } from './pathologyParser.js';

const UNSUPPORTED_MESSAGE = 'Analysis is not available for this file type yet.';

const documentMatchers = [
  ['pathology', /\b(patholog(?:y|ical)|histopatholog(?:y|ical)|cytology|histology|biopsy|surgical specimen|carcinoma|malignant neoplasm)\b/i],
  ['radiology', /\b(radiolog(?:y|ical)|imaging|mri|magnetic resonance|ct scan|computed tomography|mammogra(?:m|phy)|ultrasound|sonograph(?:y|ic)|x-ray|radiograph|pet[ -]?ct)\b/i],
  ['screening', /\b(screening|pap smear|papanicolaou|colposcopy|mammogram)\b/i],
  ['symptom-history', /\b(symptoms?|chief complaint|clinical history)\b/i],
];

// A blood count is identified by several distinct CBC analytes. This check runs
// before broad clinical words such as "biopsy" in a note can misroute the report.
const cbcParameters = [
  /\b(?:complete\s+blood\s+count|cbc)\b/i,
  /\b(?:ha?emoglobin|hb|hgb)\b/i,
  /\b(?:total\s+wbc(?:\s+count)?|wbc\s+count|white blood cell count|total leucocyte count|total leukocyte count|tlc)\b/i,
  /\b(?:platelet count|platelets|plt count)\b/i,
  /\b(?:rbc count|red blood cell count|erythrocyte count)\b/i,
  /\b(?:hematocrit|haematocrit|pcv|packed cell volume)\b/i,
  /\b(?:mcv|mchc|mch)\b/i,
  /\b(?:neutrophils?|lymphocytes?|monocytes?|eosinophils?|basophils?)\b/i,
];

const laboratoryMatcher = /\b(laboratory|lab report|reference range|complete blood count|blood count|serum|plasma|urinalysis|haemoglobin|hemoglobin|bilirubin|creatinine|glucose|hba1c|cholesterol)\b/i;

/** Route only a laboratory-like document to the existing text/value pipeline. */
export function routeDocument({ fileType, text = '', measurementCount = 0 }) {
  const inputType = fileType === 'application/pdf' ? 'pdf' : 'image';
  const content = String(text);
  const cbcCount = cbcParameters.filter((pattern) => pattern.test(content)).length;
  if (cbcCount >= 2) {
    return { inputType, category: 'laboratory', pipeline: 'laboratory-report-v2', supported: true, message: null };
  }
  const matched = documentMatchers.find(([, pattern]) => pattern.test(content));
  const pathology = parsePathologyText(content);
  const biomarkerText = /\b(?:ER\s*[:=]|PR\s*[:=]|HER\s*-?\s*2\s*[:=]|Ki\s*[- ]?67\s*[:=]|histologic(?:al)?\s+grade|tumou?r\s+size)\b/i.test(content);
  const category = matched?.[0] || (pathology?.fields.length || biomarkerText ? 'pathology' : measurementCount > 0 || laboratoryMatcher.test(content) ? 'laboratory' : 'unknown');
  const supported = category === 'laboratory' || (category === 'pathology' && Boolean(pathology?.fields.length));
  const pipeline = category === 'pathology' && pathology?.wdbcFeatures ? 'wdbc-research-v1' : category === 'pathology' && supported ? 'pathology-report-v1' : supported ? 'laboratory-report-v2' : null;
  return {
    inputType,
    category,
    pipeline,
    supported,
    message: supported ? null : UNSUPPORTED_MESSAGE,
  };
}

export { UNSUPPORTED_MESSAGE };
