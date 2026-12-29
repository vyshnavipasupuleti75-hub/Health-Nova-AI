import { chapter, table, ul, ol, p, callout, pre, BADGE as B, pct, f3, esc } from './html.mjs';
import { CARD, EXECUTED } from './facts.mjs';

const RF = CARD.models.random_forest;

export const GLOSSARY = [
  ['Abnormality index', 'The "riskScore" (0–100): a sum of severity weights of out-of-range values plus 20 per urgent finding. It describes this report\'s values, not disease probability.'],
  ['ALT / AST / ALP', 'Liver enzymes: alanine aminotransferase, aspartate aminotransferase, alkaline phosphatase.'],
  ['Analyte', 'A measured substance or quantity (for example haemoglobin); the catalogue has 104.'],
  ['bcrypt', 'A deliberately slow password-hashing function; the project uses cost factor 10.'],
  ['Canonical unit', 'The single unit a test is converted to before comparison (for example mg/dL for glucose).'],
  ['CORS', 'Cross-Origin Resource Sharing: the browser rule that lets only allowed origins call the API.'],
  ['Decision threshold', 'The score above which the model outputs the positive class (0.5 here).'],
  ['Deterministic', 'Always gives the same output for the same input; contains no learned parameters or randomness.'],
  ['Express', 'A minimal Node.js web framework (version 5 here).'],
  ['FastAPI', 'A Python web framework used for the internal ML service.'],
  ['Finish reason', 'Why a generative model stopped: for example STOP (finished) or MAX_TOKENS (hit the output limit).'],
  ['Gemini', 'Google\'s family of generative AI models, called here over a REST API.'],
  ['Generative AI', 'A model that writes new text; its output can be fluent but wrong, so it is validated.'],
  ['ILPD', 'Indian Liver Patient Dataset from the UCI repository; 583 records.'],
  ['JWT', 'JSON Web Token: a signed token proving who the user is; 7-day lifetime here.'],
  ['Majority-class baseline', 'The accuracy of always predicting the most common class; a model must beat it to add value (71.1 % on the test split).'],
  ['Mongoose', 'An object–document mapper for MongoDB.'],
  ['multer', 'Express middleware that receives file uploads.'],
  ['OCR', 'Optical character recognition: turning an image of text into text (Tesseract.js here).'],
  ['Pipeline (scikit-learn)', 'A chain of preprocessing and model steps trained and applied as one object.'],
  ['Precision', 'Of the items predicted positive, the fraction that truly are.'],
  ['Primary suspected condition', 'The top-ranked named finding shown first; always labelled suspected or requiring confirmation.'],
  ['Random Forest', 'An ensemble of decision trees trained on bootstrap samples whose votes are averaged.'],
  ['Recall / sensitivity', 'Of the truly positive items, the fraction found.'],
  ['Reference range', 'The interval a laboratory considers typical for a test; printed on the report.'],
  ['ROC-AUC', 'Area under the ROC curve: the chance a random positive scores higher than a random negative.'],
  ['Rule-based', 'Behaviour fixed by written rules rather than learned from data.'],
  ['Sigmoid', 'The function 1 / (1 + e^−z) that maps a number to the interval 0–1; used by logistic models.'],
  ['Specificity', 'Of the truly negative items, the fraction correctly called negative.'],
  ['Thinking tokens', 'Hidden reasoning tokens some Gemini models spend before answering; they count against the output limit.'],
  ['Token (LLM)', 'A small piece of text (part of a word) counted by the model; limits are set in tokens.'],
  ['Validator (safety)', 'Code that checks an AI answer against wording and number rules before it can be shown.'],
  ['VAPID / Web Push', 'The standard that lets a server send notifications to a browser through its push service.'],
  ['Vite', 'A front-end build tool and development server.'],
];

