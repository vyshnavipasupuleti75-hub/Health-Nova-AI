import { chapter, table, ul, ol, p, callout, fig, code, pre, BADGE as B } from './html.mjs';
import { BACKEND, FRONTEND, PYTHON, NODE, NPM, AUDIT_DATE } from './facts.mjs';

export function cover() {
  return `<section class="cover">
  <div class="band"></div><div class="ring"></div><div class="ring2"></div>
  <div class="brand"><b>HealthNova</b> AI</div>
  <div class="title"><h1>HealthNova AI</h1><p>AI-Powered Medical Report Analysis and Healthcare Assistance System</p></div>
  <div class="doc"><h2>Complete Technical Project Report</h2>
    <table>
      <tr><td>Document type</td><td>Source-code audit and technical documentation (B.Tech project report, demonstration and viva reference)</td></tr>
      <tr><td>Audit date</td><td>${AUDIT_DATE}</td></tr>
      <tr><td>Repository state</td><td>Local working tree on branch <code>main</code> (uncommitted changes present); documented as found</td></tr>
      <tr><td>Basis</td><td>Every statement was checked against the source code, package manifests, saved model artifacts or a test executed during this audit. Items that could not be verified are marked "Not verified".</td></tr>
      <tr><td>Student / team</td><td><div class="fill"></div></td></tr>
      <tr><td>Guide / institution</td><td><div class="fill"></div></td></tr>
    </table></div>
  <div class="note"><b>Safety statement.</b> HealthNova AI is an educational decision-support tool. It does not diagnose disease, it is not clinically validated, and it is not a substitute for a qualified doctor. No real patient data appears in this report; all examples are synthetic.</div>
</section>`;
}

export function abstract() {
  return `<section class="chapter brk" id="abstract"><h1><span class="num"></span>Abstract</h1>
  <p class="lead">HealthNova AI is a web application that helps a person understand a laboratory report. The user uploads a PDF or an image of a report; the system reads the text, extracts each test with its value, unit and printed reference range, compares every value with the range, and shows which results are high, low or normal, how many are in range, and which patterns (for example a blood-sugar pattern or a liver-enzyme pattern) the abnormal values may point to, always with the supporting values and the missing or contradicting evidence.</p>
  <p>The system combines three different kinds of logic, and this report keeps them apart. <b>Deterministic code</b> (text extraction, parsing, unit conversion, reference-range comparison and 35 guideline-based rules) produces every number, status and finding. A <b>machine-learning model</b> (a scikit-learn Random Forest trained on the public UCI ILPD liver dataset and served by a separate FastAPI service) produces one optional, experimental liver-pattern estimate that is never used for findings. A <b>generative AI provider</b> (Google Gemini over REST) optionally writes the plain-language explanation; its answer is accepted only if it is complete, well-formed and passes a medical safety validator, otherwise a rule-based explanation is shown and the page says which one the reader is seeing. A second assistant, <b>Nova</b>, answers general health-education questions in English and Telugu by voice or text.</p>
  <p>The stack is React 19 with Vite on the front end, Node.js with Express 5 and MongoDB (Mongoose) on the back end, and Python with FastAPI for the model. Authentication uses bcrypt-hashed passwords, 7-day JSON Web Tokens and optional Google sign-in. The repository contains 177 backend tests, 51 front-end tests and 28 ML-service tests, all executed during this audit with no failures. The ML model\'s verified test-set accuracy is 65.8%, below the 71.1% majority-class baseline of its test split, and its ROC-AUC is 0.733; it is a research signal, not a diagnostic tool. No real-world accuracy of the report-reading pipeline has been established, and no clinical validation exists.</p>
  <p class="small"><b>Keywords:</b> medical report analysis, laboratory reference ranges, optical character recognition, Random Forest, ILPD, Gemini, safety validation, FastAPI, MERN-style stack.</p></section>`;
}

