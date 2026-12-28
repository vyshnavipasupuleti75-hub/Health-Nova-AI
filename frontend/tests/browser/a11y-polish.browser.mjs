// OPT-IN real-browser regression check for the report page's accessibility and mobile-layout polish. It is NOT part of `npm test` (the project has
// no browser tooling and this adds no dependency). tests/reportUi.test.js has source-level guards; this script checks real behaviour:
//   charts      - every focusable chart element has a meaningful accessible name (no generic "chart", no duplicates)
//   table       - on a phone the scrolling table region has a name taken from its visible heading, is a keyboard stop only when it really scrolls,
//                 and can be scrolled with the arrow keys
//   save bar    - the Save/Discard bar is fully opaque in dark mode (no text showing through), its buttons are hit-testable and keep a focus ring
//   menu button - at 390px, in both themes, the floating menu button never has page content painted around it (at the top, after a jump, after
//                 keyboard focus, and across a full scroll), and a table is never left under it
//   drawer      - tapping outside an open drawer closes it and restores focus; tapping inside does not close it; no backdrop on desktop
//   all charts   - all FOUR report charts (distribution, % of limit, vitals, trend) are rendered and each is exactly one named keyboard stop;
//                  arrow keys reach more than one data point where the chart library supports it (its behaviour is reported, not assumed)
//   chatbot      - the page does not scroll itself on load, its title is visible below the top strip, and a new message scrolls the message list, not the page
//   top strip    - on all eight pages, light and dark, at 390px: heading visible and not covered, nothing painted around the menu button, menu clickable,
//                  no horizontal overflow, the drawer still opens and closes
//
// How to run (it signs up a throwaway user and uploads a SYNTHETIC report through the API, so point it ONLY at a disposable database):
//   NAV_CHECK_DISPOSABLE_DB=yes APP_URL=http://localhost:5175 API_URL=http://localhost:5000/api \
//   CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" PUPPETEER_CORE=file:///<scratch>/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js \
//   node tests/browser/a11y-polish.browser.mjs
// Exit code 0 = every check passed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
if (process.env.NAV_CHECK_DISPOSABLE_DB !== 'yes') {
  console.error('Refusing to run: this script creates a test account and uploads a synthetic report through the API. Set NAV_CHECK_DISPOSABLE_DB=yes only when APP_URL/API_URL point at a disposable database.');
  process.exit(2);
}
const { APP_URL = 'http://localhost:5175', API_URL = 'http://localhost:5000/api', CHROME_PATH, PUPPETEER_CORE = 'puppeteer-core' } = process.env;
if (!CHROME_PATH) { console.error('Set CHROME_PATH to a Chrome or Chromium executable.'); process.exit(2); }
const mod = await import(PUPPETEER_CORE);
const puppeteer = mod.default ?? mod;
const { makePdf } = await import(pathToFileURL(path.resolve(import.meta.dirname, '../../../backend/tests/helpers/makePdf.js')).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Navigation helpers. The dev server can reload the page once while it re-optimises dependencies, which surfaces as a detached frame or a destroyed
// execution context. Only those two errors are retried; an assertion that fails is never retried.
const transient = (e) => /detached|Execution context was destroyed|Navigation timeout|Target closed/i.test(String(e && e.message));
const withRetry = async (fn) => { for (let i = 0; ; i += 1) { try { return await fn(); } catch (e) { if (i >= 2 || !transient(e)) throw e; await sleep(1500); } } };
const results = [];
const check = (name, ok, detail = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  - ${detail}` : ''}`); };

