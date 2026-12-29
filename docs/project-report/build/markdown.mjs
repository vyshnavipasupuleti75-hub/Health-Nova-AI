// Writes the two Markdown deliverables: the technology inventory and the source map.
// Versions come from facts.mjs (installed packages / audit checks); configuration KEY NAMES are read from the *.env.example files
// (never from a real .env, and never with values).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, AUDIT_DATE, BACKEND, FRONTEND, PYTHON, NODE, NPM, CARD, MODEL_VERSION_DIR, EXECUTED } from './facts.mjs';

const keysOf = (rel) => {
  try { return fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*#?\s*([A-Z][A-Z0-9_]+)\s*=/)?.[1]).filter(Boolean); } catch { return []; }
};

const SOURCE = {
  'package.json': 'Root scripts that run backend/frontend/ML tests, the benchmark and the evaluation CLI',
  'README.md': 'Project overview and run instructions',
  '.gitignore': 'Ignore rules (env files, uploads, models cache, build output)',
  'docs/AI-EXPLANATION.md': 'Existing document: Gemini explanation design, failure codes and fallback',
  'docs/ML.md': 'Existing document: ML service, model card and limitations',
  'docs/PIPELINE-EVALUATION.md': 'Existing document: synthetic benchmark method and results',
  'docs/REAL-WORLD-EVALUATION.md': 'Existing document: de-identified real-world evaluation procedure (no real data included)',
  'backend/server.js': 'Express app: CORS, JSON body, route mounting, static /uploads, error handler, DB connect, scheduler start',
  'backend/package.json': 'Backend dependencies and npm scripts',
  'backend/.env.example': 'Template of backend configuration keys (no values of real secrets)',
  'backend/docs/DATASETS.md': 'Dataset provenance notes for the ML service',
  'backend/config/db.js': 'Mongoose connection setup',
  'backend/middleware/auth.js': 'JWT bearer verification; attaches the user to the request',
  'backend/middleware/errorHandler.js': 'Central error and 404 handler, including upload errors',
  'backend/models/User.js': 'User schema: credentials, Google id, profile, settings',
  'backend/models/Report.js': 'Report schema: extraction, analysis, ML, AI explanation, review marks',
  'backend/models/PushSubscription.js': 'Web Push subscription records per user',
  'backend/routes/authRoutes.js': 'Register, login, Google sign-in, link, session routes',
  'backend/routes/userRoutes.js': 'Profile and settings routes',
  'backend/routes/reportRoutes.js': 'Upload (multer), list, detail, delete, review and publish routes',
  'backend/routes/chatRoutes.js': 'Chat route',
  'backend/routes/notificationRoutes.js': 'Push configuration, subscription and test routes',
  'backend/controllers/authController.js': 'Registration, login, Google token verification and account linking, JWT issue',
  'backend/controllers/userController.js': 'Profile read/update, photo, settings, password rules',
  'backend/controllers/reportController.js': 'Upload orchestration: extract, parse, analyse, ML, Gemini; list/detail/review/publish',
  'backend/controllers/chatController.js': 'Chat request handling and context assembly',
  'backend/controllers/notificationController.js': 'Notification config, subscription save/remove',
  'backend/services/reportExtraction.js': 'PDF text (pdf-parse) and OCR (Tesseract.js, Jimp pre-processing) extraction',
  'backend/services/labParser.js': 'Lab row parsing: value, unit, printed range and flag',
  'backend/services/labCatalog.js': 'Analyte catalogue: aliases, units, typical adult ranges',
  'backend/services/clinicalRules.js': 'Rule-based findings, severities and suggestions (deterministic)',
  'backend/services/reportAnalysis.js': 'Status classification, scores, risk level, assembly of the analysis object',
  'backend/services/primaryCondition.js': 'Ranking of the primary suspected condition from rule findings',
  'backend/services/evidenceContext.js': 'Supporting / contradictory / missing evidence per finding',
  'backend/services/patientName.js': 'Patient-name extraction from report text and display rule',
  'backend/services/mlClient.js': 'HTTP client for the Python ML service: feature mapping, timeout, status handling, caching',
  'backend/services/reportAI.js': 'Gemini explanation: prompt, strict parse, safety validator, failure codes, fallback',
  'backend/services/aiService.js': 'Gemini REST call used by the chat path',
  'backend/services/chatService.js': 'Chat prompt building and history trimming',
  'backend/services/dashboardSummary.js': 'Dashboard numbers computed from saved reports',
  'backend/services/evaluationSummary.js': 'Summary of evaluation results for the performance view',
  'backend/services/profileValidation.js': 'Profile field validation',
  'backend/services/pushService.js': 'Web Push sending with VAPID keys',
  'backend/services/notificationScheduler.js': 'Timer-based drink-water and report notifications',
  'backend/evaluation/real-world/.gitignore': 'Keeps local evaluation inputs and outputs out of version control',
  'backend/evaluation/real-world/cli.js': 'Command line entry for the de-identified real-world evaluation',
  'backend/evaluation/real-world/metrics.js': 'Evaluation metrics',
  'backend/evaluation/real-world/publish.js': 'Publishes aggregate evaluation results',
  'backend/evaluation/real-world/rangeText.js': 'Reference-range text helpers for evaluation',
  'backend/evaluation/real-world/runner.js': 'Runs the pipeline over labelled cases',
  'backend/evaluation/real-world/schema.js': 'Label file schema validation',
  'backend/evaluation/real-world/screen.js': 'De-identification screen for evaluation inputs',
  'backend/tests/helpers/makePdf.js': 'Test helper that builds synthetic PDFs',
  'backend/tests/benchmark/generate.js': 'Synthetic benchmark report generator',
  'backend/tests/benchmark/evaluate.js': 'Benchmark scoring',
  'backend/tests/benchmark/run.js': 'Benchmark command line runner',
  'ml-service/requirements.txt': 'Python dependencies for the ML service',
  'ml-service/.env.example': 'Template of ML service configuration keys',
  'ml-service/.gitignore': 'Ignore rules for the ML service',
  'ml-service/hn_ml/__init__.py': 'Package marker',
  'ml-service/hn_ml/data.py': 'Dataset loading (ILPD)',
  'ml-service/hn_ml/features.py': 'Feature engineering (FunctionTransformer step)',
  'ml-service/hn_ml/schema.py': 'Request/response schema and feature definitions',
  'ml-service/hn_ml/train.py': 'Training and model comparison; writes model and model card',
  'ml-service/hn_ml/evaluate.py': 'Evaluation metrics and baselines',
  'ml-service/hn_ml/predict.py': 'Loads the saved model; prediction and local explanation',
  'ml-service/hn_ml/service.py': 'FastAPI app: /health, /predict, /model, API-key check',
  'ml-service/models/current.json': 'Pointer to the active model version',
  'ml-service/data/raw/SOURCE.md': 'Dataset source and licence note',
  'ml-service/data/raw/ilpd_meta.json': 'Dataset metadata',
  'ml-service/data/raw/Indian Liver Patient Dataset (ILPD).csv': 'Public ILPD dataset (training data)',
  'ml-service/scripts/model_ceiling.py': 'Experiment comparing extra model families (not deployed)',
  'ml-service/scripts/dev-env.ps1': 'Developer environment helper',
  'ml-service/scripts/start-service.ps1': 'Starts the ML service on loopback',
  'ml-service/scripts/install-startup-task.ps1': 'Registers a Windows startup task for the ML service',
  'ml-service/tests/test_ml.py': 'Python tests for features, prediction and service',
  'frontend/package.json': 'Frontend dependencies and scripts',
  'frontend/index.html': 'Vite HTML entry',
  'frontend/vite.config.js': 'Vite and dev-server configuration',
  'frontend/.env.example': 'Template of frontend configuration keys',
  'frontend/src/main.jsx': 'React entry, router and providers',
  'frontend/src/App.jsx': 'Route table',
  'frontend/src/auth/AuthContext.jsx': 'Session state, login/logout, token storage',
  'frontend/src/routes/AuthGuard.jsx': 'Redirects unauthenticated users',
  'frontend/src/layouts/DashboardLayout.jsx': 'Sidebar and shell for signed-in pages',
  'frontend/src/services/api.js': 'Axios instance with bearer token interceptor',
  'frontend/src/services/auth.js': 'Authentication API calls',
  'frontend/src/services/reports.js': 'Report API calls',
  'frontend/src/services/notifications.js': 'Notification API calls',
  'frontend/src/utils/chat.js': 'Chat helpers',
  'frontend/src/utils/speech.js': 'Browser speech input/output helpers',
  'frontend/src/utils/theme.js': 'Light/dark theme handling',
  'frontend/src/utils/notifications.js': 'Service worker and Web Push subscription',
  'frontend/src/utils/spring.js': 'Spring physics for intro animation',
  'frontend/src/utils/aiStatus.js': 'Wording for explanation source and failure states',
  'frontend/src/utils/modelPerformance.js': 'Chart-data helpers for model metrics',
  'frontend/src/utils/patientName.js': 'Patient-name display rule',
  'frontend/src/utils/performanceView.js': 'Performance Metrics view logic (component currently unmounted)',
  'frontend/src/utils/profileValidation.js': 'Profile validation mirror of the backend',
  'frontend/src/components/ChatPanel.jsx': 'Chat conversation UI',
  'frontend/src/components/FloatingChat.jsx': 'Floating chat launcher',
  'frontend/src/components/MarkdownMessage.jsx': 'Safe rendering of chat Markdown',
  'frontend/src/components/ReportAnalysisView.jsx': 'Report analysis display (findings, ML card, explanation)',
  'frontend/src/components/PrimaryCondition.jsx': 'Primary suspected condition card',
  'frontend/src/components/MlPredictionCard.jsx': 'ML prediction display',
  'frontend/src/components/MlCharts.jsx': 'ML research charts (kept, not mounted)',
  'frontend/src/components/MlMetrics.jsx': 'ML metrics display (kept, not mounted)',
  'frontend/src/components/ModelPerformance.jsx': 'Model performance view (kept, not mounted)',
  'frontend/src/components/PerformanceMetrics.jsx': 'Performance Metrics component (currently unmounted)',
  'frontend/src/components/GoogleSignIn.jsx': 'Google sign-in button',
  'frontend/src/components/GoogleLinkPrompt.jsx': 'Asks for the account password once to link Google',
  'frontend/src/components/GoogleIcon.jsx': 'Google logo SVG',
  'frontend/src/components/BrandBackdrop.jsx': 'Shared navy backdrop for the intro and Welcome',
  'frontend/src/components/FormField.jsx': 'Labelled input with error text',
  'frontend/src/components/HealthVisual.jsx': 'Decorative sample illustration (labelled sample data)',
  'frontend/src/components/Logo.jsx': 'Logo',
  'frontend/src/components/NightSky.jsx': 'Decorative star field',
  'frontend/src/components/ProfileCard.jsx': 'Profile summary card',
  'frontend/src/components/RouteLoader.jsx': 'Loader while the saved session is checked',
  'frontend/src/components/SplashScreen.jsx': 'ECG splash; fallback for the 3D intro',
  'frontend/src/components/StatCard.jsx': 'Dashboard statistic card',
  'frontend/src/components/TopUserProfile.jsx': 'Top-bar user link',
  'frontend/src/components/intro/CinematicIntro.jsx': 'Intro selector (3D / static / ECG)',
  'frontend/src/components/intro/ElasticShowcase.jsx': 'Login showcase (lazy-loaded three.js)',
  'frontend/src/components/intro/elasticScene.js': 'three.js scene code',
  'frontend/src/assets/.gitkeep': 'Placeholder',
  'frontend/src/pages/Analysis/Analysis.jsx': 'Latest analysis page',
  'frontend/src/pages/Chatbot/Chatbot.jsx': 'Full-page chatbot',
  'frontend/src/pages/Dashboard/Dashboard.jsx': 'Dashboard',
  'frontend/src/pages/Home/Home.jsx': 'Home overview',
  'frontend/src/pages/Login/Login.jsx': 'Login page',
  'frontend/src/pages/Register/Register.jsx': 'Registration page',
  'frontend/src/pages/Profile/Profile.jsx': 'Profile page',
  'frontend/src/pages/ReportDetails/ReportDetails.jsx': 'Single report page',
  'frontend/src/pages/ReportHistory/ReportHistory.jsx': 'Report history',
  'frontend/src/pages/Settings/Settings.jsx': 'Settings page',
  'frontend/src/pages/Upload/Upload.jsx': 'Upload page',
  'frontend/src/pages/Welcome/Welcome.jsx': 'Get Started page',
};
const PATTERNS = [
  [/^backend\/tests\/.*\.test\.js$/, (f) => 'Backend test file (node:test): ' + path.basename(f, '.test.js')],
  [/^frontend\/tests\/.*\.test\.js$/, (f) => 'Frontend test file: ' + path.basename(f, '.test.js')],
  [/^ml-service\/models\/[^/]+\/model\.joblib$/, () => 'Serialized deployed model (binary)'],
  [/^ml-service\/models\/[^/]+\/model_card\.json$/, () => 'Model card: metrics, parameters, limitations'],
];

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean).filter((f) => !/^backend\/uploads\//.test(f) && !f.startsWith('docs/project-report/') && !/package-lock\.json$/.test(f) && !/^frontend\/src\/styles\//.test(f) && !/^frontend\/public\//.test(f)).sort();
}

