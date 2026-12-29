// Prints the benchmark metrics.  node tests/benchmark/run.js [dev|heldout|all] [--errors]
// dev     = seeds 1000-1149, used while finding and fixing defects
// heldout = seeds 900000-900149, never inspected while fixing; run for the final numbers only
import { generateSet } from './generate.js';
import { evaluate } from './evaluate.js';

export const SETS = { dev: [1000, 150], heldout: [900000, 150], 'stress-dev': [3000, 150, { stress: true }], 'stress-heldout': [950000, 150, { stress: true }] };
const which = process.argv[2] || 'dev';
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('run.js')) {
  const reports = generateSet(...SETS[which]);
  const m = evaluate(reports);
  const { errors, ...rest } = m;
  console.log(JSON.stringify(rest, (k, v) => (typeof v === 'number' ? Number(v.toFixed(4)) : v), 2));
  console.log('error counts:', Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v.length])));
  if (process.argv.includes('--errors')) for (const [k, v] of Object.entries(errors)) { console.log(`\n== ${k} (${v.length})`); for (const e of v.slice(0, 25)) console.log(JSON.stringify(e)); }
}
