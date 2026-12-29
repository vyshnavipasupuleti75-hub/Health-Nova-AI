// Client for the internal Python ML service (ml-service/). The model there only knows the ILPD liver-panel
// features, so this module maps ONLY matching, exactly-read report values to those inputs.
// Nothing is guessed, defaulted or imputed here: if a required value is missing, no prediction is made.
// Failures (service down, slow, misconfigured) are returned as a status and never break report analysis.
// Medical values are never written to logs.

export const ML_FEATURE_SOURCES = {
  total_bilirubin: 'bilirubin_total',
  direct_bilirubin: 'bilirubin_direct',
  alp: 'alp',
  alt: 'alt',
  ast: 'ast',
  total_protein: 'total_protein',
  albumin: 'albumin',
};
const FEATURE_LABELS = {
  age: 'age', sex: 'sex', total_bilirubin: 'total bilirubin', direct_bilirubin: 'direct bilirubin', alp: 'ALP',
  alt: 'ALT (SGPT)', ast: 'AST (SGOT)', total_protein: 'total protein', albumin: 'albumin',
};

const config = (env = process.env) => ({
  url: (env.ML_SERVICE_URL || '').replace(/\/+$/, ''),
  key: env.ML_SERVICE_API_KEY || '',
  timeoutMs: Number(env.ML_SERVICE_TIMEOUT_MS) || 4000,
});

export const isMlEnabled = (env = process.env) => Boolean(config(env).url && config(env).key);

/** Map parsed report values to model inputs. Returns { features, missing, anyLiverMarker }. */
export function buildMlFeatures(evaluated, patient = {}) {
  const features = {};
  const missing = [];
  let anyLiverMarker = false;
  const byKey = new Map(evaluated.map((e) => [e.key, e]));
  for (const [feature, key] of Object.entries(ML_FEATURE_SOURCES)) {
    const m = byKey.get(key);
    if (m) anyLiverMarker = true;
    // Exact numbers only: "<0.2" style results, qualitative results and implausible readings are not usable.
    const usable = m && !m.comparator && m.status !== 'implausible' && Number.isFinite(m.canonicalValue ?? m.value);
    if (usable) features[feature] = m.canonicalValue ?? m.value;
    else missing.push(FEATURE_LABELS[feature]);
  }
  if (Number.isFinite(patient?.age)) features.age = patient.age; else missing.push(FEATURE_LABELS.age);
  if (patient?.sex === 'male' || patient?.sex === 'female') features.sex = patient.sex === 'male' ? 'Male' : 'Female'; else missing.push(FEATURE_LABELS.sex);
  return { features, missing, anyLiverMarker };
}

async function request(path, { method = 'GET', body, env = process.env, fetchImpl = fetch } = {}) {
  const { url, key, timeoutMs } = config(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${url}${path}`, {
      method,
      headers: { 'X-API-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON error body */ }
    return { httpStatus: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

let warnedPartial = false;
const UNAVAILABLE = { status: 'unavailable', message: 'The experimental screening model is temporarily unavailable. The rest of this analysis is unaffected.' };

/** Liver-panel screening model result for one report. Always resolves to a plain object with a `status`. */
export async function predictLiver({ evaluated, patient, env = process.env, fetchImpl = fetch }) {
  if (!isMlEnabled(env)) {
    if ((env.ML_SERVICE_URL || env.ML_SERVICE_API_KEY) && !warnedPartial) {
      warnedPartial = true;
      console.warn('[ml] ML_SERVICE_URL and ML_SERVICE_API_KEY must both be set; the ML model is disabled until they are.');
    }
    return { status: 'disabled', message: 'The experimental screening model is not configured on this server.' };
  }
  const { features, missing, anyLiverMarker } = buildMlFeatures(evaluated, patient);
  if (!anyLiverMarker) return { status: 'out-of-scope', message: 'This report has no liver function values, so the liver screening model does not apply.' };
  if (missing.length) {
    return { status: 'unsupported', message: `A model estimate was not generated because these required values could not be read from the report: ${missing.join(', ')}.`, missing };
  }
  try {
    const { httpStatus, json } = await request('/v1/predict', { method: 'POST', body: { features }, env, fetchImpl });
    if (httpStatus === 200 && json?.status === 'ok') return json;
    if (httpStatus === 422) return { status: 'unsupported', message: `A model estimate was not generated: ${(json?.problems || ['the values were not valid for the model']).join('; ')}.`, problems: json?.problems || [] };
    console.warn(`[ml] prediction failed: HTTP ${httpStatus}`);
    return UNAVAILABLE;
  } catch (error) {
    console.warn(`[ml] service unreachable: ${error.name === 'AbortError' ? 'timeout' : error.code || error.name}`);
    return UNAVAILABLE;
  }
}

let cached = { at: 0, value: null };

/** Aggregate evaluation results (model card) for the "AI Model Performance" section. Cached briefly. */
export async function getModelPerformance({ env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  if (!isMlEnabled(env)) return { status: 'disabled', message: 'The ML service is not configured. See docs/ML.md to train and start it.' };
  if (cached.value && now - cached.at < 60_000) return cached.value;
  try {
    const { httpStatus, json } = await request('/v1/model-card', { env, fetchImpl });
    if (httpStatus === 200 && json?.models) {
      cached = { at: now, value: { status: 'ok', card: json } };
      return cached.value;
    }
    return { status: httpStatus === 503 ? 'not-trained' : 'unavailable', message: 'Model evaluation results are not available.' };
  } catch {
    return { status: 'unavailable', message: 'The ML service could not be reached.' };
  }
}

export const _resetMlCacheForTests = () => { cached = { at: 0, value: null }; };
