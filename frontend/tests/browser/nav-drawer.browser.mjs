// OPT-IN real-browser regression check for the mobile navigation drawer. It is NOT part of `npm test` (the project has no browser tooling and
// this adds no dependency). The source-level tests in tests/reportUi.test.js (NAV1-NAV8) cannot prove real focus behaviour; this script does.
//
// What it checks, in headless Chrome:
//   at 390px  - a closed drawer is off-screen AND hidden: Tab never enters it and its links are not in the accessibility tree
//             - the toggle's aria-expanded follows the real state, and aria-controls resolves to the drawer
//             - Enter opens it; Tab then visits every link and Logout (on-screen, visible focus); Escape closes it and returns focus to the toggle
//             - activating a link (keyboard or pointer) navigates, closes the drawer and puts focus on the toggle (never on a hidden link or <body>)
//   desktop   - the sidebar stays visible and tabbable, the toggle is not displayed, and focus stays on a clicked link
//   boundary  - 1051px is the always-visible sidebar, 1050px is drawer mode
//
// How to run (it signs up a throwaway user through the API, so point it ONLY at a disposable database, never at real data):
//   1. start the backend and the frontend dev server against a disposable database
//   2. install puppeteer-core somewhere outside this project (for example `npm i puppeteer-core` in a scratch folder)
//   3. NAV_CHECK_DISPOSABLE_DB=yes APP_URL=http://localhost:5175 API_URL=http://localhost:5000/api \
//      CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" PUPPETEER_CORE=file:///<scratch>/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js \
//      node tests/browser/nav-drawer.browser.mjs
// Exit code 0 = every check passed.
if (process.env.NAV_CHECK_DISPOSABLE_DB !== 'yes') {
  console.error('Refusing to run: this script creates a test account through the API. Set NAV_CHECK_DISPOSABLE_DB=yes only when APP_URL/API_URL point at a disposable database.');
  process.exit(2);
}
const { APP_URL = 'http://localhost:5175', API_URL = 'http://localhost:5000/api', CHROME_PATH, PUPPETEER_CORE = 'puppeteer-core' } = process.env;
if (!CHROME_PATH) { console.error('Set CHROME_PATH to a Chrome or Chromium executable.'); process.exit(2); }
const mod = await import(PUPPETEER_CORE);
const puppeteer = mod.default ?? mod;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  - ${detail}` : ''}`); };
const LINKS = ['Dashboard', 'Home', 'Upload Report', 'Analysis', 'Report History', 'Research Predictions', 'Chatbot', 'Profile', 'Settings'];

