// Runs the real analysis pipeline over reviewer-verified, de-identified reports and writes a non-identifying result file.
//   - only reports with a passing de-identification screen (for the exact file bytes) and a verified label are scored
//   - Gemini and the ML model are switched off, so no report content leaves this machine and no model output is judged
//   - extracted text is never written to disk
//   - the final split can be scored, but its per-item failures are not printed (so it cannot be used to tune), and every final run is logged
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { analyzeReport } from '../../services/reportAnalysis.js';
import { validateLabel } from './schema.js';
import { screenReport } from './screen.js';
import { scoreReport, aggregate } from './metrics.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DATA = path.join(here, 'data');
const PIPELINE_FILES = ['labParser.js', 'labCatalog.js', 'clinicalRules.js', 'reportExtraction.js', 'reportAnalysis.js', 'evidenceContext.js', 'primaryCondition.js'].map((f) => path.resolve(here, '../../services', f));
const MIME = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

export const dirs = (dataDir = DEFAULT_DATA) => ({ reports: path.join(dataDir, 'reports'), labels: path.join(dataDir, 'labels'), results: path.join(dataDir, 'results'), screening: path.join(dataDir, 'screening.json'), finalLog: path.join(dataDir, 'final-runs.log') });
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
export const codeHash = () => crypto.createHash('sha256').update(PIPELINE_FILES.map((f) => fs.readFileSync(f)).join('\n')).digest('hex').slice(0, 16);

export function ensureDirs(dataDir = DEFAULT_DATA) { const d = dirs(dataDir); for (const k of ['reports', 'labels', 'results']) fs.mkdirSync(d[k], { recursive: true }); return d; }

/** Screens every file in reports/ and records the result against the file's hash. Prints types and counts only. */
export async function screenAll(dataDir = DEFAULT_DATA) {
  const d = ensureDirs(dataDir);
  const record = readJson(d.screening, {});
  const summary = [];
  for (const file of fs.readdirSync(d.reports).filter((f) => MIME[path.extname(f).toLowerCase()])) {
    const result = await screenReport(fs.readFileSync(path.join(d.reports, file)));
    record[file] = { sha256: result.sha256, passed: result.passed, findings: result.findings, method: result.method, at: new Date().toISOString().slice(0, 10) };
    summary.push({ file, passed: result.passed, findings: result.findings, method: result.method });
  }
  fs.writeFileSync(d.screening, JSON.stringify(record, null, 2));
  return summary;
}

export function loadLabels(dataDir = DEFAULT_DATA, { selftest = false } = {}) {
  const d = dirs(dataDir);
  const ok = []; const rejected = [];
  if (!fs.existsSync(d.labels)) return { ok, rejected };
  for (const f of fs.readdirSync(d.labels).filter((x) => x.endsWith('.json'))) {
    let label;
    try { label = JSON.parse(fs.readFileSync(path.join(d.labels, f), 'utf8')); } catch { rejected.push({ file: f, reasons: ['not valid JSON'] }); continue; }
    const errors = validateLabel(label, { selftest });
    if (errors.length) rejected.push({ file: f, reasons: errors }); else ok.push(label);
  }
  return { ok, rejected };
}

function isolatePipeline() {
  // Nothing from the report may leave this machine, and no model output may be scored as a diagnosis.
  process.env.AI_PROVIDER = 'local';
  for (const k of ['GEMINI_API_KEY', 'ML_SERVICE_URL', 'ML_SERVICE_API_KEY']) delete process.env[k];
}

export async function runEvaluation({ dataDir = DEFAULT_DATA, split, selftest = false, analyze = analyzeReport } = {}) {
  if (!['dev', 'final'].includes(split)) throw new Error('split must be "dev" or "final"');
  isolatePipeline();
  const d = ensureDirs(dataDir);
  const screening = readJson(d.screening, {});
  const { ok, rejected } = loadLabels(dataDir, { selftest });
  const scores = []; const skipped = [...rejected.map((r) => ({ label: r.file, reasons: r.reasons }))];
  for (const label of ok.filter((l) => l.split === split)) {
    const file = path.join(d.reports, label.file);
    if (!fs.existsSync(file)) { skipped.push({ label: label.reportId, reasons: [`report file ${label.file} not found`] }); continue; }
    const buffer = fs.readFileSync(file);
    const sha = crypto.createHash('sha256').update(buffer).digest('hex');
    const s = screening[label.file];
    if (!s || s.sha256 !== sha || !s.passed) { skipped.push({ label: label.reportId, reasons: [!s ? 'not screened for identifiers (run: node evaluation/real-world/cli.js screen)' : s.sha256 !== sha ? 'file changed since it was screened' : `identifier screen failed (${Object.keys(s.findings).join(', ')})`] }); continue; }
    try {
      const { analysis } = await analyze({ buffer, mimeType: MIME[path.extname(label.file).toLowerCase()], requestId: label.reportId, mlOptions: { env: {} }, aiDeps: { enabled: false } });
      scores.push(scoreReport(label, analysis));
    } catch (error) { skipped.push({ label: label.reportId, reasons: [`pipeline error: ${error.message}`] }); scores.push({ ...scoreReport(label, { measurements: [], warnings: [], extraction: {}, possibleConditions: [] }), ocr: 'pipeline-error' }); }
  }
  const result = { split, selftest, generatedAt: new Date().toISOString(), codeHash: codeHash(), isolated: { gemini: false, mlModel: false }, aggregate: aggregate(scores), skipped, reportCount: scores.length };
  result.perReport = scores.map(({ failures, ...rest }) => rest);
  if (split === 'dev') result.failures = scores.flatMap((s) => s.failures); // item-level failures are shown for DEV only
  if (split === 'final') {
    const prior = fs.existsSync(d.finalLog) ? fs.readFileSync(d.finalLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    result.finalUse = { previousRuns: prior.length, codeChangedSinceLastFinalRun: prior.length ? prior[prior.length - 1].codeHash !== result.codeHash : false };
    result.biasWarning = prior.length && result.finalUse.codeChangedSinceLastFinalRun ? 'The final set was already scored with a different version of the pipeline. If that earlier result informed any change, this set is no longer an unbiased estimate and the number must not be reported as independent.' : null;
    if (scores.length) fs.appendFileSync(d.finalLog, `${JSON.stringify({ at: result.generatedAt, codeHash: result.codeHash, reports: scores.length })}\n`);
  }
  const outFile = path.join(d.results, `${split}-${result.generatedAt.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2));
  return { result, outFile };
}

export function statusReport(dataDir = DEFAULT_DATA, opts = {}) {
  const d = ensureDirs(dataDir);
  const files = fs.readdirSync(d.reports).filter((f) => MIME[path.extname(f).toLowerCase()]);
  const screening = readJson(d.screening, {});
  const { ok, rejected } = loadLabels(dataDir, opts);
  const count = (list, f) => list.filter(f).length;
  return {
    reportFiles: files.length,
    screenedAndPassed: count(files, (f) => screening[f]?.passed),
    screenFailed: count(files, (f) => screening[f] && !screening[f].passed),
    notScreened: count(files, (f) => !screening[f]),
    verifiedLabels: ok.length, rejectedLabels: rejected.length,
    verifiedBySplit: { dev: count(ok, (l) => l.split === 'dev'), final: count(ok, (l) => l.split === 'final') },
    distinctLabs: new Set(ok.map((l) => l.lab)).size,
    byTag: Object.fromEntries([...new Set(ok.flatMap((l) => l.tags))].map((t) => [t, count(ok, (l) => l.tags.includes(t))])),
    conditionReviewed: count(ok, (l) => l.conditions.reviewed),
  };
}