export const REFERENCES = [
  ['React documentation', 'https://react.dev'], ['Vite documentation', 'https://vite.dev'], ['React Router documentation', 'https://reactrouter.com'], ['Express documentation', 'https://expressjs.com'],
  ['Mongoose documentation', 'https://mongoosejs.com'], ['MongoDB documentation', 'https://www.mongodb.com/docs/'], ['FastAPI documentation', 'https://fastapi.tiangolo.com'],
  ['scikit-learn user guide (ensemble methods, pipelines, metrics)', 'https://scikit-learn.org/stable/user_guide.html'], ['XGBoost documentation', 'https://xgboost.readthedocs.io'],
  ['Tesseract.js', 'https://github.com/naptha/tesseract.js'], ['Gemini API documentation (generateContent, structured output, thinking)', 'https://ai.google.dev/gemini-api/docs'],
  ['Google Identity Services', 'https://developers.google.com/identity/gsi/web'], ['Web Push protocol and VAPID (RFC 8292)', 'https://www.rfc-editor.org/rfc/rfc8292'],
  ['OWASP Top 10', 'https://owasp.org/www-project-top-ten/'], ['UCI ILPD dataset page (used by the project)', 'https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset'],
];
export const PAPERS = [
  'Breiman, L. (2001). Random Forests. <i>Machine Learning</i>, 45(1), 5–32.',
  'Chen, T., and Guestrin, C. (2016). XGBoost: A Scalable Tree Boosting System. <i>Proceedings of KDD \'16</i>.',
  'Ramana, B., Surendra, M., Babu, P., and Venkateswarlu, N. (2012). A Critical Comparative Study of Liver Patients from USA and INDIA. <i>International Journal of Computer Science</i> 9 (cited in the project\'s model card).',
  'American Diabetes Association. <i>Standards of Care in Diabetes</i> (diagnostic criteria used by the diabetes rules); KDIGO CKD guideline, ACC/AHA blood-pressure guideline, NCEP ATP III lipid guideline and WHO anaemia thresholds (named in the header of <code>clinicalRules.js</code>; the exact editions used by the rules were not verified).',
];

