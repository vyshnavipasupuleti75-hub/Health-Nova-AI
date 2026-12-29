// Offline SVG diagram builders for the HealthNova AI technical report. No external libraries or network access.
// Every diagram shows only components verified in the repository; optional or unprotected items are drawn dashed or red and labelled.
// Boxes size themselves from their text (measure), and columns / rows place them, so text can never overflow a box.

const FONT = "'Segoe UI', Arial, sans-serif";
export const KIND = {
  ui: { fill: '#ffffff', stroke: '#1d4ed8', head: '#1d4ed8' },        // browser / frontend
  det: { fill: '#eaf2ff', stroke: '#2f6fd6', head: '#2f6fd6' },       // deterministic code
  ml: { fill: '#e6f6ee', stroke: '#17895f', head: '#17895f' },        // machine-learning inference
  gen: { fill: '#fff3df', stroke: '#c77a0a', head: '#c77a0a' },       // generative AI provider
  store: { fill: '#eef0f6', stroke: '#5b6478', head: '#5b6478' },     // storage
  ext: { fill: '#f3ecfb', stroke: '#7a4fb0', head: '#7a4fb0' },       // external service
  warn: { fill: '#fdeceb', stroke: '#c0392b', head: '#c0392b' },      // failure / fallback / gap
  note: { fill: '#f7f9fc', stroke: '#9aa5b8', head: '#6b7588' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wrap = (text, max) => {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = (line + ' ' + word).trim();
    }
    out.push(line);
  }
  return out;
};
const T = 12.5; const S = 10.5; // title / sub font sizes

function measure(w, title, sub, { titleSize = T, subSize = S, subWrap } = {}) {
  const maxSub = subWrap || Math.floor((w - 16) / (subSize * 0.56));
  const subLines = sub ? wrap(sub, maxSub) : [];
  const titleLines = title ? wrap(title, Math.floor((w - 16) / (titleSize * 0.64))) : [];
  const h = 16 + titleLines.length * (titleSize + 2.5) + (subLines.length ? 4 + subLines.length * (subSize + 3) : 0);
  return { h: Math.ceil(h), subLines, titleLines };
}

