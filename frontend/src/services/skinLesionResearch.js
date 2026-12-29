import api from './api.js';

export const SKIN_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const acceptedTypes = new Set(['image/jpeg', 'image/png']);
const acceptedExtensions = /\.(jpe?g|png)$/i;
const classLabels = Object.freeze({
  AKIEC: 'Actinic keratoses and intraepithelial carcinoma',
  BCC: 'Basal cell carcinoma',
  BKL: 'Benign keratosis-like lesions',
  DF: 'Dermatofibroma',
  MEL: 'Melanoma',
  NV: 'Melanocytic nevi',
  VASC: 'Vascular lesions',
});
const modelName = 'HAM10000 seven-class MobileNetV2';
const modelVersion = 'ham10000-mobilenetv2-e1-epoch8';
const checkpointSha256 = '70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229';

export function validateSkinImageSelection(file) {
  if (!file) return 'Choose one JPEG or PNG skin image.';
  if (!Number.isFinite(file.size) || file.size <= 0) return 'The selected image is empty or could not be read.';
  if (file.size > SKIN_IMAGE_MAX_BYTES) return 'Choose an image no larger than 10 MiB.';
  const mimeType = String(file.type || '').toLowerCase();
  if (mimeType ? !acceptedTypes.has(mimeType) : !acceptedExtensions.test(file.name || '')) {
    return 'Choose a JPEG or PNG image. Other files, including PDFs, are not supported.';
  }
  return null;
}

export function validateSkinResearchResult(result) {
  const scoreMeaning = String(result?.scoreMeaning || '').toLowerCase();
  const disclaimer = String(result?.disclaimer || '').toLowerCase();
  if (!result || result.status !== 'ok' || result.modelName !== modelName
      || result.modelVersion !== modelVersion || result.checkpointSha256 !== checkpointSha256
      || !result.prediction || !Object.hasOwn(classLabels, result.prediction.class)
      || result.prediction.label !== classLabels[result.prediction.class] || typeof result.researchScore !== 'number'
      || !Number.isFinite(result.researchScore) || result.researchScore < 0 || result.researchScore > 1
      || result.clinicalValidation !== false || !scoreMeaning.includes('uncalibrat')
      || !scoreMeaning.includes('not a clinical probability')
      || !disclaimer.includes('not clinically validated') || !disclaimer.includes('does not confirm or rule out cancer')
      || !disclaimer.includes('not a diagnosis')) {
    throw Object.assign(new Error('The research service returned an incomplete or invalid result.'), { code: 'INVALID_RESEARCH_RESPONSE' });
  }
  return result;
}

export async function predictSkinLesionImage(file, { signal } = {}) {
  const form = new FormData();
  form.append('image', file);
  const response = await api.post('/research-predictions/skin-lesion', form, { signal });
  return validateSkinResearchResult(response.data);
}

export function skinLesionRequestError(error) {
  if (error?.code === 'INVALID_RESEARCH_RESPONSE') return { title: 'Research service unavailable', message: 'The skin research service returned a response that could not be verified. Try again later.' };
  if (error?.response?.status === 401) return { title: 'Sign-in required', message: 'Your session could not be verified. Sign in again before submitting an image.' };
  if (error?.response?.status === 413) return { title: 'Image is too large', message: 'The image exceeds the supported upload or decoded-image limits. Choose a smaller image.' };
  if (error?.response?.status === 415) return { title: 'Unsupported image type', message: 'Only valid JPEG and PNG images are supported.' };
  if (error?.response?.status === 422) return { title: 'Image could not be processed', message: 'Choose a valid JPEG or PNG image within the supported dimensions.' };
  if (error?.response?.status === 429) return { title: 'Please wait before trying again', message: 'The skin research request limit was reached. Try again later.' };
  if (error?.response?.status >= 500) return { title: 'Research service unavailable', message: 'The skin research service could not complete this request. Try again later.' };
  if (!error?.response) return { title: 'Connection problem', message: 'Could not reach Health-Nova-AI. Check your connection and try again.' };
  return { title: 'Image request not accepted', message: error.response.data?.message || 'The image request could not be completed.' };
}