export function part1(D) {
  const out = [];

  out.push(chapter('intro', '1', 'Introduction and Problem Statement', `
  <h2>1.1 Background</h2>
  <p>A laboratory report lists dozens of numbers, abbreviations and reference ranges. People receive these reports before they see a doctor, often on paper or as a PDF, and have no easy way to tell which values matter. Searching the internet for each value is slow and can be misleading, because a value outside its range is a <i>laboratory abnormality</i>, not a diagnosis.</p>
  <h2>1.2 Problem statement</h2>
  <p>Build a system that (a) reads a real-world report file reliably, (b) shows exactly what was read, with units and ranges, (c) marks what is outside range and groups related abnormalities into possible findings with the evidence for and against each, (d) explains the result in plain language without overstating certainty, (e) never invents a value or a disease, and (f) tells the user clearly when it is unsure or when a doctor must review the result.</p>
  <h2>1.3 What HealthNova AI does</h2>
  ${ul([
    '<b>Report analysis</b>: upload (PDF, JPG, PNG, up to 10 MB), text extraction (PDF text layer or OCR), parsing of up to 104 known laboratory tests, unit normalisation, reference-range comparison, severity, score and risk level, 35 rule-based finding rules, a primary suspected condition with supporting, contradictory and missing evidence.',
    '<b>Explanation</b>: an optional Gemini-written educational explanation that is validated before display, with a rule-based explanation as the always-available fallback.',
    '<b>Experimental liver estimate</b>: an optional pattern match from a Random Forest, shown separately and in plain words only.',
    '<b>Report history</b>: save, list, reopen and delete reports; print to PDF from the browser.',
    '<b>Nova assistant</b>: a health-education chatbot (English and Telugu, text and voice).',
    '<b>Account features</b>: registration, sign-in (password or Google), profile, settings, dark mode, and optional browser notifications (report ready, drink-water reminders).',
  ])}
  ${callout('warn', 'Scope of the claims in this report', p('Only behaviour that exists in the source code is described. Where a capability is absent, partial or unproven, it is labelled ' + B.none + ', ' + B.part + ' or ' + B.unv + '. No clinical validation, regulatory approval, HIPAA or ABDM compliance is claimed or implied.'))}
  `));

  out.push(chapter('objectives', '2', 'Project Objectives and Scope', `
  <h2>2.1 Objectives (as implemented)</h2>
  ${ol([
    'Extract laboratory values accurately from PDF and image reports and show them next to their printed ranges.',
    'Detect abnormal values with a transparent, rule-based method (printed range first, a typical adult range only as a labelled fallback).',
    'Group abnormalities into possible findings, always labelled "suspected" or "requires confirmation", never "confirmed".',
    'Mark every uncertain reading for manual review instead of silently choosing one.',
    'Explain results in simple language using a generative model only under strict validation, with a safe fallback.',
    'Keep one user\'s reports private from other users (per-user queries and JWT authentication).',
    'Be honest about performance: report only verified metrics and state what is not established.',
  ])}
  <h2>2.2 In scope</h2>
  ${table(['Area', 'Included (verified in code)'], [
    ['Report types', 'Laboratory reports containing the 104 catalogued tests (blood count, metabolic, lipid, liver, kidney, thyroid, electrolytes, vitamins and iron, coagulation, tumour markers, urine, infection serology, vital signs)'],
    ['File types', 'PDF with a text layer; scanned PDFs only through the optional Gemini transcription fallback; JPG and PNG through local OCR'],
    ['Interpretation', 'Deterministic reference-range and guideline-threshold rules; one experimental ML liver pattern; optional generative explanation'],
    ['Users', 'Patient and doctor account types at registration (the doctor type has no separate features; see Chapter 14)'],
    ['Languages', 'Report analysis in English; chatbot and voice in English and Telugu'],
  ])}
  <h2>2.3 Out of scope (not implemented)</h2>
  ${ul([
    'Diagnosis, treatment or medication advice. The system is built to avoid these.',
    'Interpretation of imaging (X-ray, CT, MRI, ECG) or histology. No image-based ML (U-Net, CNN) exists in the project.',
    'Doctor-facing workflows, appointment booking, electronic health record integration, payment, or multi-user sharing of reports.',
    'Paediatric, pregnancy-specific or laboratory-specific reference-range libraries: only ranges printed on the report and one adult default table.',
    'Server-side generation of PDF files: "Download PDF" uses the browser print dialog.',
  ])}
  `));

  out.push(chapter('requirements', '3', 'Functional and Non-Functional Requirements', `
  <h2>3.1 Functional requirements and their implementation status</h2>
  ${table(['ID', 'Requirement', 'Status', 'Where implemented'], [
    ['FR1', 'Register and sign in with email and password; optional Google sign-in with account linking', B.impl, '<code>authController.js</code>, <code>Login.jsx</code>, <code>Register.jsx</code>, <code>GoogleSignIn.jsx</code>'],
    ['FR2', 'Upload a PDF, JPG or PNG report (maximum 10 MB)', B.impl, '<code>reportRoutes.js</code> (multer), <code>Upload.jsx</code>'],
    ['FR3', 'Extract text from PDF and images; reject invalid or corrupt files cleanly', B.impl, '<code>reportExtraction.js</code>'],
    ['FR4', 'Extract tests, values, units, ranges, flags and patient age, sex and name', B.impl, '<code>labParser.js</code>, <code>labCatalog.js</code>, <code>patientName.js</code>'],
    ['FR5', 'Classify each value high / low / normal against the report\'s own range, with a labelled fallback', B.impl, '<code>clinicalRules.evaluateMeasurement</code>'],
    ['FR6', 'Derive possible findings with supporting, contradicting and missing evidence; choose a primary suspected condition', B.impl, '<code>clinicalRules.deriveFindings</code>, <code>evidenceContext.js</code>, <code>primaryCondition.js</code>'],
    ['FR7', 'Compute value score, abnormality index and risk level', B.impl, '<code>reportAnalysis.js</code>'],
    ['FR8', 'Mark uncertain readings for manual review', B.impl, '<code>reportAnalysis.reviewReasonsFor</code>, <code>ReportAnalysisView.jsx</code>'],
    ['FR9', 'Generate a validated AI explanation with a rule-based fallback and a truthful source label', B.impl, '<code>reportAI.js</code>, <code>aiStatus.js</code>'],
    ['FR10', 'Optional experimental liver-pattern estimate from an ML service', B.impl, '<code>mlClient.js</code>, <code>ml-service/hn_ml</code>'],
    ['FR11', 'Save, list, reopen and delete reports; dashboard summary', B.impl, '<code>reportController.js</code>, <code>ReportHistory.jsx</code>, <code>Dashboard.jsx</code>'],
    ['FR12', 'Download the report as a PDF', B.part + ' browser print dialog only', '<code>ReportDetails.jsx</code> (<code>window.print()</code>)'],
    ['FR13', 'Chatbot in English and Telugu with voice input and read-aloud', B.impl, '<code>ChatPanel.jsx</code>, <code>chatController.js</code>, <code>aiService.js</code>, <code>chatService.js</code>'],
    ['FR14', 'Profile, settings, dark mode, notification preferences', B.impl, '<code>Profile.jsx</code>, <code>Settings.jsx</code>, <code>userController.js</code>'],
    ['FR15', 'Browser push notifications (report ready, water reminders)', B.part + ' needs VAPID keys', '<code>pushService.js</code>, <code>notificationScheduler.js</code>, <code>public/sw.js</code>'],
    ['FR16', 'Doctor-specific features', B.none, 'Only the role label at registration and sign-in exists'],
  ], { cls: 'compact' })}
  <h2>3.2 Non-functional requirements</h2>
  ${table(['Quality', 'Requirement', 'How it is met, or the gap'], [
    ['Correctness', 'Never invent values or diseases', 'Values come only from the report text; findings need supporting values; uncertain readings are flagged; 177 backend tests'],
    ['Safety', 'No diagnosis; no medication advice; no false reassurance', 'System prompts, a banned-wording validator, "suspected / requires confirmation" statuses; ' + B.gap + ' the chatbot\'s Gemini path has no output validator'],
    ['Privacy', 'Limit exposure of medical data', 'Per-user queries; patient name never sent to Gemini; ML service on loopback with a key; ' + B.gap + ' uploaded files are served without authentication (Chapter 14)'],
    ['Performance', 'Reasonable response times', 'Report analysis typically seconds; image OCR can take up to a minute (UI states this); AI call ~7–17 s measured; 120 s client timeout for uploads'],
    ['Availability', 'Degrade gracefully', 'ML, Gemini and push failures never block the analysis; rule-based text is the fallback'],
    ['Usability', 'Responsive, accessible UI', 'Responsive CSS, dark mode, labelled status text, keyboard-friendly forms'],
    ['Maintainability', 'Tested, documented', '256 automated tests across three suites; docs in <code>docs/</code>; ' + B.none + ' no linter or type-checker configured'],
  ], { cls: 'compact' })}
  `));

  out.push(chapter('stack', '4', 'Technology Stack Overview', `
  <p>Versions below were read from the installed packages on the audit machine on ${AUDIT_DATE}. The manifests themselves mostly declare <code>"latest"</code> for dependencies, so a fresh install could resolve different versions (a reproducibility risk noted in Chapter 17).</p>
  <h2>4.1 Front end</h2>
  ${table(['Technology', 'Version', 'Role in the project'], [
    ['React', FRONTEND.react, 'Component UI (function components and hooks)'], ['React DOM', FRONTEND['react-dom'], 'Rendering'],
    ['Vite', FRONTEND.vite, 'Dev server (port 5175, strict) and production build; plugin <code>@vitejs/plugin-react</code> ' + FRONTEND['@vitejs/plugin-react']],
    ['React Router', FRONTEND['react-router-dom'], 'Routes, protected routes, redirects'], ['axios', FRONTEND.axios, 'HTTP client with token and 401 interceptors'],
    ['react-hook-form', FRONTEND['react-hook-form'], 'Login, Register and Profile forms'], ['Recharts', FRONTEND.recharts, 'Report charts (pie, bar, line)'],
    ['three.js', FRONTEND.three, 'Animated introduction scene only'], ['react-icons', FRONTEND['react-icons'], 'Icons'],
    ['JavaScript (ES modules)', '-', 'No TypeScript was found'], ['Plain CSS', '-', 'Variables, light and dark themes; no CSS framework in the front end'],
    ['Browser APIs', '-', 'Web Speech (recognition and synthesis), Service Worker and Push, localStorage / sessionStorage, print'],
  ], { cls: 'compact' })}
  <h2>4.2 Back end</h2>
  ${table(['Technology', 'Version', 'Role in the project'], [
    ['Node.js', NODE + ' (audit machine; no <code>engines</code> field)', 'Runtime (ES modules)'], ['npm', NPM, 'Package manager'],
    ['Express', BACKEND.express, 'REST API (Express 5)'], ['Mongoose', BACKEND.mongoose, 'MongoDB ODM'],
    ['jsonwebtoken', BACKEND.jsonwebtoken, 'JWT sign / verify'], ['bcrypt', BACKEND.bcrypt, 'Password hashing (cost 10)'],
    ['cors', BACKEND.cors, 'Origin allow-list'], ['multer', BACKEND.multer, 'Multipart uploads to disk'], ['dotenv', BACKEND.dotenv, 'Environment loading'],
    ['pdf-parse', BACKEND['pdf-parse'], 'PDF text extraction'], ['Tesseract.js', BACKEND['tesseract.js'], 'OCR for JPG and PNG'], ['Jimp', BACKEND.jimp, 'Image decoding and OCR pre-processing'],
    ['web-push', BACKEND['web-push'], 'VAPID Web Push'], ['google-auth-library', BACKEND['google-auth-library'], 'Verifies Google ID tokens'], ['nodemon', BACKEND.nodemon, 'Development reload'],
    ['node:test', 'built in', 'Test runner (no Jest, Mocha or Supertest)'],
  ], { cls: 'compact' })}
  <h2>4.3 ML service, database and AI</h2>
  ${table(['Technology', 'Version', 'Role in the project'], [
    ['Python', PYTHON.python, 'ML service runtime (virtual environment kept outside the repository on this machine)'], ['FastAPI', PYTHON.fastapi, 'Internal HTTP API for the model'], ['Uvicorn', PYTHON.uvicorn, 'ASGI server (loopback port 8001)'],
    ['scikit-learn', PYTHON['scikit-learn'], 'Pipeline, imputer, Random Forest, metrics'], ['XGBoost', PYTHON.xgboost, 'Second model family, trained and compared, not served'],
    ['pandas / NumPy / joblib', `${PYTHON.pandas} / ${PYTHON.numpy} / ${PYTHON.joblib}`, 'Data handling and model persistence'], ['pytest', 'per requirements', 'ML tests'],
    ['MongoDB', 'server version not verified', 'Database; the connection string comes from <code>MONGO_URI</code> (Atlas <code>mongodb+srv</code> is supported, including a DNS fallback)'],
    ['Google Gemini API', 'default model <code>gemini-flash-latest</code> (<code>GEMINI_MODEL</code>)', 'Explanation, chat and transcription fallback over REST; no SDK is installed'],
    ['Google Identity Services', '-', 'Optional sign-in (script loaded in the browser; token verified on the server)'],
  ], { cls: 'compact' })}
  <h2>4.4 Items checked and not found</h2>
  ${ul([
    'No TypeScript, no ESLint / Prettier configuration, no Jest, Vitest, Supertest or jsdom, no Docker or CI configuration file was found in the repository.',
    '<code>tailwindcss</code> and <code>@react-oauth/google</code> exist in the repository-root <code>node_modules</code> / manifest but are not used by the front-end source.',
    'No rate-limiting, <code>helmet</code> or input-schema library (Joi, Zod) is a dependency.',
  ])}
  `));

  out.push(chapter('architecture', '5', 'System Architecture', `
  <p>HealthNova AI is a three-tier web application plus one internal service. The browser talks only to the Express API. Express talks to MongoDB, to the Python ML service on loopback, and (when configured) to Gemini and browser push services. Figure 1 shows the components; the colour code separates deterministic code, ML inference and generative AI.</p>
  ${fig(D.architecture, 'Figure 1 — High-level system architecture (components verified in source code)')}
  <h2>5.1 Runtime layout</h2>
  ${table(['Component', 'Default address', 'Started by', 'Notes'], [
    ['Front end (Vite dev server)', '<code>http://localhost:5175</code>', '<code>npm run dev</code> in <code>frontend</code>', 'Port from <code>VITE_DEV_PORT</code>; strict port'],
    ['Back end (Express)', '<code>http://localhost:5000</code>', '<code>npm run dev</code> / <code>npm start</code> in <code>backend</code>', 'Exits at start-up if <code>MONGO_URI</code> or <code>JWT_SECRET</code> is missing'],
    ['ML service (FastAPI)', '<code>http://127.0.0.1:8001</code>', '<code>ml-service/scripts/start-service.ps1</code>', 'Loopback only; needs the same key as the back end'],
    ['MongoDB', 'from <code>MONGO_URI</code>', 'external', 'Back end retries the connection every 15 s on failure'],
    ['Upload folder', '<code>backend/uploads</code>', 'back end', 'Report files and profile photos'],
  ], { cls: 'compact' })}
  <h2>5.2 Which part produces which output</h2>
  <p>The most important architectural rule is that each output has exactly one kind of source. The table is the reference for any question of the form "is this AI?".</p>
  ${table(['Output on the report page', 'Source', 'Kind'], [
    ['Extracted text, tests, values, units, printed ranges, patient age / sex / name', 'pdf-parse, Tesseract.js (OCR), <code>labParser</code>', 'Deterministic (OCR is a recognition model, but the parsing is rules)'],
    ['High / low / normal status, severity, value score, abnormality index, risk level', '<code>clinicalRules</code>, <code>reportAnalysis</code>', 'Deterministic'],
    ['Possible findings, primary suspected condition, supporting / contradicting / missing evidence, next steps', '35 rule functions, <code>evidenceContext</code>, <code>primaryCondition</code>', 'Deterministic (guideline thresholds)'],
    ['"Experimental screening estimate" card (liver reports only)', 'ML service, Random Forest', 'Machine learning'],
    ['Overview and explanation text (when labelled "AI educational explanation")', 'Gemini, after validation', 'Generative AI'],
    ['Overview and explanation text (when labelled "Rule-based explanation")', '<code>buildRuleSummary</code>', 'Deterministic'],
    ['Nova chatbot answers', 'Gemini when a key is set, otherwise <code>chatService</code> keyword rules', 'Generative AI or deterministic'],
  ], { cls: 'compact' })}
  <h2>5.3 Trust boundaries</h2>
  ${ul([
    '<b>Browser to API</b>: untrusted input; JWT required for everything except health, register, login and Google sign-in.',
    '<b>API to ML service</b>: private network hop protected by a shared secret (<code>X-API-Key</code>, compared in constant time); the service refuses to answer if no key is configured.',
    '<b>API to Gemini</b>: report values (not the patient name) and, for scanned files only, the file itself leave the server when a key is configured (Chapter 14).',
    '<b>Model artifact</b>: a Python pickle (<code>model.joblib</code>); only artifacts produced by the project\'s own training script should be loaded.',
  ])}
  `));

  out.push(chapter('frontend', '6', 'Frontend Architecture', `
  <h2>6.1 Directory structure</h2>
  ${pre(`frontend/
  public/            sw.js (service worker: push only), notification icons
  src/
    main.jsx         entry: theme, easing, service-worker registration
    App.jsx          routes, start-up intro, notification-click navigation
    auth/            AuthContext.jsx (user, settings, session restore)
    routes/          AuthGuard.jsx
    layouts/         DashboardLayout.jsx (sidebar, header, floating chat)
    pages/           Welcome, Login, Register, Home, Dashboard, Upload, Analysis,
                     ReportDetails, ReportHistory, Chatbot, Profile, Settings   (12 pages)
    components/      ReportAnalysisView, PrimaryCondition, MlPredictionCard, ChatPanel,
                     FloatingChat, MarkdownMessage, GoogleSignIn, StatCard, ... (28 + intro/)
    services/        api.js (axios), auth.js, reports.js, notifications.js
    utils/           aiStatus, patientName, profileValidation, speech, chat, theme,
                     notifications, spring, performanceView, modelPerformance
    styles/          variables.css, global.css, theme-dark.css + one file per page area
  tests/             6 node:test files (pure functions and source-structure checks)`)}
  <h2>6.2 Routing and protected pages</h2>
  ${table(['Route', 'Page', 'Access'], [
    ['<code>/</code>', 'Welcome (animated introduction, three.js)', 'Public'],
    ['<code>/login</code>, <code>/register</code>', 'Login, Register (PublicOnly: signed-in users are redirected to the dashboard)', 'Public'],
    ['<code>/dashboard</code>, <code>/home</code>', 'Dashboard (saved-report count, latest report, health score), Home (quick actions)', 'AuthGuard'],
    ['<code>/upload</code>', 'Upload form (PDF, JPG, PNG; 10 MB check before sending)', 'AuthGuard'],
    ['<code>/analysis</code>', 'Result of the latest upload (unsaved draft) with Save and Discard', 'AuthGuard'],
    ['<code>/history</code>, <code>/reports/:id</code>', 'Saved reports list; full saved report with "Download PDF"', 'AuthGuard'],
    ['<code>/chatbot</code>', 'Nova assistant page (also available as a floating widget)', 'AuthGuard'],
    ['<code>/profile</code>, <code>/settings</code>', 'Personal and health details; notifications, language, dark mode', 'AuthGuard'],
    ['<code>*</code>', 'Redirect to <code>/dashboard</code> (signed in) or <code>/login</code>', 'Any'],
  ], { cls: 'compact' })}
  <p><code>AuthGuard</code> sends users without a session to <code>/login</code>. This is a convenience only: every data route is also protected by the JWT middleware on the server.</p>
  <h2>6.3 State, API access and forms</h2>
  ${ul([
    '<b>State</b>: React hooks and one context, <code>AuthContext</code> (user, settings, loading flag). On load it restores the session by calling <code>GET /api/users/profile</code> with the stored token; a failure clears the token. On logout it clears the cached report and the chat history.',
    '<b>API layer</b>: one axios instance (<code>baseURL</code> from <code>VITE_API_URL</code>, 15 s timeout). A request interceptor adds <code>Authorization: Bearer</code>; a response interceptor removes the token on 401. <code>getApiErrorMessage</code> turns errors into user-readable text. Uploads use a 120 s timeout; the chat uses 120 s.',
    '<b>Forms</b>: react-hook-form for Login, Register and Profile, with shared validators (<code>profileValidation.js</code>) that mirror the server rules; Upload is a plain file input with drag-and-drop and a client-side type and size check.',
    '<b>Styling</b>: CSS custom properties in <code>variables.css</code>, a dark theme in <code>theme-dark.css</code> switched by a <code>data-theme</code> attribute, and one stylesheet per area; responsive breakpoints for mobile and tablet.',
  ])}
  <h2>6.4 The report analysis page</h2>
  <p><code>ReportAnalysisView.jsx</code> is the largest component. In page order it shows: urgent-finding and information banners; the <b>Patient Summary</b> (patient name or "None", file name as a labelled secondary line, risk pill, age and sex, report date, test type, value score); four statistic cards (values within range, main possible finding, risk level, abnormality index); the <b>Medical Summary</b> (primary suspected condition with supporting values, other findings and next steps, then the overview, the explanation with its source label, key findings, observations and questions for a doctor); <b>Possible Findings</b>; <b>Values Read From Your Report</b> (with "Check original" marks); the experimental estimate card; charts (value score gauge, result distribution pie, out-of-range cards, percentage-of-limit bar chart, vitals bar chart, score trend line); daily-health suggestions; diet guidance; medical recommendations and limitations.</p>
  <p>Components that exist but are <b>not mounted</b> on any page: <code>MlMetrics</code>, <code>MlCharts</code>, <code>ModelPerformance</code> and <code>PerformanceMetrics</code> (research-metric displays that were removed from the report page; kept for possible future use).</p>
  <h2>6.5 Chat, speech and notifications in the browser</h2>
  ${ul([
    '<code>ChatPanel</code> sends the question and the last 8 turns to <code>POST /api/chat</code>, keeps messages in <code>sessionStorage</code> (lost when the tab closes), renders replies with a small custom Markdown component and can read them aloud (speech synthesis, voices <code>en-GB</code> and <code>te-IN</code>).',
    'Voice input uses the browser\'s speech-recognition API where available; otherwise the user is told it is unsupported.',
    '<code>public/sw.js</code> handles push events and notification clicks only; it has no fetch handler and caches nothing.',
  ])}
  <h2>6.6 Loading, error and empty states</h2>
  <p>Pages show loading placeholders (for example "Opening complete report..."), explicit error messages from the API, an empty-history message, a "Not enough data" dashboard state, an unavailable state for the experimental estimate, and a fixed-wording status for the explanation source. The front-end tests do not render components; they test pure functions and read source files for structure, so visual behaviour was verified separately in a real browser during development (not part of the repository\'s automated suite).</p>
  `));

  out.push(chapter('backend', '7', 'Backend Architecture', `
  <h2>7.1 Request pipeline</h2>
  ${fig(D.requestFlow, 'Figure 2 — Frontend-to-backend request flow')}
  <p><code>server.js</code> loads <code>backend/.env</code>, refuses to start without <code>MONGO_URI</code> and <code>JWT_SECRET</code>, builds the CORS allow-list from <code>CLIENT_URL</code> (and its <code>localhost</code> / <code>127.0.0.1</code> twin), mounts <code>express.json({ limit: '1mb' })</code>, serves <code>/uploads</code> statically, registers five route groups and the error handler, listens on <code>PORT</code> (default 5000), connects to MongoDB with automatic retries and starts the notification scheduler.</p>
  <h2>7.2 Source organisation</h2>
  ${table(['Layer', 'Files', 'Responsibility'], [
    ['Routes', '<code>authRoutes</code>, <code>userRoutes</code>, <code>reportRoutes</code>, <code>chatRoutes</code>, <code>notificationRoutes</code>', 'Map paths to controllers; attach <code>auth</code> middleware and multer'],
    ['Controllers', '<code>authController</code>, <code>userController</code>, <code>reportController</code>, <code>chatController</code>, <code>notificationController</code>', 'Validate input, call services, shape HTTP responses'],
    ['Middleware', '<code>auth.js</code>, <code>errorHandler.js</code>', 'JWT authentication; mapping of multer, duplicate-key and validation errors'],
    ['Models', '<code>User</code>, <code>Report</code>, <code>PushSubscription</code>', 'Mongoose schemas (Chapter 8)'],
    ['Services (17)', 'see table below', 'All domain logic'],
    ['Config', '<code>config/db.js</code>', 'MongoDB connection, DNS fallback, retry, safe error summary'],
    ['Evaluation tooling', '<code>backend/evaluation/real-world</code>', 'CLI to evaluate real, de-identified reports (no real data present)'],
  ], { cls: 'compact' })}
  ${table(['Service', 'Responsibility'], [
    ['<code>reportExtraction.js</code>', 'File-signature check; PDF text; image decode and two-pass OCR'],
    ['<code>labParser.js</code>', 'Lines to measurements: aliases, values, comparators, units, ranges, flags; wrapped rows; two results per line; patient age and sex'],
    ['<code>labCatalog.js</code>', '104 analytes, 544 aliases, unit conversions, plausibility bounds, typical adult ranges'],
    ['<code>patientName.js</code>', 'Patient-name extraction from labelled fields only'],
    ['<code>clinicalRules.js</code>', 'Range evaluation, severity, 35 finding rules'],
    ['<code>evidenceContext.js</code>, <code>primaryCondition.js</code>', 'Supporting / contradictory / missing evidence; primary-condition ranking'],
    ['<code>reportAnalysis.js</code>', 'Orchestrates the whole analysis and builds the stored <code>analysis</code> object'],
    ['<code>reportAI.js</code>', 'Gemini explanation: request, finish-reason handling, strict parsing, safety validator, status codes'],
    ['<code>mlClient.js</code>', 'Feature mapping and calls to the ML service; status handling; 60 s model-card cache'],
    ['<code>aiService.js</code>, <code>chatService.js</code>', 'Chatbot: Gemini call, and the rule-based reply engine'],
    ['<code>pushService.js</code>, <code>notificationScheduler.js</code>', 'Web Push subscriptions and sending; minute-by-minute water-reminder scheduler'],
    ['<code>dashboardSummary.js</code>, <code>profileValidation.js</code>, <code>evaluationSummary.js</code>', 'Dashboard numbers; profile rules; published evaluation result (currently "not established")'],
  ], { cls: 'compact' })}
  <h2>7.3 Validation, errors and logging</h2>
  ${ul([
    '<b>Validation</b>: hand-written checks in controllers and <code>profileValidation.js</code> (no schema library); Mongoose schema validation as a second layer.',
    '<b>Errors</b>: controllers call <code>next(error)</code>; <code>errorHandler</code> logs the error server-side and returns <code>{ message }</code> with a status (multer size limit 400, duplicate key 409, validation 400, otherwise <code>error.status</code> or 500). Stack traces are not returned.',
    '<b>Logging</b>: <code>console</code> output only (no logging library). Report and chat requests carry a request id. Report logs contain the user id, the stored file name and counts; AI logs contain status words and token counts only; no report values, prompts or keys are logged (verified by an automated test).',
    '<b>Health checks</b>: <code>GET /api/health</code> on the API; <code>GET /health</code> on the ML service (reports the model version).',
    '<b>Inter-service communication</b>: <code>mlClient</code> uses <code>fetch</code> with an abort timeout (4 s default); every failure becomes a status object, never an exception, so the report always completes.',
  ])}
  `));

  return out;
}
