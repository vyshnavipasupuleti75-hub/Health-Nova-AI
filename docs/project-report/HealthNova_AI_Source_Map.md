# HealthNova AI — Source Map

Audit date: 2026-10-17. One row per tracked or untracked (non-ignored) file, excluding `backend/uploads/` (never opened), lock files, `frontend/public/`, `frontend/src/styles/` (18 style sheets: global, variables, theme-dark, and one per page/feature) and `docs/project-report/` (this report). Descriptions come from reading the source.

| File | Responsibility |
| --- | --- |
| `.gitignore` | Ignore rules (env files, uploads, models cache, build output) |
| `README.md` | Project overview and run instructions |
| `backend/.env.example` | Template of backend configuration keys (no values of real secrets) |
| `backend/config/db.js` | Mongoose connection setup |
| `backend/controllers/authController.js` | Registration, login, Google token verification and account linking, JWT issue |
| `backend/controllers/chatController.js` | Chat request handling and context assembly |
| `backend/controllers/notificationController.js` | Notification config, subscription save/remove |
| `backend/controllers/reportController.js` | Upload orchestration: extract, parse, analyse, ML, Gemini; list/detail/review/publish |
| `backend/controllers/userController.js` | Profile read/update, photo, settings, password rules |
| `backend/docs/DATASETS.md` | Dataset provenance notes for the ML service |
| `backend/evaluation/real-world/.gitignore` | Keeps local evaluation inputs and outputs out of version control |
| `backend/evaluation/real-world/cli.js` | Command line entry for the de-identified real-world evaluation |
| `backend/evaluation/real-world/metrics.js` | Evaluation metrics |
| `backend/evaluation/real-world/publish.js` | Publishes aggregate evaluation results |
| `backend/evaluation/real-world/rangeText.js` | Reference-range text helpers for evaluation |
| `backend/evaluation/real-world/runner.js` | Runs the pipeline over labelled cases |
| `backend/evaluation/real-world/schema.js` | Label file schema validation |
| `backend/evaluation/real-world/screen.js` | De-identification screen for evaluation inputs |
| `backend/middleware/auth.js` | JWT bearer verification; attaches the user to the request |
| `backend/middleware/errorHandler.js` | Central error and 404 handler, including upload errors |
| `backend/models/PushSubscription.js` | Web Push subscription records per user |
| `backend/models/Report.js` | Report schema: extraction, analysis, ML, AI explanation, review marks |
| `backend/models/User.js` | User schema: credentials, Google id, profile, settings |
| `backend/package.json` | Backend dependencies and npm scripts |
| `backend/routes/authRoutes.js` | Register, login, Google sign-in, link, session routes |
| `backend/routes/chatRoutes.js` | Chat route |
| `backend/routes/notificationRoutes.js` | Push configuration, subscription and test routes |
| `backend/routes/reportRoutes.js` | Upload (multer), list, detail, delete, review and publish routes |
| `backend/routes/userRoutes.js` | Profile and settings routes |
| `backend/server.js` | Express app: CORS, JSON body, route mounting, static /uploads, error handler, DB connect, scheduler start |
| `backend/services/aiService.js` | Gemini REST call used by the chat path |
| `backend/services/chatService.js` | Chat prompt building and history trimming |
| `backend/services/clinicalRules.js` | Rule-based findings, severities and suggestions (deterministic) |
| `backend/services/dashboardSummary.js` | Dashboard numbers computed from saved reports |
| `backend/services/evaluationSummary.js` | Summary of evaluation results for the performance view |
| `backend/services/evidenceContext.js` | Supporting / contradictory / missing evidence per finding |
| `backend/services/labCatalog.js` | Analyte catalogue: aliases, units, typical adult ranges |
| `backend/services/labParser.js` | Lab row parsing: value, unit, printed range and flag |
| `backend/services/mlClient.js` | HTTP client for the Python ML service: feature mapping, timeout, status handling, caching |
| `backend/services/notificationScheduler.js` | Timer-based drink-water and report notifications |
| `backend/services/patientName.js` | Patient-name extraction from report text and display rule |
| `backend/services/primaryCondition.js` | Ranking of the primary suspected condition from rule findings |
| `backend/services/profileValidation.js` | Profile field validation |
| `backend/services/pushService.js` | Web Push sending with VAPID keys |
| `backend/services/reportAI.js` | Gemini explanation: prompt, strict parse, safety validator, failure codes, fallback |
| `backend/services/reportAnalysis.js` | Status classification, scores, risk level, assembly of the analysis object |
| `backend/services/reportExtraction.js` | PDF text (pdf-parse) and OCR (Tesseract.js, Jimp pre-processing) extraction |
| `backend/tests/aiExplanationRobustness.test.js` | Backend test file (node:test): aiExplanationRobustness |
| `backend/tests/benchmark/evaluate.js` | Benchmark scoring |
| `backend/tests/benchmark/generate.js` | Synthetic benchmark report generator |
| `backend/tests/benchmark/run.js` | Benchmark command line runner |
| `backend/tests/dashboardSummary.test.js` | Backend test file (node:test): dashboardSummary |
| `backend/tests/extractionBenchmark.test.js` | Backend test file (node:test): extractionBenchmark |
| `backend/tests/geminiExplanation.test.js` | Backend test file (node:test): geminiExplanation |
| `backend/tests/helpers/makePdf.js` | Test helper that builds synthetic PDFs |
| `backend/tests/mlClient.test.js` | Backend test file (node:test): mlClient |
| `backend/tests/notifications.test.js` | Backend test file (node:test): notifications |
| `backend/tests/patientName.test.js` | Backend test file (node:test): patientName |
| `backend/tests/primaryCondition.test.js` | Backend test file (node:test): primaryCondition |
| `backend/tests/profileValidation.test.js` | Backend test file (node:test): profileValidation |
| `backend/tests/realWorldWorkflow.test.js` | Backend test file (node:test): realWorldWorkflow |
| `backend/tests/reportPipeline.test.js` | Backend test file (node:test): reportPipeline |
| `backend/tests/reviewAndPublish.test.js` | Backend test file (node:test): reviewAndPublish |
| `docs/AI-EXPLANATION.md` | Existing document: Gemini explanation design, failure codes and fallback |
| `docs/ML.md` | Existing document: ML service, model card and limitations |
| `docs/PIPELINE-EVALUATION.md` | Existing document: synthetic benchmark method and results |
| `docs/REAL-WORLD-EVALUATION.md` | Existing document: de-identified real-world evaluation procedure (no real data included) |
| `frontend/.env.example` | Template of frontend configuration keys |
| `frontend/index.html` | Vite HTML entry |
| `frontend/package.json` | Frontend dependencies and scripts |
| `frontend/src/App.jsx` | Route table |
| `frontend/src/assets/.gitkeep` | Placeholder |
| `frontend/src/auth/AuthContext.jsx` | Session state, login/logout, token storage |
| `frontend/src/components/BrandBackdrop.jsx` | Shared navy backdrop for the intro and Welcome |
| `frontend/src/components/ChatPanel.jsx` | Chat conversation UI |
| `frontend/src/components/FloatingChat.jsx` | Floating chat launcher |
| `frontend/src/components/FormField.jsx` | Labelled input with error text |
| `frontend/src/components/GoogleIcon.jsx` | Google logo SVG |
| `frontend/src/components/GoogleLinkPrompt.jsx` | Asks for the account password once to link Google |
| `frontend/src/components/GoogleSignIn.jsx` | Google sign-in button |
| `frontend/src/components/HealthVisual.jsx` | Decorative sample illustration (labelled sample data) |
| `frontend/src/components/Logo.jsx` | Logo |
| `frontend/src/components/MarkdownMessage.jsx` | Safe rendering of chat Markdown |
| `frontend/src/components/MlCharts.jsx` | ML research charts (kept, not mounted) |
| `frontend/src/components/MlMetrics.jsx` | ML metrics display (kept, not mounted) |
| `frontend/src/components/MlPredictionCard.jsx` | ML prediction display |
| `frontend/src/components/ModelPerformance.jsx` | Model performance view (kept, not mounted) |
| `frontend/src/components/NightSky.jsx` | Decorative star field |
| `frontend/src/components/PerformanceMetrics.jsx` | Performance Metrics component (currently unmounted) |
| `frontend/src/components/PrimaryCondition.jsx` | Primary suspected condition card |
| `frontend/src/components/ProfileCard.jsx` | Profile summary card |
| `frontend/src/components/ReportAnalysisView.jsx` | Report analysis display (findings, ML card, explanation) |
| `frontend/src/components/RouteLoader.jsx` | Loader while the saved session is checked |
| `frontend/src/components/SplashScreen.jsx` | ECG splash; fallback for the 3D intro |
| `frontend/src/components/StatCard.jsx` | Dashboard statistic card |
| `frontend/src/components/TopUserProfile.jsx` | Top-bar user link |
| `frontend/src/components/intro/CinematicIntro.jsx` | Intro selector (3D / static / ECG) |
| `frontend/src/components/intro/ElasticShowcase.jsx` | Login showcase (lazy-loaded three.js) |
| `frontend/src/components/intro/elasticScene.js` | three.js scene code |
| `frontend/src/layouts/DashboardLayout.jsx` | Sidebar and shell for signed-in pages |
| `frontend/src/main.jsx` | React entry, router and providers |
| `frontend/src/pages/Analysis/Analysis.jsx` | Latest analysis page |
| `frontend/src/pages/Chatbot/Chatbot.jsx` | Full-page chatbot |
| `frontend/src/pages/Dashboard/Dashboard.jsx` | Dashboard |
| `frontend/src/pages/Home/Home.jsx` | Home overview |
| `frontend/src/pages/Login/Login.jsx` | Login page |
| `frontend/src/pages/Profile/Profile.jsx` | Profile page |
| `frontend/src/pages/Register/Register.jsx` | Registration page |
| `frontend/src/pages/ReportDetails/ReportDetails.jsx` | Single report page |
| `frontend/src/pages/ReportHistory/ReportHistory.jsx` | Report history |
| `frontend/src/pages/Settings/Settings.jsx` | Settings page |
| `frontend/src/pages/Upload/Upload.jsx` | Upload page |
| `frontend/src/pages/Welcome/Welcome.jsx` | Get Started page |
| `frontend/src/routes/AuthGuard.jsx` | Redirects unauthenticated users |
| `frontend/src/services/api.js` | Axios instance with bearer token interceptor |
| `frontend/src/services/auth.js` | Authentication API calls |
| `frontend/src/services/notifications.js` | Notification API calls |
| `frontend/src/services/reports.js` | Report API calls |
| `frontend/src/utils/aiStatus.js` | Wording for explanation source and failure states |
| `frontend/src/utils/chat.js` | Chat helpers |
| `frontend/src/utils/modelPerformance.js` | Chart-data helpers for model metrics |
| `frontend/src/utils/notifications.js` | Service worker and Web Push subscription |
| `frontend/src/utils/patientName.js` | Patient-name display rule |
| `frontend/src/utils/performanceView.js` | Performance Metrics view logic (component currently unmounted) |
| `frontend/src/utils/profileValidation.js` | Profile validation mirror of the backend |
| `frontend/src/utils/speech.js` | Browser speech input/output helpers |
| `frontend/src/utils/spring.js` | Spring physics for intro animation |
| `frontend/src/utils/theme.js` | Light/dark theme handling |
| `frontend/tests/aiStatus.test.js` | Frontend test file: aiStatus |
| `frontend/tests/modelPerformance.test.js` | Frontend test file: modelPerformance |
| `frontend/tests/patientName.test.js` | Frontend test file: patientName |
| `frontend/tests/performanceMetrics.test.js` | Frontend test file: performanceMetrics |
| `frontend/tests/profileSettings.test.js` | Frontend test file: profileSettings |
| `frontend/tests/reportUi.test.js` | Frontend test file: reportUi |
| `frontend/vite.config.js` | Vite and dev-server configuration |
| `ml-service/.env.example` | Template of ML service configuration keys |
| `ml-service/.gitignore` | Ignore rules for the ML service |
| `ml-service/data/raw/Indian Liver Patient Dataset (ILPD).csv` | Public ILPD dataset (training data) |
| `ml-service/data/raw/SOURCE.md` | Dataset source and licence note |
| `ml-service/data/raw/ilpd_meta.json` | Dataset metadata |
| `ml-service/hn_ml/__init__.py` | Package marker |
| `ml-service/hn_ml/data.py` | Dataset loading (ILPD) |
| `ml-service/hn_ml/evaluate.py` | Evaluation metrics and baselines |
| `ml-service/hn_ml/features.py` | Feature engineering (FunctionTransformer step) |
| `ml-service/hn_ml/predict.py` | Loads the saved model; prediction and local explanation |
| `ml-service/hn_ml/schema.py` | Request/response schema and feature definitions |
| `ml-service/hn_ml/service.py` | FastAPI app: /health, /predict, /model, API-key check |
| `ml-service/hn_ml/train.py` | Training and model comparison; writes model and model card |
| `ml-service/models/1.0.0-b58b3c856a52/model.joblib` | Serialized deployed model (binary) |
| `ml-service/models/1.0.0-b58b3c856a52/model_card.json` | Model card: metrics, parameters, limitations |
| `ml-service/models/current.json` | Pointer to the active model version |
| `ml-service/requirements.txt` | Python dependencies for the ML service |
| `ml-service/scripts/dev-env.ps1` | Developer environment helper |
| `ml-service/scripts/install-startup-task.ps1` | Registers a Windows startup task for the ML service |
| `ml-service/scripts/model_ceiling.py` | Experiment comparing extra model families (not deployed) |
| `ml-service/scripts/start-service.ps1` | Starts the ML service on loopback |
| `ml-service/tests/test_ml.py` | Python tests for features, prediction and service |
| `package.json` | Root scripts that run backend/frontend/ML tests, the benchmark and the evaluation CLI |
