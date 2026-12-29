// Builds the HealthNova AI technical report PDFs from the HTML parts in this folder.
//   node docs/project-report/build/build.mjs
// Needs: Google Chrome (default path below, or CHROME_PATH) and puppeteer-core (set PUPPETEER_CORE to its main file, or install it
// anywhere reachable). It reads the repository (versions, model card) but never writes outside docs/project-report/ and never uses the network.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALL } from './diagrams.mjs';
import { cover, abstract, part1 } from './part1.mjs';
import { part2 } from './part2.mjs';
import { part3 } from './part3.mjs';
import { part4 } from './part4.mjs';
import { ROOT, AUDIT_DATE } from './facts.mjs';
import { writeMarkdown } from './markdown.mjs';

const OUT = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PUPPETEER = process.env.PUPPETEER_CORE || 'D:/hn-ml/tools/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const PDFPARSE = path.join(ROOT, 'backend/node_modules/pdf-parse/dist/pdf-parse/esm/index.js');
const css = fs.readFileSync(path.join(import.meta.dirname, 'styles.css'), 'utf8');

const D = Object.fromEntries(['architecture', 'requestFlow', 'reportPipeline', 'mlPipeline', 'geminiFlow', 'chatSequence', 'erDiagram', 'authFlow'].map((k, i) => [k, ALL[i][1]()]));
const four = part4();
const chapters = [...part1(D), ...part2(D), ...part3(D), ...four.chapters];
const abs = abstract();

const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const entries = []; // TOC entries in document order
entries.push({ level: 1, label: 'Abstract', find: 'HealthNova AI is a web application that helps a person understand' });
for (const c of chapters) {
  entries.push({ level: 1, label: `${/^\d+$/.test(c.num) ? c.num + '. ' : c.title.startsWith('Appendix') ? '' : c.num + '. '}${c.title}`, find: c.title });
  for (const m of c.html.matchAll(/<h2>(.*?)<\/h2>/g)) entries.push({ level: 2, label: strip(m[1]), find: strip(m[1]) });
}

function tocHtml(pages) {
  const rows = entries.map((e, i) => `<div class="row l${e.level}"><span class="t">${e.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span><span class="dots"></span><span class="p">${pages ? pages[i] : '00'}</span></div>`).join('');
  return `<section class="chapter" id="toc"><h1><span class="num"></span>Table of Contents</h1><div class="toc">${rows}</div></section>`;
}
const doc = (body, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HealthNova AI — Complete Technical Report</title><style>${css}${extra}</style></head><body>${body}</body></html>`;
const mainHtml = (pages) => doc(cover() + tocHtml(pages) + abs + chapters.map((c) => c.html).join(''));

const diagramsExtra = `@page { margin: 17mm 14mm 18mm 14mm; @bottom-left { content: "HealthNova AI — Architecture Diagrams"; font: 8pt 'Segoe UI', Arial, sans-serif; color: #5b6b8c; } @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt 'Segoe UI', Arial, sans-serif; color: #5b6b8c; } @top-right { content: none; } }
@page :first { margin: 17mm 14mm 18mm 14mm; @bottom-left { content: "HealthNova AI — Architecture Diagrams"; font: 8pt 'Segoe UI', Arial, sans-serif; color: #5b6b8c; } @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt 'Segoe UI', Arial, sans-serif; color: #5b6b8c; } @top-right { content: none; } }
.diagram-page { page: auto; } figure svg { border: 0; }`;
const diagramsHtml = () => doc(`<section><h1 style="color:#1d4ed8;font-size:24pt;margin:0 0 6pt">HealthNova AI — Architecture Diagrams</h1>
<p class="lead">Diagram appendix to <i>HealthNova_AI_Complete_Technical_Report.pdf</i>. All diagrams were drawn from the audited source code (${AUDIT_DATE}); components that are optional, unprotected or not implemented are drawn dashed or in red and labelled. Colours: blue = deterministic code, green = machine-learning inference, orange = generative AI, purple = external service, grey = storage, red = gap or failure path.</p>
<p>These are the same eight figures as in the report, one per page.</p></section>${ALL.map(([title, fn], i) => `<section class="diagram-page"><h2>${title}</h2><figure>${fn()}</figure></section>`).join('')}`, diagramsExtra);

const { default: puppeteer } = await import(pathToFileURL(PUPPETEER).href);
const { PDFParse } = await import(pathToFileURL(PDFPARSE).href);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: path.join(OUT, '.chrome-profile-tmp') });
async function render(html, file) {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.emulateMediaType('print');
  const buffer = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, outline: true, tagged: true });
  await page.close();
  fs.writeFileSync(file, buffer);
  return buffer;
}
async function pageTexts(buffer) {
  const parser = new PDFParse({ data: buffer });
  try { const r = await parser.getText(); return r.pages ? r.pages.map((p) => p.text.replace(/\s+/g, ' ')) : r.text.split(/-- \d+ of \d+ --/).map((t) => t.replace(/\s+/g, ' ')); } finally { await parser.destroy(); }
}
const target = path.join(OUT, 'HealthNova_AI_Complete_Technical_Report.pdf');
let buffer = await render(mainHtml(null), target);
let texts = await pageTexts(buffer);
// skip the TOC pages: the abstract's first sentence marks where the body starts
const bodyStart = texts.findIndex((t, i) => i > 0 && t.includes('HealthNova AI is a web application that helps a person understand') && !t.includes('Table of Contents'));
const tocPages = bodyStart - 1;
function locateFrom(texts, start) {
  const norm = (s) => s.replace(/\s+/g, '');
  let cursor = start; const pages = [];
  for (const e of entries) {
    let found = -1;
    for (let i = cursor; i < texts.length; i += 1) if (norm(texts[i]).includes(norm(e.find))) { found = i; break; }
    if (found < 0) { pages.push('?'); console.warn('heading not located:', e.label); continue; }
    pages.push(found + 1); cursor = found;
  }
  return pages;
}
let pages = locateFrom(texts, bodyStart);
for (let pass = 0; pass < 3; pass += 1) {
  buffer = await render(mainHtml(pages), target);
  texts = await pageTexts(buffer);
  const start = texts.findIndex((t, i) => i > 0 && t.includes('HealthNova AI is a web application that helps a person understand') && !t.includes('Table of Contents'));
  const again = locateFrom(texts, start);
  const same = again.every((v, i) => v === pages[i]);
  pages = again;
  if (same) break;
}
console.log(`main report: ${texts.length} pages; TOC pages: ${tocPages}; unresolved headings: ${pages.filter((p) => p === '?').length}`);
const dBuffer = await render(diagramsHtml(), path.join(OUT, 'HealthNova_AI_Architecture_Diagrams.pdf'));
const dTexts = await pageTexts(dBuffer);
console.log(`diagrams: ${dTexts.length} pages`);
await browser.close();
fs.rmSync(path.join(OUT, '.chrome-profile-tmp'), { recursive: true, force: true });
writeMarkdown(OUT, { vivaCount: four.vivaCount, findingsCount: four.findingsCount });
console.log('markdown written');
