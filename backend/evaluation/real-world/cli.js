#!/usr/bin/env node
// Real-world evaluation workflow.   cd backend
//   node evaluation/real-world/cli.js status                       what data exists and what is still needed
//   node evaluation/real-world/cli.js keys                         test keys a reviewer can use in a label
//   node evaluation/real-world/cli.js screen                       identifier screen of every file in data/reports
//   node evaluation/real-world/cli.js template R0001               blank label for a reviewer (no system output pre-filled)
//   node evaluation/real-world/cli.js validate                     check every label file
//   node evaluation/real-world/cli.js evaluate --split dev         score the development split (item-level failures shown)
//   node evaluation/real-world/cli.js evaluate --split final       score the final split ONCE per candidate release (no item-level failures)
import fs from 'node:fs';
import path from 'node:path';
import { blankLabel, CATALOG_KEYS, NOT_IN_CATALOG, TAGS, CONDITION_VOCABULARY } from './schema.js';
import { ensureDirs, dirs, DEFAULT_DATA, loadLabels, runEvaluation, screenAll, statusReport } from './runner.js';
import { MIN_N } from './metrics.js';
import { publishLatestFinal, MIN_REPORTS, MIN_LABS } from './publish.js';

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const dataDir = opt('--data') || DEFAULT_DATA;
const selftest = args.includes('--selftest');
const pct = (r) => (r?.value == null ? `n/a (${r?.k}/${r?.n}${r?.n < MIN_N ? `, below ${MIN_N}` : ''})` : `${(r.value * 100).toFixed(1)}% (${r.k}/${r.n})`);
const ci = (c) => (c ? ` 95% CI ${(c[0] * 100).toFixed(1)}-${(c[1] * 100).toFixed(1)}% (report-level bootstrap)` : '');

