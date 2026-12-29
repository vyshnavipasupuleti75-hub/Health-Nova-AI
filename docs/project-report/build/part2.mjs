import { chapter, table, ul, ol, p, callout, fig, code, pre, eq, BADGE as B, pct, f3 } from './html.mjs';
import { CARD, AUDIT_DATE, PYTHON } from './facts.mjs';

const M = CARD.models; const RF = M.random_forest; const XG = M.xgboost;
const row = (m, split) => { const x = m[split]; return [pct(x.accuracy), pct(x.precision), pct(x.recall), pct(x.specificity), pct(x.f1), f3(x.rocAuc), f3(x.brierScore)]; };
const cm = (x) => `TN ${x.confusionMatrix.tn} · FP ${x.confusionMatrix.fp} · FN ${x.confusionMatrix.fn} · TP ${x.confusionMatrix.tp}`;
const ci = (m, k) => `${f3(m.testConfidenceIntervals95[k][0])}–${f3(m.testConfidenceIntervals95[k][1])}`;

export function part2(D) {
  const out = [];

  out.push(chapter('database', '8', 'Database Design', `
  <p>The application uses MongoDB through Mongoose. Exactly three models exist; the diagram below is drawn from the schema files (<code>backend/models</code>). No chat-message, notification-history or audit collection was found.</p>
  ${fig(D.erDiagram, 'Figure 7 — Entity–relationship diagram (verified from the Mongoose schemas)')}
  <h2>8.1 Collections</h2>
  ${table(['Model (collection)', 'Purpose', 'Key fields and rules'], [
    ['<b>User</b> (<code>users</code>)', 'Account, profile and settings', '<code>email</code> unique and lower-cased; <code>password</code> bcrypt hash, min length 6, required unless <code>googleId</code> exists; <code>googleId</code> unique + sparse; <code>role</code> patient | doctor; <code>age</code> 1–120; <code>gender</code> and <code>bloodGroup</code> enumerations; <code>settings.language</code> en | te; <code>settings.waterReminders.intervalMinutes</code> one of 30, 60, 120, 180, 240; <code>waterReminderNextAt</code> hidden from queries (<code>select:false</code>)'],
    ['<b>Report</b> (<code>reports</code>)', 'One uploaded report and its analysis', '<code>user</code> reference (required, indexed); <code>originalName</code>, <code>fileName</code> required; <code>status</code> draft | saved (default draft, indexed); <code>extractedText</code> hidden by default; <code>extraction</code> metadata; <code>analysis</code> required, an embedded schema-free object'],
    ['<b>PushSubscription</b> (<code>pushsubscriptions</code>)', 'One Web Push endpoint per browser profile', '<code>user</code> reference; <code>endpoint</code> unique; <code>keys.p256dh</code>, <code>keys.auth</code> required; <code>expiredAt</code> with a 30-day TTL index'],
  ], { cls: 'compact' })}
  <h2>8.2 Relationships and indexes</h2>
  ${ul([
    '<code>Report.user</code> and <code>PushSubscription.user</code> reference <code>User._id</code> (many-to-one). There is no cascade: deleting a report removes the document and its stored file; deleting a user was not found as a feature.',
    'Indexes: <code>users.email</code> (unique), <code>users.googleId</code> (unique, sparse), <code>users.waterReminderNextAt</code>, <code>reports.user</code>, <code>reports.status</code>, compound <code>{ user: 1, status: 1, createdAt: -1 }</code>, <code>pushsubscriptions.user</code>, <code>pushsubscriptions.endpoint</code> (unique), TTL on <code>expiredAt</code>.',
    '<code>analysis</code> is deliberately schema-free so the analysis engine can evolve; the price is that old records keep their old shape. The code handles this explicitly: <code>analysisVersion</code>/<code>engineVersion</code> mark the engine, the report endpoint derives the primary condition and patient name for older records at read time (response only, nothing is rewritten), and the front end shows a banner for pre-engine demo records.',
  ])}
  <h2>8.3 Authorisation at the data layer</h2>
  <p>Every report query includes the signed-in user\'s id taken from the verified JWT, never from the request: <code>Report.findOne({ _id, user: req.user._id })</code>. A report id belonging to another user therefore returns 404, not 403 (verified by a live two-account test during earlier work; no automated test of this exists in the repository). Push subscriptions and profile updates likewise use <code>req.user</code>; profile updates accept only a fixed list of field names, so <code>role</code>, <code>email</code> and <code>password</code> cannot be changed through them.</p>
  <h2>8.4 Synthetic example of a stored report (abridged)</h2>
  ${pre(`{
  "_id": "<ObjectId>", "user": "<ObjectId of the owner>",
  "originalName": "sample-report.pdf", "fileName": "1760000000000-123456789.pdf",
  "mimeType": "application/pdf", "status": "draft", "analysisVersion": "2.0.0",
  "extraction": { "method": "pdf-text", "pages": 1, "valuesFound": 8 },
  "analysis": {
    "engineVersion": "2.0.0", "patient": { "age": 45, "sex": "male", "name": null },
    "measurements": [ { "key": "hemoglobin", "valueText": "11.2", "unit": "g/dL",
                        "referenceRange": "13.0 - 17.0", "status": "low", "severity": "mild", "reviewReasons": [] } ],
    "possibleConditions": [ { "id": "anemia", "status": "requires-confirmation" } ],
    "primaryCondition": { "status": "determined", "id": "prediabetes-range" },
    "score": 63, "riskScore": 12, "riskLevel": "Low",
    "aiExplanation": { "used": false, "outcome": "disabled", "failure": "disabled" }
  }
}`)}
  <p class="small">Synthetic values only. <code>extractedText</code> (the full text of the uploaded report) is stored in the same document but excluded from list queries.</p>
  <h2>8.5 Not verified</h2>
  <p>The MongoDB server version, hosting (local or Atlas), backups, encryption at rest and database user permissions depend on the deployment and could not be verified from the repository.</p>
  `));

  out.push(chapter('workflow', '9', 'Medical Report Processing Workflow', `
  ${fig(D.reportPipeline, 'Figure 3 — Medical report processing pipeline (deterministic stages in blue)')}
  <h2>9.1 Step-by-step with source references</h2>
  ${table(['#', 'Step', 'Implementation (file : function)', 'Kind'], [
    ['1', 'User selects a file; type and size checked in the browser', '<code>Upload.jsx</code> (accept <code>.pdf .jpg .jpeg .png</code>, 10 MB)', 'Det.'],
    ['2', 'Browser sends <code>POST /api/reports/upload</code> (field <code>report</code>) with the JWT', '<code>services/reports.js : uploadReport</code> (120 s timeout)', 'Det.'],
    ['3', 'Authentication, multer type filter and 10 MB limit; file saved under a random name', '<code>auth.js</code>, <code>reportRoutes.js</code>', 'Det.'],
    ['4', 'Real file signature checked (not just the MIME type)', '<code>reportExtraction.detectFileType</code>', 'Det.'],
    ['5', 'Text extracted: PDF text layer, or image decode + OCR', '<code>reportExtraction.extractReportText</code>', 'Det. / OCR'],
    ['6', 'If an image or scanned PDF yields no values and Gemini is enabled, the file is transcribed by Gemini and parsed again', '<code>reportAnalysis.analyzeReport</code>, <code>reportAI.transcribeReportWithGemini</code>', 'Generative (optional)'],
    ['7', 'Patient details and each test line parsed', '<code>labParser.parseReportText</code>, <code>patientName.extractPatientName</code>', 'Det.'],
    ['8', 'Units converted to canonical units; implausible values flagged', '<code>labCatalog</code>, <code>labParser.toCanonical</code>', 'Det.'],
    ['9', 'Reference-range evaluation: status and severity per value', '<code>clinicalRules.evaluateMeasurement</code>', 'Det.'],
    ['10', 'Findings, evidence context, primary condition; warnings and manual-review marks', '<code>deriveFindings</code>, <code>evidenceContext</code>, <code>primaryCondition</code>, <code>reviewReasonsFor</code>', 'Det.'],
    ['11', 'Value score, abnormality index, risk level', '<code>reportAnalysis.analyzeReport</code>', 'Det.'],
    ['12', 'Experimental liver estimate (if liver values exist)', '<code>mlClient.predictLiver</code> → ML service', 'ML'],
    ['13', 'AI explanation requested, validated, or rule-based text used', '<code>reportAI.generateReportExplanation</code>', 'Generative / Det.'],
    ['14', 'Draft stored in MongoDB; response returned; optional push notification', '<code>reportController.uploadReport</code>', 'Det.'],
    ['15', 'Analysis page shows the result; the user saves (<code>PATCH /:id/save</code>) or discards (<code>DELETE /:id</code>)', '<code>Analysis.jsx</code>, <code>ReportAnalysisView.jsx</code>', 'Det.'],
    ['16', 'History and printing', '<code>ReportHistory.jsx</code>, <code>ReportDetails.jsx</code> (<code>window.print()</code>)', 'Det.'],
  ], { cls: 'compact' })}
  <h2>9.2 Text extraction and OCR</h2>
  ${ul([
    '<b>PDF</b>: <code>pdf-parse</code> reads the text layer. A PDF with fewer than 10 non-space characters is treated as having no text layer. Password-protected or damaged PDFs return a clear 422 message.',
    '<b>Images</b>: the image is first decoded with Jimp; a truncated or corrupt image is rejected with 422 (a defect found and fixed during the audit work: such a file used to crash the server). Tesseract.js then runs two passes and keeps the one that yields more recognisable tests: (1) default page segmentation on the original; (2) the image is up-scaled (if narrower than 2,500 px), converted to grey, thresholded at 170, recognised in sparse-text mode, and rows are rebuilt from word positions so that "label | value | unit" cells end up on one line.',
    '<b>OCR confidence</b> below 60 produces a warning; every value read from an image gets a "read from an image" review mark because OCR can lose a decimal point (an HbA1c of 8.4 became "84" in one of the synthetic tests; the system marked it implausible instead of interpreting it).',
    'Extracted text is capped at 100,000 characters and stored with the report (<code>extractedText</code>).',
  ])}
  <h2>9.3 Parsing</h2>
  <p><code>labParser</code> works line by line. Each line is normalised (dashes, whitespace, superscripts), and the start of the line is matched against the 544 aliases of the 104 catalogued tests (longest alias first, with boundary checks so that "hb" does not match "hba1c"). The remainder is split into value, comparator (&lt; or &gt;), unit, flags (H, L, High, Low…) and printed range (<code>a - b</code>, <code>&lt; b</code>, <code>&gt; a</code>, "up to", "to"). Special handling exists for blood pressure (<code>120/80</code>), qualitative results (positive, negative, reactive), urine microscopy ranges (<code>8-10 /hpf</code>), decimal commas and thousands separators, glucose timing words (fasting, post-prandial), and urine-section context. Two layout problems are handled explicitly: a test name wrapped over two lines, and two results printed on one line; in both cases a split or join is made only if the resulting text parses as a complete result. The first occurrence of a test wins; a later repeat with a different value is reported as a conflict.</p>
  <h2>9.4 Reference-range evaluation</h2>
  <p>For each measurement the first applicable rule below decides the status; the source of the range is always recorded and shown ("Report", "Report flag", "Typical adult*").</p>
  ${ol([
    'Qualitative result: positive words give <i>abnormal</i>, negative words <i>normal</i>.',
    'Implausible value (outside the test\'s plausibility bounds after unit conversion): <i>implausible</i>, not interpreted.',
    'A reference range <b>printed on the report</b> (unless its scale does not fit the value, which is flagged): compare the value with it.',
    'Otherwise a printed <b>H / L flag</b>: use the flag.',
    'Otherwise a <b>typical adult range</b> from the catalogue (sex-specific where the catalogue has one; not applied if the patient is under 18, so a child\'s normal value is not called abnormal).',
    'Otherwise: status <i>unknown</i> (shown as "No range").',
  ])}
  ${eq('status(<i>v</i>) = <b>high</b> if <i>v</i> &gt; <i>hi</i> &nbsp;·&nbsp; <b>low</b> if <i>v</i> &lt; <i>lo</i> &nbsp;·&nbsp; <b>normal</b> otherwise &nbsp;&nbsp; (a value equal to a limit is normal)')}
  ${eq('<i>v</i><sub>canonical</sub> = <i>v</i> × <i>f</i><sub>unit</sub> &nbsp;&nbsp; e.g. creatinine 106 µmol/L × (1/88.4) = 1.20 mg/dL')}
  <p><b>Severity</b> (used only for the abnormality index and risk level): critical or marked thresholds exist for 21 tests (for example haemoglobin &lt; 7 g/dL critical, potassium &gt; 6.0 mmol/L critical); otherwise the relative deviation <i>d</i> = (<i>v</i> − <i>hi</i>) / |<i>hi</i>| (or the mirror for low values) gives <i>marked</i> if <i>d</i> &gt; 1, <i>moderate</i> if <i>d</i> &gt; 0.25, else <i>mild</i>.</p>
  ${eq('<b>score</b> = round( 100 × (judged − abnormal) / judged ) &nbsp;&nbsp;&nbsp; <b>riskScore</b> = min( 100, Σ w(severity) + 20 × urgent findings ), &nbsp; w = {critical 40, marked 20, moderate 10, mild 4}')}
  <p><b>Risk level</b>: <i>High</i> if any finding is urgent or any value is critical; otherwise <i>Medium</i> if a finding is "soon" or has non-limited evidence, or a value is marked or moderate; otherwise <i>Low</i>; <i>Unknown</i> if nothing could be judged. The words "score", "abnormality index" and "risk level" describe <b>this report\'s values only</b>; they are not a probability of disease.</p>
  <h2>9.5 Findings and evidence</h2>
  <p><code>deriveFindings</code> runs 35 rule functions (42 finding ids; Appendix C). Each rule fires only when the report contains the values it needs and they cross a published threshold; it returns a title, an optional named condition, an evidence level (strong, moderate, limited), an urgency (routine, soon, urgent), the supporting values, an explanation and next steps. Example from the code (diabetes pattern, American Diabetes Association criteria): HbA1c ≥ 6.5 %, or fasting glucose ≥ 126 mg/dL, or random or post-meal glucose ≥ 200 mg/dL; two or more criteria give <i>strong</i> evidence and one gives <i>moderate</i> with the instruction to confirm with a repeat test; glucose above 400 mg/dL, or any criterion together with urine ketones, makes it urgent.</p>
  <p><code>evidenceContext</code> adds to every finding: <i>classification</i> (laboratory abnormality or possible condition), <i>status</i> (<b>suspected</b> only for strong evidence on a named condition, otherwise <b>requires confirmation</b>; never "confirmed"), the structured supporting values, <i>contradictory</i> results (related tests that are normal), and <i>missing</i> evidence (related tests not in the report, and the need for confirmation). Opposing results in one report (low and high glucose) are stated as conflicting and downgrade the status.</p>
  <p><code>primaryCondition</code> chooses the condition shown first among findings that have a named condition, ranking by urgency, then evidence strength, then the summed severity weight of the supporting values, then rule order. Findings without a named condition (for example "Raised urea") are never promoted to a disease name. If none qualifies the page says "No primary condition could be determined from the available report data" and explains why.</p>
  <h2>9.6 Manual-review marks and warnings</h2>
  ${table(['Code', 'Meaning shown to the user'], [
    ['unit-assumed', 'No unit was printed; the most likely unit was assumed'], ['implausible-value', 'The value looks impossible (for example a lost decimal point) and was not interpreted'],
    ['flag-range-conflict', 'The report\'s own High/Low mark disagrees with its printed range (the printed range decides)'], ['conflicting-duplicate', 'The test is printed twice with different results (the first is used)'],
    ['ambiguous-number', 'A number such as "1,200" could be a thousands separator or a decimal comma'], ['printed-range-ignored', 'The printed range does not fit the value\'s scale and was not used'],
    ['no-paediatric-range', 'The patient is under 18 and no range was printed'], ['read-by-ocr', 'The value was read from an image and should be checked against the original'],
  ], { cls: 'compact' })}
  <p>In addition, report-level warnings list lines that look like results but matched no known test (for example an OCR misspelling), and values with no printed range or unit.</p>
  <h2>9.7 Worked example (synthetic report, executed during this audit)</h2>
  <p>A synthetic report with the eight values below, each with its printed range, was analysed with the AI explanation and ML service switched off. The output is deterministic and reproducible.</p>
  ${table(['Test', 'Value', 'Printed range', 'Status', 'Severity'], [
    ['Haemoglobin', '11.2 g/dL', '13.0 – 17.0', 'Low', 'mild'], ['White blood cell count', '7.4 ×10³/µL', '4.0 – 11.0', 'Normal', '-'], ['Platelet count', '250 ×10³/µL', '150 – 410', 'Normal', '-'], ['Fasting glucose', '108 mg/dL', '70 – 100', 'High', 'mild'],
    ['Total bilirubin', '0.8 mg/dL', '0.3 – 1.2', 'Normal', '-'], ['ALT (SGPT)', '48 U/L', '&lt; 41', 'High', 'mild'], ['AST (SGOT)', '32 U/L', '&lt; 40', 'Normal', '-'], ['Creatinine', '0.9 mg/dL', '0.7 – 1.3', 'Normal', '-'],
  ], { cls: 'compact' })}
  ${table(['Result', 'Value produced by the code'], [
    ['Values within range / score', '5 of 8 → 63 %'], ['Abnormality index (riskScore)', '12 / 100 (three mild values × 4)'], ['Risk level', 'Low'],
    ['Findings', 'Possible prediabetes (fasting glucose 108); liver-function abnormality, cause not determined (ALT 48); possible anaemia (haemoglobin 11.2). All three: evidence <i>limited</i>, urgency <i>routine</i>, status <i>requires confirmation</i>'],
    ['Primary suspected condition', 'Prediabetes. The three findings tie on urgency, evidence and severity weight, so the first rule in code order wins; the page lists the other two under "Other significant findings". This tie-break is arbitrary, a limitation noted in Chapter 17.'],
    ['AI explanation / ML estimate', 'Disabled in this run → rule-based explanation; no liver estimate (ML service not configured)'],
  ], { cls: 'compact' })}
  `));

  out.push(chapter('ml', '10', 'Machine Learning Models and Algorithms', `
  <p>Only one trained model is deployed: a scikit-learn Random Forest that estimates whether a set of routine liver blood tests resembles the "liver patient" group of a public research dataset. Everything else in the report-analysis pipeline is rule-based. This chapter states exactly what exists.</p>
  <h2>10.1 Implementation status of each technique</h2>
  ${table(['Technique', 'Status', 'Evidence in the repository'], [
    ['Random Forest (scikit-learn)', B.impl, 'Trained by <code>hn_ml/train.py</code>; saved as <code>model.joblib</code>; loaded and served by <code>hn_ml/predict.py</code> and <code>service.py</code>'],
    ['XGBoost (gradient-boosted trees)', B.part + ' trained and compared, not deployed', 'Trained and evaluated in <code>train.py</code>; only the selected family is saved (<code>joblib.dump(fitted[selected])</code>)'],
    ['Decision tree', B.part + ' only as the base learner', 'Trees inside the Random Forest and XGBoost; no standalone decision-tree model'],
    ['Logistic regression', B.exp, 'Only in <code>scripts/model_ceiling.py</code> (cross-validation comparison on train + validation data); not trained for deployment'],
    ['Support vector machine (RBF)', B.exp, 'Same experiment script only'],
    ['Gradient boosting (scikit-learn), Extra Trees', B.exp, 'Same experiment script only'],
    ['Neural networks / deep learning', B.none, 'None in the project code. (Tesseract.js is a third-party OCR engine; its internals were not audited.) three.js is used for graphics only'],
    ['scikit-learn Pipeline', B.impl, '<code>Pipeline([FunctionTransformer(engineer), SimpleImputer(median), model])</code>'],
    ['Rule-based medical interpretation', B.impl + ' <i>(not ML)</i>', '<code>clinicalRules.js</code>: 35 rules, severity thresholds'],
    ['Statistical thresholds / reference ranges', B.impl + ' <i>(not ML)</i>', 'Range comparison, plausibility bounds, typical adult ranges in <code>labCatalog.js</code>'],
    ['NLP / text processing', B.part, 'Regular expressions, alias dictionary matching, keyword topic matching for the local chatbot, Unicode-script language detection. No NLP model, tokenizer library or embeddings'],
    ['OCR / document extraction', B.impl, 'pdf-parse (text layer) and Tesseract.js with Jimp pre-processing'],
    ['Generative AI', B.impl + ' <i>(third-party, not trained here)</i>', 'Google Gemini via REST for explanations, chat and transcription (Chapters 11 and 12)'],
    ['Model calibration, SHAP, fairness analysis', B.none, 'Calibration "not evaluated" (stated in the model card); explanation uses a simple median-substitution method, not SHAP'],
  ], { cls: 'compact' })}
  ${callout('warn', 'Rule-based is not machine learning', p('The comparison of every value with a reference range, the 35 findings, the primary-condition ranking and the risk level are fixed rules written by the developers from published thresholds. They contain no learned parameters. Only the optional liver estimate is the output of a trained model.'))}
  <h2>10.2 The deployed model: Random Forest on ILPD</h2>
  ${table(['Item', 'Verified detail (from <code>model_card.json</code> and the code)'], [
    ['Problem', 'Binary classification: ILPD "liver patient" (positive class) versus "non-liver patient" from routine liver blood tests'],
    ['Why it is used', 'To give an optional, clearly labelled research signal for liver-panel reports; chosen because tree ensembles handle mixed scales, outliers and small tabular data without feature scaling. It was selected by a pre-declared rule (highest validation ROC-AUC), not by its test score'],
    ['Input', '8 raw values (age, sex, total bilirubin, direct bilirubin, ALP, ALT, AST, total protein, albumin) in mg/dL, U/L, g/dL; plausibility ranges are enforced and unknown names rejected'],
    ['Engineered features (12 model inputs)', 'age, is_male, total_bilirubin, direct_bilirubin, direct_fraction = DB/TB, alp, alt, ast, ast_alt_ratio = AST/ALT, total_protein, albumin, ag_ratio = albumin / (total protein − albumin)'],
    ['Pre-processing', 'Row-wise feature engineering (cannot leak across splits); median imputation fitted on the training rows only'],
    ['Hyper-parameters (selected)', `<code>n_estimators=${RF.hyperparameters.n_estimators}</code>, <code>max_depth=None</code>, <code>min_samples_leaf=${RF.hyperparameters.min_samples_leaf}</code>, <code>class_weight="balanced"</code>, <code>random_state=42</code>; chosen by 5-fold stratified CV grid search on the training split only (mean CV ROC-AUC ${f3(RF.cvRocAucOnTrain)})`],
    ['Artifact', `<code>ml-service/models/${CARD.modelVersion.replace('+', '-')}/model.joblib</code> (about 1.6 MB) and <code>model_card.json</code>; pointer file <code>models/current.json</code>`],
    ['Environment recorded', 'Python 3.12.10, scikit-learn 1.9.1, XGBoost 3.4.1, pandas 3.0.6'],
  ], { cls: 'compact' })}
  <h3>Mathematical background (general theory, then this implementation)</h3>
  <p><b>Decision tree split.</b> For the samples at a node, class proportions <i>p<sub>k</sub></i> give the Gini impurity; a split on feature <i>j</i> at threshold <i>t</i> is chosen to minimise the weighted impurity of the two children:</p>
  ${eq('<i>G</i> = 1 − Σ<sub>k</sub> <i>p<sub>k</sub></i>² &nbsp;&nbsp;&nbsp; <i>J</i>(<i>j</i>,<i>t</i>) = (<i>n<sub>L</sub></i>/<i>n</i>)·<i>G<sub>L</sub></i> + (<i>n<sub>R</sub></i>/<i>n</i>)·<i>G<sub>R</sub></i>')}
  <p><b>Random Forest.</b> <i>B</i> trees are grown on bootstrap samples, each split considering a random subset of features; the forest score is the average of the trees' class-1 probabilities, which is what <code>predict_proba</code> returns:</p>
  ${eq('<i>s</i>(<b>x</b>) = (1/<i>B</i>) Σ<sub>b=1..B</sub> <i>p<sub>b</sub></i>(<i>y</i>=1 | <b>x</b>) &nbsp;&nbsp; with <i>B</i> = ' + RF.hyperparameters.n_estimators + ' in this project &nbsp;&nbsp; prediction = 1 if <i>s</i>(<b>x</b>) ≥ 0.5')}
  <p><b>Class weighting in this project.</b> <code>class_weight="balanced"</code> uses <i>w<sub>c</sub></i> = <i>n</i> / (<i>K</i>·<i>n<sub>c</sub></i>). The training split has 342 records (244 liver patients, 98 non-liver, from the training confusion matrix), so the weights are about 0.70 for the majority class and 1.74 for the minority class.</p>
  <p><b>Score meaning.</b> The score is an uncalibrated average of tree votes, not a probability of disease: the model card states "Calibration: not evaluated", and the Brier score of the selected model on the test split is ${f3(RF.test.brierScore)}.</p>
  <p><b>Local explanation (custom, not SHAP).</b> For each input <i>j</i>, the service replaces it by its training median <i>m<sub>j</sub></i> (sex: swaps it) and reports the change in score; the four largest are returned.</p>
  ${eq('<i>effect<sub>j</sub></i> = <i>s</i>(<b>x</b>) − <i>s</i>(<b>x</b> with <i>x<sub>j</sub></i> := <i>m<sub>j</sub></i>)')}
  <p>The service also lists inputs outside the training minimum–maximum, because the estimate is less reliable there.</p>
  <p><b>XGBoost (trained and compared, not deployed).</b> An additive ensemble of shallow trees, <i>ŷ</i> = Σ<sub>m</sub> <i>f<sub>m</sub></i>(<b>x</b>), fitted by minimising a regularised log-loss; <code>XGBClassifier</code> uses the logistic link by default, i.e. the probability is the sigmoid of the summed tree outputs, <i>σ</i>(<i>z</i>) = 1 / (1 + <i>e</i><sup>−<i>z</i></sup>). Here it used <code>scale_pos_weight</code> = negatives / positives of the training split. <b>Logistic regression</b> (also a sigmoid model) appears only in the comparison experiment.</p>
  <h2>10.3 Verified evaluation results</h2>
  <p>Source: <code>model_card.json</code> (version ${CARD.modelVersion}, trained ${CARD.trainedAt.slice(0, 10)}); numbers below are read from that file at build time. The test split has 114 records (81 liver patients, 33 non-liver).</p>
  ${table(['Model · split', 'Accuracy', 'Precision', 'Recall (sensitivity)', 'Specificity', 'F1', 'ROC-AUC', 'Brier'], [
    ['<b>Random Forest (deployed)</b> · train (342)', ...row(RF, 'train')], ['<b>Random Forest</b> · validation (114)', ...row(RF, 'validation')], ['<b>Random Forest</b> · <b>test (114)</b>', ...row(RF, 'test').map((x) => `<b>${x}</b>`)],
    ['XGBoost · validation (114)', ...row(XG, 'validation')], ['XGBoost · test (114)', ...row(XG, 'test')],
  ], { cls: 'compact' })}
  ${table(['Test-split confusion matrix', 'Counts', '95 % bootstrap intervals (test)'], [
    ['Random Forest (deployed)', cm(RF.test), `ROC-AUC ${ci(RF, 'rocAuc')} · recall ${ci(RF, 'recall')} · precision ${ci(RF, 'precision')} · accuracy ${ci(RF, 'accuracy')}`],
    ['XGBoost', cm(XG.test), `ROC-AUC ${ci(XG, 'rocAuc')} · recall ${ci(XG, 'recall')} · precision ${ci(XG, 'precision')} · accuracy ${ci(XG, 'accuracy')}`],
  ], { cls: 'compact' })}
  <h3>Interpretation</h3>
  ${ul([
    `<b>The model is weak.</b> Always predicting "liver patient" would be correct on ${pct(CARD.majorityClassBaseline.accuracy)} of the test split; the deployed model\'s accuracy is ${pct(RF.test.accuracy)}, <i>below</i> that baseline. Its ROC-AUC of ${f3(RF.test.rocAuc)} means it ranks a random liver patient above a random non-liver patient about 73 % of the time, and the interval (${ci(RF, 'rocAuc')}) is wide because the test set is small.`,
    `<b>Over-fitting is visible and recorded</b>: training accuracy ${pct(RF.train.accuracy)} and ROC-AUC ${f3(RF.train.rocAuc)} against validation accuracy ${pct(RF.validation.accuracy)}; a Random Forest memorises its training data.`,
    `<b>Specificity is low</b> (${pct(RF.test.specificity)}): about half of the non-liver patients in the test split were labelled "liver patient". The estimate must never be read as a diagnosis.`,
    `<b>Selection versus test</b>: Random Forest was chosen because its validation ROC-AUC (${f3(RF.validation.rocAuc)}) was higher than XGBoost\'s (${f3(XG.validation.rocAuc)}). On the test split XGBoost\'s ROC-AUC (${f3(XG.test.rocAuc)}) is higher, but the intervals overlap heavily and the rule was fixed before the test set was scored, so the choice was not changed.`,
    'Model-ceiling experiment (recorded in <code>docs/PIPELINE-EVALUATION.md</code>, run earlier, not re-run in this audit): six standard model families reach cross-validated ROC-AUC of only about 0.71–0.74 on the training and validation data, so the limit comes from the dataset (456 records, overlapping lab distributions), not from the choice of model.',
  ])}
  <h2>10.4 Inference workflow</h2>
  ${fig(D.mlPipeline, 'Figure 4 — ML inference pipeline')}
  <p><code>mlClient.buildMlFeatures</code> maps only exact report values to the eight raw inputs (a value printed with "&lt;" or ">", a qualitative result or an implausible reading counts as missing). If a liver marker is present but any input is missing, the result is "unsupported" with the missing names; nothing is imputed by the back end. The response contains the score, the threshold (0.5), a pattern label, the top contributors and any out-of-range inputs; the front end shows only a plain-language sentence, the contributing values and cautions, and <b>no score, model name, version or dataset name</b>.</p>
  <h2>10.5 Limitations, assumptions and failure cases</h2>
  ${ul([
    '<b>Population</b>: 583 records from one region of India (north-east Andhra Pradesh); no guarantee for other populations, ages above 89 (stored as 90) or laboratory methods.',
    '<b>Label</b>: "liver patient" is coarse; the model cannot say what causes a result or how severe it is.',
    '<b>Leakage</b>: the dataset has no patient identifier, so patient-level leakage cannot be excluded; exact duplicates (13) were removed before splitting.',
    '<b>Not calibrated, not clinically validated, not a diagnosis</b>; small test set (114).',
    '<b>Inputs</b>: values outside the training range, missing inputs or non-liver reports give no estimate or a flagged one.',
    '<b>Security</b>: <code>model.joblib</code> is a pickle; loading an untrusted file would execute code, so only locally trained artifacts should be used.',
  ])}
  `));

  out.push(chapter('gemini', '11', 'AI Approaches and Gemini Integration', `
  <p>Google Gemini is used in three places: the report explanation (this chapter), the chatbot (Chapter 12) and an optional transcription of scanned reports. There is no SDK; the back end calls the REST endpoint with <code>fetch</code>. All Gemini code runs on the server; the API key never reaches the browser.</p>
  <h2>11.1 Configuration and communication</h2>
  ${table(['Item', 'Verified detail'], [
    ['Provider and model', 'Google Gemini; model id from <code>GEMINI_MODEL</code>, default <code>gemini-flash-latest</code> (an alias, so the underlying model can change over time)'],
    ['Enabled when', '<code>GEMINI_API_KEY</code> is set <b>and</b> <code>AI_PROVIDER</code> is not "local"; otherwise every call is skipped and the outcome is "disabled"'],
    ['Endpoint', '<code>POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent</code>'],
    ['Authentication', 'Header <code>x-goog-api-key</code> (never in the URL, prompt or logs; verified by tests)'],
    ['Request body', '<code>systemInstruction</code>, <code>contents</code> (one user turn), <code>generationConfig</code>'],
    ['Generation settings (explanation)', 'temperature 0.2; <code>maxOutputTokens</code> 4096 (6144 for the one compact retry); <code>responseMimeType</code> application/json; <code>responseSchema</code> with four required fields; <code>thinkingConfig.thinkingBudget</code> 0; timeout 45 s'],
    ['Response read', 'First candidate: text parts joined; <code>finishReason</code>, <code>usageMetadata</code> (prompt, output, thinking token counts) and block reason'],
  ], { cls: 'compact' })}
  <h2>11.2 Prompt construction</h2>
  <p>The user turn is built by <code>buildReportPrompt</code> from this report only: report type; patient age and sex (never the name); every extracted value with unit, range, status and a note when a typical adult range was used (implausible values are excluded); the rule engine\'s findings (title, condition, evidence level, urgency); and, if the liver estimate exists, one qualitative sentence about it with an instruction to mention it once and never quote a score, probability or accuracy. The compact retry lists only the out-of-range values. The system instruction requires: use only listed values; never diagnose or claim certainty; a single abnormal value is not a diagnosis; no medication or dose; say "no major abnormality identified" without ruling out every condition; note limited information; advise prompt care for urgent findings; never reassure about out-of-range values; plain language, each finding once; and output JSON only with <code>summary</code> (2–4 sentences), <code>doctorExplanation</code> (3–6), <code>keyPoints</code> (max 4) and <code>questionsForDoctor</code> (max 3).</p>
  <h2>11.3 Why the explanation was being rejected, and the fix</h2>
  ${callout('amber', 'Root cause found and verified against the live provider', `<p>The original request allowed 1,500 output tokens. Gemini "flash" models think before they answer, and the hidden thinking tokens count against that limit. In a reproduction on a synthetic report the model used <b>1,036 thinking tokens and 460 visible tokens</b>, so the JSON was cut off (<code>finishReason = MAX_TOKENS</code>, about 1.3–2 k characters) and the strict parser correctly rejected it; the page then showed the rule-based text. The safety validator was not at fault.</p><p>The fix: budget 4,096 tokens, thinking switched off, a response schema, a compact output specification, and the finish reason checked <i>before</i> parsing. Measured afterwards on the same report: about 270–350 visible tokens, 0 thinking tokens, 7–17 seconds, <code>finishReason = STOP</code>.</p>`)}
  <h2>11.4 Decision flow</h2>
  ${fig(D.geminiFlow, 'Figure 5 — Gemini explanation, validation and fallback workflow')}
  <h2>11.5 Failure handling</h2>
  ${table(['Situation', 'Behaviour', 'Stored code'], [
    ['HTTP 500 / 503 (overload)', 'Up to 3 attempts, waiting 2 s then 6 s', 'overloaded'],
    ['HTTP 429 (quota)', 'No retry; fallback', 'quota'], ['HTTP 401 / 403 (key problem)', 'No retry; fallback', 'auth'],
    ['Timeout (45 s) / network error', 'No retry; fallback', 'timeout / network'],
    ['HTTP 400 naming the thinking or schema setting', 'One plain retry without those settings, then fallback', '(provider-error if it fails again)'],
    ['finishReason MAX_TOKENS', 'Never parsed. One compact retry (shorter prompt, 6144 tokens); if cut off again, fallback', 'incomplete'],
    ['finishReason SAFETY, RECITATION, OTHER …, or a blocked prompt', 'No retry; fallback', 'blocked'],
    ['Not valid JSON, missing or mistyped fields', 'Fallback (the answer is never searched for embedded JSON)', 'invalid-format'],
    ['Complete answer fails the safety validator', 'Fallback', 'safety-check'],
    ['Empty response', 'Fallback', 'empty'],
  ], { cls: 'compact' })}
  <h2>11.6 Safety validation (<code>validateAIExplanation</code>)</h2>
  ${ul([
    '<b>Banned wording</b>: "100 % accurate / certain", "definitely have", "you have" followed by a named disease, "confirmed diagnosis/disease", instructions to take, start, stop, increase or decrease a dose, and mg / mcg / IU dosing phrases.',
    '<b>False reassurance</b>: "nothing to worry about", "no need to worry", "no cause for concern", "harmless", and findings or results described as "routine", "trivial" or "insignificant".',
    '<b>Experimental-model rules</b> (only when an estimate exists): no accuracy, ROC, AUC, probability or confidence figures; no sentence saying the model diagnosed, confirmed or detected anything; the numeric score may not appear in any common form.',
    '<b>Invented numbers</b>: every decimal or three-digit number in the text must exist in the report data (values, ranges, canonical values) or be one of a short list of guideline numbers.',
    'The validator is unchanged in strength by the AI-fix work; one pattern was added (false reassurance) after a real answer called abnormal findings "routine".',
  ])}
  <h2>11.7 Which text is shown, and how the page says so</h2>
  <p>Only the outcome <b>generated</b> (complete, parsed, validated) replaces the rule-based text, and the heading then reads "AI educational explanation" with the note "Written by an AI assistant … checked by a safety filter. AI text can contain mistakes." For every other outcome the heading reads "Explanation" and a fixed sentence beginning "Rule-based explanation…" states the reason (disabled, cut off, bad format, failed safety checks, busy, quota, timeout, network, or no answer). Raw provider messages and the model name are never displayed; older stored reports with raw text are mapped to the same sentences. Extracted values, statuses, findings and the primary condition are identical in every outcome (tested).</p>
  <h2>11.8 Diagnostics</h2>
  ${pre(`[report:<id>] ai provider=gemini model=<id> mode=full finish=STOP chars=1333 promptTokens=681 outputTokens=272 thoughtTokens=0 ms=10870
[report:<id>] ai parsed=true
[report:<id>] ai safety=passed
[report:<id>] ai outcome=generated recovered=false calls=1 totalMs=10871
[report:<id>] ai outcome=unavailable fallback=network errorKind=UND_ERR_CONNECT_TIMEOUT calls=1 totalMs=10703`)}
  <p>Logged: ids, status words, counts and timings, plus an HTTP status or error class on failure. Never logged: keys, prompts, report values, answer text or raw provider messages (checked by an automated test).</p>
  <h2>11.9 Verification status</h2>
  ${ul([
    '<b>Executed in this audit</b>: 22 mocked-provider robustness tests and 13 outcome tests pass (part of the 177 back-end tests). <b>No Gemini call was made during this audit.</b>',
    '<b>Previously reported</b> (earlier engineering work, documented in <code>docs/AI-EXPLANATION.md</code>, not re-run here): live calls on synthetic reports produced validated explanations with <code>finishReason = STOP</code>, and the opt-in live test passed. One later live run ended in a network connect timeout, which was handled by the fallback.',
    '<b>Not verified</b>: behaviour when the <code>gemini-flash-latest</code> alias moves to a different model generation.',
  ])}
  <h2>11.10 Transcription fallback (privacy-relevant)</h2>
  <p>If a non-text report (image or scanned PDF) yields no recognisable values locally and Gemini is enabled, <code>transcribeReportWithGemini</code> sends <b>the file itself</b> to Gemini with an instruction to transcribe, not interpret; the text is then parsed like any other and labelled as AI-transcribed. Thinking is switched off and the budget is 8,192 tokens. A user who must not send documents to a third party should leave <code>GEMINI_API_KEY</code> unset or set <code>AI_PROVIDER=local</code>.</p>
  `));

  out.push(chapter('chatbot', '12', 'Chatbot Architecture (Nova Assistant)', `
  <h2>12.1 Purpose and components</h2>
  <p><b>Nova</b> is a general health-education assistant, separate from the report analysis. It does not read the user\'s reports. It appears as a full page (<code>/chatbot</code>) and as a floating button in the dashboard layout (it tucks away while scrolling on small screens so it never covers content).</p>
  ${table(['Part', 'File', 'Responsibility'], [
    ['Chat panel (UI)', '<code>ChatPanel.jsx</code>, <code>FloatingChat.jsx</code>, <code>Chatbot.jsx</code>, <code>MarkdownMessage.jsx</code>', 'Messages, input, language selector, microphone, read-aloud, stop-speaking, error notices; small custom Markdown renderer'],
    ['Voice', '<code>utils/speech.js</code>', 'Browser SpeechRecognition (input) and speechSynthesis (output); languages <code>en-GB</code> and <code>te-IN</code>; best matching voice chosen'],
    ['Language helpers', '<code>utils/chat.js</code>', 'Telugu detection, language resolution, fallback sentences'],
    ['Endpoint', '<code>POST /api/chat</code> → <code>chatController.chat</code>', 'Auth required; validates message; keeps the last 16 history items; maps errors'],
    ['AI provider', '<code>aiService.generateAIReply</code>', 'Gemini REST call or local engine'],
    ['Local engine', '<code>chatService.js</code>', 'Keyword topic matcher with canned English and Telugu answers'],
  ], { cls: 'compact' })}
  <h2>12.2 Request–response sequence</h2>
  ${fig(D.chatSequence, 'Figure 6 — Chatbot request–response sequence')}
  <h2>12.3 Language handling</h2>
  ${ul([
    '<b>Supported and verified</b>: English and Telugu. The language is Telugu if the text contains any character in Unicode block U+0C00–U+0C7F, otherwise the language chosen in Settings (<code>en</code> or <code>te</code>) is used. The Gemini system prompt then says "Reply in Telugu" or "Reply in English". Error messages are also provided in Telugu.',
    'The rest of the user interface is English only; no translation framework was found.',
  ])}
  <h2>12.4 Behaviour by execution path</h2>
  ${table(['Path', 'When', 'How the reply is produced', 'Safety measures'], [
    ['<b>Gemini</b>', 'A key is set and <code>AI_PROVIDER</code> is not "local"', 'System prompt: "Nova, a concise health-education assistant … Do not diagnose or prescribe. For emergencies, advise immediate local emergency care." Last turns sent; temperature 0.4; 800 output tokens; 60 s timeout', 'Prompt instructions only. ' + B.gap + ' The reply is <b>not</b> passed through any output validator, and the finish reason is not inspected'],
    ['<b>Local rules</b>', 'No key, or <code>AI_PROVIDER=local</code>', '22 topic buckets per language (greeting, diet, exercise, medicines, first aid, mental health, pregnancy, child health, elder care, diabetes, heart, blood pressure, lab reports, symptoms, lifestyle, jokes, thanks and a fallback); the bucket is picked by keywords and a stable choice among the canned answers; "tell me more" re-uses the previous question', 'Fixed texts; urgent phrases (chest pain, cannot breathe, unconscious, stroke, suicide, emergency, and Telugu equivalents) return an emergency message first'],
    ['<b>Gemini error</b>', 'Quota, overload, network, empty answer', 'Controller returns 503 <code>AI_QUOTA_EXCEEDED</code> or 502 <code>AI_SERVICE_UNAVAILABLE</code> with an English or Telugu message', 'No invented reply and <b>no automatic switch to the local engine</b>'],
  ], { cls: 'compact' })}
  <h2>12.5 History, storage and access control</h2>
  ${ul([
    'The conversation is held in the browser (<code>sessionStorage</code>, cleared at logout and when the tab closes). The server receives the last 8 turns per request, trims to 16, and stores nothing. No chat history table exists.',
    'The endpoint requires a valid JWT. Logs record a request id, the user id, the message length and language, never the message text.',
    'No rate limiting exists on the chat endpoint, so a signed-in user can call it repeatedly (cost and quota exposure).',
  ])}
  <h2>12.6 Limitations (honest assessment)</h2>
  ${ul([
    'The local engine is a keyword matcher, not language understanding; unrelated questions get a generic "tell me more" answer.',
    'On the Gemini path the answer is not validated: wording, completeness and medical safety rest on the model following the system prompt. The same hidden-thinking token effect that truncated report explanations could also affect the 800-token chat budget; this was <b>not reproduced for chat in this audit</b> and is listed as a risk.',
    'Voice features depend on browser support (Chrome-family browsers for recognition) and installed voices; Telugu voice availability varies by device.',
    'Nova gives general education only. It is not connected to the user\'s reports or profile.',
  ])}
  `));

  return out;
}
