import { Router } from 'express';
import multer from 'multer';
import auth from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { researchPrediction } from '../controllers/researchPredictionController.js';
import { skinLesionPrediction } from '../controllers/skinLesionPredictionController.js';
import { SKIN_UPLOAD_MAX_BYTES } from '../services/skinLesionPredictionClient.js';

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
    return res.status(503).json({ status: 'unavailable', message: 'Skin lesion research prediction is disabled by configuration.' });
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
export default router;
