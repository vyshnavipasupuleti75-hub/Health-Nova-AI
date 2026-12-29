const HEART_NUMERIC = ['age', 'trestbps', 'chol', 'thalach', 'oldpeak'];
const HEART_CATEGORIES = {
  sex: [0, 1], cp: [1, 2, 3, 4], fbs: [0, 1], restecg: [0, 1, 2],
  exang: [0, 1], slope: [1, 2, 3], ca: [0, 1, 2, 3], thal: [3, 6, 7],
};
const HEART_RANGES = { age: [1, 120], trestbps: [50, 300], chol: [50, 700], thalach: [40, 250], oldpeak: [0, 10] };
const WDBC_FEATURES = ['radius', 'texture', 'perimeter', 'area', 'smoothness', 'compactness', 'concavity', 'concave_points', 'symmetry', 'fractal_dimension']
  .flatMap((measure) => ['mean', 'se', 'worst'].map((stat) => `${measure}_${stat}`));
const DISCLAIMER = 'Educational research output only. Not a diagnosis, not clinically validated, and not a substitute for review by a qualified clinician.';
const config = (env) => ({ url: (env.ML_SERVICE_URL || '').replace(/\/+$/, ''), key: env.ML_SERVICE_API_KEY || '', timeoutMs: Number(env.ML_SERVICE_TIMEOUT_MS) || 4000 });

export function validateResearchFeatures(dataset, features) {
  if (!features || typeof features !== 'object' || Array.isArray(features)) throw Object.assign(new Error('features must be an object'), { status: 400 });
  const required = dataset === 'heart' ? [...HEART_NUMERIC, ...Object.keys(HEART_CATEGORIES)] : dataset === 'breast-cancer' ? WDBC_FEATURES : null;
  if (!required) throw Object.assign(new Error('Unsupported research model'), { status: 404 });
  const missing = required.filter((key) => !Object.hasOwn(features, key));
  const unknown = Object.keys(features).filter((key) => !required.includes(key));
  const problems = [];
  if (missing.length) problems.push(`Missing feature(s): ${missing.join(', ')}`);
  if (unknown.length) problems.push(`Unsupported feature(s): ${unknown.join(', ')}`);
  for (const name of dataset === 'heart' ? HEART_NUMERIC : WDBC_FEATURES) {
    if (!Object.hasOwn(features, name)) continue;
    const value = features[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) problems.push(`${name} must be a finite number`);
    else if (dataset === 'heart' && (value < HEART_RANGES[name][0] || value > HEART_RANGES[name][1])) problems.push(`${name} is outside the accepted input range`);
    else if (dataset === 'breast-cancer' && value < 0) problems.push(`${name} must be non-negative`);
  }
  if (dataset === 'heart') for (const [name, allowed] of Object.entries(HEART_CATEGORIES)) {
    if (!Object.hasOwn(features, name)) continue;
    const value = features[name];
    if (value == null && (name === 'ca' || name === 'thal')) continue;
    if (typeof value !== 'number' || !Number.isInteger(value) || !allowed.includes(value)) problems.push(`${name} must be one of ${allowed.join(', ')}${name === 'ca' || name === 'thal' ? ' or null' : ''}`);
  }
  if (problems.length) throw Object.assign(new Error(problems.join('; ')), { status: 422, problems });
  return Object.fromEntries(required.map((key) => [key, features[key]]));
}

export async function predictResearch({ dataset, features, env = process.env, fetchImpl = fetch }) {
  const clean = validateResearchFeatures(dataset, features);
  const { url, key, timeoutMs } = config(env);
  if (!url || !key) return { status: 'unavailable', message: 'Research prediction service is not configured.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${url}/v1/predict/${dataset}`, {
      method: 'POST', headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ features: clean }), signal: controller.signal,
    });
    let body = null;
    try { body = await response.json(); } catch { /* malformed upstream body */ }
    if (response.status === 200 && body?.status === 'ok' && body?.modelVersion && body?.prediction) return body;
    if (response.status === 422) return { status: 'invalid-input', problems: body?.problems || ['Input rejected by the research model'] };
    if (response.status === 503) return { status: 'unavailable', message: 'The requested pinned research model is unavailable.' };
    return { status: 'unavailable', message: 'Research prediction service is temporarily unavailable.' };
  } catch {
    return { status: 'unavailable', message: 'Research prediction service is temporarily unavailable.' };
  } finally { clearTimeout(timer); }
}

export { DISCLAIMER, WDBC_FEATURES };
