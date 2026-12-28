import api from './api.js';

const HEART_NUMERIC_RANGES = {
  age: [1, 120], trestbps: [50, 300], chol: [50, 700], thalach: [40, 250], oldpeak: [0, 10],
};
const HEART_CATEGORIES = {
  sex: [0, 1], cp: [1, 2, 3, 4], fbs: [0, 1], restecg: [0, 1, 2],
  exang: [0, 1], slope: [1, 2, 3], ca: [0, 1, 2, 3], thal: [3, 6, 7],
};
const WDBC_MEASURES = ['radius', 'texture', 'perimeter', 'area', 'smoothness', 'compactness', 'concavity', 'concave_points', 'symmetry', 'fractal_dimension'];
const WDBC_STATISTICS = ['mean', 'se', 'worst'];
export const WDBC_FEATURES = WDBC_STATISTICS.flatMap((stat) => WDBC_MEASURES.map((measure) => `${measure}_${stat}`));

function numericValue(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

/** Convert controlled form values to the exact backend feature schema and return field errors. */
export function validateResearchFeatures(dataset, values) {
  const heart = dataset === 'heart';
  if (!heart && dataset !== 'breast-cancer') return { features: null, errors: { form: 'Unsupported research prediction.' } };
  const numericNames = heart ? Object.keys(HEART_NUMERIC_RANGES) : WDBC_FEATURES;
  const categoryNames = heart ? Object.keys(HEART_CATEGORIES) : [];
  const requiredNames = [...numericNames, ...categoryNames];
  const features = {};
  const errors = {};
  const unknown = Object.keys(values || {}).filter((name) => !requiredNames.includes(name));
  if (unknown.length) errors.form = `Unsupported feature(s): ${unknown.join(', ')}.`;

  for (const name of numericNames) {
    const number = numericValue(values?.[name]);
    if (number === null) errors[name] = 'Enter a valid number.';
    else if (heart && (number < HEART_NUMERIC_RANGES[name][0] || number > HEART_NUMERIC_RANGES[name][1])) errors[name] = `Enter a value from ${HEART_NUMERIC_RANGES[name][0]} to ${HEART_NUMERIC_RANGES[name][1]}.`;
    else if (!heart && number < 0) errors[name] = 'Enter a non-negative measurement.';
    else features[name] = number;
  }

  for (const name of categoryNames) {
    const raw = values?.[name];
    if ((name === 'ca' || name === 'thal') && (raw === '' || raw === null || raw === undefined)) {
      features[name] = null;
      continue;
    }
    const number = numericValue(raw);
    if (number === null || !Number.isInteger(number) || !HEART_CATEGORIES[name].includes(number)) errors[name] = `Choose one of: ${HEART_CATEGORIES[name].join(', ')}.`;
    else features[name] = number;
  }

  if (Object.keys(errors).length && !errors.form) errors.form = 'Review the highlighted fields. Every required value must match the accepted input range.';
  if (!Object.keys(errors).length && Object.keys(features).length !== requiredNames.length) errors.form = 'The feature set is incomplete.';
  return { features: Object.keys(errors).length ? null : features, errors };
}

export function predictHeartDisease(features) {
  return api.post('/research-predictions/heart', { features });
}

export function predictBreastCancer(features) {
  return api.post('/research-predictions/breast-cancer', { features });
}

export function researchPredictionError(error) {
  const status = error?.response?.status;
  if (status === 401) return { title: 'Sign-in required', message: 'Your session could not be verified. Sign in again before requesting a prediction.' };
  if (status === 422) return { title: 'Input not accepted', message: error.response?.data?.problems?.join(' ') || 'Review your entries and try again.' };
  if (status >= 500) return { title: 'Prediction service unavailable', message: error.response?.data?.message || 'The research prediction service could not complete this request. Please try again later.' };
  if (!error?.response) return { title: 'Connection problem', message: 'Could not reach Health-Nova-AI. Check your connection and try again.' };
  return { title: 'Request failed', message: error.response?.data?.message || 'The prediction request could not be completed.' };
}

export const HEART_FIELD_RANGES = HEART_NUMERIC_RANGES;
export const HEART_FIELD_CATEGORIES = HEART_CATEGORIES;
export const WDBC_MEASURE_FIELDS = WDBC_MEASURES;
export const WDBC_STATISTIC_FIELDS = WDBC_STATISTICS;