const SOURCE_MAP = [
  ['Back end: entry and config', 'backend/server.js · config/db.js', 'Start-up checks, CORS, middleware, routes, DB connection with retry and DNS fallback, scheduler start'],
  ['Back end: middleware', 'middleware/auth.js · errorHandler.js', 'JWT authentication; error mapping'],
  ['Back end: auth', 'controllers/authController.js · routes/authRoutes.js', 'Register, login, Google sign-in and linking, token creation'],
  ['Back end: users', 'controllers/userController.js · routes/userRoutes.js · services/profileValidation.js', 'Profile, settings, profile photo'],
  ['Back end: reports', 'controllers/reportController.js · routes/reportRoutes.js', 'Upload, list, open, save, delete, dashboard summary, ML and evaluation proxies'],
  ['Back end: analysis core', 'services/reportAnalysis.js', 'Orchestration; scores, risk level, review marks, stored analysis object'],
  ['Back end: extraction', 'services/reportExtraction.js · labParser.js · labCatalog.js · patientName.js', 'File type, text, OCR, parsing, 104 analytes, units, patient details'],
  ['Back end: interpretation', 'services/clinicalRules.js · evidenceContext.js · primaryCondition.js', 'Range evaluation, 35 rules, evidence context, primary-condition ranking'],
  ['Back end: AI', 'services/reportAI.js', 'Gemini explanation and transcription; parser; safety validator; status codes'],
  ['Back end: ML client', 'services/mlClient.js', 'Feature mapping and calls to the ML service; model-card cache'],
  ['Back end: chat', 'controllers/chatController.js · services/aiService.js · chatService.js', 'Chat endpoint, Gemini call, local rule-based replies'],
  ['Back end: notifications', 'controllers/notificationController.js · services/pushService.js · notificationScheduler.js', 'Web Push subscriptions, sending, water-reminder scheduler'],
  ['Back end: data', 'models/User.js · Report.js · PushSubscription.js', 'Mongoose schemas'],
  ['Back end: dashboard / evaluation', 'services/dashboardSummary.js · evaluationSummary.js · evaluation/real-world/*', 'Dashboard numbers; published-evaluation reader; real-report evaluation CLI'],
  ['ML service', 'ml-service/hn_ml/{schema,data,features,train,evaluate,predict,service}.py', 'Dataset checks, features, training, metrics, model loading, FastAPI app'],
  ['ML artifacts and data', 'ml-service/models/1.0.0-b58b3c856a52/ · current.json · data/raw/', 'Pickled pipeline, model card, pointer; ILPD CSV and provenance'],
  ['ML scripts', 'ml-service/scripts/*.ps1 · model_ceiling.py', 'Environment set-up, start service, start-up task, model comparison experiment'],
  ['Front end: shell', 'frontend/src/main.jsx · App.jsx · routes/AuthGuard.jsx · layouts/DashboardLayout.jsx · auth/AuthContext.jsx', 'Entry, routing, protected routes, layout, session'],
  ['Front end: pages', 'frontend/src/pages/*', 'Welcome, Login, Register, Home, Dashboard, Upload, Analysis, ReportDetails, ReportHistory, Chatbot, Profile, Settings'],
  ['Front end: report UI', 'components/ReportAnalysisView.jsx · PrimaryCondition.jsx · MlPredictionCard.jsx · utils/aiStatus.js · patientName.js', 'Report page, wording and display rules'],
  ['Front end: chat', 'components/ChatPanel.jsx · FloatingChat.jsx · MarkdownMessage.jsx · utils/speech.js · chat.js', 'Chat UI, voice, language'],
  ['Front end: API and utilities', 'services/api.js · auth.js · reports.js · notifications.js · utils/*', 'axios client, calls, theme, validation, push helpers'],
  ['Tests and docs', 'backend/tests · frontend/tests · ml-service/tests · docs/*.md', 'Automated tests; engineering documents'],
];
const CONFIG_KEYS = [
  ['PORT', 'backend', 'No (default 5000)', 'API port'], ['MONGO_URI', 'backend', '<b>Yes</b>', 'MongoDB connection string (secret)'], ['JWT_SECRET', 'backend', '<b>Yes</b>', 'Signs and verifies JWTs (secret)'],
  ['CLIENT_URL', 'backend', 'No (default http://localhost:5175)', 'Allowed browser origin for CORS'], ['GOOGLE_CLIENT_ID', 'backend', 'Only for Google sign-in', 'Audience when verifying Google ID tokens'],
  ['AI_PROVIDER', 'backend', 'No', '"local" disables Gemini everywhere (report explanation, chat, transcription)'], ['GEMINI_API_KEY', 'backend', 'Only for Gemini', 'Gemini key (secret)'], ['GEMINI_MODEL', 'backend', 'No (default gemini-flash-latest)', 'Model id'],
  ['VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT', 'backend', 'Only for push', 'Web Push identity (private key is secret)'],
  ['ML_SERVICE_URL', 'backend', 'Only for the liver estimate', 'Address of the ML service, for example loopback port 8001'], ['ML_SERVICE_API_KEY', 'backend and ML service', 'Only for the liver estimate', 'Shared secret; must be identical on both sides (secret)'], ['ML_SERVICE_TIMEOUT_MS', 'backend', 'No (default 4000)', 'ML request timeout'],
  ['VITE_API_URL', 'frontend', 'No (default http://localhost:5000/api)', 'API base URL'], ['VITE_DEV_PORT', 'frontend', 'No (default 5175)', 'Dev-server port'], ['VITE_GOOGLE_CLIENT_ID', 'frontend', 'Only for Google sign-in', 'Public client id used by the Google button'],
];

