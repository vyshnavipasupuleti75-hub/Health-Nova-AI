// What the "Performance Metrics" section may show. Only a published, eligible, real-world final-split result produces numbers;
// otherwise the answer is "not-established". No synthetic benchmark, research dataset or model-card figure is ever returned here.
import { loadPublished } from '../evaluation/real-world/publish.js';

export function getEvaluationSummary(dir) {
  return loadPublished(dir);
}