// A synthetic report that produces both charts, the values table and the Save/Discard bar.
const pdfPath = path.join(os.tmpdir(), `hn-a11y-${Date.now()}.pdf`);
fs.writeFileSync(pdfPath, makePdf(['SYNTHETIC LAB', 'Patient Name: Test Person   Age/Sex: 45 Y / Male', 'Hemoglobin 12.5 g/dL 13.0 - 17.0', 'SGPT (ALT) 48 U/L 7 - 40', 'Albumin 4.1 g/dL 3.5 - 5.2', 'Creatinine 1.0 mg/dL 0.7 - 1.3', 'Total Bilirubin 0.8 mg/dL 0.3 - 1.2', 'Blood Pressure 118/76 mmHg', 'Heart Rate 78 bpm', 'SpO2 97 %', 'Temperature 36.8 C']));
const email = `a11y${Date.now()}@example.test`;
const password = 'Verify-123456';
const reg = await fetch(`${API_URL}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'A11y Check', email, password, role: 'patient', age: 40, bloodGroup: 'O+' }) });
if (reg.status !== 201) { console.error(`Could not create the throwaway account (HTTP ${reg.status}).`); process.exit(2); }

// An earlier SAVED report, so the analysed report has history and the "values in range" trend chart appears.
const apiLogin = await (await fetch(`${API_URL}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, role: 'patient' }) })).json();
const apiAuth = { authorization: `Bearer ${apiLogin.token}` };
const form = new FormData();
form.append('report', new Blob([makePdf(['SYNTHETIC LAB', 'Age/Sex: 45 Y / Male', 'Hemoglobin 14.0 g/dL 13.0 - 17.0', 'Albumin 4.1 g/dL 3.5 - 5.2', 'SGPT (ALT) 30 U/L 7 - 40'])], { type: 'application/pdf' }), 'previous.pdf');
const previousId = (await (await fetch(`${API_URL}/reports/upload`, { method: 'POST', headers: apiAuth, body: form })).json()).reportId;
await fetch(`${API_URL}/reports/${previousId}/save`, { method: 'PATCH', headers: apiAuth });

const browser = await puppeteer.launch({ executablePath: CHROME_PATH, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle2' });
await page.waitForSelector('input[type=email]'); await sleep(1500);
await page.type('input[type=email]', email); await page.type('input[type=password]', password);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /login/i.test(b.textContent))?.click());
await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }); await sleep(1200);
await page.goto(`${APP_URL}/upload`, { waitUntil: 'networkidle2' }); await page.waitForSelector('input[type=file]');
await (await page.$('input[type=file]')).uploadFile(pdfPath); await sleep(300);
const uploaded = page.waitForResponse((r) => r.url().endsWith('/reports/upload') && r.request().method() === 'POST', { timeout: 60000 });
await page.evaluate(() => [...document.querySelectorAll('.upload-card button')].find((x) => /continue|analy|upload|read/i.test(x.textContent) && !x.disabled)?.click());
const reportId = (await (await uploaded).json()).reportId;
await page.waitForSelector('.recharts-wrapper', { timeout: 20000 }); await sleep(1500);
const token = await page.evaluate(() => localStorage.getItem('token'));

const setTheme = async (t) => { await page.evaluate((x) => { document.documentElement.dataset.theme = x; }, t); await sleep(300); };
const nameOf = async (handle) => { const snap = await page.accessibility.snapshot({ root: handle, interestingOnly: false }); return (snap?.name || '').trim(); };
const resetFocus = () => page.evaluate(() => { document.activeElement?.blur(); document.body.setAttribute('tabindex', '-1'); document.body.focus(); document.body.removeAttribute('tabindex'); window.scrollTo(0, 0); });

