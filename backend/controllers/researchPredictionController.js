import { predictResearch } from '../services/researchPredictionClient.js';

export function researchPrediction(dataset) {
  return async function predict(req, res) {
    try {
      const result = await predictResearch({ dataset, features: req.body?.features });
      if (result.status === 'invalid-input') return res.status(422).json(result);
      if (result.status === 'unavailable') return res.status(503).json(result);
      return res.json(result);
    } catch (error) {
      return res.status(error.status || 400).json({ status: 'invalid-input', problems: error.problems || [error.message] });
    }
  };
}
