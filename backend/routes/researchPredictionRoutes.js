import { Router } from 'express';
import multer from 'multer';
import auth from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { researchPrediction } from '../controllers/researchPredictionController.js';
import { skinLesionPrediction } from '../controllers/skinLesionPredictionController.js';
import { SKIN_UPLOAD_MAX_BYTES } from '../services/skinLesionPredictionClient.js';
import { IMAGING_MODALITIES, validateModalityUpload } from '../services/modalityRouter.js';

// Stateless prediction requests are scoped to the authenticated account and accept no report/file identifiers.
const router = Router();
router.use(auth);
router.post('/heart', researchPrediction('heart'));
router.post('/breast-cancer', researchPrediction('breast-cancer'));

const skinLesionRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 6,
  code: 'SKIN_RESEARCH_RATE_LIMIT',
  keyFor: (req) => req.user?._id ? `user:${req.user._id}` : `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
});
function requireSkinPredictionEnabled(req, res, next) {
  if (String(process.env.ENABLE_SKIN_LESION_PREDICTION ?? 'false').toLowerCase() !== 'true') {
    return res.status(503).json({ status: 'unavailable', message: 'Skin lesion research prediction is disabled by configuration.', disclaimer: 'Research and educational use only — not a medical diagnosis.' });
  }
  return next();
}
const skinImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: SKIN_UPLOAD_MAX_BYTES, files: 1, fields: 0, fieldNameSize: 64 },
  fileFilter(req, file, callback) {
    if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/png') return callback(null, true);
    return callback(Object.assign(new Error('Only JPEG and PNG images are supported.'), { status: 415 }));
  },
}).single('image');

function receiveSkinImage(req, res, next) {
  skinImageUpload(req, res, (error) => {
    if (!error) {
      if (!req.file) return res.status(400).json({ status: 'invalid-input', message: 'Provide one JPEG or PNG image.' });
      return next();
    }
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ status: 'invalid-input', message: 'The image exceeds the 10 MiB upload limit.' });
    if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FIELD_COUNT' || error.code === 'LIMIT_PART_COUNT') {
      return res.status(400).json({ status: 'invalid-input', message: 'Provide exactly one image file in the image field.' });
    }
    const status = error.status === 415 ? 415 : 400;
    return res.status(status).json({ status: 'invalid-input', message: status === 415 ? 'Only JPEG and PNG images are supported.' : 'The image upload is invalid.' });
  });
}

router.post('/skin-lesion', requireSkinPredictionEnabled, skinLesionRateLimit, receiveSkinImage, skinLesionPrediction());

// Imaging modalities share the same bounded JPEG/PNG multipart contract. The downstream
// service returns 503 until a real, pinned model is installed and explicitly enabled.
const imagingUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: SKIN_UPLOAD_MAX_BYTES, files: 1, fields: 0 },
  fileFilter(_req, file, callback) {
    if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/png') return callback(null, true);
    return callback(Object.assign(new Error('Only JPEG and PNG images are supported.'), { status: 415 }));
  },
}).single('image');
for (const [modality, config] of Object.entries(IMAGING_MODALITIES)) {
  if (modality === 'skin_lesion') continue;
  router.post(`/${config.route}`, (req, res, next) => {
    if (String(process.env[config.flag] ?? 'false').toLowerCase() !== 'true') {
      return res.status(503).json({ status: 'unavailable', message: `${modality.replace('_', ' ')} research prediction is disabled by configuration.`, disclaimer: 'Research and educational use only — not a medical diagnosis.' });
    }
    return next();
  }, (req, res, next) => imagingUpload(req, res, (error) => {
    if (!error) {
      if (!req.file) return res.status(400).json({ status: 'invalid-input', message: 'Provide one JPEG or PNG image.' });
      const validation = validateModalityUpload(modality, req.file);
      if (!validation.ok) return res.status(validation.status).json({ status: 'invalid-input', message: validation.message, disclaimer: 'Research and educational use only — not a medical diagnosis.' });
      return next();
    }
    return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : error.status || 400).json({ status: 'invalid-input', message: error.code === 'LIMIT_FILE_SIZE' ? 'The image exceeds the 10 MiB upload limit.' : 'Only JPEG and PNG images are supported.' });
  }), async (req, res) => {
    const base = (process.env.ML_SERVICE_URL || '').replace(/\/+$/, '');
    if (!base || !process.env.ML_SERVICE_API_KEY) return res.status(503).json({ status: 'unavailable', message: 'The imaging research model is unavailable.', disclaimer: 'Research and educational use only — not a medical diagnosis.' });
    try {
      const body = new FormData();
      body.append('image', new Blob([req.file.buffer], { type: req.file.mimetype }), 'research-image');
      const response = await fetch(`${base}/v1/predict/${config.route}`, { method: 'POST', headers: { 'X-API-Key': process.env.ML_SERVICE_API_KEY }, body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) return res.status(response.status === 503 ? 503 : 502).json({ status: 'unavailable', message: result.message || 'The imaging research model is unavailable.', disclaimer: 'Research and educational use only — not a medical diagnosis.' });
      return res.status(200).json({ ...result, disclaimer: 'Research and educational use only — not a medical diagnosis.' });
    } catch {
      return res.status(503).json({ status: 'unavailable', message: 'The imaging research model is unavailable.', disclaimer: 'Research and educational use only — not a medical diagnosis.' });
    }
  });
}
export default router;