const FINDINGS = [
  ['diabetes-range', 'Blood sugar in the diabetes range', 'Metabolic'], ['prediabetes-range', 'Blood sugar in the prediabetes range', 'Metabolic'], ['low-glucose', 'Low blood sugar', 'Metabolic'], ['dyslipidemia', 'Abnormal cholesterol / lipid levels', 'Cardiovascular'],
  ['metabolic-syndrome-pattern', 'Several metabolic risk markers together', 'Metabolic'], ['bp-crisis', 'Very high blood pressure reading', 'Cardiovascular'], ['bp-low', 'Low blood pressure reading', 'Cardiovascular'], ['bp-high', 'Raised blood pressure reading', 'Cardiovascular'],
  ['troponin', 'Raised troponin', 'Cardiovascular'], ['natriuretic', 'Raised heart-strain marker (BNP / NT-proBNP)', 'Cardiovascular'], ['liver-enzymes', 'Raised liver enzymes', 'Liver'], ['bilirubin', 'Raised bilirubin', 'Liver'], ['albumin-low', 'Low albumin', 'Liver'],
  ['hbsag', 'Hepatitis B screening test reactive', 'Infection'], ['hcv', 'Hepatitis C antibody reactive', 'Infection'], ['kidney-function', 'Reduced kidney-function markers', 'Kidney'], ['urea-high', 'Raised urea', 'Kidney'], ['uric-acid', 'Raised uric acid', 'Kidney'],
  ['proteinuria', 'Protein in urine', 'Kidney'], ['anemia', 'Low haemoglobin', 'Blood'], ['hb-high', 'High haemoglobin / haematocrit', 'Blood'], ['iron-low', 'Low iron stores', 'Blood'], ['vitamins-low', 'Low vitamin level', 'Nutrition'],
  ['wbc-low', 'Low white blood cell count', 'Blood'], ['wbc-high', 'Raised white blood cell count', 'Infection / inflammation'], ['inflammation', 'Raised inflammation markers', 'Infection / inflammation'], ['eosinophils', 'Raised eosinophils', 'Blood'],
  ['platelets-high', 'Raised platelet count', 'Blood'], ['platelets-low', 'Low platelet count', 'Blood'], ['clotting', 'Prolonged clotting time', 'Blood'], ['tsh-high', 'Raised TSH', 'Thyroid'], ['tsh-low', 'Low TSH', 'Thyroid'],
  ['t4-only', 'Thyroid hormone outside range with normal TSH', 'Thyroid'], ['t4-no-tsh', 'Thyroid hormone outside range (no TSH)', 'Thyroid'], ['electrolytes', 'Electrolyte imbalance', 'Electrolytes'], ['vitals', 'Abnormal vital signs', 'Vital signs'],
  ['infection-tests', 'Positive infection test(s)', 'Infection'], ['uti-pattern', 'Signs of possible urinary infection', 'Urinary'], ['hematuria', 'Blood in urine', 'Urinary'], ['glycosuria', 'Glucose in urine', 'Metabolic'], ['tumour-markers', 'Raised tumour marker(s)', 'Cancer screening'], ['bmi', 'BMI outside the normal range', 'Metabolic'],
];

