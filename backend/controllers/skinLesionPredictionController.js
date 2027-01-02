import { randomUUID } from 'crypto';
import { predictSkinLesion } from '../services/skinLesionPredictionClient.js';

const enabled = (env = process.env) => String(env.ENABLE_SKIN_LESION_PREDICTION ?? 'false').toLowerCase() === 'true';

export function skinLesionPrediction(predict = predictSkinLesion, env = process.env) {
  return async function predictSkinImage(req, res) {
    if (!enabled(env)) return res.status(503).json({ status: 'unavailable', message: 'Skin lesion research prediction is disabled by configuration.', disclaimer: 'Research and educational use only — not a medical diagnosis.' });
    if (!req.file) return res.status(400).json({ status: 'invalid-input', message: 'Provide one JPEG or PNG image.' });
    try {
      const result = await predict({ file: req.file });
      if (result.status === 'invalid-input') return res.status(result.statusCode).json({ status: result.status, message: result.message });
      if (result.status === 'rate-limited') return res.status(429).json({ status: result.status, message: result.message });
      if (result.status === 'unavailable') return res.status(503).json(result);
      if (result.status === 'ok') return res.status(200).json(result);
      return res.status(503).json({ status: 'unavailable', message: 'The skin research service is temporarily unavailable.', requestId: randomUUID() });
    } catch {
      return res.status(503).json({
        status: 'unavailable',
        message: 'The skin research service is temporarily unavailable.',
        requestId: randomUUID(),
      });
    }
  };
}
