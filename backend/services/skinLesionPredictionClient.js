import { randomUUID } from 'crypto';

export const SKIN_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const SKIN_MODEL_NAME = 'HAM10000 seven-class MobileNetV2';
export const SKIN_MODEL_VERSION = 'ham10000-mobilenetv2-e1-epoch8';
export const SKIN_CHECKPOINT_SHA256 = '70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229';
export const SKIN_CLASSES = Object.freeze({
  AKIEC: 'Actinic keratoses and intraepithelial carcinoma',
  BCC: 'Basal cell carcinoma',
  BKL: 'Benign keratosis-like lesions',
  DF: 'Dermatofibroma',
  MEL: 'Melanoma',
  NV: 'Melanocytic nevi',
  VASC: 'Vascular lesions',
});
export const SKIN_DISCLAIMER = 'Research-only output from a model that is not clinically validated. It does not confirm or rule out cancer and is not a diagnosis. Consult a qualified clinician for medical interpretation.';
export const SKIN_SCORE_MEANING = 'Raw uncalibrated softmax model score; not a clinical probability.';
export const SKIN_CLASS_SCORES_MEANING = 'Raw uncalibrated softmax scores for the seven research classes; not clinical probabilities.';

const allowedMimeTypes = new Set(['image/jpeg', 'image/png']);
const config = (env) => ({
  url: (env.ML_SERVICE_URL || '').replace(/\/+$/, ''),
  key: env.ML_SERVICE_API_KEY || '',
  timeoutMs: Number(env.ML_SERVICE_TIMEOUT_MS) || 4000,
});

export function validateSkinLesionUpload(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw Object.assign(new Error('Provide one JPEG or PNG image.'), { status: 400 });
  }
  if (!allowedMimeTypes.has(String(file.mimetype || '').toLowerCase())) {
    throw Object.assign(new Error('Only JPEG and PNG images are supported.'), { status: 415 });
  }
  if (!file.buffer.length) throw Object.assign(new Error('The uploaded image is empty.'), { status: 422 });
  if (file.buffer.length > SKIN_UPLOAD_MAX_BYTES || (Number.isFinite(file.size) && file.size > SKIN_UPLOAD_MAX_BYTES)) {
    throw Object.assign(new Error('The image exceeds the 10 MiB upload limit.'), { status: 413 });
  }
  if (Number.isFinite(file.size) && file.size !== file.buffer.length) {
    throw Object.assign(new Error('The uploaded image could not be read safely.'), { status: 400 });
  }
  return file;
}

function unavailable(requestId = randomUUID()) {
  return { status: 'unavailable', message: 'The skin research service is temporarily unavailable.', requestId };
}

function invalidInput(statusCode, message) {
  return { status: 'invalid-input', statusCode, message };
}

function validateModelResponse(body) {
  if (!body || body.status !== 'ok' || body.modelName !== SKIN_MODEL_NAME
      || body.modelVersion !== SKIN_MODEL_VERSION || body.checkpointSha256 !== SKIN_CHECKPOINT_SHA256
      || body.clinicalValidation !== false || !body.prediction || !Object.hasOwn(SKIN_CLASSES, body.prediction.class)
      || body.prediction.label !== SKIN_CLASSES[body.prediction.class]
      || typeof body.researchScore !== 'number' || !Number.isFinite(body.researchScore)
      || body.researchScore < 0 || body.researchScore > 1
      || body.scoreMeaning !== SKIN_SCORE_MEANING || body.classScoresMeaning !== SKIN_CLASS_SCORES_MEANING
      || !body.classScores || Object.keys(body.classScores).length !== Object.keys(SKIN_CLASSES).length
      || Object.keys(SKIN_CLASSES).some((name) => typeof body.classScores[name] !== 'number'
        || !Number.isFinite(body.classScores[name]) || body.classScores[name] < 0 || body.classScores[name] > 1)
      || Math.abs(Object.values(body.classScores).reduce((sum, value) => sum + value, 0) - 1) > 1e-5
      || body.classScores[body.prediction.class] !== body.researchScore || body.disclaimer !== SKIN_DISCLAIMER) return null;
  return {
    status: 'ok',
    modelName: SKIN_MODEL_NAME,
    modelVersion: SKIN_MODEL_VERSION,
    checkpointSha256: SKIN_CHECKPOINT_SHA256,
    prediction: { class: body.prediction.class, label: SKIN_CLASSES[body.prediction.class] },
    researchScore: body.researchScore,
    classScores: Object.fromEntries(Object.keys(SKIN_CLASSES).map((name) => [name, body.classScores[name]])),
    scoreMeaning: SKIN_SCORE_MEANING,
    classScoresMeaning: SKIN_CLASS_SCORES_MEANING,
    clinicalValidation: false,
    disclaimer: SKIN_DISCLAIMER,
  };
}

export async function predictSkinLesion({ file, env = process.env, fetchImpl = globalThis.fetch }) {
  validateSkinLesionUpload(file);
  const { url, key, timeoutMs } = config(env);
  if (!url || !key) return unavailable();

  const requestId = randomUUID();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const form = new FormData();
    form.append('image', new Blob([file.buffer], { type: file.mimetype }), 'skin-image');
    const response = await fetchImpl(`${url}/v1/predict/skin-lesion`, {
      method: 'POST',
      headers: { 'X-API-Key': key },
      body: form,
      signal: controller.signal,
    });

    if (response.status === 200) {
      let body;
      try { body = await response.json(); } catch { return unavailable(requestId); }
      return validateModelResponse(body) || unavailable(requestId);
    }
    if (response.status === 400) return invalidInput(400, 'The image upload request is invalid.');
    if (response.status === 413) return invalidInput(413, 'The image exceeds the supported upload or decoded-size limits.');
    if (response.status === 415) return invalidInput(415, 'Only valid JPEG and PNG images are supported.');
    if (response.status === 422) return invalidInput(422, 'The image is invalid or does not meet the supported image dimensions.');
    if (response.status === 429) return { status: 'rate-limited', message: 'Too many skin research requests. Please try again later.' };
    return unavailable(requestId);
  } catch {
    return unavailable(requestId);
  } finally {
    clearTimeout(timer);
  }
}