const VIVA = [
  ['Why was HealthNova AI developed?', 'Laboratory reports are hard for non-specialists to read. The project reads an uploaded report, shows each value with its range, flags what is out of range, groups related abnormalities into possible findings with the evidence for and against them, and explains the result in plain language, always saying that a doctor must confirm anything important.'],
  ['Describe the architecture in one minute.', 'A React 19 single-page app calls an Express 5 REST API on port 5000 with a JWT. The API stores users, reports and push subscriptions in MongoDB through Mongoose, extracts and analyses reports in services, calls a separate FastAPI service on loopback for an optional liver-pattern estimate, and optionally calls Google Gemini for explanations and chat. Figure 1 shows it.'],
  ['Why were React, Vite, Express, MongoDB and FastAPI chosen?', 'The repository does not record the original selection reasons, so I can only give the technical fit visible in the code: React and Vite give a fast component-based UI and build; Express keeps a small REST layer in JavaScript, the same language as the front end; MongoDB suits an evolving, nested analysis document; and the model is in Python (scikit-learn) because that is where the ML libraries are, so it is isolated behind FastAPI.'],
  ['Which ML models and algorithms are actually used?', 'One deployed model: a scikit-learn Random Forest (200 trees) on the ILPD liver dataset. XGBoost was trained and compared but not deployed. Logistic regression, SVM and other families appear only in a comparison experiment. Everything else (range checks, findings, risk level) is rule-based, and Tesseract OCR and Gemini are third-party tools.'],
  ['What is the difference between rule-based logic, machine learning and generative AI here?', 'Rule-based logic follows written thresholds and always gives the same answer for the same input (all statuses and findings). Machine learning learns parameters from data (only the liver-pattern Random Forest). Generative AI writes new text (Gemini explanations and chat) and can be wrong, so its explanation is validated and has a rule-based fallback.'],
  ['How are values extracted from a PDF?', 'pdf-parse reads the text layer; labParser then matches the start of each line against 544 aliases of 104 tests, and splits the rest into value, comparator, unit, flags and printed range. Wrapped names and two results on one line are handled; ambiguous cases are marked for review.'],
  ['How are image reports read?', 'The image is decoded with Jimp, then Tesseract.js runs two passes (plain, and up-scaled and thresholded with rows rebuilt from word positions) and the pass that yields more recognisable tests is kept. Low OCR confidence gives a warning and every image-read value carries a "check original" mark.'],
  ['How are units and unit conversions handled?', 'labCatalog stores, per test, a canonical unit and conversion factors (for example creatinine µmol/L to mg/dL by dividing by 88.4). If no unit is printed, the most likely unit that gives a plausible value is assumed and marked; if no unit gives a plausible value the reading is "implausible" and not interpreted.'],
  ['How is a value classified as high, low or normal?', 'In order: the range printed on the report; else the printed H/L flag; else a typical adult range (sex-specific, not used for patients under 18). A value above the upper limit is high, below the lower limit is low, and a value equal to a limit is normal. Each status records its range source.'],
  ['What happens if no reference range is printed?', 'A catalogued typical adult range is used and labelled "Typical adult*" with a footnote; if the patient is under 18 no default is applied and the value is left unclassified.'],
  ['How are the score, abnormality index and risk level computed?', 'Score = percentage of judged values within range. Abnormality index = sum of severity weights (critical 40, marked 20, moderate 10, mild 4) plus 20 per urgent finding, capped at 100. Risk level is High, Medium or Low from urgent findings and severities. They describe the report\'s values, not the probability of disease.'],
  ['How is the primary suspected condition chosen?', 'Only findings with a named condition are candidates. They are ranked by urgency, then evidence strength, then total severity of their supporting values, then rule order. The page shows it first with its supporting values, contradicting results and what is missing. If there is no candidate it says so. The ranking is not a diagnosis; ties are broken by rule order.'],
  ['Why does the system never say "confirmed"?', 'A laboratory abnormality is not a diagnosis. Findings are "suspected" (strong evidence on a named condition) or "requires confirmation", the AI validator rejects "confirmed diagnosis" wording, and the page always recommends clinical review.'],
  ['How is Gemini integrated?', 'The back end sends a REST request with the report\'s values and findings (never the patient name), a system instruction with safety rules, a JSON response schema, a 4,096-token budget and thinking switched off. The reply is parsed strictly and validated before it can replace the rule-based text.'],
  ['Why were AI explanations being rejected, and how was it fixed?', 'The old 1,500-token limit was shared with the model\'s hidden thinking tokens (about 1,036 thinking against 460 visible in a reproduction), so the JSON was cut off with finishReason MAX_TOKENS and rightly rejected. The fix raised the budget, switched thinking off, shortened the requested output and checked the finish reason before parsing.'],
  ['How are incomplete AI responses handled?', 'MAX_TOKENS is never parsed. One compact retry is made (only out-of-range values, 6,144 tokens); if it is cut off again the rule-based explanation is used and the page says the AI answer was cut off. Retries are bounded: at most three attempts for overload errors and none for quota, key, timeout or network errors.'],
  ['What does the safety validator check?', 'Banned certainty and diagnosis wording, dosing and medication instructions, false reassurance ("routine", "nothing to worry about"), quoting of ML scores or accuracy, the model "diagnosing", and any number in the text that is not present in the report data.'],
  ['How does the page decide between the AI and the fallback explanation?', 'Only the outcome "generated" (complete, parsed, validated) shows the AI text, under the heading "AI educational explanation". Every other outcome shows the rule-based text under "Explanation" with a fixed sentence giving the reason. Extracted values and findings are the same either way.'],
  ['What if Gemini is unavailable?', 'The analysis still completes. The outcome is "unavailable" with a code (overloaded, quota, auth, timeout, network or provider error), the rule-based explanation is shown and the page states that the AI service could not produce an explanation.'],
  ['How does the Nova chatbot work?', 'ChatPanel posts the question and the last 8 turns to /api/chat with the JWT. If a Gemini key is set the server calls Gemini with a Nova system prompt (temperature 0.4, 800 tokens); otherwise a local keyword engine returns canned answers. The reply is shown, saved in sessionStorage and can be read aloud.'],
  ['How does Nova support Telugu?', 'Telugu is detected by the Unicode range U+0C00–0C7F or chosen in Settings; the Gemini prompt then asks for a Telugu reply, the local engine has a Telugu answer set, error messages exist in Telugu, and voice uses the te-IN recognition and speech voices where the browser has them.'],
  ['Are chat conversations stored?', 'Not on the server: the browser keeps them in sessionStorage until the tab closes or the user logs out, and the server logs only message length and language.'],
  ['How do the front end and back end communicate?', 'Through one axios instance that adds the Bearer token, sends JSON (multipart for uploads) to /api/*, and handles 401 by clearing the token. The back end allows only the configured origin via CORS.'],
  ['How does MongoDB store reports?', 'In the reports collection: metadata (owner, file name, status draft or saved), the extracted text (hidden by default), extraction details, and one embedded analysis object holding values, findings, scores, explanation status and the ML result. The analysis is schema-free so the engine can evolve; older records are handled at read time.'],
  ['How does authentication work?', 'Passwords are hashed with bcrypt (cost 10); login returns a JWT valid for 7 days, stored in localStorage and sent as a Bearer token; the auth middleware verifies it and loads the user. Google sign-in verifies a Google ID token, and linking to an existing password account requires that account\'s password.'],
  ['How is one user\'s report kept from another user?', 'Every report query filters by the user id from the verified token, so another user\'s id returns 404. This was checked live with two accounts. The exception is the public /uploads folder, where a file is reachable by anyone who knows its URL; that is a known gap.'],
  ['What are the main security gaps?', 'Unauthenticated /uploads, no rate limiting or lock-out, a 7-day token kept in localStorage with no revocation, a 6-character password minimum, no security-header middleware, unpinned dependencies, and an unvalidated chatbot AI path. They are listed in Chapter 14 with fixes.'],
  ['How is the ML model evaluated?', 'The ILPD data (570 records after removing duplicates) is split 60/20/20; hyper-parameters are tuned by 5-fold cross-validation on the training split only; the model family is chosen by validation ROC-AUC; the test split is scored once with bootstrap confidence intervals.'],
  ['Why is 65.8 % test accuracy considered weak?', `Always predicting "liver patient" gives ${pct(CARD.majorityClassBaseline.accuracy)} on the same test split, so ${pct(RF.test.accuracy)} is below that baseline. Specificity is only ${pct(RF.test.specificity)} and ROC-AUC ${f3(RF.test.rocAuc)} with a wide interval, so the model is only a weak research signal and is shown that way.`],
  ['Why Random Forest if XGBoost has a higher test ROC-AUC?', `The rule "highest validation ROC-AUC" was fixed before looking at the test set; Random Forest won on validation (${f3(RF.validation.rocAuc)} against ${f3(CARD.models.xgboost.validation.rocAuc)}). Changing the choice after seeing test results would bias the evaluation, and the confidence intervals overlap, so the difference may be noise.`],
  ['What is ROC-AUC?', 'The probability that a randomly chosen positive record gets a higher score than a randomly chosen negative one. 0.5 is chance and 1.0 is perfect; it does not depend on a threshold, which is why it was used for model selection on this imbalanced data.'],
  ['What dataset was used and what are its limits?', 'UCI ILPD, 583 records from north-east Andhra Pradesh, India (570 after removing 13 duplicates), with 71 % liver patients. It has no patient identifier (so leakage cannot be excluded), a coarse label, one region, and a small test set.'],
  ['How is data leakage avoided in training?', 'Exact duplicates are removed before splitting; features are computed row by row; the median imputer is fitted on the training rows inside the pipeline; tuning uses cross-validation on the training split only; the test split is touched once after selection. Patient-level leakage cannot be excluded because the data has no patient id.'],
  ['Why is the ML service separate and how is it protected?', 'It is written in Python where the model libraries live, and isolating it keeps the model out of the Node process. It listens on loopback, requires an X-API-Key checked in constant time, returns 503 if no key is configured, has its docs disabled and never logs request bodies.'],
  ['How is the project tested, and what do the tests show?', `${EXECUTED.backend.tests} back-end tests (${EXECUTED.backend.pass} passed, ${EXECUTED.backend.skipped} opt-in tests skipped), ${EXECUTED.frontend.tests} front-end tests and ${EXECUTED.ml.pass} ML tests all passed in this audit, and the production build succeeds. They cover extraction, rules, validators, fallbacks and wording; they do not include HTTP-level, component-rendering or password-login tests.`],
  ['What does "Real-world performance not yet established" mean?', 'The pipeline has only been measured on synthetic reports. A workflow for evaluating real, de-identified, clinician-labelled reports exists, but no real report has been evaluated, so the interface shows that sentence instead of any percentage.'],
  ['How is privacy handled with Gemini?', 'The patient name is never sent; the explanation request contains values, ranges and findings; the whole file is sent only in the optional transcription fallback for scans. Setting AI_PROVIDER=local disables every Gemini call. A formal privacy assessment and user consent flow do not exist yet.'],
  ['What are the current limitations and the next improvements?', 'No real-world accuracy, a weak ML model, the security gaps above, unpinned dependencies and limited test types. Next: close the security gaps, evaluate on real de-identified reports, add paediatric and laboratory-specific ranges, validate the chatbot and add CI with lint, type checks and HTTP and component tests.'],
];