try {
// ================= charts (all four) =================
await page.setViewport({ width: 1280, height: 900 }); await sleep(500);
const EXPECTED = { 'Result Distribution': 'Within range', 'Result as % of Reference Limit': 'Hemoglobin', 'Vitals Overview': 'Heart rate', 'Values-in-Range Trend': 'This report' };
const rendered = await page.evaluate(() => [...document.querySelectorAll('.recharts-wrapper')].map((w) => w.closest('article')?.querySelector('h2,h3')?.textContent.trim()));
check('charts: all four report charts are rendered (distribution, % of limit, vitals, trend)', rendered.length === 4 && Object.keys(EXPECTED).every((h) => rendered.includes(h)), rendered.join(' | '));
await resetFocus();
const tooltipOf = (heading) => page.evaluate((h) => { const w = [...document.querySelectorAll('.recharts-wrapper')].find((x) => x.closest('article').querySelector('h2,h3').textContent.trim() === h); const t = w.querySelector('.recharts-tooltip-wrapper'); return t && getComputedStyle(t).visibility === 'visible' ? t.textContent.trim().replace(/\s+/g, ' ') : ''; }, heading);
const chartStops = []; const keyReport = [];
for (let i = 0; i < 90; i += 1) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => { const e = document.activeElement; const w = e && e.closest && e.closest('.recharts-wrapper'); return w ? { heading: w.closest('article')?.querySelector('h2,h3')?.textContent.trim(), tag: e.tagName.toLowerCase(), role: e.getAttribute('role') } : null; });
  if (!info) { if (await page.evaluate(() => document.activeElement === document.body)) break; continue; }
  const name = await nameOf(await page.evaluateHandle(() => document.activeElement));
  chartStops.push({ ...info, name });
  // Keyboard use, starting from a real Tab focus (a script's focus() does not show the first point). What the library does is MEASURED, not assumed.
  const listed = name.replace(/^.*? chart\. /, '').replace(/\.( .*)?$/, '').split(/, (?=[A-Z])/).length;
  const seen = []; const note = (t) => { if (t && !seen.includes(t)) seen.push(t); };
  note(await tooltipOf(info.heading)); const working = [];
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) { const before = seen.length; for (let n = 0; n < 8; n += 1) { await page.keyboard.press(key); await sleep(120); note(await tooltipOf(info.heading)); } if (seen.length > before) working.push(key); }
  const stillInChart = await page.evaluate(() => Boolean(document.activeElement.closest('.recharts-wrapper')));
  keyReport.push({ heading: info.heading, listed, reached: seen.length, working, stillInChart, seen });
}
console.log('   chart tab stops:', chartStops.map((s) => `${s.tag} "${s.heading}" -> "${s.name.slice(0, 48)}"`).join(' | '));
for (const k of keyReport) { console.log(`   keyboard on "${k.heading}": ${k.reached} of ${k.listed} listed data points reached; keys that moved the active point: ${k.working.join(', ') || 'none'}`); console.log(`      ${k.seen.map((t) => t.slice(0, 34)).join(' | ')}`); }
check('charts: exactly one keyboard stop per chart (4 charts, 4 stops: no extra or unnecessary stops)', chartStops.length === rendered.length && new Set(chartStops.map((s) => s.heading)).size === rendered.length, `${chartStops.length} stops for ${rendered.length} charts`);
check('charts: every stop is the chart itself (an svg with role "application"), never an inner group, path or div', chartStops.every((s) => s.tag === 'svg' && s.role === 'application'), chartStops.map((s) => s.tag).join(','));
check('charts: every stop has a non-empty accessible name', chartStops.every((s) => s.name.length > 0), chartStops.filter((s) => !s.name).map((s) => s.heading).join(' | '));
check('charts: no name is generic', chartStops.every((s) => !/^(chart|graph|image|figure|application|svg|group)$/i.test(s.name)));
check('charts: each name starts with its own chart heading and lists real data from that chart', chartStops.every((s) => s.name.startsWith(s.heading) && s.name.includes(EXPECTED[s.heading])), chartStops.map((s) => `${s.heading}: has "${EXPECTED[s.heading]}"=${s.name.includes(EXPECTED[s.heading])}`).join(' | '));
check('charts: the four names are all different', new Set(chartStops.map((s) => s.name)).size === chartStops.length);
check('charts: no two consecutive stops announce the same thing', chartStops.every((s, i) => i === 0 || s.name !== chartStops[i - 1].name));
const decorative = await page.evaluate(() => [...document.querySelectorAll('.recharts-legend-wrapper [tabindex]')].filter((e) => e.getAttribute('tabindex') === '0').length);
check('charts: legend icons are not keyboard stops', decorative === 0, `${decorative}`);
for (const k of keyReport) {
  check(`charts: "${k.heading}": arrow keys move through the data (the library's own behaviour)`, k.working.length > 0 && k.reached >= 2, `${k.reached} point(s) via ${k.working.join('/') || 'no key'}`);
  check(`charts: "${k.heading}": every data point listed in the chart's name can be reached from the keyboard`, k.reached === k.listed, `${k.reached} of ${k.listed}`);
  check(`charts: "${k.heading}": focus stays on the chart while using the arrow keys, and Tab then moved on (no trap)`, k.stillInChart);
}