class Diagram {
  constructor(width) { this.w = width; this.h = 0; this.parts = []; this.nodes = {}; this.groups = []; }
  node(id, x, y, w, title, sub = '', kind = 'det', { dashed = false, h: minH = 0, titleSize = T, subSize = S, subWrap } = {}) {
    const k = KIND[kind];
    const m = measure(w, title, sub, { titleSize, subSize, subWrap });
    const h = Math.max(minH, m.h);
    this.nodes[id] = { x, y, w, h };
    let t = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.4" ${dashed ? 'stroke-dasharray="5 4"' : ''}/>`;
    let cy = y + 8 + titleSize;
    for (const l of m.titleLines) { t += `<text x="${x + w / 2}" y="${cy}" text-anchor="middle" font-size="${titleSize}" font-weight="700" fill="${k.head}">${esc(l)}</text>`; cy += titleSize + 2.5; }
    cy += 1;
    for (const l of m.subLines) { t += `<text x="${x + w / 2}" y="${cy + subSize * 0.62}" text-anchor="middle" font-size="${subSize}" fill="#243049">${esc(l)}</text>`; cy += subSize + 3; }
    this.parts.push(t);
    this.h = Math.max(this.h, y + h + 12);
    return this.nodes[id];
  }
  centered(id, x, cy, w, title, sub, kind, opts = {}) { const m = measure(w, title, sub, opts); const h = Math.max(opts.h || 0, m.h); return this.node(id, x, Math.round(cy - h / 2), w, title, sub, kind, opts); }
  // A vertical stack: returns the y after the last box. items: [id, title, sub, kind, opts]
  column(x, y, w, gap, items) {
    let cy = y;
    for (const [id, title, sub, kind, opts] of items) { const n = this.node(id, x, cy, w, title, sub, kind, opts); cy += n.h + gap; }
    return cy - gap;
  }
  // A horizontal row of equal-height boxes. items: [id, title, sub, kind, opts]; returns the bottom y.
  row(x, y, totalW, gap, items, weights) {
    const ws = weights || items.map(() => 1); const sum = ws.reduce((a, b) => a + b, 0);
    const avail = totalW - gap * (items.length - 1);
    const widths = ws.map((q) => (avail * q) / sum);
    const hs = items.map(([, title, sub, , opts], i) => measure(widths[i], title, sub, opts || {}).h);
    const maxH = Math.max(...hs);
    let cx = x;
    items.forEach(([id, title, sub, kind, opts], i) => { this.node(id, cx, y, widths[i], title, sub, kind, { ...(opts || {}), h: maxH }); cx += widths[i] + gap; });
    return y + maxH;
  }
  group(x, y, w, h, label) {
    this.parts.unshift(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#fbfcff" stroke="#c5cee0" stroke-dasharray="6 4"/><text x="${x + 10}" y="${y + 15}" font-size="11" font-weight="700" fill="#5b6478">${esc(label)}</text>`);
    this.h = Math.max(this.h, y + h + 12);
    return this;
  }
  anchor(id, side, off = 0) {
    const n = this.nodes[id];
    if (side === 'r') return [n.x + n.w, n.y + n.h / 2 + off];
    if (side === 'l') return [n.x, n.y + n.h / 2 + off];
    if (side === 't') return [n.x + n.w / 2 + off, n.y];
    return [n.x + n.w / 2 + off, n.y + n.h];
  }
  edge(from, fromSide, to, toSide, { label = '', dashed = false, via = [], off1 = 0, off2 = 0, color = '#44506b', lx = 0, ly = 0, both = false, labelWidth = 22, at } = {}) {
    const a = this.anchor(from, fromSide, off1); const b = this.anchor(to, toSide, off2);
    const pts = [a, ...via, b];
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
    let t = `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" ${dashed ? 'stroke-dasharray="5 4"' : ''} marker-end="url(#arrow)" ${both ? 'marker-start="url(#arrowStart)"' : ''}/>`;
    if (label) {
      let p;
      if (at) p = at; else if (pts.length === 2) p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; else { const i = Math.floor((pts.length - 1) / 2); p = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; }
      const lines = wrap(label, labelWidth);
      const wpx = Math.max(...lines.map((l) => l.length)) * 5.5 + 10; const hpx = lines.length * 12 + 4;
      const cx = p[0] + lx; const cy = p[1] + ly;
      t += `<rect x="${cx - wpx / 2}" y="${cy - hpx / 2}" width="${wpx}" height="${hpx}" rx="3" fill="#ffffff" fill-opacity="0.95"/>`;
      lines.forEach((l, i) => { t += `<text x="${cx}" y="${cy - hpx / 2 + 11 + i * 12}" text-anchor="middle" font-size="10" fill="#33415c">${esc(l)}</text>`; });
    }
    this.parts.push(t);
    return this;
  }
  text(x, y, s, { size = 10.5, weight = 400, fill = '#33415c', anchor = 'start' } = {}) {
    this.parts.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`);
    this.h = Math.max(this.h, y + 10);
    return this;
  }
  legend(x, y, items) {
    let cx = x;
    for (const [kind, label] of items) {
      const k = KIND[kind];
      this.parts.push(`<rect x="${cx}" y="${y}" width="14" height="14" rx="3" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.3"/><text x="${cx + 19}" y="${y + 11}" font-size="10.5" fill="#33415c">${esc(label)}</text>`);
      cx += 19 + label.length * 5.8 + 16;
    }
    this.h = Math.max(this.h, y + 26);
    return this;
  }
  svg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${Math.ceil(this.h)}" width="100%" font-family="${FONT}" role="img">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#44506b"/></marker>
<marker id="arrowStart" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M10,0 L0,5 L10,10 z" fill="#44506b"/></marker></defs>
<rect width="${this.w}" height="${Math.ceil(this.h)}" fill="#ffffff"/>${this.parts.join('')}</svg>`;
  }
}

// ---------------------------------------------------------------------------------------------
export function architecture() {
  const d = new Diagram(700);
  d.group(10, 8, 680, 104, "Client (the user's browser)");
  d.node('spa', 20, 30, 420, 'React 19 single-page app (Vite 8 dev server, port 5175)', 'Pages · AuthContext (JWT in localStorage) · axios client · Web Speech API · service worker (Web Push only)', 'ui', { h: 74 });
  d.node('gis', 460, 30, 220, 'Google Identity Services', 'Optional sign-in. The ID token is sent to POST /api/auth/google and verified on the server', 'ext', { h: 74, subSize: 10 });
  d.group(10, 150, 440, 296, 'Application server — Node 24 · Express 5 · port 5000');
  d.node('mw', 22, 172, 416, 'Middleware', 'CORS allow-list · JSON body (1 MB) · JWT auth · error handler', 'det', { h: 46 });
  d.node('ctl', 22, 228, 200, 'Routes & controllers', '/api/auth · /users · /reports · /chat · /notifications · /health', 'det', { h: 98 });
  d.node('svc', 238, 228, 200, 'Services', 'labParser · clinicalRules · reportAnalysis · reportAI · mlClient · aiService · pushService', 'det', { h: 98 });
  d.node('ocr', 22, 338, 200, 'Text extraction (in-process)', 'pdf-parse 2.4.5 · Tesseract.js 6 · Jimp image pre-processing', 'det', { h: 90 });
  d.node('mongo', 238, 338, 200, 'Mongoose 9', 'User · Report · PushSubscription models', 'det', { h: 90 });
  d.node('ml', 500, 150, 190, 'ML service (FastAPI 0.143, Python 3.12)', 'Loopback port 8001 · X-API-Key · /health · /v1/model-card · /v1/predict · scikit-learn Random Forest', 'ml', { h: 130 });
  d.node('gem', 500, 300, 190, 'Google Gemini (REST)', 'generateContent: AI explanation and Nova chat. Used only if a key is configured and AI_PROVIDER is not "local"', 'gen', { h: 118 });
  d.node('push', 500, 438, 190, 'Browser push services (VAPID)', 'Report-ready and drink-water reminders (optional)', 'ext', { dashed: true, h: 76 });
  d.node('files', 22, 482, 200, 'File store: backend/uploads', 'Uploaded report files. Also served at /uploads without authentication', 'warn', { h: 76 });
  d.node('db', 238, 482, 200, 'MongoDB', 'users · reports · pushsubscriptions', 'store', { h: 76 });
  d.edge('spa', 'b', 'mw', 't', { label: 'HTTPS JSON · Bearer JWT', off1: -90, off2: -90, lx: 76, labelWidth: 30 });
  d.edge('spa', 'r', 'gis', 'l', { dashed: true, both: true });
  d.edge('svc', 'r', 'ml', 'l', { label: 'HTTP+key', off1: -30, off2: 20, labelWidth: 12 });
  d.edge('svc', 'r', 'gem', 'l', { label: 'HTTPS+key', off1: 24, off2: -34, labelWidth: 12, ly: -14 });
  d.edge('svc', 'r', 'push', 'l', { dashed: true, off1: 44, via: [[470, 316], [470, 476]] });
  d.edge('mongo', 'b', 'db', 't', { label: 'driver', labelWidth: 8 });
  d.edge('ocr', 'b', 'files', 't', { dashed: true, label: 'saved file', labelWidth: 12 });
  d.legend(20, 584, [['ui', 'Frontend'], ['det', 'Deterministic code'], ['ml', 'ML inference'], ['gen', 'Generative AI'], ['store', 'Storage'], ['ext', 'External'], ['warn', 'Gap']]);
  return d.svg();
}

export function requestFlow() {
  const d = new Diagram(700);
  const r1 = d.row(15, 18, 670, 16, [
    ['page', 'Page / component', 'e.g. Upload, Analysis, ChatPanel', 'ui'], ['svcs', 'services/*.js', 'reports.js · auth.js · api.js', 'ui'], ['ax', 'axios instance', 'baseURL from VITE_API_URL · 15 s timeout · adds Bearer token', 'ui'],
    ['cors', 'CORS', 'allow-listed origin only', 'det'], ['json', 'express.json', '1 MB limit', 'det'],
  ], [1.1, 1, 1.4, 1, 0.9]);
  const r2 = d.row(15, r1 + 34, 670, 16, [
    ['res', 'JSON response', 'status + body', 'det'], ['mdl', 'Service + Mongoose', 'queries filter by req.user._id', 'det'], ['ctrl', 'Controller', 'validates input · calls services', 'det'],
    ['route', 'Router', '/api/reports etc. (multer on upload)', 'det'], ['auth', 'auth middleware', 'jwt.verify → User.findById', 'det'],
  ], [1, 1.2, 1.3, 1.2, 1.2]);
  const r3 = d.row(15, r2 + 34, 670, 16, [
    ['ui2', 'UI state', 'success, or error text from getApiErrorMessage', 'ui'], ['err', 'errorHandler', 'maps multer, duplicate-key and validation errors to 4xx', 'warn'],
  ], [1.1, 1.3]);
  d.edge('page', 'r', 'svcs', 'l'); d.edge('svcs', 'r', 'ax', 'l'); d.edge('ax', 'r', 'cors', 'l'); d.edge('cors', 'r', 'json', 'l');
  d.edge('json', 'b', 'auth', 't'); d.edge('auth', 'l', 'route', 'r'); d.edge('route', 'l', 'ctrl', 'r'); d.edge('ctrl', 'l', 'mdl', 'r'); d.edge('mdl', 'l', 'res', 'r');
  d.edge('res', 'b', 'ui2', 't', { label: 'HTTP 2xx', labelWidth: 9 });
  d.edge('ctrl', 'b', 'err', 't', { dashed: true, label: 'throws', labelWidth: 8 });
  d.edge('err', 'l', 'ui2', 'r', { dashed: true, label: 'HTTP 4xx / 5xx', labelWidth: 16, ly: -16 });
  d.text(15, r3 + 26, 'The request travels along the top row (left to right), the server runs the middle row (right to left), and the result returns to the page.', { size: 10 });
  d.text(15, r3 + 40, 'A 401 response removes the stored token (axios response interceptor). Routes are guarded in the browser by AuthGuard', { size: 10 });
  d.text(15, r3 + 54, 'and on the server by the auth middleware.', { size: 10 });
  return d.svg();
}

export function reportPipeline() {
  const d = new Diagram(700);
  d.column(15, 14, 322, 22, [
    ['up', '1 · Upload', 'Upload.jsx → POST /api/reports/upload. multer: PDF / JPG / PNG, up to 10 MB; login required', 'det'],
    ['sig', '2 · File signature check', 'detectFileType reads the real bytes (not the MIME header); 422 if not PDF/JPG/PNG', 'det'],
    ['ext', '3 · Text extraction', 'PDF: pdf-parse text layer. Image: decoded with Jimp, then Tesseract.js in two passes (plain; upscaled + binarised + rows rebuilt)', 'det'],
    ['parse', '4 · Parse (labParser)', 'patient age / sex / name; test-name aliases (104 analytes); value, comparator, unit, printed range, flag', 'det'],
    ['norm', '5 · Normalise units', 'labCatalog unit table → canonical unit; plausibility bounds; unit assumed (and flagged) when none is printed', 'det'],
    ['eval', '6 · Reference-range evaluation', 'evaluateMeasurement: printed range, else printed flag, else typical adult range (sex-specific; not for age < 18) → status + severity', 'det'],
  ]);
  const xB = 362; const wB = 323;
  d.column(xB, 14, wB, 22, [
    ['find', '7 · Findings', 'deriveFindings (35 rules, 42 finding ids) + evidenceContext (supporting / contradictory / missing) + primary-condition ranking', 'det'],
    ['score', '8 · Scores', 'score = % of values in range · riskScore from severity weights · riskLevel Low / Medium / High', 'det'],
  ]);
  const yRow = d.nodes.score.y + d.nodes.score.h + 30;
  const yR = d.row(xB, yRow, wB, 12, [
    ['mlc', '9a · Liver estimate', 'Only when liver values exist. mlClient → ML service. Shown separately; never used for findings', 'ml', { subSize: 10 }],
    ['ai', '9b · AI explanation', 'reportAI → Gemini (if enabled) → strict parse → safety validator; otherwise rule text', 'gen', { subSize: 10 }],
  ]);
  d.column(xB, yR + 28, wB, 22, [
    ['store', '10 · Save draft in MongoDB', 'Report { analysis, extractedText, extraction }, status "draft"', 'store'],
    ['show', '11 · Display', 'Analysis.jsx → ReportAnalysisView: patient summary, primary condition, values table with "Check original" marks, charts', 'ui'],
    ['save', '12 · Save, discard, history, print', 'PATCH /:id/save · DELETE /:id · GET /api/reports · window.print() is the "Download PDF"', 'ui'],
  ]);
  for (const [a, b] of [['up', 'sig'], ['sig', 'ext'], ['ext', 'parse'], ['parse', 'norm'], ['norm', 'eval']]) d.edge(a, 'b', b, 't');
  d.edge('eval', 'r', 'find', 'l', { via: [[349, d.nodes.eval.y + d.nodes.eval.h / 2], [349, d.nodes.find.y + d.nodes.find.h / 2]] });
  d.edge('find', 'b', 'score', 't');
  d.edge('score', 'b', 'mlc', 't', { dashed: true }); d.edge('score', 'b', 'ai', 't', { dashed: true });
  d.edge('mlc', 'b', 'store', 't', { off2: -60 }); d.edge('ai', 'b', 'store', 't', { off2: 60 });
  d.edge('store', 'b', 'show', 't'); d.edge('show', 'b', 'save', 't');
  d.legend(15, d.h + 8, [['det', 'Deterministic code'], ['ml', 'ML inference'], ['gen', 'Generative AI (optional)'], ['store', 'Storage'], ['ui', 'Frontend']]);
  return d.svg();
}

export function mlPipeline() {
  const d = new Diagram(700);
  d.text(15, 16, 'Backend (Node)', { weight: 700, fill: '#2f6fd6', size: 11.5 });
  d.text(375, 16, 'ML service (FastAPI, Python)', { weight: 700, fill: '#17895f', size: 11.5 });
  d.column(15, 26, 320, 20, [
    ['rep', '1 · Evaluated report values', 'canonical units (mg/dL, U/L, g/dL), plus patient age and sex', 'det'],
    ['map', '2 · buildMlFeatures', 'exact numbers only: values with "<", qualitative or implausible readings are listed as missing, never guessed', 'det'],
    ['gate', '3 · Gate', 'no liver marker → out-of-scope · missing inputs → "unsupported" · ML disabled / unreachable → status only', 'det'],
    ['post', '4 · POST /v1/predict', 'JSON { features } with header X-API-Key; 4 s timeout (ML_SERVICE_TIMEOUT_MS)', 'det'],
  ]);
  d.column(375, 26, 310, 20, [
    ['val', '5 · validate_features', 'names, types and plausible ranges checked; unknown names reported; 422 with the problems', 'ml'],
    ['fe', '6 · engineer()', '12 model inputs: age, is_male, total and direct bilirubin, direct fraction, ALP, ALT, AST, AST/ALT, total protein, albumin, A/G ratio', 'ml'],
    ['imp', '7 · SimpleImputer (median)', 'medians learned from the training rows only', 'ml'],
    ['rf', '8 · Random Forest', '200 trees · min_samples_leaf 2 · class_weight "balanced" → predict_proba[:, 1] = score (0–1)', 'ml'],
    ['out', '9 · Result', 'threshold 0.5 → pattern wording; top contributors; list of inputs outside the training range', 'ml'],
  ]);
  const yUi = Math.max(d.nodes.out.y, d.nodes.post.y + d.nodes.post.h + 40);
  d.node('ui', 15, yUi, 320, '10 · Backend → UI', 'analysis.mlPrediction. The card shows a plain-language pattern and cautions only: no score, no model name', 'ui');
  const yCard = Math.max(d.nodes.ui.y + d.nodes.ui.h, d.nodes.out.y + d.nodes.out.h) + 30;
  d.node('card', 375, yCard, 310, 'GET /v1/model-card', 'dataset audit, hyper-parameters, train / validation / test metrics (read-only)', 'ml');
  d.node('perf', 15, yCard, 320, 'GET /api/reports/ml/model-performance', 'authenticated proxy, cached 60 s. No longer mounted on the report page', 'det');
  d.edge('rep', 'b', 'map', 't'); d.edge('map', 'b', 'gate', 't'); d.edge('gate', 'b', 'post', 't');
  d.edge('post', 'r', 'val', 'l', { label: 'HTTP', labelWidth: 6 });
  for (const [a, b] of [['val', 'fe'], ['fe', 'imp'], ['imp', 'rf'], ['rf', 'out']]) d.edge(a, 'b', b, 't');
  d.edge('out', 'l', 'ui', 'r', { label: 'JSON', labelWidth: 6 });
  d.edge('card', 'l', 'perf', 'r', { dashed: true });
  d.text(15, d.h + 8, 'Contributor of a feature j:  effect_j = score(x) − score(x with feature j replaced by its training median)   (local and descriptive; not a causal statement).', { size: 10 });
  d.text(15, d.h + 8, 'The saved model.joblib is the family that scored best on the validation split (Random Forest). XGBoost was trained and compared but is not saved or served.', { size: 10 });
  return d.svg();
}

export function geminiFlow() {
  const d = new Diagram(700);
  const xM = 215; const wM = 270; const xL = 12; const wL = 190; const xR = 500; const wR = 188;
  d.column(xM, 12, wM, 40, [
    ['start', 'generateReportExplanation', 'input: values, findings, experimental-estimate note', 'gen'],
    ['en', 'Gemini enabled?', 'GEMINI_API_KEY is set and AI_PROVIDER is not "local"', 'det'],
    ['req', 'Request (full)', 'maxOutputTokens 4096 · thinkingBudget 0 · JSON mime type + response schema · compact system instruction', 'gen'],
    ['http', 'HTTP status', 'the provider answers 200, or an error', 'det', { h: 72 }],
    ['fin', 'finishReason', 'the first thing checked on a 200 answer', 'det', { h: 128 }],
    ['parse', 'Strict parse (reason = STOP)', 'whole answer must be one JSON object; required fields and types checked', 'det', { h: 74 }],
    ['safe', 'validateAIExplanation', 'banned wording · false reassurance · ML-quote rules · every number must exist in the report', 'det', { h: 80 }],
    ['ok', 'outcome: generated', 'AI text shown, labelled "AI educational explanation"', 'gen'],
  ]);
  const N = d.nodes; const cy = (id) => N[id].y + N[id].h / 2;
  d.centered('dis', xR, cy('en'), wR, 'outcome: disabled', 'rule-based text shown', 'warn');
  d.centered('una', xR, cy('http'), wR, 'outcome: unavailable', 'overloaded · quota · auth · timeout · network · provider-error · empty', 'warn', { subSize: 10 });
  d.centered('inc', xR, cy('fin') - 36, wR, 'rejected: incomplete', 'cut off twice', 'warn');
  d.centered('blk', xR, cy('fin') + 38, wR, 'rejected: blocked', 'finish reason SAFETY, RECITATION, OTHER …', 'warn', { subSize: 10 });
  d.centered('fmt', xR, cy('parse'), wR, 'rejected: invalid-format', 'truncated, malformed or mistyped JSON', 'warn', { subSize: 10 });
  d.centered('sc', xR, cy('safe'), wR, 'rejected: safety-check', 'answer is complete but unsafe', 'warn');
  d.centered('retry', xL, cy('http'), wL, '500 / 503: retry', 'up to 3 attempts, waiting 2 s then 6 s. 429, 401/403, timeout and network errors are not retried', 'det', { subSize: 10 });
  d.centered('rec', xL, cy('fin'), wL, 'MAX_TOKENS: one compact retry', 'only the out-of-range values, 6144 tokens, shorter limits', 'gen', { subSize: 10 });
  d.centered('fb', xL, cy('ok'), wL, 'Rule-based explanation', 'every non-"generated" outcome ends here; the page states why', 'det', { subSize: 10 });
  d.edge('start', 'b', 'en', 't'); d.edge('en', 'r', 'dis', 'l', { label: 'no', labelWidth: 4 }); d.edge('en', 'b', 'req', 't', { label: 'yes', labelWidth: 4, lx: 14 });
  d.edge('req', 'b', 'http', 't');
  d.edge('http', 'l', 'retry', 'r', { label: '500/503', labelWidth: 8 });
  d.edge('retry', 't', 'req', 'l', { dashed: true, via: [[xL + wL / 2, cy('req')]] });
  d.edge('http', 'r', 'una', 'l', { label: 'other error', labelWidth: 12 });
  d.edge('http', 'b', 'fin', 't', { label: '200', labelWidth: 4, lx: 14 });
  d.edge('fin', 'l', 'rec', 'r', { label: 'MAX_TOKENS', labelWidth: 12 });
  d.edge('rec', 'b', 'parse', 'l', { via: [[xL + wL / 2, cy('parse')]], label: 'completes', labelWidth: 10, at: [xL + wL / 2 + 40, cy('parse') - 14] });
  d.edge('fin', 'r', 'inc', 'l', { label: 'twice', labelWidth: 6, off1: -22 });
  d.edge('fin', 'r', 'blk', 'l', { label: 'not STOP', labelWidth: 8, off1: 22 });
  d.edge('fin', 'b', 'parse', 't', { label: 'STOP', labelWidth: 4, lx: 14 });
  d.edge('parse', 'r', 'fmt', 'l', { label: 'invalid', labelWidth: 8 });
  d.edge('parse', 'b', 'safe', 't', { label: 'valid', labelWidth: 5, lx: 14 });
  d.edge('safe', 'r', 'sc', 'l', { label: 'fails', labelWidth: 5 });
  d.edge('safe', 'b', 'ok', 't', { label: 'passes', labelWidth: 6, lx: 18 });
  d.text(12, d.h + 8, 'The frontend maps the stored failure code to a fixed sentence (utils/aiStatus.js). Raw provider messages and model names are never shown.', { size: 10 });
  d.text(12, d.h + 8, 'Extracted values, statuses and findings are identical in every outcome: only the explanatory text differs.', { size: 10 });
  return d.svg();
}

// ---------- sequence diagram ----------
class Sequence {
  constructor(width, parts) { this.w = width; this.parts = parts; this.items = []; this.y = 74; this.xs = Object.fromEntries(parts.map((p, i) => [p.id, 70 + i * ((width - 140) / (parts.length - 1))])); }
  msg(from, to, text, { dashed = false } = {}) {
    const span = from === to ? this.w - this.xs[from] - 50 : Math.abs(this.xs[to] - this.xs[from]) - 14;
    const lines = wrap(text, Math.max(10, Math.floor(span / 5.3)));
    this.y += (from === to ? 6 : lines.length * 12 + 2);
    this.items.push({ type: 'msg', from, to, lines, dashed, y: this.y });
    this.y += from === to ? Math.max(24, lines.length * 12 + 10) : 14;
    return this;
  }
  note(at, text, { w = 240, kind = 'note' } = {}) {
    const lines = wrap(text, Math.floor(w / 5.5));
    const h = lines.length * 12 + 12;
    this.y += 12;
    this.items.push({ type: 'note', at, lines, w, h, y: this.y, kind });
    this.y += h + 14;
    return this;
  }
  mark() { return this.y; }
  frame(label, y0, y1) { this.items.push({ type: 'frame', label, y0, y1 }); return this; }
  svg() {
    const h = this.y + 20; const xs = this.xs;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${h}" width="100%" font-family="${FONT}" role="img"><defs><marker id="sa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#44506b"/></marker></defs><rect width="${this.w}" height="${h}" fill="#fff"/>`;
    for (const it of this.items.filter((i) => i.type === 'frame')) s += `<rect x="12" y="${it.y0}" width="${this.w - 24}" height="${it.y1 - it.y0}" rx="6" fill="#fff8ec" stroke="#c77a0a" stroke-dasharray="5 4"/><text x="20" y="${it.y0 + 14}" font-size="10.5" font-weight="700" fill="#c77a0a">${esc(it.label)}</text>`;
    for (const p of this.parts) {
      const k = KIND[p.kind || 'det']; const x = xs[p.id];
      s += `<line x1="${x}" y1="50" x2="${x}" y2="${h - 12}" stroke="#b9c3d8" stroke-dasharray="4 4"/>`;
      const lines = wrap(p.label, 16);
      s += `<rect x="${x - 56}" y="8" width="112" height="${16 + lines.length * 13}" rx="7" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.4"/>`;
      lines.forEach((l, i) => { s += `<text x="${x}" y="${25 + i * 13}" text-anchor="middle" font-size="11" font-weight="700" fill="${k.head}">${esc(l)}</text>`; });
    }
    for (const it of this.items) {
      if (it.type === 'msg') {
        const x1 = xs[it.from]; const x2 = xs[it.to];
        if (x1 === x2) {
          s += `<path d="M${x1},${it.y} h26 v13 h-26" fill="none" stroke="#44506b" stroke-width="1.4" marker-end="url(#sa)"/>`;
          it.lines.forEach((l, i) => { s += `<text x="${x1 + 32}" y="${it.y + 3 + i * 12}" font-size="10.3" fill="#243049">${esc(l)}</text>`; });
          continue;
        }
        const dir = x2 > x1 ? 1 : -1;
        s += `<line x1="${x1}" y1="${it.y}" x2="${x2 - dir * 2}" y2="${it.y}" stroke="#44506b" stroke-width="1.4" ${it.dashed ? 'stroke-dasharray="5 4"' : ''} marker-end="url(#sa)"/>`;
        const cx = (x1 + x2) / 2;
        it.lines.forEach((l, i) => { s += `<text x="${cx}" y="${it.y - 5 - (it.lines.length - 1 - i) * 12}" text-anchor="middle" font-size="10.3" fill="#243049">${esc(l)}</text>`; });
      } else if (it.type === 'note') {
        const k = KIND[it.kind]; const x = Math.min(Math.max(xs[it.at] - it.w / 2, 14), this.w - it.w - 14);
        s += `<rect x="${x}" y="${it.y - 12}" width="${it.w}" height="${it.h}" rx="5" fill="${k.fill}" stroke="${k.stroke}"/>`;
        it.lines.forEach((l, i) => { s += `<text x="${x + it.w / 2}" y="${it.y + 1 + i * 12}" text-anchor="middle" font-size="10" fill="#243049">${esc(l)}</text>`; });
      }
    }
    return `${s}</svg>`;
  }
}

