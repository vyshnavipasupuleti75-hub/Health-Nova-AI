// Explicitly opt-in browser E2E for Upload Report only. It writes synthetic accounts and
// synthetic reports, so it refuses to run unless the backend proves it started in guarded E2E mode.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { validateE2eMongoConfig } from '../../../backend/e2e/safetyGuard.js';

const stop = (message) => { console.error(`E2E refused: ${message}`); process.exit(2); };
try { validateE2eMongoConfig({ mode: process.env.E2E_TEST_MODE, uri: process.env.MONGO_URI, atlasHost: process.env.E2E_ATLAS_HOST, username: process.env.E2E_MONGO_USERNAME }); }
catch (error) { stop(error.message); }
const APP_URL = process.env.APP_URL || 'http://localhost:5175';
const API_URL = process.env.API_URL || 'http://127.0.0.1:5010/api';
const CHROME_PATH = process.env.CHROME_PATH;
const PUPPETEER_CORE = process.env.PUPPETEER_CORE || 'puppeteer-core';
const safeOrigin = (value, hostname, port) => {
  try { const url = new URL(value); return url.protocol === 'http:' && url.hostname === hostname && url.port === port && !url.username && !url.password && !url.search && !url.hash; }
  catch { return false; }
};
if (!safeOrigin(APP_URL, 'localhost', '5175')) stop('APP_URL must be http://localhost:5175.');
if (!safeOrigin(API_URL, '127.0.0.1', '5010') || !API_URL.endsWith('/api')) stop('API_URL must be http://127.0.0.1:5010/api.');
if (!CHROME_PATH) stop('Set CHROME_PATH to a local Chrome or Chromium executable.');

// This handshake occurs before any account/report writes. It proves the API process passed the
// backend URI guard; a normal server pointed at an unknown database is refused here.
const healthResponse = await fetch(`${API_URL}/health`);
const health = await healthResponse.json().catch(() => ({}));
if (!healthResponse.ok || health.e2eTestMode !== true || health.e2eDatabase !== 'healthnova_e2e_disposable') stop('The API did not prove guarded E2E mode for the approved disposable database.');
const readyResponse = await fetch(`${API_URL}/ready`);
if (!readyResponse.ok) stop('The disposable E2E database is not ready.');