// ================= table region (phone) =================
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await sleep(800);
const region = await page.evaluate(() => { const w = document.querySelector('.values-table-wrap'); const h = w.closest('article').querySelector('h2'); return { role: w.getAttribute('role'), labelledby: w.getAttribute('aria-labelledby'), headingId: h.id, headingText: h.textContent.trim(), scrolls: w.scrollWidth > w.clientWidth, tabindex: w.getAttribute('tabindex'), idUnique: h.id ? document.querySelectorAll(`#${CSS.escape(h.id)}`).length === 1 : false }; });
check('table region: it really scrolls horizontally at 390px', region.scrolls);
check('table region: it is a named region taken from the visible heading (aria-labelledby resolves to a unique heading id)', region.role === 'region' && region.labelledby && region.labelledby === region.headingId && region.idUnique, JSON.stringify(region));
const scroller = await page.evaluateHandle(() => document.querySelector('.values-table-wrap'));
const regionName = await nameOf(scroller);
check('table region: its accessible name equals the heading text', regionName === region.headingText, `"${regionName}"`);
check('table region: it is a keyboard stop while it scrolls (tabindex 0)', region.tabindex === '0', `tabindex=${region.tabindex}`);
await resetFocus();
let reached = false; for (let i = 0; i < 40 && !reached; i += 1) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.classList.contains('values-table-wrap')); }
check('table region: Tab reaches it', reached);
const scrollBefore = await page.evaluate(() => document.querySelector('.values-table-wrap').scrollLeft);
await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await sleep(300);
const scrollAfter = await page.evaluate(() => document.querySelector('.values-table-wrap').scrollLeft);
check('table region: ArrowRight scrolls it with the keyboard', scrollAfter > scrollBefore, `${scrollBefore} -> ${scrollAfter}`);
for (let i = 0; i < 20; i += 1) await page.keyboard.press('ArrowRight'); await sleep(400);
check('table region: repeated ArrowRight reaches the last column', await page.evaluate(() => { const w = document.querySelector('.values-table-wrap'); return w.scrollLeft + w.clientWidth >= w.scrollWidth - 2; }));
const axTree = await page.accessibility.snapshot({ interestingOnly: true }); const flat = []; (function walk(n) { flat.push(n); (n.children || []).forEach(walk); })(axTree);
check('table region: its name is announced as one region (no second region with the same name)', flat.filter((n) => n.role === 'region' && n.name === region.headingText).length === 1);
await page.setViewport({ width: 1280, height: 900 }); await sleep(600);
const wideTab = await page.evaluate(() => document.querySelector('.values-table-wrap').getAttribute('tabindex'));
check('table region: on a wide screen it does not scroll, so it is not an extra keyboard stop', wideTab === null, `tabindex=${wideTab}`);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await sleep(600);
check('table region: it becomes a keyboard stop again when the screen narrows (no stale state)', (await page.evaluate(() => document.querySelector('.values-table-wrap').getAttribute('tabindex'))) === '0');

// ================= save / discard bar =================
const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
for (const theme of ['light', 'dark']) {
  await setTheme(theme);
  const bar = await page.evaluate(() => { const b = document.querySelector('.report-decision-bar'); const cs = getComputedStyle(b); const d = b.querySelector('.discard-btn'); return { bg: cs.backgroundColor, discardColor: getComputedStyle(d).color, zIndex: cs.zIndex }; });
  if (theme === 'dark') {
    check('save bar (dark, 390px): the background is fully opaque', parse(bar.bg).a === 1, bar.bg);
    check('save bar (dark): Discard text keeps readable contrast on the bar (>= 4.5:1)', contrast(parse(bar.discardColor), parse(bar.bg)) >= 4.5, `${contrast(parse(bar.discardColor), parse(bar.bg)).toFixed(2)}:1`);
    // behavioural: put real page text behind the bar and confirm none of it is readable through it
    const seen = await page.evaluate(() => { const b = document.querySelector('.report-decision-bar'); const r = b.getBoundingClientRect(); const pts = []; for (let x = r.left + 8; x < r.right - 8; x += 24) for (let y = r.top + 6; y < r.bottom - 6; y += 12) pts.push([x, y]); return pts.filter(([x, y]) => { const top = document.elementFromPoint(x, y); return !(b.contains(top) || top === b || top?.closest('.floating-chat-wrap')); }).length; });
    check('save bar (dark): nothing but the bar (and the chat button) is painted over its area', seen === 0, `${seen} sample points show other content`);
  } else {
    check('save bar (light): unchanged, still the existing translucent white', parse(bar.bg).a > 0.8 && parse(bar.bg).a < 1, bar.bg);
  }
  const reach = await page.evaluate(() => [...document.querySelectorAll('.report-decision-bar button')].map((b) => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(top); }));
  check(`save bar (${theme}): both buttons are hit-testable (nothing covers them)`, reach.length === 2 && reach.every(Boolean));
  await page.evaluate(() => document.querySelector('.report-decision-bar .primary-btn').focus());
  const ring = await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'; });
  check(`save bar (${theme}): a focused button shows a focus indicator`, ring);
}

