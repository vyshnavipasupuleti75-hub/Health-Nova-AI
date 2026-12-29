const UNSUPPORTED_MESSAGE = 'Analysis is not available for this file type yet.';

const documentMatchers = [
  ['pathology', /\b(patholog(?:y|ical)|histopatholog(?:y|ical)|cytology|histology|biopsy|surgical specimen|carcinoma|malignant neoplasm)\b/i],
  ['radiology', /\b(radiolog(?:y|ical)|imaging|mri|magnetic resonance|ct scan|computed tomography|mammogra(?:m|phy)|ultrasound|sonograph(?:y|ic)|x-ray|radiograph|pet[ -]?ct)\b/i],
  ['screening', /\b(screening|pap smear|papanicolaou|colposcopy|mammogram)\b/i],
  ['symptom-history', /\b(symptoms?|chief complaint|clinical history)\b/i],
];

const laboratoryMatcher = /\b(laboratory|lab report|reference range|complete blood count|blood count|serum|plasma|urinalysis|haemoglobin|hemoglobin|bilirubin|creatinine|glucose|hba1c|cholesterol)\b/i;

/** Route only a laboratory-like document to the existing text/value pipeline. */
export function routeDocument({ fileType, text = '', measurementCount = 0 }) {
  const inputType = fileType === 'application/pdf' ? 'pdf' : 'image';
  const content = String(text);
  const matched = documentMatchers.find(([, pattern]) => pattern.test(content));
  const category = matched?.[0] || (measurementCount > 0 || laboratoryMatcher.test(content) ? 'laboratory' : 'unknown');
  const supported = category === 'laboratory';
  return {
    inputType,
    category,
    pipeline: supported ? 'laboratory-report-v2' : null,
    supported,
    message: supported ? null : UNSUPPORTED_MESSAGE,
  };
}

export { UNSUPPORTED_MESSAGE };