export function chatSequence() {
  const q = new Sequence(700, [
    { id: 'u', label: 'User', kind: 'ui' }, { id: 'cp', label: 'ChatPanel (React)', kind: 'ui' }, { id: 'api', label: 'Express POST /api/chat', kind: 'det' },
    { id: 'ai', label: 'aiService', kind: 'det' }, { id: 'g', label: 'Gemini REST', kind: 'gen' },
  ]);
  q.msg('u', 'cp', 'types, or speaks (Web Speech API)');
  q.msg('cp', 'cp', 'detect Telugu (Unicode U+0C00–0C7F), else use the language setting');
  q.msg('cp', 'api', 'POST { message, language, last 8 turns } + Bearer JWT');
  q.msg('api', 'api', 'auth middleware, then chatController: validate, keep last 16 turns');
  q.msg('api', 'ai', 'generateAIReply()');
  q.note('ai', 'No key or AI_PROVIDER=local → rule-based getChatReply(): keyword topics, urgent-phrase check, English / Telugu canned text (no model call)', { w: 330, kind: 'det' });
  const y0 = q.mark() - 8;
  q.msg('ai', 'g', 'generateContent: Nova system prompt, temperature 0.4, 800 output tokens, 60 s timeout');
  q.msg('g', 'ai', 'reply text, or HTTP 429 / 503 / error', { dashed: true });
  q.msg('ai', 'api', '{ reply, language, provider }', { dashed: true });
  q.frame('Gemini path (a key is configured)', y0 + 6, q.mark() + 8);
  q.y += 26;
  q.msg('api', 'cp', 'JSON reply, or 503 AI_QUOTA_EXCEEDED / 502 AI_SERVICE_UNAVAILABLE', { dashed: true });
  q.note('api', 'On a Gemini error no reply is invented and the local rule-based engine is NOT used as a fallback in this path (error notice only)', { w: 330, kind: 'warn' });
  q.msg('cp', 'cp', 'save in sessionStorage, render Markdown, read aloud (speech synthesis)');
  q.msg('cp', 'u', 'shows the reply, or an error notice', { dashed: true });
  return q.svg();
}

