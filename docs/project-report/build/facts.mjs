// Facts the report quotes, read from the repository at build time wherever possible (installed package versions, the model card),
// plus the results of the checks executed during this audit (recorded below with their date).
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../../..');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const installed = (dir, name) => { try { return readJson(path.join(ROOT, dir, 'node_modules', name, 'package.json')).version; } catch { return 'not installed'; } };

export const AUDIT_DATE = '2026-10-17';
export const BACKEND = Object.fromEntries(['express', 'mongoose', 'jsonwebtoken', 'bcrypt', 'cors', 'multer', 'dotenv', 'pdf-parse', 'tesseract.js', 'jimp', 'web-push', 'google-auth-library', 'nodemon'].map((n) => [n, installed('backend', n)]));
export const FRONTEND = Object.fromEntries(['react', 'react-dom', 'vite', 'react-router-dom', 'axios', 'recharts', 'react-hook-form', 'react-icons', 'three', '@vitejs/plugin-react'].map((n) => [n, installed('frontend', n)]));
// Verified on this machine with the project's virtual environment (python -c "import ...") on the audit date.
export const PYTHON = { python: '3.12.10', fastapi: '0.143.3', uvicorn: '0.54.0', 'scikit-learn': '1.9.1', xgboost: '3.4.1', pandas: '3.0.6', numpy: '2.5.4', joblib: '1.6.0' };
export const NODE = process.version.replace(/^v/, '');
export const NPM = '11.16.0';

const modelsDir = path.join(ROOT, 'ml-service', 'models');
const current = readJson(path.join(modelsDir, 'current.json')).version;
export const CARD = readJson(path.join(modelsDir, current, 'model_card.json'));
export const MODEL_VERSION_DIR = current;

// Executed during this audit on the audit date (commands in the report's testing chapter).
export const EXECUTED = {
  backend: { tests: 177, pass: 175, fail: 0, skipped: 2 },
  frontend: { tests: 51, pass: 51, fail: 0, skipped: 0 },
  build: { modules: 727, ok: true, jsKb: 842.13, cssKb: 99.47 },
  ml: { pass: 28, fail: 0 },
};
export const TEST_FILES = {
  backend: [
    ['reportPipeline.test.js', 23, 'Extraction, parsing, rules, AI-prompt and validator checks on synthetic PDFs'],
    ['extractionBenchmark.test.js', 21, 'Synthetic benchmark gates (4 tiers) and 21 edge / robustness cases'],
    ['aiExplanationRobustness.test.js', 22, 'Gemini path with mocked responses: truncation, parsing, errors, logging'],
    ['geminiExplanation.test.js', 13, 'Outcomes generated / rejected / unavailable / disabled; opt-in live test'],
    ['primaryCondition.test.js', 11, 'Primary-condition ranking and wording'],
    ['patientName.test.js', 11, 'Patient-name extraction and display rules'],
    ['mlClient.test.js', 11, 'Feature mapping, ML-service status handling, caching'],
    ['reviewAndPublish.test.js', 15, 'Manual-review marks, published-result rules, evaluation CLI'],
    ['realWorldWorkflow.test.js', 15, 'De-identification screen, label validation, metrics, split rules'],
    ['dashboardSummary.test.js', 7, 'Dashboard numbers from saved reports'],
    ['notifications.test.js', 7, 'Push subscription rules, settings validation, Google sign-in rejection paths'],
    ['profileValidation.test.js', 7, 'Profile validation'],
  ],
  frontend: [
    ['modelPerformance.test.js', 14, 'Chart-data helpers and kept (unmounted) research components'],
    ['profileSettings.test.js', 9, 'Profile validation and Settings contract'],
    ['reportUi.test.js', 7, 'Report page structure, removed elements, review marks'],
    ['patientName.test.js', 7, 'Patient-name display rule ("None") and page wiring'],
    ['performanceMetrics.test.js', 8, 'Performance Metrics view logic (component currently unmounted)'],
    ['aiStatus.test.js', 6, 'Explanation-source wording and safe messages'],
  ],
};