const email = `navcheck${Date.now()}@example.test`;
const password = 'Verify-123456';
const reg = await fetch(`${API_URL}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Nav Check', email, password, role: 'patient', age: 40, bloodGroup: 'O+' }) });
if (reg.status !== 201) { console.error(`Could not create the throwaway account (HTTP ${reg.status}).`); process.exit(2); }

const browser = await puppeteer.launch({ executablePath: CHROME_PATH, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle2' });
await page.waitForSelector('input[type=email]'); await sleep(1500); // let the login screen finish its first render
await page.type('input[type=email]', email); await page.type('input[type=password]', password);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /login/i.test(b.textContent))?.click());
await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }); await sleep(1500);

const state = () => page.evaluate(() => {
  const t = document.querySelector('.menu-btn'); const a = document.querySelector('aside.sidebar'); const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
  return { name: t.getAttribute('aria-label'), expanded: t.getAttribute('aria-expanded'), controls: t.getAttribute('aria-controls'), resolves: Boolean(document.getElementById(t.getAttribute('aria-controls'))), visibility: cs.visibility, left: Math.round(r.left), toggleDisplayed: getComputedStyle(t).display !== 'none', focusOnToggle: document.activeElement === t };
});
const active = () => page.evaluate(() => {
  const e = document.activeElement; if (!e || e === document.body) return { body: true };
  const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  return { body: false, tag: e.tagName.toLowerCase(), name: (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30), inDrawer: document.querySelector('aside.sidebar').contains(e), onScreen: r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight, focusStyle: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' };
});
const tabs = async (n) => { const out = []; for (let i = 0; i < n; i += 1) { await page.keyboard.press('Tab'); const a = await active(); if (a.body) break; out.push(a); } return out; };
const reset = () => page.evaluate(() => { document.activeElement?.blur(); document.body.setAttribute('tabindex', '-1'); document.body.focus(); document.body.removeAttribute('tabindex'); window.scrollTo(0, 0); });
const axNames = async () => { const snap = await page.accessibility.snapshot({ interestingOnly: true }); const out = []; const walk = (n) => { if (n.role === 'link' || n.role === 'button') out.push(`${n.role}:${n.name}`); (n.children || []).forEach(walk); }; walk(snap); return out; };
const path = () => page.evaluate(() => location.pathname);

// ---- 390px, drawer closed
let st = await state();
check('toggle has a stable accessible name ("Navigation menu")', st.name === 'Navigation menu', st.name);
check('closed: aria-expanded="false" and aria-controls resolves to the drawer', st.expanded === 'false' && st.controls === 'app-sidebar' && st.resolves, `${st.expanded} ${st.controls} resolves=${st.resolves}`);
check('closed: the drawer is off-screen and visibility:hidden', st.left < 0 && st.visibility === 'hidden', `left ${st.left}, ${st.visibility}`);
const axClosed = await axNames();
check('closed: no drawer link or Logout is in the accessibility tree', !LINKS.some((n) => axClosed.includes(`link:${n}`)) && !axClosed.some((n) => /Logout/.test(n)));
await reset(); const closedWalk = await tabs(30);
check('closed: 30 Tab presses never enter the drawer and never land off-screen', closedWalk.length > 0 && closedWalk.every((s) => !s.inDrawer && s.onScreen), closedWalk.map((s) => s.name).join(' > '));
check('closed: the first Tab stop is the toggle', closedWalk[0]?.name === 'Navigation menu', closedWalk[0]?.name);

// ---- open with the keyboard
await reset(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await sleep(500);
st = await state();
check('Enter on the toggle opens the drawer: aria-expanded="true", on-screen, visible', st.expanded === 'true' && st.left === 0 && st.visibility === 'visible', `${st.expanded}, left ${st.left}, ${st.visibility}`);
const openWalk = await tabs(10);
check('open: Tab visits all 9 links and Logout, in order', JSON.stringify(openWalk.map((s) => s.name)) === JSON.stringify([...LINKS, 'Logout']), openWalk.map((s) => s.name).join(','));
check('open: every stop is inside the drawer, on-screen and has a visible focus indicator', openWalk.every((s) => s.inDrawer && s.onScreen && s.focusStyle));
const axOpen = await axNames();
check('open: the links are in the accessibility tree', LINKS.every((n) => axOpen.includes(`link:${n}`)) && axOpen.some((n) => /Logout/.test(n)));

// ---- Escape
await page.keyboard.press('Escape'); await sleep(500);
st = await state();
check('Escape closes the drawer, returns focus to the toggle and hides it again', st.expanded === 'false' && st.focusOnToggle && st.visibility === 'hidden' && st.left < 0, `${st.expanded}, focusOnToggle=${st.focusOnToggle}, ${st.visibility}`);
const afterEscape = await tabs(12);
check('after Escape: Tab does not enter the closed drawer', afterEscape.every((s) => !s.inDrawer));

// ---- activating a link by keyboard: focus must not be left on a hidden link
await reset(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await sleep(500);
await tabs(3); const onLink = await active();
await page.keyboard.press('Enter'); await sleep(1200);
st = await state(); const afterKey = await active();
check('Enter on "Upload Report" navigates, closes the drawer and puts focus on the toggle (not <body>, not a hidden link)', onLink.name === 'Upload Report' && (await path()) === '/upload' && st.expanded === 'false' && st.focusOnToggle && !afterKey.body, `focus: ${afterKey.body ? 'BODY' : afterKey.name}`);
await reset(); const afterNav = await tabs(25);
check('on the new page: Tab still never enters the closed drawer', afterNav.every((s) => !s.inDrawer));

// ---- pointer
await page.click('.menu-btn'); await sleep(500); st = await state();
check('pointer: clicking the toggle opens the drawer', st.expanded === 'true' && st.visibility === 'visible' && st.left === 0);
await page.click('aside.sidebar nav a[href="/history"]'); await sleep(1200);
st = await state(); const afterTap = await active();
check('pointer: tapping a link navigates, closes the drawer, and focus is not lost to <body>', (await path()) === '/history' && st.expanded === 'false' && st.focusOnToggle && !afterTap.body, `focus: ${afterTap.body ? 'BODY' : afterTap.name}`);
await page.click('.menu-btn'); await sleep(500);
await page.focus('.menu-btn'); await page.keyboard.press('Space'); await sleep(500); st = await state();
check('keyboard: Space on the focused toggle closes an open drawer (aria-expanded back to "false")', st.expanded === 'false' && st.visibility === 'hidden');

// ---- desktop and the breakpoint
async function wide(width) {
  await page.setViewport({ width, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false }); await sleep(600);
  const s2 = await state(); await reset(); return { s2, walk: await tabs(12) };
}
const d = await wide(1280);
check('desktop 1280px: sidebar visible, toggle not displayed', d.s2.visibility === 'visible' && d.s2.left === 0 && !d.s2.toggleDisplayed);
check('desktop 1280px: all 9 links and Logout are keyboard stops, on-screen', [...LINKS, 'Logout'].every((n) => d.walk.some((s) => s.name === n && s.onScreen && s.inDrawer)), d.walk.map((s) => s.name).join(','));
await page.click('aside.sidebar nav a[href="/settings"]'); await sleep(1000);
const deskFocus = await active();
check('desktop: after clicking a sidebar link, focus stays on that link (the sidebar never hides)', (await path()) === '/settings' && !deskFocus.body && deskFocus.inDrawer, `focus: ${deskFocus.body ? 'BODY' : deskFocus.name}`);
const b1 = await wide(1051);
check('1051px: still the always-visible sidebar, tabbable', b1.s2.visibility === 'visible' && b1.s2.left === 0 && b1.walk.some((s) => s.name === 'Dashboard' && s.onScreen));
const b2 = await wide(1050);
check('1050px: drawer mode, closed drawer hidden and never focused', b2.s2.visibility === 'hidden' && b2.s2.left < 0 && b2.s2.toggleDisplayed && b2.walk.every((s) => !s.inDrawer));
await page.setViewport({ width: 800, height: 900, deviceScaleFactor: 1, isMobile: false }); await sleep(500);
await page.click('.menu-btn'); await sleep(500); st = await state();
check('800px: the toggle opens the drawer too', st.expanded === 'true' && st.visibility === 'visible' && st.left === 0);

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