const puppeteerModule = await import(PUPPETEER_CORE);
const puppeteer = puppeteerModule.default ?? puppeteerModule;
const { makePdf } = await import(pathToFileURL(path.resolve(import.meta.dirname, '../../../backend/tests/helpers/makePdf.js')).href);
const requireBackend = createRequire(path.resolve(import.meta.dirname, '../../../backend/package.json'));
const { Jimp } = requireBackend('jimp');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const outcomes = [];
const check = (label, passed, detail = '') => { outcomes.push(Boolean(passed)); console.log(`${passed ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`); };
const stamp = Date.now();
const primary = { name: 'Synthetic Upload Tester', email: `upload-e2e-${stamp}@example.test`, password: `E2E-${stamp}-Test!` };
const secondary = { name: 'Synthetic Isolation Tester', email: `isolation-e2e-${stamp}@example.test`, password: `E2E-${stamp}-Test!` };
const api = (route, options = {}) => fetch(`${API_URL}${route}`, options);
const register = async (user) => {
  const response = await api('/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...user, role: 'patient', age: 40, bloodGroup: 'O+' }) });
  if (response.status !== 201) throw new Error(`Synthetic account registration failed with HTTP ${response.status}.`);
};
const login = async (user) => {
  const response = await api('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: user.email, password: user.password, role: 'patient' }) });
  if (!response.ok) throw new Error(`Synthetic account login failed with HTTP ${response.status}.`);
  return (await response.json()).token;
};
const uploadThroughUi = async (page, filePath, fileName, expectedStatus = 201) => {
  await page.goto(`${APP_URL}/upload`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=file]');
  await (await page.$('input[type=file]')).uploadFile(filePath);
  await sleep(150);
  const request = page.waitForResponse((response) => response.url().endsWith('/reports/upload') && response.request().method() === 'POST', { timeout: 60000 }).catch(() => null);
  await page.evaluate(() => [...document.querySelectorAll('.upload-card button')].find((button) => /continue/i.test(button.textContent) && !button.disabled)?.click());
  if (expectedStatus !== 201) {
    const response = await request;
    if (response) check(`${fileName} rejected with HTTP ${expectedStatus}`, response.status() === expectedStatus, `HTTP ${response.status()}`);
    else check(`${fileName} rejected in the upload form`, await page.locator('[role=alert]').count() > 0);
    return null;
  }
  const response = await request;
  if (!response || response.status() !== 201) throw new Error(`${fileName} upload failed${response ? ` with HTTP ${response.status()}` : ' without an upload response'}.`);
  const payload = await response.json();
  await page.waitForFunction(() => location.pathname === '/analysis', { timeout: 20000 });
  return payload;
};

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'healthnova-upload-e2e-'));
const pageErrors = [];
const consoleErrors = [];
const createdReportIds = [];
let primaryToken = null;
const browser = await puppeteer.launch({ executablePath: CHROME_PATH, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
try {
  const firstPdf = path.join(tempDir, 'synthetic-history.pdf');
  fs.writeFileSync(firstPdf, makePdf(['SYNTHETIC LAB - NOT A REAL PATIENT', 'Age/Sex: 40 Y / Male', 'Hemoglobin 14.0 g/dL 13.0 - 17.0', 'ALT 30 U/L < 41']));
  const reportPdf = path.join(tempDir, 'synthetic-cbc.pdf');
  fs.writeFileSync(reportPdf, makePdf(['SYNTHETIC LAB - NOT A REAL PATIENT', 'Age/Sex: 40 Y / Male', 'Hemoglobin 14.0 g/dL 13.0 - 17.0', 'Total WBC Count 12.0 x10^3/uL 4.0 - 11.0', 'Platelet Count 120 x10^3/uL 150 - 450', 'Fasting Blood Sugar 90 mg/dL 70 - 100']));
  const missingUnitPdf = path.join(tempDir, 'synthetic-missing-unit.pdf');
  fs.writeFileSync(missingUnitPdf, makePdf(['SYNTHETIC LAB - NOT A REAL PATIENT', 'Hemoglobin 14.0 13.0 - 17.0']));
  const corruptedPdf = path.join(tempDir, 'synthetic-corrupt.pdf'); fs.writeFileSync(corruptedPdf, Buffer.from('%PDF-1.4\ntruncated'));
  const invalidText = path.join(tempDir, 'unsupported.txt'); fs.writeFileSync(invalidText, 'synthetic unsupported input');
  const oversized = path.join(tempDir, 'synthetic-oversized.pdf'); fs.writeFileSync(oversized, Buffer.alloc(10 * 1024 * 1024 + 1, 0x20));
  const imagePath = path.join(tempDir, 'synthetic-image.png');
  await new Jimp({ width: 32, height: 32, color: 0xffffffff }).write(imagePath);
  const corruptImage = path.join(tempDir, 'synthetic-corrupt.jpg'); fs.writeFileSync(corruptImage, Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 24, 0, 32, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]));

  await register(primary); await register(secondary);
  primaryToken = await login(primary); const secondaryToken = await login(secondary);
  const unauthorized = await api('/reports/000000000000000000000000');
  check('unauthorized report request rejected', unauthorized.status === 401, `HTTP ${unauthorized.status}`);

  await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', primary.email); await page.type('input[type=password]', primary.password);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => /login/i.test(button.textContent))?.click());
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 });
  check('synthetic login reaches dashboard', await page.evaluate(() => location.pathname === '/dashboard'));
  await page.goto(`${APP_URL}/upload`, { waitUntil: 'networkidle2' });
  check('Upload Report page opens', await page.locator('h1').evaluate((node) => node.textContent.includes('Upload Medical Report')));

  const baseline = await uploadThroughUi(page, firstPdf, 'baseline synthetic PDF');
  if (baseline?.reportId) createdReportIds.push(baseline.reportId);
  check('baseline PDF upload is persisted as a draft', Boolean(baseline?.reportId));
  await page.getByRole('button', { name: /save report/i }).click();
  await page.getByText('Report saved to your history.').waitFor();
  check('synthetic report saves to history', true);
  await page.goto(`${APP_URL}/history`, { waitUntil: 'networkidle2' });
  await page.getByRole('link', { name: /view report/i }).first().waitFor();
  await page.getByRole('link', { name: /view report/i }).first().click();
  await page.waitForFunction(() => location.pathname.startsWith('/reports/'));
  await page.reload({ waitUntil: 'networkidle2' });
  await page.getByText('Values Read From Your Report').waitFor();
  check('saved report retrieves from history and survives refresh', true);

  const report = await uploadThroughUi(page, reportPdf, 'synthetic CBC PDF');
  if (report?.reportId) createdReportIds.push(report.reportId);
  check('CBC PDF analysis returns a report', Boolean(report?.reportId));
  const rows = await page.locator('.values-table tbody tr').evaluateAll((nodes) => nodes.map((node) => node.innerText));
  const values = rows.join('\n');
  check('extracted synthetic lab values display', /Hemoglobin[\s\S]*14\.0[\s\S]*13\.0 - 17\.0/.test(values) && /Total WBC Count[\s\S]*12\.0[\s\S]*High/.test(values) && /Platelet Count[\s\S]*120[\s\S]*Low/.test(values));
  const cards = await page.locator('.analysis-stats .stat-card').evaluateAll((nodes) => nodes.map((node) => [node.innerText, node.querySelector('strong')?.textContent]));
  const cardText = JSON.stringify(cards);
  check('summary counts are 4 analyzed, 2 normal, 1 high, 1 low', /Tests analyzed[\s\S]*4/.test(cardText) && /Within range[\s\S]*2/.test(cardText) && /Above range[\s\S]*1/.test(cardText) && /Below range[\s\S]*1/.test(cardText));
  check('result distribution and trend charts render', await page.locator('.recharts-wrapper').count() >= 2);
  check('possible findings retain cautious wording', !/You have (an infection|a disease|cancer)/i.test(await page.locator('body').innerText()));
  const screenshotPath = path.resolve(process.env.E2E_SCREENSHOT_PATH || path.join(process.cwd(), 'artifacts', 'upload-report-e2e-result.png'));
  fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log(`Synthetic result screenshot: ${screenshotPath}`);

  const missing = await uploadThroughUi(page, missingUnitPdf, 'synthetic missing-unit PDF');
  if (missing?.reportId) createdReportIds.push(missing.reportId);
  check('missing unit is visibly marked unverified', Boolean(missing) && /unit (assumed|not printed)|unverified/i.test(await page.locator('.values-table').innerText()));
  const imageReport = await uploadThroughUi(page, imagePath, 'synthetic PNG image');
  if (imageReport?.reportId) createdReportIds.push(imageReport.reportId);
  check('supported synthetic PNG is processed', await page.evaluate(() => location.pathname === '/analysis'));

  await page.goto(`${APP_URL}/upload`, { waitUntil: 'networkidle2' });
  await (await page.$('input[type=file]')).uploadFile(invalidText); await sleep(100);
  check('unsupported file is rejected in the upload form', /Select a PDF, JPEG, or PNG/.test(await page.locator('[role=alert]').innerText()));
  await (await page.$('input[type=file]')).uploadFile(oversized); await sleep(100);
  check('oversized file is rejected in the upload form', /no larger than 10 MiB/.test(await page.locator('[role=alert]').innerText()));
  const corrupt = await uploadThroughUi(page, corruptedPdf, 'corrupt PDF', 422);
  check('corrupt PDF never produces an analysis result', corrupt === null);
  const badImage = await uploadThroughUi(page, corruptImage, 'corrupt image', 422);
  check('corrupt image is rejected by backend validation', badImage === null);

  const ownReport = await api(`/reports/${report.reportId}`, { headers: { authorization: `Bearer ${secondaryToken}` } });
  check('second authenticated account cannot access first account report', ownReport.status === 404, `HTTP ${ownReport.status}`);
  const ownList = await api('/reports', { headers: { authorization: `Bearer ${secondaryToken}` } });
  const otherReports = ownList.ok ? await ownList.json() : [];
  check('second account history does not contain first account report', !otherReports.some((item) => item._id === report.reportId));
  check('browser completed without page or console errors', pageErrors.length === 0 && consoleErrors.length === 0, [...pageErrors, ...consoleErrors].join('; '));
  console.log(`\n${outcomes.filter(Boolean).length} passed, ${outcomes.filter((passed) => !passed).length} failed`);
  if (outcomes.some((passed) => !passed)) process.exitCode = 1;
} finally {
  if (primaryToken) for (const reportId of createdReportIds) await api(`/reports/${reportId}`, { method: 'DELETE', headers: { authorization: `Bearer ${primaryToken}` } }).catch(() => {});
  await browser.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
  // Synthetic account documents remain only in the disposable database; remove them by deleting that database after E2E use.
}