// ================= floating menu button vs page content =================
const BAND = 66;
const bandContent = () => page.evaluate((band) => { const main = document.querySelector('main'); let hits = 0; for (let y = 2; y < band; y += 8) for (let x = 2; x < innerWidth; x += 18) { const top = document.elementFromPoint(x, y); if (top && top !== main && main.contains(top)) hits += 1; } return hits; }, BAND);
const tableClear = () => page.evaluate((band) => { const cells = [...document.querySelectorAll('.values-table th, .values-table tbody tr:first-child td')]; return cells.every((c) => c.getBoundingClientRect().top >= band - 1); }, BAND);
for (const theme of ['light', 'dark']) {
  await setTheme(theme);
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(250);
  check(`menu button (${theme}): at the top of the page nothing is painted around it`, (await bandContent()) === 0);
  await page.evaluate(() => document.querySelector('.values-table-wrap').scrollIntoView()); await sleep(300);
  check(`menu button (${theme}): after scrollIntoView on the table, its header and first row sit clear of the button`, await tableClear());
  await resetFocus(); for (let i = 0; i < 40; i += 1) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement?.classList.contains('values-table-wrap'))) break; } await sleep(300);
  check(`menu button (${theme}): after keyboard focus on the table region, its header and first row sit clear of the button`, await tableClear());
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight); let worst = 0, steps = 0;
  for (let y = 0; y <= total; y += 90) { await page.evaluate((v) => window.scrollTo(0, v), y); worst = Math.max(worst, await bandContent()); steps += 1; }
  check(`menu button (${theme}): across a full scroll (${steps} positions) no page content is ever painted around the button`, worst === 0, `worst ${worst} sample points`);
  const btn = await page.evaluate(() => { const b = document.querySelector('.menu-btn'); const r = b.getBoundingClientRect(); return { fixed: getComputedStyle(b).position === 'fixed', top: Math.round(r.top), left: Math.round(r.left), clickable: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
  check(`menu button (${theme}): it is still fixed in place and clickable`, btn.fixed && btn.top === 18 && btn.left === 18 && btn.clickable, JSON.stringify(btn));
}
await page.evaluate(() => window.scrollTo(0, 0));

// ================= drawer: tap outside closes, tap inside does not =================
await setTheme('light');
const ensureDrawer = async (want) => { const isOpen = await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded') === 'true'); if ((want === 'open') !== isOpen) { await page.evaluate(() => document.querySelector('.menu-btn').click()); await sleep(500); } };
const drawer = () => page.evaluate(() => { const t = document.querySelector('.menu-btn'); const a = document.querySelector('aside.sidebar'); return { expanded: t.getAttribute('aria-expanded'), visibility: getComputedStyle(a).visibility, focusOnToggle: document.activeElement === t, backdrop: Boolean(document.querySelector('.drawer-backdrop')) }; });
await page.evaluate(() => document.querySelector('.menu-btn').click()); await sleep(500);
let d = await drawer();
check('drawer: while open there is a backdrop, and it is hidden from assistive technology and not focusable', d.expanded === 'true' && d.backdrop && await page.evaluate(() => { const b = document.querySelector('.drawer-backdrop'); return b.getAttribute('aria-hidden') === 'true' && !b.hasAttribute('tabindex') && b.tagName !== 'BUTTON'; }));
await page.mouse.click(60, 700); await sleep(500);   // inside the 245px drawer, below the links
d = await drawer();
check('drawer: tapping an empty area INSIDE the drawer does not close it', d.expanded === 'true' && d.visibility === 'visible');
await page.mouse.click(340, 420); await sleep(600);  // outside the drawer
d = await drawer();
check('drawer: tapping OUTSIDE closes it, hides it again, and puts focus on the toggle', d.expanded === 'false' && d.visibility === 'hidden' && d.focusOnToggle && !d.backdrop, JSON.stringify(d));
await ensureDrawer('open');
await page.click('aside.sidebar nav a[href="/history"]'); await sleep(1200);
d = await drawer();
check('drawer: choosing a link still navigates and closes it', (await page.evaluate(() => location.pathname)) === '/history' && d.expanded === 'false' && !d.backdrop);
await page.goBack(); await sleep(1200);
await ensureDrawer('open');
await page.keyboard.press('Escape'); await sleep(500);
d = await drawer();
check('drawer: Escape still closes it and restores focus', d.expanded === 'false' && d.focusOnToggle && !d.backdrop);
await page.setViewport({ width: 1280, height: 900 }); await sleep(600);
check('drawer: on desktop no backdrop is shown', await page.evaluate(() => { const b = document.querySelector('.drawer-backdrop'); return !b || getComputedStyle(b).display === 'none'; }));


// ================= chatbot page =================
const CHAT_KEY = 'health-nova-chat';
const longChat = Array.from({ length: 16 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', text: `Synthetic chat message number ${i + 1}, long enough to take a line or two on a phone screen.`, language: 'en', time: '10:00 am' }));
const titleState = () => page.evaluate(() => { const h = document.querySelector('main h1'); const r = h.getBoundingClientRect(); const top = document.elementFromPoint(r.left + Math.min(r.width / 2, 60), r.top + r.height / 2); return { scrollY: Math.round(scrollY), top: Math.round(r.top), bottom: Math.round(r.bottom), visible: Boolean(top && (h === top || h.contains(top))), vh: innerHeight }; });
const listState = () => page.evaluate(() => { const m = document.querySelector('.messages'); return { overflows: m.scrollHeight > m.clientHeight + 2, atBottom: m.scrollTop + m.clientHeight >= m.scrollHeight - 2, count: m.querySelectorAll('.message').length, scrollY: Math.round(scrollY) }; });
const controlsReach = () => page.evaluate(() => {
  const hit = (el) => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === top || el.contains(top); };
  const page_ = document.querySelector('main .chat-card'); const q = (sel) => page_.querySelector(sel);
  const float = document.querySelector('.floating-chat');
  return { mic: hit(q('.chat-input button:first-child')), input: hit(q('.chat-input input')), send: hit(q('.chat-input button:last-child')), floatingButtonClickable: hit(float), gap: Math.round(float.getBoundingClientRect().left - q('.chat-input button:last-child').getBoundingClientRect().right) };
});
const openChat = (seed) => withRetry(async () => { await page.goto(`${APP_URL}/chatbot`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.evaluate((k, v) => { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); }, CHAT_KEY, seed); await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForSelector('.messages'); await sleep(1800); });
for (const [label, vp] of [['phone 390px', { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }], ['desktop 1280px', { width: 1280, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) {
  await page.setViewport(vp);
  await openChat(null);
  let t = await titleState();
  check(`chatbot (${label}): the page does not scroll itself on load`, t.scrollY === 0, `scrollY ${t.scrollY}`);
  check(`chatbot (${label}): the page title is fully visible and not covered`, t.visible && t.top >= (vp.isMobile ? 68 : 0) && t.bottom <= t.vh, JSON.stringify(t));
  let c = await controlsReach();
  check(`chatbot (${label}): the microphone, the text box and the Send button are all reachable (none is covered by the floating chat button)`, c.mic && c.input && c.send, JSON.stringify(c));
  check(`chatbot (${label}): the floating chat button itself is still shown and clickable`, c.floatingButtonClickable);
  if (vp.isMobile) { await setTheme('dark'); t = await titleState(); check('chatbot (phone, dark): the title is still visible and not covered', t.visible && t.top >= 68, JSON.stringify(t)); await setTheme('light'); }
  await openChat(longChat);
  let l = await listState(); t = await titleState();
  check(`chatbot (${label}): with a long conversation the message list is scrolled to the latest message`, l.overflows && l.atBottom, JSON.stringify(l));
  check(`chatbot (${label}): and the page itself did not move, so the title is still visible`, t.scrollY === 0 && t.visible, JSON.stringify(t));
  c = await controlsReach();
  check(`chatbot (${label}): with a long conversation the Send button is still reachable`, c.mic && c.input && c.send, JSON.stringify(c));
  const before = l.count;
  await page.type('.chat-input input', 'What does a high ALT mean?'); await page.keyboard.press('Enter');
  await page.waitForFunction((n) => document.querySelectorAll('.messages .message').length > n, { timeout: 15000 }, before).catch(() => {});
  await sleep(3500);
  l = await listState();
  check(`chatbot (${label}): after sending a message the list follows the newest message and the page does not scroll`, l.count > before && l.atBottom && l.scrollY === 0, JSON.stringify(l));
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (max > 0) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.min(300, max)); await sleep(300);
    const down = await page.evaluate(() => Math.round(scrollY));
    await page.evaluate(() => window.scrollTo(0, 0)); await sleep(300); t = await titleState();
    check(`chatbot (${label}): normal page scrolling still works, and back at the top the title is visible`, down > 0 && t.scrollY === 0 && t.visible, `scrolled to ${down}, back ${t.scrollY}`);
  }
  if (vp.isMobile) {
    await resetFocus(); const covered = [];
    for (let i = 0; i < 16; i += 1) { await page.keyboard.press('Tab'); await sleep(550); const s = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1)); return { name: (e.getAttribute('aria-label') || e.innerText || e.tagName).trim().slice(0, 24), covered: Boolean(top && top !== e && !e.contains(top) && !top.contains(e)), underStrip: !e.classList.contains('menu-btn') && r.bottom > 0 && r.top < 66 && r.top + r.height / 2 < 66 }; }); if (!s) break; if (s.covered || s.underStrip) covered.push(s.name); }
    check('chatbot (phone): no focused control is covered or left under the top strip while tabbing through the page', covered.length === 0, covered.join(' | '));
  }
}

// ================= the top strip on every page (phone, light and dark) =================
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
for (const route of ['/dashboard', '/home', '/upload', '/analysis', '/history', '/chatbot', '/profile', '/settings']) {
  await withRetry(async () => { await page.goto(`${APP_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForSelector('main h1, main h2'); await sleep(1800); });
  for (const theme of ['light', 'dark']) {
    await setTheme(theme);
    const r = await withRetry(() => page.evaluate(() => {
      const main = document.querySelector('main'); const h = [...main.querySelectorAll('h1,h2')].find((x) => x.getBoundingClientRect().width > 0);
      const hr = h.getBoundingClientRect(); const topEl = document.elementFromPoint(hr.left + Math.min(hr.width / 2, 60), hr.top + hr.height / 2);
      const btn = document.querySelector('.menu-btn'); const br = btn.getBoundingClientRect(); const bt = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
      let band = 0; for (let y = 2; y < 66; y += 8) for (let x = 2; x < innerWidth; x += 18) { const t = document.elementFromPoint(x, y); if (t && t !== main && main.contains(t)) band += 1; }
      const strip = getComputedStyle(document.querySelector('.app-shell'), '::before');
      const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); const p = m ? m[1].split(/[ ,\/]+/).filter(Boolean) : []; return p.length > 3 ? Number(p[3]) : 1; };
      return { scrollY: Math.round(scrollY), headingText: h.textContent.trim().slice(0, 24), headingTop: Math.round(hr.top), headingVisible: Boolean(topEl && (h === topEl || h.contains(topEl))), menuClickable: btn.contains(bt), band, overflow: document.documentElement.scrollWidth > innerWidth, stripPosition: strip.position, stripOpaque: alpha(strip.backgroundColor) === 1 };
    }));
    const ok = r.scrollY === 0 && r.headingVisible && r.headingTop >= 68 && r.menuClickable && r.band === 0 && !r.overflow && r.stripPosition === 'fixed' && r.stripOpaque;
    check(`top strip: ${route.padEnd(10)} ${theme.padEnd(5)} no self-scroll, heading "${r.headingText}" visible below the strip, menu clickable, nothing painted around it, no overflow, strip fixed + opaque`, ok, ok ? '' : JSON.stringify(r));
  }
  await setTheme('light');
  await page.evaluate(() => document.querySelector('.menu-btn').click()); await sleep(450);
  const opened = await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded') === 'true' && getComputedStyle(document.querySelector('aside.sidebar')).visibility === 'visible');
  await page.keyboard.press('Escape'); await sleep(450);
  const closed = await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.menu-btn'));
  check(`top strip: ${route.padEnd(10)} the drawer still opens, and Escape closes it and restores focus`, opened && closed);
}
} catch (error) {
  console.log(`FAIL  the check script stopped early: ${error.message}`); results.push(false);
} finally {
  await fetch(`${API_URL}/reports/${reportId}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }).catch(() => {});
  fs.rmSync(pdfPath, { force: true });
  await fetch(`${API_URL}/reports/${previousId}`, { method: 'DELETE', headers: apiAuth }).catch(() => {});
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
