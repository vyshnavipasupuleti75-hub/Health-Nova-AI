import { chapter, table, ul, ol, p, callout, fig, pre, eq, BADGE as B, pct, f3 } from './html.mjs';
import { CARD, AUDIT_DATE, EXECUTED, TEST_FILES } from './facts.mjs';

const M = CARD.models; const RF = M.random_forest; const XG = M.xgboost;

export function part3(D) {
  const out = [];

  out.push(chapter('api', '13', 'API Documentation', `
  <p>All paths below were read from <code>backend/routes</code>, <code>backend/server.js</code> and the controllers. "Auth" means a valid <code>Authorization: Bearer &lt;JWT&gt;</code> header (otherwise 401 <code>{ message }</code>). Errors are JSON <code>{ message }</code> unless stated. No tokens or secrets appear in this table.</p>
  <h2>13.1 Back-end endpoints</h2>
  ${table(['Method and path', 'Auth', 'Purpose and request', 'Success response', 'Error responses', 'Code'], [
    ['<b>GET</b> <code>/api/health</code>', 'No', 'Liveness check', '200 <code>{ status:"ok", name }</code>', '-', '<code>server.js</code>'],
    ['<b>POST</b> <code>/api/auth/register</code>', 'No', 'Create account. Body: <code>name, email, password, role?</code> (patient | doctor), <code>phone?, dateOfBirth?</code>; patients also <code>age, bloodGroup</code>', '201 <code>{ token, user }</code>', '400 missing field, password &lt; 6, bad role, patient without age / blood group · 409 email exists', '<code>authController.register</code>'],
    ['<b>POST</b> <code>/api/auth/login</code>', 'No', 'Password sign-in. Body: <code>email, password, role?</code>', '200 <code>{ token, user }</code>', '400 missing · 401 "Invalid email or password" · 403 role mismatch', '<code>authController.login</code>'],
    ['<b>POST</b> <code>/api/auth/google</code>', 'No', 'Google sign-in. Body: <code>credential</code> (Google ID token), <code>role?</code>', '200 / 201 <code>{ token, user }</code>', '409 <code>{ code:"GOOGLE_LINK_REQUIRED", email, linkToken }</code> · 400 · 401 unverifiable · 403 role · 503 not configured', '<code>authController.googleLogin</code>'],
    ['<b>POST</b> <code>/api/auth/google/link</code>', 'No', 'Link Google to a password account. Body: <code>linkToken, password</code>', '200 <code>{ token, user }</code>', '400 · 401 bad / expired token or wrong password · 409 already linked', '<code>authController.linkGoogleAccount</code>'],
    ['<b>GET</b> <code>/api/users/profile</code>', 'Yes', 'Current user (password excluded)', '200 user object', '401', '<code>userController.getProfile</code>'],
    ['<b>PUT</b> <code>/api/users/profile</code>', 'Yes', 'Update an allow-listed set of profile fields (name, phone, age, gender, bloodGroup, height, weight, emergencyContact, address, dateOfBirth, medicalConditions)', '200 user object', '400 <code>{ message, errors }</code> per field', '<code>updateProfile</code>'],
    ['<b>PUT</b> <code>/api/users/settings</code>', 'Yes', 'Update <code>healthNotifications, darkMode, language (en|te), waterReminders{ enabled, intervalMinutes }</code>', '200 user object', '400 invalid value', '<code>updateSettings</code>'],
    ['<b>POST</b> <code>/api/users/profile-picture</code>', 'Yes', 'Multipart field <code>picture</code>; JPG, PNG or WEBP, up to 3 MB', '200 user object', '400 wrong type / size / count', '<code>uploadProfilePicture</code>'],
    ['<b>DELETE</b> <code>/api/users/profile-picture</code>', 'Yes', 'Remove the photo and its file', '200 user object', '-', '<code>removeProfilePicture</code>'],
    ['<b>POST</b> <code>/api/reports/upload</code>', 'Yes', 'Multipart field <code>report</code>; PDF, JPG or PNG, up to 10 MB. Runs the full analysis and stores a draft', '201 <code>{ message, reportId, report, notificationPushed }</code>', '400 no file / wrong type / too large · 401 · 422 invalid, corrupt or password-protected file · 500', '<code>reportController.uploadReport</code>'],
    ['<b>GET</b> <code>/api/reports</code>', 'Yes', 'The user\'s saved reports, newest first (without extracted text)', '200 array of reports', '401', '<code>listReports</code>'],
    ['<b>GET</b> <code>/api/reports/summary</code>', 'Yes', 'Dashboard numbers', '200 <code>{ savedCount, latest, healthScore, latestDraft }</code>', '401', '<code>reportSummary</code>'],
    ['<b>GET</b> <code>/api/reports/:id</code>', 'Yes', 'One report with analysis (primary condition and patient name derived for older records)', '200 report', '404 not found or not owned', '<code>getReport</code>'],
    ['<b>PATCH</b> <code>/api/reports/:id/save</code>', 'Yes', 'Mark a draft as saved', '200 <code>{ message, report }</code>', '404', '<code>saveReport</code>'],
    ['<b>DELETE</b> <code>/api/reports/:id</code>', 'Yes', 'Delete a report and its stored file', '200 <code>{ message }</code>', '404', '<code>deleteReport</code>'],
    ['<b>GET</b> <code>/api/reports/ml/model-performance</code>', 'Yes', 'Proxy to the model card of the ML service (cached 60 s)', '200 <code>{ status:"ok", card }</code> or <code>{ status: disabled | not-trained | unavailable, message }</code>', '401', '<code>modelPerformance</code>'],
    ['<b>GET</b> <code>/api/reports/evaluation-summary</code>', 'Yes', 'Published real-world evaluation result', '200 <code>{ status:"not-established" }</code> today (nothing is published)', '401', '<code>evaluationSummary</code>'],
    ['<b>POST</b> <code>/api/chat</code>', 'Yes', 'Body: <code>message, language?, history?, requestId?</code>', '200 <code>{ reply, language, provider, complete, requestId }</code>', '400 empty message · 503 <code>AI_QUOTA_EXCEEDED</code> · 502 <code>AI_SERVICE_UNAVAILABLE</code>', '<code>chatController.chat</code>'],
    ['<b>GET</b> <code>/api/notifications/config</code>', 'Yes', 'Whether push is configured, the public VAPID key, subscription count', '200 <code>{ pushConfigured, publicKey, subscriptions }</code>', '401', '<code>notificationController</code>'],
    ['<b>POST</b> <code>/api/notifications/subscription</code>', 'Yes', 'Register a browser push subscription', '201 <code>{ subscribed:true }</code>', '400 invalid · 410 <code>SUBSCRIPTION_EXPIRED</code> · 503 not configured', 'same'],
    ['<b>DELETE</b> <code>/api/notifications/subscription</code>', 'Yes', 'Body: <code>endpoint</code> (own subscriptions only)', '200 <code>{ subscribed:false }</code>', '400', 'same'],
    ['<b>POST</b> <code>/api/notifications/test</code>', 'Yes', 'Send a test push (10 s cool-down per user)', '200 <code>{ delivered }</code>', '409 no browser · 429 cool-down · 503', 'same'],
    ['<b>GET</b> <code>/uploads/*</code>', '<b>No</b> ' + B.gap, 'Static files (report files and profile photos)', '200 file', '404', '<code>express.static</code>'],
  ], { cls: 'compact' })}
  <h2>13.2 ML service endpoints (internal, not exposed to browsers)</h2>
  ${table(['Method and path', 'Auth', 'Purpose', 'Responses'], [
    ['<b>GET</b> <code>/health</code>', 'No', 'Model loaded?', '200 <code>{ status:"ok", modelVersion }</code> · 503 <code>model-unavailable</code>'],
    ['<b>GET</b> <code>/v1/model-card</code>', '<code>X-API-Key</code>', 'The model card JSON', '200 · 401 wrong key · 503 key not configured or no model'],
    ['<b>POST</b> <code>/v1/predict</code>', '<code>X-API-Key</code>', 'Body <code>{ features }</code>; returns status, score, threshold, pattern, top contributors, out-of-range inputs', '200 · 422 <code>{ status:"invalid-input", problems }</code> · 401 · 503 · 500 generic (input is never echoed)'],
  ], { cls: 'compact' })}
  <p class="small">Interactive documentation (<code>/docs</code>, <code>/redoc</code>, OpenAPI) is switched off in the ML service.</p>
  <h2>13.3 Verification level</h2>
  ${ul([
    '<b>Verified from source</b>: every path, method, authentication requirement and error code above.',
    '<b>Exercised during this audit</b> (live, against a local test server): <code>GET /api/health</code> → 200; <code>GET /api/reports</code> and <code>POST /api/chat</code> without a token → 401; <code>GET /uploads/&lt;missing file&gt;</code> without a token → 404 (an authenticated route would answer 401).',
    '<b>Exercised in earlier work, not re-run here</b>: a two-account check (23 of 23 passed): owner can read; another account gets 404 for read, save and delete; missing or forged token gives 401; wrong file types, empty, corrupt and oversized uploads are rejected with 4xx and the server stays healthy. Those scripts are not part of the repository.',
    '<b>Not exercised</b>: register, login, profile, settings and photo endpoints with a real database; notification endpoints with real VAPID keys.',
  ])}
  `));

  out.push(chapter('security', '14', 'Authentication and Security', `
  <h2>14.1 Authentication flow</h2>
  ${fig(D.authFlow, 'Figure 8 — Authentication and authorisation flow')}
  <h2>14.2 Implemented protections</h2>
  ${table(['Area', 'Implemented behaviour (verified in code)'], [
    ['Passwords', 'Hashed with bcrypt (cost 10); never returned (the auth middleware excludes <code>password</code>); minimum 6 characters'],
    ['Tokens', 'JWT signed with <code>JWT_SECRET</code>, payload <code>{ id }</code>, <b>expiry 7 days</b>; the server refuses to start without <code>JWT_SECRET</code>'],
    ['Authorisation', 'Every data route sits behind the <code>auth</code> middleware; report, push and profile operations always use <code>req.user._id</code> from the verified token, never an id from the request body'],
    ['Google sign-in', 'ID token verified by <code>google-auth-library</code> (signature, audience, issuer, expiry); verified email required; an existing password account can only be linked by entering its password (10-minute, purpose-bound link token), so a Google account cannot take over an account by email alone'],
    ['CORS', 'Allow-list from <code>CLIENT_URL</code> (plus its localhost / 127.0.0.1 twin); requests from other origins are rejected; credentials allowed'],
    ['Input limits', 'JSON bodies 1 MB; report files 10 MB; photos 3 MB; chat history trimmed to 16 items; extracted text capped at 100,000 characters'],
    ['File validation', 'multer MIME allow-list <b>and</b> a magic-byte signature check; images must decode; failed files are deleted; photo extension chosen from the allowed MIME type'],
    ['ML service', 'Loopback by default; every <code>/v1</code> route needs <code>X-API-Key</code> compared with <code>hmac.compare_digest</code>; answers 503 when no key is set; API docs disabled; request bodies are never logged; errors never echo input'],
    ['Secrets', '<code>.env</code> files are git-ignored (only <code>*.env.example</code> templates are committed); the Gemini key is sent in a header and never logged; the front end receives only <code>VITE_*</code> values (API URL, port, Google client id)'],
    ['Push', 'Subscriptions accepted only from known push services over HTTPS; notification text never contains medical values (tested); the service worker opens only same-origin app paths'],
    ['AI output', 'Strict parsing, finish-reason check and the safety validator (Chapter 11); fixed, safe wording for failures'],
    ['Logging', 'Request ids; no passwords, tokens, report values, prompts or provider messages are logged by the AI, ML or report code (automated test for the report path)'],
  ], { cls: 'compact' })}
  <h2>14.3 Gaps and risks found in this audit</h2>
  ${table(['#', 'Finding', 'Evidence', 'Why it matters', 'Recommended improvement'], [
    ['1', '<b>Uploaded files are served without authentication</b>', '<code>app.use("/uploads", express.static(...))</code>; a request for a missing file returns 404, not 401 (checked live)', 'Anyone who learns a file\'s URL (timestamp plus random number) can download a medical report', 'Remove the static mount for reports; serve through an authenticated, ownership-checked route or store files outside the web root'],
    ['2', 'Stored file extension comes from the client\'s file name', '<code>path.extname(file.originalname)</code> in the multer storage; the verified type is not used', 'A genuine PDF named <code>x.html</code> would be stored and served as HTML (not exploited or tested here)', 'Derive the extension from the verified signature'],
    ['3', 'No rate limiting, account lock-out or multi-factor authentication', 'No such code or dependency found', 'Password guessing and Gemini-quota exhaustion by a signed-in user are not limited', 'Add rate limits (login, upload, chat) and optional MFA'],
    ['4', 'Long-lived token, kept in <code>localStorage</code>, no revocation', '<code>expiresIn: "7d"</code>; no refresh or deny-list; logout is client-side only', 'A stolen token works for up to 7 days; script injection would expose it', 'Shorter access tokens with refresh, server-side revocation, HttpOnly cookies, a strict Content-Security-Policy'],
    ['5', 'No security-header middleware; <code>X-Powered-By: Express</code> is sent', 'Response headers checked live; no <code>helmet</code> dependency', 'Missing hardening headers', 'Add <code>helmet</code>; disable <code>x-powered-by</code>'],
    ['6', 'Weak password policy', 'Minimum 6 characters, no other rule', 'Easily guessed passwords', 'Longer minimum, breached-password check'],
    ['7', 'Chatbot Gemini replies are not validated', '<code>aiService.generateAIReply</code> returns the text as is', 'Medical wording relies on the model obeying the prompt', 'Apply a validator and a finish-reason check as for report explanations'],
    ['8', 'Report content leaves the server for Gemini', 'Values (not the patient name) in every explanation request; the whole file in the transcription fallback', 'Third-party processing of health data', 'Make it an explicit, documented opt-in; keep <code>AI_PROVIDER=local</code> as the safe default for sensitive use'],
    ['9', 'Medical text stored unencrypted at application level; no audit log, retention policy, consent record or account-deletion endpoint', 'Schemas and routes', 'Privacy and governance obligations are not met by the code alone', 'Encryption at rest, audit trail, retention and deletion features'],
    ['10', 'Unpinned dependencies; known vulnerabilities reported', 'Manifests use <code>"latest"</code>; <code>npm audit</code> (run earlier the same day) listed 3 high-severity items in the front end (axios directly, nanoid and source-map-js through Vite), with non-breaking fixes available', 'Builds are not reproducible; known issues remain', 'Pin versions, commit lock files, run <code>npm audit fix</code> (without <code>--force</code>) and review'],
    ['11', 'Model artifact is a pickle', '<code>joblib.load</code> in <code>predict.py</code>', 'Loading an untrusted file would run code', 'Keep artifacts trusted; consider a safer export format'],
  ], { cls: 'compact' })}
  <h2>14.4 Medical safety measures</h2>
  ${ul([
    'The analysis never says "confirmed". Findings are "suspected" or "requires confirmation"; the experimental estimate is described as a pattern match, "not the chance that you have a liver condition", with a doctor-confirmation note.',
    'Urgent findings (for example critical potassium, haemoglobin, platelet count or glucose) produce a banner with emergency advice; the local chatbot returns an emergency message for urgent phrases.',
    'Uncertain extraction is flagged for checking against the original; implausible values are not interpreted; adult ranges are not applied to children.',
    'Risks that remain: an extraction error that still looks plausible, an unusual layout read incorrectly, a wrong printed range on the report, or a reader treating the output as a diagnosis. The page carries limitations and doctor-review wording, but no code can remove the last risk.',
  ])}
  ${callout('warn', 'Compliance statement', p('HealthNova AI has not been assessed against HIPAA, ABDM, GDPR or any medical-device regulation, and nothing in the code or this report should be read as a claim of compliance, clinical validation or production-grade security. The gaps above must be addressed, and a formal review performed, before any use with real patients.'))}
  `));

  out.push(chapter('training', '15', 'Dataset and Training Methodology', `
  <h2>15.1 Dataset</h2>
  ${table(['Item', 'Verified detail'], [
    ['Name and source', 'ILPD (Indian Liver Patient Dataset), UCI Machine Learning Repository; licence CC BY 4.0 as stated on the dataset page; citation Ramana, Surendra, Babu, Venkateswarlu (2012)'],
    ['File', '<code>ml-service/data/raw/Indian Liver Patient Dataset (ILPD).csv</code> (no header row; column order in <code>hn_ml/schema.py</code>); provenance and SHA-256 recorded in <code>SOURCE.md</code>'],
    ['Records', `${CARD.dataset.audit.rows} raw rows; ${CARD.dataset.audit.exactDuplicateRows} exact duplicates removed → <b>${CARD.dataset.rowsAfterCleaning}</b> used`],
    ['Target', 'Selector: 1 = liver patient (positive class, 416 raw rows), 2 = non-liver patient (167 raw rows); sex counts Male 441, Female 142; ages 4–90 (ages above 89 are recorded as 90)'],
    ['Missing data', 'Only the reported albumin/globulin ratio (4 values); that column is dropped and replaced by a derived ratio'],
    ['Split', `Stratified 60 / 20 / 20 on target and sex, seed 42: train ${CARD.dataset.splitSizes.train}, validation ${CARD.dataset.splitSizes.validation}, test ${CARD.dataset.splitSizes.test}; positive rates ${pct(CARD.dataset.positiveRate.train)}, ${pct(CARD.dataset.positiveRate.validation)}, ${pct(CARD.dataset.positiveRate.test)}`],
    ['Dataset version', 'Hash <code>' + CARD.dataset.datasetVersion + '</code> of the cleaned data, embedded in the model version'],
  ], { cls: 'compact' })}
  <h2>15.2 Training procedure (<code>python -m hn_ml.train</code>)</h2>
  ${ol([
    'Load, audit and clean (validate target and categories, reject impossible values, drop exact duplicates before splitting).',
    'Split 60 / 20 / 20 (stratified).',
    'For each family run a grid search with 5-fold stratified cross-validation on the <b>training split only</b>, scoring ROC-AUC. Random Forest grid: <code>n_estimators</code> {200, 400} × <code>max_depth</code> {4, 8, None} × <code>min_samples_leaf</code> {2, 5}. XGBoost grid: <code>n_estimators</code> {100, 250} × <code>max_depth</code> {2, 3, 4} × <code>learning_rate</code> {0.03, 0.1}, <code>subsample</code> 0.8, <code>colsample_bytree</code> 0.8.',
    'Refit the best setting on the training split (imputer fitted inside the pipeline on training rows only).',
    'Compute metrics on train and validation; <b>select the family with the higher validation ROC-AUC</b>.',
    'Score the untouched test split once for both families, with 1,000-resample bootstrap 95 % intervals for ROC-AUC, recall, precision and accuracy.',
    'Save the selected pipeline, the model card and the pointer file <code>current.json</code>.',
  ])}
  <h2>15.3 Class imbalance, threshold, calibration</h2>
  <p>Random Forest uses <code>class_weight="balanced"</code>; XGBoost uses <code>scale_pos_weight</code> = negatives / positives. The decision threshold is fixed at 0.5 (not tuned). Calibration was not evaluated.</p>
  <h2>15.4 Evaluation methodology and metrics computed</h2>
  ${eq('<i>accuracy</i> = (TP+TN)/(TP+TN+FP+FN) &nbsp;·&nbsp; <i>precision</i> = TP/(TP+FP) &nbsp;·&nbsp; <i>recall</i> = TP/(TP+FN) &nbsp;·&nbsp; <i>specificity</i> = TN/(TN+FP) &nbsp;·&nbsp; <i>F1</i> = 2·<i>precision</i>·<i>recall</i>/(<i>precision</i>+<i>recall</i>)')}
  <p><b>ROC-AUC</b> is the probability that a randomly chosen positive record receives a higher score than a randomly chosen negative one (0.5 = chance, 1 = perfect). Also stored: balanced accuracy, Brier score and the confusion matrix. The verified results are in Chapter 10.3; they describe how the model performed on 114 held-out research records and say nothing about any individual patient.</p>
  <h2>15.5 Evaluation of the report-reading pipeline (not the ML model)</h2>
  <p>The extraction and rules were evaluated on <b>synthetic</b> reports generated from a seeded specification with independently known answers (<code>backend/tests/benchmark</code>): 34 laboratory tests, conventional and SI units, six line layouts, printed ranges or none, two-results-per-line, wrapped names and decimal commas; four tiers of 150 reports (two for development, two held out). During this audit the four tiers were re-run:</p>
  ${table(['Tier', 'Reports', 'Test values', 'Complete records correct', 'Abnormal vs normal accuracy', 'Trusting printed flags only'], [
    ['dev', '150', '1,229', '100 %', '100 %', '77.8 %'], ['stress-dev', '150', '1,209', '100 %', '100 %', '76.4 %'], ['held-out', '150', '1,175', '100 %', '100 %', '75.3 %'], ['stress held-out', '150', '1,176', '100 %', '100 %', '78.4 %'],
  ], { cls: 'compact' })}
  ${callout('amber', 'How to read these figures', p('They show the code agrees with its own test generator and published thresholds, and that defects found by earlier tests were fixed. They are <b>not</b> real-world accuracy: real laboratory layouts, scans and photographs were not measured, and the generator\'s layout families are shared by the "held-out" tiers. A workflow for evaluating real, de-identified, clinician-labelled reports exists (<code>backend/evaluation/real-world</code>), but <b>no real report has been evaluated</b>, so the app shows "Real-world performance not yet established". No figure of 92 % or any other real-world accuracy is claimed.'))}
  `));

  out.push(chapter('testing', '16', 'Testing and Verified Results', `
  <h2>16.1 What was executed during this audit (${AUDIT_DATE})</h2>
  ${table(['Suite', 'Command and folder', 'Result'], [
    ['Back end', '<code>npm test</code> in <code>backend</code> (node:test)', `<b>${EXECUTED.backend.tests} tests: ${EXECUTED.backend.pass} passed, ${EXECUTED.backend.fail} failed, ${EXECUTED.backend.skipped} skipped</b> (the two skipped are opt-in live tests: one calls the real Gemini API and needs <code>GEMINI_LIVE_TEST=1</code> and a key; the other needs a running ML service and <code>ML_INTEGRATION_URL</code> / <code>ML_INTEGRATION_KEY</code>. Neither was run, to avoid API calls and credentials)`],
    ['Front end', '<code>npm test</code> in <code>frontend</code> (node:test)', `<b>${EXECUTED.frontend.tests} tests: ${EXECUTED.frontend.pass} passed, ${EXECUTED.frontend.fail} failed</b>`],
    ['Front-end build', '<code>npm run build</code> (Vite ' + '8)', `Succeeded: ${EXECUTED.build.modules} modules; main script ${EXECUTED.build.jsKb} kB, stylesheet ${EXECUTED.build.cssKb} kB (the build writes the git-ignored <code>frontend/dist</code> folder only)`],
    ['ML service', '<code>python -m pytest tests -q</code> in <code>ml-service</code> (project virtual environment)', `<b>${EXECUTED.ml.pass} passed, ${EXECUTED.ml.fail} failed</b>`],
    ['Synthetic benchmark', '<code>node tests/benchmark/run.js &lt;tier&gt;</code> (four tiers)', 'All four tiers 100 % (Chapter 15.5)'],
    ['Live checks', '<code>curl</code> against a local test server', '/api/health 200; /api/reports and /api/chat without token 401; /uploads/missing 404; response headers inspected'],
  ], { cls: 'compact' })}
  <p>Lint and type-check commands were not run because <b>none are configured</b> (no ESLint, Prettier or TypeScript configuration exists). The report-generation tools did not modify application source, tests, manifests, lock files or environment files.</p>
  <h2>16.2 Test inventory</h2>
  ${table(['Back-end test file', 'Test definitions', 'Covers'], TEST_FILES.backend.map(([f, n, d]) => [`<code>${f}</code>`, String(n), d]), { cls: 'compact' })}
  ${table(['Front-end test file', 'Test definitions', 'Covers'], TEST_FILES.frontend.map(([f, n, d]) => [`<code>${f}</code>`, String(n), d]), { cls: 'compact' })}
  <p class="small">Definitions are counted in source; the runner reports more back-end tests (177) because some definitions are generated in loops (for example one benchmark gate per tier). The ML suite is <code>ml-service/tests/test_ml.py</code> (21 test functions, 28 test cases including parametrised ones): data schema, cleaning, feature engineering, split properties, reproducibility, metrics, artifact round-trip, prediction, rejection of bad input, out-of-training-range flagging, API-key enforcement and service responses.</p>
  <h2>16.3 Coverage against the requested categories</h2>
  ${table(['Category', 'Status', 'Notes'], [
    ['Back-end unit tests', B.impl, 'Parsing, rules, scoring, validators, services, with real PDFs generated in memory'],
    ['Back-end integration / API tests', B.part, 'Service-level pipeline tests; <b>no HTTP-level tests</b> (no Supertest); live API checks were manual scripts outside the repository'],
    ['Front-end component tests', B.part, 'Pure functions and source-structure checks; <b>no component rendering</b> (no jsdom or Testing Library); visual behaviour was verified in a real browser during development, not in the repository'],
    ['ML service tests', B.impl, 'Includes FastAPI service tests with the key enforcement'],
    ['Authentication tests', B.part, 'Google sign-in rejection paths and link-token rules are tested with mocks; <b>register, password login and the JWT middleware have no automated tests</b>'],
    ['AI provider integration tests', B.impl, 'Mocked provider (22 + 13 tests); one opt-in live Gemini test (skipped here); one opt-in live ML-service integration test (skipped here)'],
    ['Fallback behaviour tests', B.impl, 'Every outcome leaves values, findings and rule text identical; labels checked'],
    ['Build', B.impl, 'Vite production build succeeds'], ['Lint / type-check', B.none, 'Not configured'],
  ], { cls: 'compact' })}
  <h2>16.4 Previously reported results (not re-run in this audit)</h2>
  ${ul([
    'Browser end-to-end checks with a headless browser against a throw-away database (upload, display, save, history, light / dark and three screen sizes): all passed when run; scripts are not in the repository.',
    'Live Gemini calls on synthetic reports (validated, <code>finishReason = STOP</code>) and one network time-out handled by the fallback; recorded in <code>docs/AI-EXPLANATION.md</code>.',
    'A two-account authorisation and abusive-upload check (23 of 23); and a four-image OCR smoke test (clean, rotated, blurred, low resolution) in which one decimal point was lost and correctly marked implausible.',
    'Model-ceiling experiment on the ILPD data (Chapter 10.3).',
  ])}
  `));

  out.push(chapter('limitations', '17', 'Limitations and Known Issues', `
  ${table(['Area', 'Limitation or issue', 'Status'], [
    ['Accuracy claims', 'Accuracy of the report-reading pipeline on real laboratory PDFs, scans and photographs is <b>not established</b>; only synthetic benchmarks exist. No clinical validation of any output.', B.gap],
    ['OCR', 'Tesseract can misread digits, decimal points or names; only a four-image smoke test exists for photographs; image OCR can take up to a minute', B.part],
    ['Coverage', 'Only 104 catalogued tests are understood; others are ignored (a "looks like a result" warning appears); the typical adult range table is a single default, with no paediatric, pregnancy or laboratory-specific ranges', B.part],
    ['Primary condition', 'When findings tie on urgency, evidence and severity, rule order decides (seen in the worked example); the order carries no clinical meaning', B.part],
    ['Patient name', 'Only clearly labelled names are read; a name whose first word equals a field word used as a stop word (for example "Sample") is not extracted and shows "None"; OCR errors in the label also give "None"', B.part],
    ['ML model', 'Weak research model (accuracy below the majority baseline, specificity about 52 %, not calibrated, one region\'s data); liver panel only; XGBoost is trained but not deployed', B.part],
    ['Gemini', 'Availability, quota and network dependent; the <code>gemini-flash-latest</code> alias can change model generation; not validated against a moved alias', B.unv],
    ['Chatbot', 'Gemini path is unvalidated and has no local fallback on error; local engine is keyword based; possible truncation at 800 tokens not tested', B.gap],
    ['Security', 'The gaps in Chapter 14.3 (unauthenticated /uploads, no rate limiting, 7-day tokens in localStorage, weak password rule, unpinned dependencies)', B.gap],
    ['Roles', 'The "doctor" role exists only as a label at registration and sign-in', B.none],
    ['PDF download', 'Uses the browser print dialog; there is no server-generated PDF', B.part],
    ['Testing', 'No lint, type-check, CI, HTTP-level or component-rendering tests; authentication paths lack tests', B.part],
    ['Scale', 'Analysis runs inside the request (OCR is CPU-heavy); no queue, load test or horizontal-scaling design', B.unv],
    ['Language', 'Interface is English only; chat and voice support English and Telugu', B.part],
    ['Development environment', 'The project sits in a OneDrive folder; the development server once failed to pick up a newly created file and served an empty module (fixed by restarting it). Keep <code>node_modules</code> and virtual environments out of synchronised folders', B.part],
  ], { cls: 'compact' })}
  `));

  out.push(chapter('future', '18', 'Future Enhancements', `
  <h2>18.1 Security and privacy (highest priority)</h2>
  ${ul(['Authenticated, ownership-checked file download instead of the public <code>/uploads</code> mount; extension derived from the verified type.', 'Rate limiting, <code>helmet</code>, shorter-lived tokens with refresh and revocation, HttpOnly cookies and a strict Content-Security-Policy, stronger password rules, optional MFA.', 'Encryption at rest, audit log, retention and deletion features, explicit consent for sending content to a third-party AI provider.'])}
  <h2>18.2 Medical quality</h2>
  ${ul(['Evaluate the pipeline on a de-identified, clinician-labelled set of real reports using the existing evaluation workflow, and publish the result only when it meets its eligibility rules.', 'Add paediatric, pregnancy and laboratory-specific reference-range handling; more tests and aliases; layout-robust table extraction for photographs.', 'Replace or extend the liver model with better data, calibrate it and report fairness by sex and age, or remove it if it cannot be justified.'])}
  <h2>18.3 Engineering</h2>
  ${ul(['Pin dependency versions and commit lock files; add CI with ESLint, a type-checker, <code>npm audit</code> and the three test suites.', 'HTTP-level API tests (Supertest and an in-memory MongoDB), component-rendering tests, and automated authentication tests.', 'Validate chatbot output and fall back to the local engine on Gemini errors; background processing for OCR; containerised deployment; server-side PDF export; full Telugu interface.'])}
  `));

  out.push(chapter('conclusion', '19', 'Conclusion', `
  <p>HealthNova AI turns an uploaded laboratory report into a transparent, evidence-linked summary: every number comes from the report, every status from a visible range, every finding from a stated threshold, and every uncertain reading is marked for checking. Machine learning and generative AI are used in narrow, labelled roles with strict failure handling: the experimental liver estimate is shown separately and in plain words, and the AI explanation is displayed only when it is complete and passes validation, with the page stating which explanation the reader sees.</p>
  <p>The audit also shows what the project is not. The pipeline has been measured only on synthetic data; the one trained model is weak and below its majority baseline; the chatbot\'s generative path is unvalidated; and several security protections (notably authenticated file access, rate limiting and session handling) are missing. Within those limits the project provides a sound, well-tested educational prototype and a clear, honest path to improvement: evaluate on real, de-identified reports, close the security gaps, and extend the clinical coverage.</p>
  `));

  return out;
}