// ---------- ER diagram ----------
export function erDiagram() {
  const d = new Diagram(700);
  const entity = (id, x, y, w, title, rows) => {
    const rowH = 15.5; const h = 32 + rows.length * rowH;
    d.nodes[id] = { x, y, w, h };
    let t = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#fff" stroke="#1d4ed8" stroke-width="1.5"/><rect x="${x}" y="${y}" width="${w}" height="24" rx="7" fill="#1d4ed8"/><rect x="${x}" y="${y + 14}" width="${w}" height="10" fill="#1d4ed8"/><text x="${x + w / 2}" y="${y + 17}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff">${esc(title)}</text>`;
    rows.forEach((r, i) => {
      const [name, type, flag] = r; const yy = y + 42 + i * rowH;
      t += `<text x="${x + 8}" y="${yy}" font-size="10.3" font-weight="${flag && /PK|FK|unique|required/.test(flag) ? 700 : 400}" fill="#243049">${esc(name)}</text><text x="${x + w - 8}" y="${yy}" text-anchor="end" font-size="9.8" fill="#5b6478">${esc(type)}${flag ? ' · ' + flag : ''}</text>`;
    });
    d.parts.push(t); d.h = Math.max(d.h, y + h + 12);
    return { fk: (i) => y + 42 + i * rowH - 4 };
  };
  entity('user', 15, 16, 310, 'User  (collection: users)', [
    ['_id', 'ObjectId', 'PK'], ['name', 'String', 'required, trim'], ['email', 'String', 'required, unique'], ['password', 'String', 'bcrypt hash; min 6'],
    ['googleId', 'String', 'unique, sparse'], ['role', "'patient' | 'doctor'", 'default patient'], ['phone, dateOfBirth', 'String, Date', ''], ['age', 'Number', '1–120'],
    ['gender', 'enum', 'Female, Male, Non-binary, …'], ['bloodGroup', 'enum', 'A+ … O-'], ['height, weight', 'Number', ''], ['emergencyContact, address, medicalConditions', 'String', ''],
    ['profilePicture', 'String', 'server path'], ['settings.healthNotifications', 'Boolean', 'default false'], ['settings.waterReminders.enabled', 'Boolean', 'default false'],
    ['settings.waterReminders.intervalMinutes', 'Number', '30–240'], ['settings.language', "'en' | 'te'", 'default en'], ['settings.darkMode', 'Boolean', 'default false'],
    ['waterReminderNextAt', 'Date', 'select:false, indexed'], ['createdAt, updatedAt', 'Date', 'timestamps'],
  ]);
  const R = entity('report', 375, 16, 310, 'Report  (collection: reports)', [
    ['_id', 'ObjectId', 'PK'], ['user', 'ObjectId → User', 'FK, required, indexed'], ['originalName', 'String', 'required'], ['fileName', 'String', 'required'],
    ['mimeType, size', 'String, Number', ''], ['reportType', 'String', ''], ['status', "'draft' | 'saved'", 'default draft, indexed'], ['savedAt', 'Date', ''],
    ['extractedText', 'String', 'select:false'], ['extraction', 'Object', 'method, pages, OCR confidence'], ['analysisVersion', 'String', ''], ['analysis', 'Object (embedded)', 'required'], ['createdAt, updatedAt', 'Date', 'timestamps'],
    ['compound index', '{ user:1, status:1, createdAt:-1 }', ''],
  ]);
  const yPush = d.nodes.user.y + d.nodes.user.h + 36;
  entity('push', 15, yPush, 310, 'PushSubscription  (pushsubscriptions)', [
    ['_id', 'ObjectId', 'PK'], ['user', 'ObjectId → User', 'FK, required, indexed'], ['endpoint', 'String', 'required, unique'], ['keys.p256dh, keys.auth', 'String', 'required'],
    ['userAgent', 'String', 'max 300'], ['lastSuccessAt', 'Date', ''], ['expiredAt', 'Date', 'TTL index, 30 days'], ['createdAt, updatedAt', 'Date', 'timestamps'],
  ]);
  d.node('emb', 375, d.nodes.report.y + d.nodes.report.h + 36, 310, 'analysis (embedded in Report; schema-free Object)', 'engineVersion · reportType · patient{age, sex, name} · measurements[] · possibleConditions[] · primaryCondition · riskLevel · riskScore · score · summary · doctorExplanation · aiExplanation{used, outcome, failure, finishReason} · mlPrediction · warnings[] · limitations[] · recommendations', 'note', { subWrap: 46 });
  // relationships
  const ux = d.nodes.user.x + d.nodes.user.w; const ry = R.fk(1); const uy = d.nodes.user.y + 42 - 4;
  d.parts.push(`<path d="M375,${ry} L350,${ry} L350,${uy} L${ux},${uy}" fill="none" stroke="#44506b" stroke-width="1.5" marker-end="url(#arrow)"/><text x="362" y="${(ry + uy) / 2 + 22}" text-anchor="middle" font-size="9.5" fill="#33415c">N : 1</text>`);
  d.edge('push', 't', 'user', 'b', { label: 'N : 1 (user)', labelWidth: 14, lx: 50 });
  d.edge('report', 'b', 'emb', 't', { dashed: true, label: 'embedded', labelWidth: 10 });
  d.text(15, d.h + 6, 'Only three Mongoose models exist. No separate collection for chat messages, notification history or analytics was found.', { size: 10 });
  return d.svg();
}