export function part4() {
  const out = [];
  out.push(chapter('glossary', '20', 'Glossary of Technical Terms', table(['Term', 'Meaning in this project'], GLOSSARY.map(([t, d]) => [`<b>${esc(t)}</b>`, d]), { cls: 'compact' })));
  out.push(chapter('references', '21', 'References and Official Documentation Sources', `
    <h2>Official documentation (checked as sources for the technologies used)</h2>
    ${table(['Resource', 'Address'], REFERENCES.map(([t, u]) => [esc(t), `<code>${esc(u)}</code>`]), { cls: 'compact' })}
    <h2>Papers and guidelines</h2>${ul(PAPERS)}
    <p class="small">Links were not opened during this audit (no external requests were made); they are the standard documentation locations for the named tools. Verify them before citing.</p>`));
  out.push(chapter('appendix-a', 'A', 'Appendix A — Source-File Map and Configuration Keys', `
    <h2>A.1 Major source files and responsibilities</h2>
    ${table(['Area', 'Files', 'Responsibility'], SOURCE_MAP.map(([a, f, r]) => [`<b>${esc(a)}</b>`, `<code>${esc(f)}</code>`, esc(r)]), { cls: 'compact' })}
    <p class="small">A longer version is in <code>HealthNova_AI_Source_Map.md</code>.</p>
    <h2>A.2 Configuration keys (names only; values are never recorded)</h2>
    ${table(['Key', 'Used by', 'Required', 'Purpose'], CONFIG_KEYS.map(([k, u, r, d]) => [`<code>${k}</code>`, u, r, d]), { cls: 'compact' })}
    <p class="small">Real <code>.env</code> files are git-ignored. Only the <code>*.env.example</code> templates are in the repository.</p>`));
  out.push(chapter('appendix-b', 'B', 'Appendix B — Viva Preparation: Questions and Answers', `
    <p>Answers describe the implementation as audited, including its weaknesses. ${VIVA.length} questions.</p>
    ${VIVA.map(([q, a], i) => `<div class="qa"><div class="q">Q${i + 1}. ${esc(q)}</div><p class="a">${a.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p></div>`).join('')}`));
  out.push(chapter('appendix-c', 'C', 'Appendix C — Catalogue of Rule-Based Finding Ids', `
    <p>The 35 rule functions in <code>clinicalRules.js</code> can produce these 42 finding ids. Each fires only when the report contains the needed values; none is a diagnosis. Thresholds come from the guideline families named in the file header (ADA, KDIGO, ACC/AHA, NCEP ATP III, WHO); the exact editions were not verified.</p>
    ${table(['Finding id', 'Title', 'Category'], FINDINGS.map(([i, t, c]) => [`<code>${i}</code>`, esc(t), esc(c)]), { cls: 'compact' })}`));
  return { chapters: out, vivaCount: VIVA.length, findingsCount: FINDINGS.length };
}