export function writeMarkdown(OUT, { vivaCount, findingsCount }) {
  const files = listFiles();
  const rows = []; const missing = [];
  for (const f of files) {
    let d = SOURCE[f];
    if (!d) for (const [re, fn] of PATTERNS) if (re.test(f)) { d = fn(f); break; }
    if (!d) { missing.push(f); d = 'Not described'; }
    rows.push(`| \`${f}\` | ${d} |`);
  }
  if (missing.length) console.warn('source map: undescribed files:', missing.join(', '));
  const stale = Object.keys(SOURCE).filter((k) => !files.includes(k));
  if (stale.length) console.warn('source map: described but not present:', stale.join(', '));

  const map = `# HealthNova AI — Source Map

Audit date: ${AUDIT_DATE}. One row per tracked or untracked (non-ignored) file, excluding \`backend/uploads/\` (never opened), lock files, \`frontend/public/\`, \`frontend/src/styles/\` (18 style sheets: global, variables, theme-dark, and one per page/feature) and \`docs/project-report/\` (this report). Descriptions come from reading the source.

| File | Responsibility |
| --- | --- |
${rows.join('\n')}
`;
  fs.writeFileSync(path.join(OUT, 'HealthNova_AI_Source_Map.md'), map);

  const ver = (o) => Object.entries(o).map(([k, v]) => `| ${k} | ${v} |`).join('\n');
  const inv = `# HealthNova AI — Technology Inventory

Audit date: ${AUDIT_DATE}. Versions are the **installed** versions read from \`node_modules\` or checked in the project virtual environment. "Not found" means the repository was searched and nothing was present.

## Runtime
| Item | Version |
| --- | --- |
| Node.js | ${NODE} |
| npm | ${NPM} |
${ver({ Python: PYTHON.python })}

## Backend packages (installed)
| Package | Version |
| --- | --- |
${ver(BACKEND)}

## Frontend packages (installed)
| Package | Version |
| --- | --- |
${ver(FRONTEND)}

## ML service (Python)
| Package | Version |
| --- | --- |
${ver(PYTHON)}

## Database and external services
| Item | Status |
| --- | --- |
| MongoDB via Mongoose | Implemented; server version and hosting Not verified |
| Google Gemini (REST, no SDK) | Implemented; default model alias \`gemini-flash-latest\`; no live call made in this audit |
| Google Sign-In (google-auth-library) | Implemented |
| Web Push (VAPID) | Implemented |
| Tesseract.js OCR | Implemented (local, no network) |
| Python ML service (FastAPI, loopback) | Implemented |

## Machine-learning and technique status
| Technique | Status |
| --- | --- |
| Random Forest (in sklearn Pipeline) | Implemented — the only deployed model (version ${MODEL_VERSION_DIR}) |
| scikit-learn Pipeline (FunctionTransformer, SimpleImputer, RandomForest) | Implemented |
| XGBoost | Partial — trained and compared; not saved or served |
| Logistic Regression, SVM, ExtraTrees, Gradient Boosting | Partial — only in \`ml-service/scripts/model_ceiling.py\` (experiment, not deployed) |
| Decision Tree (single) | Not found as a standalone model (trees exist only inside the forest) |
| Neural network / deep learning | Not found |
| Probability calibration | Not implemented (model is uncalibrated) |
| Rule-based reference-range engine and clinical rules | Implemented — deterministic, **not** machine learning |
| Threshold logic (severity weights, risk level) | Implemented — deterministic |
| OCR (Tesseract.js) | Implemented |
| NLP | Not found as a trained model; text handling is regular-expression and alias matching |
| Generative AI (Gemini) | Implemented for explanation and chat; output validated for explanation only |

Model card (\`ml-service/models/${MODEL_VERSION_DIR}/model_card.json\`, selected model: ${typeof CARD.selectedModel === 'string' ? CARD.selectedModel : 'see card'}): held-out test accuracy 65.8% is below the 71.1% majority-class baseline; ROC-AUC 0.733; uncalibrated. The model is not clinically validated.

## Configuration key names (values intentionally omitted)
- backend/.env.example: ${keysOf('backend/.env.example').join(', ') || 'none found'}
- ml-service/.env.example: ${keysOf('ml-service/.env.example').join(', ') || 'none found'}
- frontend/.env.example: ${keysOf('frontend/.env.example').join(', ') || 'none found'}

## Ports and scripts
Backend, frontend dev server and ML service (loopback :8001) ports are set by configuration; see the root, backend and frontend \`package.json\` scripts and \`ml-service/scripts/*.ps1\`.

## Checks executed in this audit
- Backend tests: ${EXECUTED.backend.tests} total, ${EXECUTED.backend.pass} passed, ${EXECUTED.backend.fail} failed, ${EXECUTED.backend.skipped} skipped.
- Frontend tests: ${EXECUTED.frontend.tests} passed. Production build: ${EXECUTED.build.modules} modules.
- ML service tests: ${EXECUTED.ml.pass} passed.

## Checked and not found
Rate limiting, helmet / security headers, account lockout, multi-factor authentication, CI configuration, lint configuration, HTTP-level (route) tests, frontend component tests, Docker files, HIPAA / ABDM compliance artefacts, clinical validation.

Report companion: ${findingsCount} findings table rows and ${vivaCount} viva questions.
`;
  fs.writeFileSync(path.join(OUT, 'HealthNova_AI_Technology_Inventory.md'), inv);
}