export function authFlow() {
  const d = new Diagram(700);
  const y1 = d.row(15, 14, 670, 14, [
    ['reg', 'POST /api/auth/register', 'validate fields (patients need age + blood group) → bcrypt.hash(password, 10) → User.create', 'det'],
    ['log', 'POST /api/auth/login', 'User.findOne(email) → bcrypt.compare → optional role check (403 on mismatch)', 'det'],
    ['goo', 'POST /api/auth/google', 'verifyIdToken: signature, audience, issuer, expiry; email_verified required', 'ext'],
  ]);
  d.node('jwt', 40, y1 + 30, 620, 'tokenFor(id): jwt.sign({ id }, JWT_SECRET, { expiresIn: "7d" })', 'Returned with a public user object. No refresh token and no server-side revocation list were found.', 'det');
  const y3 = d.nodes.jwt.y + d.nodes.jwt.h + 34;
  const y3b = d.row(15, y3, 670, 14, [
    ['store', 'Browser storage', 'localStorage: token, user. sessionStorage: chat history. Cleared on logout', 'ui'],
    ['int', 'axios request interceptor', 'adds "Authorization: Bearer <token>" to every request', 'ui'],
    ['mw', 'auth middleware', 'jwt.verify → User.findById (password excluded) → req.user; otherwise 401', 'det'],
  ]);
  const y4b = d.row(15, y3b + 34, 670, 14, [
    ['guard', 'AuthGuard (React Router)', 'no user in AuthContext → redirect to /login. PublicOnly redirects signed-in users away from /login', 'ui'],
    ['restore', 'AuthProvider.restoreSession', 'on page load: GET /api/users/profile with the stored token; failure clears it', 'ui'],
    ['own', 'Authorisation', 'report queries filter by user: req.user._id, so another user\'s report id returns 404', 'det'],
  ]);
  d.text(15, y4b + 38, 'Outcomes of POST /api/auth/google', { weight: 700, fill: '#7a4fb0', size: 11 });
  const y5 = d.row(15, y4b + 48, 670, 14, [
    ['g1', 'Google case 1', 'googleId already linked → sign in (the selected role must match)', 'ext'],
    ['g2', 'Google case 2', 'email belongs to a password account → 409 GOOGLE_LINK_REQUIRED + 10-minute link token; the user must enter the password (POST /google/link)', 'ext', { subSize: 10 }],
    ['g3', 'Google case 3', 'unknown email → create a user from the verified Google identity', 'ext'],
  ]);
  d.edge('reg', 'b', 'jwt', 't', { via: [[d.nodes.reg.x + d.nodes.reg.w / 2, y1 + 15], [250, y1 + 15]] }); d.edge('log', 'b', 'jwt', 't'); d.edge('goo', 'b', 'jwt', 't', { via: [[d.nodes.goo.x + d.nodes.goo.w / 2, y1 + 15], [450, y1 + 15]] });
  d.edge('jwt', 'b', 'store', 't', { via: [[350, y3 - 14], [d.nodes.store.x + d.nodes.store.w / 2, y3 - 14]], label: '{ token, user }', labelWidth: 16 });
  d.edge('store', 'r', 'int', 'l'); d.edge('int', 'r', 'mw', 'l', { label: 'request', labelWidth: 8 });
  d.edge('mw', 'b', 'own', 't'); d.edge('restore', 'l', 'guard', 'r', { dashed: true });
  d.legend(15, y5 + 14, [['det', 'Server'], ['ui', 'Browser'], ['ext', 'Google sign-in']]);
  d.text(15, d.h + 6, 'Passwords: bcrypt cost 10, minimum 6 characters. No login rate limit, account lockout or multi-factor authentication was found in the code.', { size: 10 });
  return d.svg();
}

export const ALL = [
  ['Figure 1 — High-level system architecture', architecture],
  ['Figure 2 — Frontend-to-backend request flow', requestFlow],
  ['Figure 3 — Medical report processing pipeline', reportPipeline],
  ['Figure 4 — ML inference pipeline (experimental liver estimate)', mlPipeline],
  ['Figure 5 — Gemini explanation, validation and fallback workflow', geminiFlow],
  ['Figure 6 — Chatbot request–response sequence', chatSequence],
  ['Figure 7 — Database entity–relationship diagram', erDiagram],
  ['Figure 8 — Authentication and authorisation flow', authFlow],
];