if (cmd === 'keys') console.log(`${CATALOG_KEYS.join('\n')}\n\nUse "${NOT_IN_CATALOG}" for printed tests with no key above.\nTags: ${TAGS.join(', ')}\nCondition labels: ${CONDITION_VOCABULARY.join(', ')}, other`);
else if (cmd === 'template') {
  const id = args[1];
  if (!id) { console.error('usage: template <reportId>'); process.exit(2); }
  const d = ensureDirs(dataDir); const file = path.join(d.labels, `${id}.json`);
  if (fs.existsSync(file)) { console.error(`${file} already exists; not overwritten`); process.exit(2); }
  fs.writeFileSync(file, JSON.stringify(blankLabel(id), null, 2));
  console.log(`Wrote ${file}\nPlace the de-identified report at data/reports/${id}.pdf (or .png/.jpg and change "file"). Fill it in FROM THE DOCUMENT. Do not copy the system's output.`);
} else if (cmd === 'screen') {
  const rows = await screenAll(dataDir);
  if (!rows.length) console.log('No report files in data/reports. See docs/REAL-WORLD-EVALUATION.md for the data needed.');
  for (const r of rows) console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.file}  ${r.passed ? '' : JSON.stringify(r.findings)}`);
  console.log('\nA PASS only means no identifier PATTERNS were found in the text/metadata. A person must still confirm that logos, photos, stamps, signatures and barcodes were removed.');
  process.exitCode = rows.some((r) => !r.passed) ? 1 : 0;
} else if (cmd === 'validate') {
  const { ok, rejected } = loadLabels(dataDir, { selftest });
  console.log(`${ok.length} verified label(s) accepted, ${rejected.length} rejected`);
  for (const r of rejected) { console.log(`\n${r.file}`); r.reasons.forEach((x) => console.log(`  - ${x}`)); }
  process.exitCode = rejected.length ? 1 : 0;
} else if (cmd === 'status') {
  const s = statusReport(dataDir, { selftest });
  console.log(JSON.stringify(s, null, 2));
  const need = [];
  if (s.verifiedBySplit.final < 100) need.push(`final split: ${s.verifiedBySplit.final}/100 verified reports (minimum for a usable estimate; 300+ for a tight one)`);
  if (s.verifiedBySplit.dev < 40) need.push(`dev split: ${s.verifiedBySplit.dev}/40 verified reports`);
  if (s.distinctLabs < 5) need.push(`laboratories: ${s.distinctLabs}/5 distinct layouts`);
  for (const t of ['scanned-pdf', 'phone-photo', 'rotated', 'low-quality', 'multi-result-per-line', 'no-printed-range', 'si-units']) if ((s.byTag[t] || 0) < 15) need.push(`tag "${t}": ${s.byTag[t] || 0}/15`);
  if (s.conditionReviewed < 50) need.push(`condition labels: ${s.conditionReviewed}/50 reports with reviewed condition labels`);
  console.log(need.length ? `\nStill needed:\n - ${need.join('\n - ')}` : '\nData targets met.');
} else if (cmd === 'evaluate') {
  const split = opt('--split');
  const { result, outFile } = await runEvaluation({ dataDir, split, selftest });
  const a = result.aggregate;
  if (selftest) console.log('*** SELF-TEST MODE: synthetic tooling fixtures, NOT real-world data ***');
  console.log(`split=${split}  reports scored=${result.reportCount}  labs=${a.labs}  pipeline=${result.codeHash}  gemini/ML disabled`);
  if (result.skipped.length) { console.log(`\nNot scored (${result.skipped.length}):`); result.skipped.forEach((s) => console.log(`  ${s.label}: ${s.reasons.join('; ')}`)); }
  if (!result.reportCount) { console.log('\nNo real-world result: there are no eligible reports. Nothing was estimated. See docs/REAL-WORLD-EVALUATION.md.'); process.exitCode = 3; }
  else {
    console.log(`\nCoverage: ${a.coverage.inCatalog}/${a.coverage.printedTests} printed tests are in the catalog (${pct(a.coverage.share)}); the rest are out of scope and cannot be read.`);
    console.log(`Detection (test found):      ${pct(a.extraction.detectionRecall)}${ci(a.extraction.detectionRecall.ci95)}`);
    console.log(`Exact value / unit / range:  ${pct(a.extraction.exactValue)} / ${pct(a.extraction.exactUnit)} / ${pct(a.extraction.printedRange)}   (among detected)`);
    console.log(`Full record correct:         ${pct(a.extraction.fullRecord)}${ci(a.extraction.fullRecord.ci95)}`);
    console.log(`False negatives (missed): ${a.extraction.falseNegatives}   False positives (extracted, not on report): ${a.extraction.falsePositives}   reports with "unrecognised line" warning: ${a.extraction.reportsWithUnrecognisedLineWarning}`);
    console.log(`Abnormal flag: answered ${a.abnormal.answered}, abstained ${a.abnormal.abstained}; accuracy(answered) ${pct(a.abnormal.accuracyAnswered)}; sensitivity(end-to-end) ${pct(a.abnormal.sensitivityEndToEnd)}; specificity ${pct(a.abnormal.specificityAnswered)}; precision ${pct(a.abnormal.precisionAnswered)}`);
    console.log(`OCR/reading state per report: ${JSON.stringify(a.ocr)}`);
    if (a.conditions) console.log(`Conditions (reviewer labels, ${a.conditions.reviewedReports} reports): TP ${a.conditions.truePositives} FP ${a.conditions.falsePositives} FN ${a.conditions.falseNegatives}; precision ${pct(a.conditions.precision)}; recall ${pct(a.conditions.recall)}; primary in reviewer labels ${pct(a.conditions.primaryInReviewerLabels)}`);
    console.log('By tag:'); for (const [t, g] of Object.entries(a.byTag)) console.log(`  ${t.padEnd(24)} reports ${String(g.reports).padStart(3)}  full-record ${pct(g.fullRecord)}  reading failures ${g.ocrFailures}`);
    if (split === 'final') { console.log(`\nFINAL SPLIT: item-level failures are intentionally not shown. Previous final runs: ${result.finalUse.previousRuns}.`); if (result.biasWarning) console.log(`WARNING: ${result.biasWarning}`); }
    else if (result.failures.length) { console.log(`\nDev failures (${result.failures.length}) listed in ${outFile}`); }
    console.log(`\nResult file: ${outFile}`);
  }
} else if (cmd === 'publish') {
  const r = publishLatestFinal({ dataDir });
  if (r.published) console.log(`Published the latest final-split result (${r.view.basis.reports} reports, ${r.view.basis.laboratories} laboratories). The app's Performance Metrics section will now show it.`);
  else { console.log(`Not published. The app keeps showing "Real-world performance not yet established". Reason: ${r.reasons.join('; ')}`); process.exitCode = 3; }
} else {
  if (cmd && cmd !== 'help' && cmd !== '--help') console.error(`Unknown command: "${cmd}"
`);
  console.log(`Real-world evaluation. Run ONE command at a time from the backend folder (a "|" is the PowerShell pipe operator, not a separator):

  npm run eval:status                      what data exists and what is still needed
  npm run eval:keys                        test keys, tags and condition labels for reviewers
  npm run eval:screen                      identifier screen of every file in data/reports
  npm run eval:template -- R0001           blank label for a reviewer (no system output pre-filled)
  npm run eval:validate                    check every label file
  npm run eval:dev                         score the development split (item-level failures shown)
  npm run eval:final                       score the final split ONCE per frozen release candidate
  npm run eval:publish                     publish the latest eligible final result (>= ${MIN_REPORTS} reports, >= ${MIN_LABS} laboratories)

Same thing without npm:  node evaluation/real-world/cli.js <status|keys|screen|template ID|validate|evaluate --split dev|final|publish>
Options: --data <folder>, --selftest (synthetic tooling fixtures only)`);
  process.exitCode = cmd && cmd !== 'help' && cmd !== '--help' ? 2 : 0;
}
