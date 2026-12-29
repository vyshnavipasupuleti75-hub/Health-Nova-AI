// Publishing a real-world result so the app can show it, and reading it back.
// The app shows performance numbers ONLY from a published final-split result on real, de-identified, clinician-verified reports.
// Synthetic benchmarks, development-split runs, self-tests, small samples and results that may have been tuned on are refused.
// The reader re-checks everything, so a missing, edited or ineligible file simply means "not established".
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DATA, dirs } from './runner.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PUBLISHED_DIR = path.join(here, 'published');
export const MIN_REPORTS = 100;
export const MIN_LABS = 5;
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

export function eligibility(result) {
  const why = [];
  if (!result || typeof result !== 'object' || !result.aggregate) return { eligible: false, reasons: ['not a result file'] };
  if (result.split !== 'final') why.push('only a final-split result can be published');
  if (result.selftest) why.push('self-test results are not real-world data');
  if (result.biasWarning) why.push('the final split was re-scored after the code changed, so it is no longer an independent estimate');
  if (!(result.reportCount >= MIN_REPORTS)) why.push(`needs at least ${MIN_REPORTS} scored reports (has ${result.reportCount ?? 0})`);
  if (!(result.aggregate.labs >= MIN_LABS)) why.push(`needs at least ${MIN_LABS} distinct laboratories (has ${result.aggregate.labs ?? 0})`);
  if (result.aggregate.extraction?.fullRecord?.value == null) why.push('the sample is too small to report a percentage');
  return { eligible: why.length === 0, reasons: why };
}

const pick = (r) => (r && r.value != null ? { percent: Math.round(r.value * 1000) / 10, k: r.k, n: r.n } : null);

/** Everything the patient-facing page may show, derived from the published result only. */
export function viewOf(result) {
  const a = result.aggregate; const c = a.conditions;
  const ci = a.extraction.fullRecord.ci95;
  return {
    status: 'established',
    basis: { reports: result.reportCount, laboratories: a.labs, date: String(result.generatedAt).slice(0, 10) },
    extraction: { fullRecord: { ...pick(a.extraction.fullRecord), ci95: ci ? [Math.round(ci[0] * 1000) / 10, Math.round(ci[1] * 1000) / 10] : null }, exactValue: pick(a.extraction.exactValue), exactUnit: pick(a.extraction.exactUnit) },
    abnormal: { sensitivity: pick(a.abnormal.sensitivityEndToEnd), specificity: pick(a.abnormal.specificityAnswered), answered: a.abnormal.answered, abstained: a.abnormal.abstained },
    conditions: c ? { reports: c.reviewedReports, precision: pick(c.precision), recall: pick(c.recall) } : null,
  };
}

export function loadPublished(dir = PUBLISHED_DIR) {
  try {
    const raw = fs.readFileSync(path.join(dir, 'result.json'), 'utf8');
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8'));
    if (meta.sourceSha256 !== sha256(raw)) return { status: 'not-established', reason: 'integrity check failed' };
    const result = JSON.parse(raw);
    if (!eligibility(result).eligible) return { status: 'not-established', reason: 'not eligible' };
    return viewOf(result);
  } catch {
    return { status: 'not-established' };
  }
}

/** Publishes the newest final-split result file if (and only if) it is eligible. Returns what happened. */
export function publishLatestFinal({ dataDir = DEFAULT_DATA, outDir = PUBLISHED_DIR } = {}) {
  const d = dirs(dataDir);
  const files = fs.existsSync(d.results) ? fs.readdirSync(d.results).filter((f) => f.startsWith('final-') && f.endsWith('.json')).sort() : [];
  if (!files.length) return { published: false, reasons: ['no final-split result exists; run: npm run eval:final'] };
  const raw = fs.readFileSync(path.join(d.results, files[files.length - 1]), 'utf8');
  const check = eligibility(JSON.parse(raw));
  if (!check.eligible) return { published: false, reasons: check.reasons };
  // The published copy keeps aggregate numbers only: drop per-report rows.
  const parsed = JSON.parse(raw); delete parsed.perReport; delete parsed.skipped;
  const out = JSON.stringify(parsed, null, 2);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'result.json'), out);
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ publishedAt: new Date().toISOString(), sourceSha256: sha256(out), codeHash: parsed.codeHash }, null, 2));
  return { published: true, reasons: [], view: viewOf(parsed) };
}
