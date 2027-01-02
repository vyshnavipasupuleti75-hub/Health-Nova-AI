import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS_LABEL, REVIEW_LABEL, UNCLASSIFIED, unclassifiedExplanation, statusText, reviewText, insufficientBannerText, NOTHING_READ, NONE_CLASSIFIED, labFlagText, riskLabel, reportSummaryCounts, measurementExplanation, noReassurance, NO_FINDING_NEUTRAL, NO_OUT_OF_RANGE_NEUTRAL, LAB_ALERT_NOTE, UNRECOGNISED_NOTE, PAEDIATRIC_NOTE, RISK_UNVALIDATED_NOTE } from '../src/utils/resultStatus.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, '../src', rel), 'utf8');
const view = read('components/ReportAnalysisView.jsx');
const upload = read('pages/Upload/Upload.jsx');

test('imaging research lists ready and unavailable models with sourced validation metrics and clear upload errors', () => {
  const page = read('pages/ImagingResearch/ImagingResearch.jsx');
  const style = fs.readFileSync(path.join(here, '../src/styles/imaging-research.css'), 'utf8');
  const skin = JSON.parse(fs.readFileSync(path.join(here, '../../ml-service/models/skin-lesion/evaluation_metrics.json'), 'utf8'));
  const breast = JSON.parse(fs.readFileSync(path.join(here, '../../ml-service/models/breast-ultrasound/evaluation_metrics.json'), 'utf8'));
  assert.match(page, /researchDisclaimer/);
  assert.match(page, /Active \/ Ready/);
  assert.match(page, /Unavailable \/ Pending model artifact/);
  assert.match(page, /file\.size > MAX_IMAGE_BYTES/);
  assert.match(page, /file\.type/);
  assert.match(page, /status === 503/);
  assert.match(page, /role="alert"/);
  assert.match(page, /result\.prediction\?\.label/);
  assert.match(style, /@media\(max-width:800px\)/);
  assert.ok(page.includes(`${(skin.accuracy * 100).toFixed(1)}%`));
  assert.ok(page.includes(`${(skin.macroF1 * 100).toFixed(1)}%`));
  assert.ok(page.includes(`${(breast.validation.accuracy * 100).toFixed(1)}%`));
  assert.ok(page.includes(`${(breast.validation.macroF1 * 100).toFixed(1)}%`));
});

test('unsupported document routing shows a clear availability message and clinician review prompt', () => {
  assert.match(view, /data\.routing\?\.supported===false/);
  assert.match(view, /Analysis is not available for this file type yet\./);
  assert.match(view, /No disease model was run/);
  assert.match(view, /reviewed by a qualified clinician/);
});

test('the Performance Metrics section is not part of the report page, and the rest of the report is', () => {
  assert.doesNotMatch(view, /PerformanceMetrics|Performance Metrics|MlMetrics|ML Model Performance/);
  for (const kept of ['Medical Summary', 'PATIENT SUMMARY', 'Possible Findings', 'Values Read From Your Report', 'Out-of-Range Values', 'Medical Recommendations', 'Tests analyzed', 'Within range', 'Above range', 'Below range']) assert.ok(view.includes(kept), `${kept} is still on the report page`);
  assert.ok(view.trimEnd().endsWith('</section></>}'), 'the grid ends right after the last report card: no empty container left behind');
});

test('removed UI elements stay removed from the report view (and the old oversized section is not mounted)', () => {
  for (const gone of ['Strong supporting evidence', 'Moderate supporting evidence', 'See a doctor soon', 'educational interpretation', 'analysis-disclaimer', 'AI Model Performance', "from './ModelPerformance'"]) assert.ok(!view.includes(gone), gone);
  for (const kept of ['Seek care urgently', 'urgentFindings', 'possibleConditions', 'Values Read From Your Report']) assert.ok(view.includes(kept), kept);
});

test('lab table keeps real extracted values and flags abnormal rows subtly', () => {
  for (const col of ['item.valueText', 'item.unit', 'item.referenceRange', 'statusText(item.status)']) assert.ok(view.includes(col), col);
  assert.deepEqual(['positive', 'negative', 'equivocal', 'reported', 'elevated'].map(statusText), ['Positive', 'Negative', 'Equivocal', 'Reported', 'Elevated']);
  assert.match(view, /data\.reportType\?\.startsWith\('Pathology'\)/);
  assert.match(view, /item\.referenceSource==="default-adult"/);
  const css = read('styles/analysis.css');
  assert.match(css, /\.values-table tr\.row-high/);
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /data-theme="dark"\] \.values-table tr\.row-high/, 'dark-mode row styling');
});

test('qualitative reports omit empty charts and suggestion blocks while keeping findings and the report values table', () => {
  for (const guard of ['showDistribution&&', 'showOutOfRange&&', 'showMetrics&&', 'hasVitals&&', 'showTrend&&', 'some(hasItems)', 'hasDietContent&&', 'hasMedicalContent&&']) assert.ok(view.includes(guard), guard);
  assert.match(view, /WDBC breast-cancer research model/);
  assert.match(view, /Values Read From Your Report/);
  assert.match(view + read('utils/resultStatus.js'), /qualified clinician or pathologist/);
});

test('Save, Discard and Download PDF share one button style', () => {
  const css = read('styles/analysis.css');
  assert.match(css, /\.report-decision-bar button,\.page-header \.link-btn\.primary-btn\{[^}]*min-height:44px[^}]*border-radius:12px/);
});

test('floating chatbot is preserved and tucks away on small screens without being removed', () => {
  const chat = read('components/FloatingChat.jsx');
  assert.match(chat, /aria-label=\{open\?'Close AI assistant':'Open AI assistant'\}/);
  assert.match(chat, /ChatPanel/); assert.match(chat, /passive:true/); assert.match(chat, /tucked&&!open/);
  const css = read('styles/chatbot.css');
  assert.match(css, /@media\(max-width:900px\)\{[^}]*\.floating-chat-wrap\{transition/);
  assert.match(css, /\.floating-chat-wrap\.tucked:not\(\.open\)/);
});

test('Performance Metrics component uses the authenticated evaluation API and never touches the ML service or its key', () => {
  const src = read('components/PerformanceMetrics.jsx');
  assert.match(src, /getEvaluationSummary/);
  assert.doesNotMatch(src, /8001|ML_SERVICE|X-API-Key|fetch\(|getModelPerformance/);
  assert.match(read('services/reports.js'), /\/reports\/evaluation-summary/);
});

test('report page shows what supports, what argues against, and what is missing for the primary condition and each finding', () => {
  const read = (f) => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/components', f), 'utf8');
  const pc = read('PrimaryCondition.jsx'); const view = read('ReportAnalysisView.jsx');
  for (const text of ['Results that do not fit this pattern', 'Missing or still needed', 'needs confirmation']) assert.ok(pc.includes(text), text);
  assert.ok(view.includes('Results that do not fit this pattern') && view.includes('Missing or still needed'));
  assert.doesNotMatch(pc + view, /confirmed diagnosis|Confirmed\b/);
});

test('summary has no repetitive generic labels, and measured range counts use the dedicated summary cards', () => {
  const pc = read('components/PrimaryCondition.jsx');
  assert.doesNotMatch(pc + view, /cause not determined|Clinical review recommended|clinical confirmation recommended|Requires confirmation/i);
  assert.match(view, /label="Within range"/); assert.match(view, /label="Above range"/); assert.match(view, /label="Below range"/);
  assert.equal((view.match(/values within range/gi) || []).length, 0);
  assert.match(pc, /needs confirmation/, 'the uncertainty note is kept for named conditions');
});

// ---------------- Phase 2: unclassified results are explained, never shown as normal or abnormal ----------------
const item = (status, codes = []) => ({ status, reviewReasons: codes.map((code) => ({ code, message: 'm' })) });

test('an unclassified result says it could not be classified, with the reason, and is never labelled normal or abnormal', () => {
  assert.equal(statusText('unknown'), 'Not classified');
  assert.doesNotMatch(statusText('unknown'), /normal|abnormal|high|low|within/i);
  assert.equal(unclassifiedExplanation(item('unknown', ['multiple-ranges'])), 'Unable to classify — the applicable reference range is unclear.');
  assert.equal(unclassifiedExplanation(item('unknown', ['unit-mismatch'])), 'Unable to classify — the required unit is missing or incompatible.');
  assert.equal(unclassifiedExplanation(item('unknown', ['unit-assumed'])), 'Unable to classify — the required unit is missing or incompatible.');
  assert.equal(unclassifiedExplanation(item('unknown', ['no-paediatric-range'])), UNCLASSIFIED.child);
  assert.equal(unclassifiedExplanation(item('unknown')), UNCLASSIFIED.none);
  assert.equal(unclassifiedExplanation(item('unknown', ['read-by-ocr'])), UNCLASSIFIED.none, 'an unrelated review code does not invent a reason');
  for (const text of Object.values(UNCLASSIFIED)) assert.match(text, /^Unable to classify — /);
});

test('classified results get no "unable to classify" text, and their existing words are unchanged', () => {
  for (const status of ['high', 'low', 'normal', 'abnormal', 'implausible', 'info']) assert.equal(unclassifiedExplanation(item(status, ['multiple-ranges'])), null, status);
  assert.deepEqual([statusText('high'), statusText('low'), statusText('normal'), statusText('abnormal'), statusText('implausible'), statusText('info')], ['High', 'Low', 'Normal', 'Positive', 'Check value', 'Info']);
  assert.equal(unclassifiedExplanation(null), null);
});

test('no raw internal value is shown: every review code the backend can send has reader-friendly words', () => {
  for (const code of ['unit-assumed', 'implausible-value', 'flag-range-conflict', 'conflicting-duplicate', 'ambiguous-number', 'printed-range-ignored', 'no-paediatric-range', 'read-by-ocr', 'multiple-ranges', 'unit-mismatch']) {
    assert.ok(REVIEW_LABEL[code] && REVIEW_LABEL[code] !== code, code);
    assert.equal(reviewText(code), REVIEW_LABEL[code]);
  }
  assert.ok(STATUS_LABEL.unknown && STATUS_LABEL.unknown !== 'unknown');
  // The backend codes are still what the code switches on: the data layer is unchanged.
  const backend = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../backend/services/reportAnalysis.js'), 'utf8');
  for (const code of ['multiple-ranges', 'unit-mismatch', 'unit-assumed']) assert.ok(backend.includes(`'${code}'`), `${code} still sent by the backend`);
});

test('the results table uses the explanation and keeps the backend status in the row class', () => {
  assert.match(view, /unclassifiedExplanation\(item\)/);
  assert.match(view, /className=\{`row-\$\{item\.status\}`\}/);
  assert.match(view, /role="note"/);
  assert.doesNotMatch(view, /\{item\.status\}<\/span>/, 'the raw status string is never rendered as text');
  assert.doesNotMatch(view, /r\.code\}?\)\.join/, 'review codes are mapped to words, not printed');
});

test('the urgent banner is built only from the rule findings, never from the AI explanation', () => {
  const banner = view.slice(view.indexOf('data.urgentFindings.length>0'), view.indexOf('data.insufficientInformation'));
  assert.ok(banner.includes('data.urgentFindings.map'));
  assert.doesNotMatch(banner, /\bai\b|aiStatus|aiExplanation|doctorExplanation|data\.summary/, 'nothing from the AI text can remove or alter the banner');
  assert.ok(view.indexOf('data.urgentFindings.length>0') < view.indexOf('{aiStatus&&'), 'the banner comes before the AI note');
});

test('the "insufficient information" banner does not say nothing could be read when values were read but not classified', () => {
  assert.equal(insufficientBannerText([]), NOTHING_READ);
  assert.equal(insufficientBannerText([{ status: 'unknown' }]), NONE_CLASSIFIED);
  assert.match(NONE_CLASSIFIED, /none could be classified/); assert.doesNotMatch(NONE_CLASSIFIED, /could not be read|unreadable/i);
  assert.match(view, /insufficientBannerText\(data\.measurements\)/);
  assert.doesNotMatch(view, /No measurable values could be read from this file/, 'the sentence lives in the helper, chosen by what was actually read');
});

// ---------------- found by rendering the real component (Phase 3) ----------------
test('on a phone the explanation is also shown under the test name, because the Status column scrolls out of view', () => {
  const css = read('styles/analysis.css');
  assert.match(view, /unclassified-note-compact/); assert.match(view, /unclassified-note-wide/);
  const firstCell = view.slice(view.indexOf('<tbody>'), view.indexOf('<td>{item.valueText}'));
  assert.match(firstCell, /unclassified-note-compact/, 'the compact note sits in the first (Test) cell');
  // `.values-table td small{display:block}` already exists, so the new rules must be at least as specific or they would not apply
  assert.match(css, /\.values-table td small\.unclassified-note-compact\{display:none\}/);
  assert.match(css, /@media\(max-width:700px\)\{\.values-table td small\.unclassified-note-compact\{display:block\}\.values-table td small\.unclassified-note-wide\{display:none\}\}/, 'one copy at a time, so a screen reader never reads it twice');
});
test('"(cause not determined)" is not shown on the finding cards', () => {
  assert.match(view, /item\.classification!=='laboratory-abnormality'/);
  assert.doesNotMatch(view, /cause not determined/i);
});

// ---------------- navigation drawer accessibility (phone width) ----------------
// Found by a real keyboard check at 390px: the closed drawer sits off-screen at left:-245px, but its links stayed in the tab order
// and the toggle had no aria-expanded. These tests check the source that fixes it; the same behaviour was also checked in a real
// browser (see the verification report), which these source-level tests cannot replace.
const layout = read('layouts/DashboardLayout.jsx');
const dashCss = read('styles/dashboard.css');
const drawerBlock = () => { const at = dashCss.indexOf('.sidebar{transform:translateX(-100%)'); const start = dashCss.lastIndexOf('@media', at); return dashCss.slice(start, dashCss.indexOf('}}', at) + 2); };

test('NAV1 the toggle states whether the drawer is open, and points at the drawer', () => {
  const toggle = layout.slice(layout.indexOf('<button className="menu-btn"'), layout.indexOf('</button>', layout.indexOf('<button className="menu-btn"')));
  assert.match(toggle, /aria-expanded=\{open\}/, 'bound to the real state, not a constant');
  assert.match(toggle, /aria-controls="app-sidebar"/);
  assert.match(layout, /<aside id="app-sidebar" className=\{`sidebar \$\{open\?'open':''\}`\}/);
  assert.equal((layout.match(/id="app-sidebar"/g) || []).length, 1, 'the id exists once, so aria-controls resolves');
  assert.match(toggle, /aria-label="Navigation menu"/, 'a stable name: the open / closed state is announced through aria-expanded');
  assert.doesNotMatch(layout, /aria-label="(Open|Close) navigation"/, 'a name that says "Open" would be wrong while it is open, and double-announce with aria-expanded');
});
test('NAV2 a closed drawer is hidden from keyboard focus and screen readers; an open one is visible', () => {
  const block = drawerBlock();
  assert.match(block, /@media\(max-width:1050px\)/, 'only in the width range where the drawer is off-screen');
  assert.match(block, /\.sidebar\{[^}]*transform:translateX\(-100%\)[^}]*visibility:hidden[^}]*\}/, 'closed: off-screen AND visibility:hidden (not focusable, not in the accessibility tree)');
  assert.match(block, /\.sidebar\.open\{[^}]*transform:none[^}]*visibility:visible[^}]*\}/, 'open: visible again');
});
test('NAV3 hiding waits for the slide-out, and showing is immediate, so the animation and the first Tab both work', () => {
  const block = drawerBlock();
  assert.match(block, /\.sidebar\{[^}]*transition:[^;}]*visibility 0s linear \.25s/, 'closed: visibility flips after the .25s slide');
  assert.match(block, /\.sidebar\.open\{[^}]*transition:[^;}]*visibility 0s[;}]/, 'open: visibility flips at once (no delay), so focus can enter the drawer straight away');
  assert.match(block, /transform \.25s/);
});
test('NAV4 desktop navigation is untouched: the always-visible sidebar has no hiding rule outside the narrow-screen block', () => {
  const outside = dashCss.replace(drawerBlock(), '');
  assert.doesNotMatch(outside, /\.sidebar\{[^}]*visibility:hidden/);
  assert.doesNotMatch(outside, /\.sidebar\{[^}]*translateX/);
  assert.match(dashCss, /\.menu-btn\{display:none\}/, 'the toggle is still hidden on wide screens');
});
test('NAV5 Escape closes an open drawer and returns focus to the toggle; it listens only while the drawer is open', () => {
  assert.match(layout, /const toggleRef=useRef\(null\)/); assert.match(layout, /ref=\{toggleRef\}/);
  const effect = layout.slice(layout.indexOf('useEffect('), layout.indexOf('const logout'));
  assert.match(effect, /if\(!open\)return/);
  assert.match(effect, /e\.key==='Escape'/); assert.match(effect, /closeDrawer\(\)/, 'Escape uses the same close-and-restore-focus function as a link click');
  assert.match(effect, /removeEventListener\('keydown'/, 'the listener is removed when the drawer closes');
});
test('NAV6 the remaining routes stay in navigation and skin research is explicitly feature gated', () => {
  for (const to of ['/dashboard', '/home', '/upload', '/analysis', '/history', '/chatbot', '/profile', '/settings']) assert.ok(layout.includes(`['${to}'`), to);
  assert.match(layout, /research-predictions\/imaging/);
  assert.match(read('App.jsx'), /path="\/research-predictions\/skin-lesion"/);
  const page = read('pages/SkinLesionResearch/SkinLesionResearch.jsx');
  assert.match(page, /VITE_ENABLE_SKIN_LESION/);
  assert.match(page, /Unavailable: skin lesion research inference is disabled/);
  assert.match(layout, /<NavLink key=\{to\} to=\{to\} onClick=\{closeDrawer\}>/, 'link clicks still close the drawer');
  assert.match(layout, /<aside[^>]*>[\s\S]*<button className="logout"[\s\S]*<\/aside>/);
  assert.match(layout, /<main className="main-content"><Outlet\/><\/main><FloatingChat\/>/);
  assert.match(layout, /<button className="menu-btn"[^]*?onClick=\{\(\)=>setOpen\(!open\)\}/, 'the toggle still toggles');
});

test('report summary counts only measured normal, high and low results, and per-result explanations stay cautious', () => {
  assert.deepEqual(reportSummaryCounts([{ status: 'normal' }, { status: 'high' }, { status: 'low' }, { status: 'unknown' }, { status: 'implausible' }]), { analyzed: 5, normal: 1, high: 1, low: 1 });
  assert.match(measurementExplanation({ status: 'normal' }), /does not rule out disease/);
  assert.match(measurementExplanation({ status: 'unknown' }), /Unable to classify/);
  assert.match(view, /label="Tests analyzed"/); assert.match(view, /label="Above range"/); assert.match(view, /label="Below range"/);
  assert.match(view, /<th>Explanation<\/th>/); assert.match(view, /measurementExplanation\(item\)/);
});

test('NAV7 focus is never left on an element that becomes hidden: closing the drawer puts focus back on the toggle', () => {
  const fn = (layout.match(/const closeDrawer=\(\)=>\{[^}]*\};/) || [''])[0];
  assert.ok(fn.length > 20, 'a single close function exists');
  assert.match(fn, /setOpen\(false\)/); assert.match(fn, /toggleRef\.current\?\.focus\(\)/);
  assert.ok(layout.indexOf('const closeDrawer') < layout.indexOf('useEffect('), 'defined before the effect that uses it');
  assert.equal((layout.match(/setOpen\(false\)/g) || []).length, 1, 'there is exactly one place that closes the drawer, so no close path can skip the focus restore');
});
test('NAV8 hiding relies on visibility, never on off-screen position or aria-hidden alone', () => {
  assert.doesNotMatch(layout, /<aside[^>]*aria-hidden/, 'aria-hidden would hide the links from screen readers but leave them focusable');
  assert.match(drawerBlock(), /\.sidebar\{[^}]*visibility:hidden/);
});

// ---------------- accessibility and mobile polish (charts, table region, dark Save bar, menu button, drawer backdrop) ----------------
// Real behaviour (accessible names as computed by the browser, hit-tests, scrolling) is checked by tests/browser/a11y-polish.browser.mjs.
// These guards read the source and resolve the CSS values instead of matching strings where they can.
const scrollRegion = read('components/ScrollRegion.jsx');
const darkCss = read('styles/theme-dark.css');
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const declared = (css, selector, prop) => { const bodies = [...css.matchAll(new RegExp(`(?:^|[}{])\\s*${esc(selector)}\\{([^}]*)\\}`, 'g'))].map((m) => m[1]); const hit = bodies.reverse().map((b) => b.match(new RegExp(`(?:^|;)${esc(prop)}:([^;]+)`))).find(Boolean); return hit ? hit[1].trim() : null; };
const px = (css, selector, prop) => Number((declared(css, selector, prop) || '').replace('px', ''));
const alphaOf = (color) => { const hex = color.match(/^#([0-9a-f]{6})$/i); if (hex) return 1; const m = color.match(/rgba?\(([^)]+)\)/); if (!m) return null; const parts = m[1].split(/[ ,\/]+/).filter(Boolean); return parts.length > 3 ? Number(parts[3]) : 1; };

test('CHART1 every chart carries an accessible name built from its own data, and the pie adds no second, unnamed tab stop', () => {
  for (const tag of ['PieChart', 'BarChart', 'LineChart']) {
    const opens = [...view.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'g'))].map((m) => m[0]);
    assert.ok(opens.length >= 1, tag);
    for (const open of opens) assert.match(open, /aria-label=\{chartNames\.\w+\}/, `${tag} is named`);
  }
  assert.equal([...view.matchAll(/aria-label=\{chartNames\.(\w+)\}/g)].map((m) => m[1]).sort().join(), 'metrics,risks,trend,vitals', 'four charts, four different names');
  const names = view.slice(view.indexOf('const chartNames'), view.indexOf('return <>', view.indexOf('const chartNames')));
  for (const heading of ['Result Distribution', 'Result as % of Reference Limit', 'Vitals Overview', 'Values-in-Range Trend']) assert.ok(names.includes(`'${heading}'`), `${heading} is in its chart's name`);
  for (const source of ['data.risks', 'data.metrics', 'data.vitals', 'data.trend']) assert.ok(names.includes(source), `name uses ${source}`);
  assert.match(view, /<Pie [^>]*rootTabIndex=\{-1\}/, 'the pie\'s inner group (which cannot be named through this library) is not a separate tab stop');
  assert.doesNotMatch(names, /'chart'|"chart"/, 'no bare generic name');
});
test('trend chart is hidden unless multiple numeric lab values are available', () => {
  assert.match(view, /showTrend=numericLabValues&&data\.trend\.length>1/);
  assert.doesNotMatch(view, /October 17|October 18/);
});
test('SCROLL1 the table scroller is a named region taken from its visible heading, focusable only while it really scrolls', () => {
  assert.match(scrollRegion, /role="region"/); assert.match(scrollRegion, /aria-labelledby=\{labelledBy\}/);
  assert.match(scrollRegion, /tabIndex=\{scrolls\?0:undefined\}/, 'a keyboard stop only while it overflows');
  assert.match(scrollRegion, /scrollWidth>el\.clientWidth/); assert.match(scrollRegion, /ResizeObserver/); assert.match(scrollRegion, /disconnect\(\)/, 'cleaned up on unmount');
  const id = (view.match(/<h2 id="([^"]+)">Values Read From Your Report<\/h2>/) || [])[1];
  assert.ok(id, 'the visible heading has an id');
  assert.match(view, new RegExp(`<ScrollRegion className="values-table-wrap" labelledBy="${id}">`), 'the region points at that heading');
  assert.equal((view.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, 'the id is unique');
  assert.match(view, /<\/p><\/ScrollRegion>:<Empty>/, 'the region wraps the table and its footnote and is closed');
});
test('BAR1 the dark Save/Discard bar resolves to a fully opaque colour from an existing design token', () => {
  const rules = [...darkCss.matchAll(/:root\[data-theme="dark"\] \.report-decision-bar\{([^}]*)\}/g)].map((m) => m[1]);
  const background = rules.map((r) => (r.match(/background:([^;]+)/) || [])[1]).filter(Boolean).pop();
  assert.ok(background, 'there is a dark background rule for the bar');
  const token = (background.match(/^var\((--[\w-]+)\)$/) || [])[1];
  assert.equal(token, '--surface-solid', 'it uses the existing solid-surface token, not a new colour');
  const resolved = (darkCss.match(new RegExp(`${token}:\\s*([^;]+);`)) || [])[1].trim();
  assert.equal(alphaOf(resolved), 1, `${token} = ${resolved} is opaque`);
  assert.notEqual(alphaOf(resolved), null);
});
test('MENU1 the strip behind the floating menu button covers the button, leaves the page content where it starts, and is screen-only', () => {
  const dash = read('styles/dashboard.css');
  const block = dash.slice(dash.indexOf('@media screen and (max-width:1050px)'));
  assert.ok(block.length > 40, 'the strip lives in a screen-only block for the drawer layout');
  const strip = (block.match(/\.app-shell::before\{([^}]*)\}/) || [])[1];
  assert.match(strip, /position:fixed/); assert.match(strip, /content:""/);
  const height = Number(strip.match(/height:(\d+)px/)[1]), zStrip = Number(strip.match(/z-index:(\d+)/)[1]);
  const buttonBottom = px(dash, '.menu-btn', 'top') + px(dash, '.menu-btn', 'height');
  assert.ok(buttonBottom > 40 && buttonBottom < 100, `button bottom edge read as ${buttonBottom}px`);
  const contentStart = Number((dash.match(/\.main-content\{margin-left:0;padding:(\d+)px/) || [])[1]);
  assert.ok(height >= buttonBottom, `the strip (${height}px) reaches below the button (${buttonBottom}px)`);
  assert.ok(height <= contentStart, `and does not cover the page content, which starts at ${contentStart}px`);
  assert.ok(zStrip < Number(declared(dash, '.menu-btn', 'z-index')), 'the button is above the strip');
  assert.ok(zStrip < Number(declared(dash, '.sidebar', 'z-index')), 'and so is the open drawer');
  assert.ok(Number(block.match(/scroll-padding-top:(\d+)px/)[1]) >= height, 'anchor jumps and keyboard-focus scrolling leave room for the strip');
  assert.match(strip, /background:var\(--gray-50\)/, 'light: the page background token (opaque)');
  assert.equal(alphaOf((read('styles/variables.css').match(/--gray-50:\s*([^;]+);/) || [])[1].trim()), 1, 'and that token is opaque in the light theme');
  const darkStrip = darkCss.match(/\.app-shell::before\{background:var\((--[\w-]+)\)/);
  assert.equal(darkStrip?.[1], '--surface-solid', 'dark: the opaque solid-surface token');
});
test('DRAWER1 tapping outside an open drawer closes it through the same close function; the backdrop cannot receive focus and is not read out', () => {
  assert.match(layout, /<\/aside>\{open&&<div className="drawer-backdrop" aria-hidden="true" onClick=\{closeDrawer\}\/>\}<main/, 'a sibling of the drawer (taps inside the drawer never reach it), rendered only while open');
  assert.doesNotMatch(layout.match(/<div className="drawer-backdrop"[^>]*>/)[0], /tabIndex|role=/);
  const dash = read('styles/dashboard.css');
  assert.match(dash, /\n\.drawer-backdrop\{display:none\}/, 'hidden by default, so desktop never shows it');
  const shown = dash.match(/@media screen and \(max-width:1050px\)\{[^]*?\.drawer-backdrop\{([^}]*)\}/)[1];
  const z = Number(shown.match(/z-index:(\d+)/)[1]);
  const zStrip = Number(dash.match(/\.app-shell::before\{[^}]*z-index:(\d+)/)[1]);
  assert.ok(z > zStrip && z < Number(declared(dash, '.sidebar', 'z-index')), `above the page and the strip (${zStrip}), below the drawer`);
  assert.equal((layout.match(/setOpen\(false\)/g) || []).length, 1, 'still exactly one place closes the drawer (focus is always restored)');
});

// ---------------- chat auto-scroll must move the message list, never the page ----------------
// Root cause of the chatbot title sitting under the mobile top strip: scrollIntoView() on an end-of-list marker scrolls EVERY scrollable ancestor,
// including the document, so on a phone the whole page jumped (65px) on load. Real behaviour is checked in tests/browser/a11y-polish.browser.mjs.
test('CHAT1 the chat scrolls only its own message list: no scrollIntoView, which would also scroll the page', () => {
  const chat = read('components/ChatPanel.jsx').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // code only: the explanatory comment may name the call
  assert.doesNotMatch(chat, /scrollIntoView/, 'scrollIntoView scrolls every ancestor, including the page');
  assert.doesNotMatch(chat, /window\.scroll|document\.documentElement\.scroll|document\.body\.scroll/, 'nothing scrolls the page');
  assert.match(chat, /const listRef=useRef\(null\)|const listRef = useRef\(null\)/, 'a ref to the message list');
  assert.match(chat, /<div className="messages"[^>]*ref=\{listRef\}|<div ref=\{listRef\} className="messages"/, 'the ref is on the .messages element, which is the scroll container');
  const effect = chat.slice(chat.indexOf('sessionStorage.setItem(SESSION_KEY'), chat.indexOf('const speakReply'));
  assert.match(effect, /listRef\.current/, 'the effect uses the list element');
  assert.match(effect, /scrollTop\s*=\s*[^;]*scrollHeight|scrollTo\(\{\s*top:\s*[^}]*scrollHeight/, 'it scrolls that element to its end');
  assert.doesNotMatch(chat, /ref=\{endRef\}|endRef/, 'the end-of-list marker is gone');
});
test('CHAT2 the messages area is still the scroll container (fixed height, overflow auto) so scrolling it does not need the page', () => {
  const css = read('styles/chatbot.css');
  assert.match(css, /\.messages\{[^}]*height:\d+px[^}]*overflow:auto/, 'a fixed-height, scrolling list');
});

test('CHAT3 on phones the chat page keeps its own Send button clear of the floating chat button, using the same reserved-space approach as the Save bar', () => {
  const chatCss = read('styles/chatbot.css'); const dash = read('styles/dashboard.css'); const analysis = read('styles/analysis.css');
  const narrow = chatCss.slice(chatCss.indexOf('@media(max-width:600px)'));
  const reserve = Number((narrow.match(/\.chat-card:not\(\.compact-chat\) \.chat-input\{[^}]*padding-right:(\d+)px/) || [])[1]);
  assert.ok(reserve > 0, 'a rule reserves space at the right of the page chat\'s input row, only below 600px (where the floating button sits at the edge)');
  assert.doesNotMatch(chatCss.replace(narrow, ''), /\.chat-card:not\(\.compact-chat\) \.chat-input\{[^}]*padding-right/, 'and not on wider screens');
  const width = px(dash, '.floating-chat', 'width') || 62, offset = Number((narrow.match(/\.floating-chat-wrap\{right:(\d+)px/) || [])[1]), mainInset = Number((dash.match(/\.main-content\{margin-left:0;padding:\d+px (\d+)px/) || [])[1]);
  assert.ok(width > 0 && offset > 0 && mainInset > 0, `floating button ${width}px wide at ${offset}px from the edge; page inset ${mainInset}px`);
  const needed = width + offset - mainInset;
  assert.ok(reserve >= needed + 8, `${reserve}px reserved covers the part of the floating button (${needed}px) that overlaps the card, plus a gap`);
  assert.ok(analysis.includes(`padding-right:${reserve}px`) || /padding-right:8\d?px|padding-right:7\d?px/.test(analysis), 'the same kind of reserve the Save bar already uses');
});

test('SAFE1 the report page shows laboratory critical flags beside the app\'s own classification, in a warning (not an urgent) banner, and never invents urgency', () => {
  assert.match(view, /data\.labAlerts\.length>0&&<div className="analysis-banner warning lab-alert-banner"/, 'a banner for lab-flagged results');
  assert.doesNotMatch(view, /lab-alert-banner[^\n]{0,40}urgent/, 'it does not borrow the urgent style');
  assert.match(view, /laboratory flag \{\(item\.flagsPrinted/, 'the flag is shown as printed');
  assert.match(view, /statusText\(item\.appStatus\)/, 'beside what the software classified it as');
  assert.match(view, /not critical by its own rules/, 'and says when the two disagree');
  assert.match(LAB_ALERT_NOTE, /has not assessed how urgent/); assert.match(LAB_ALERT_NOTE, /never overrides/); assert.match(LAB_ALERT_NOTE, /reviewed by a doctor/);
  assert.equal(view.includes("urgencyLabel={urgent:'Seek care urgently'}") || /const urgencyLabel=\{urgent:'Seek care urgently'\}/.test(view), true, 'the only urgency tag is still the existing one');
});
test('SAFE2 every row with a printed laboratory flag shows it, and a critical-level flag says it needs review', () => {
  assert.equal(labFlagText({ flagsPrinted: ['HH'], labAlert: true }), 'Lab flag: HH (critical flag: needs review)');
  assert.equal(labFlagText({ flagsPrinted: ['H'], labAlert: false }), 'Lab flag: H');
  assert.equal(labFlagText({ flagsPrinted: [], labAlert: false }), null); assert.equal(labFlagText({}), null);
  assert.match(view, /labFlagText\(item\)&&<small className=\{`review-chip lab-flag-chip/);
  assert.equal(reviewText('lab-critical-flag'), 'laboratory critical flag: needs review'); assert.equal(reviewText('paediatric-not-interpreted'), 'under 18: not interpreted');
});
test('SAFE3 results the software could not read as a known test are listed, with any laboratory flag, and a flagged line says it requires review', () => {
  assert.match(view, /data\.unrecognisedResults\.length>0&&<div className="analysis-banner warning unrecognised-banner"/);
  assert.match(view, /requires review/); assert.match(UNRECOGNISED_NOTE, /flagged line requires review/);
  assert.match(view, /unrecognisedResults:\[\]/, 'older saved reports without the field still render');
});
test('SAFE4 an under-18 report shows a banner saying it was not interpreted under validated age-specific rules, and risk is "not assessed"', () => {
  assert.match(view, /data\.paediatricNotInterpreted&&<div className="analysis-banner warning paediatric-banner"/);
  assert.match(PAEDIATRIC_NOTE, /adult rules/); assert.match(PAEDIATRIC_NOTE, /no conditions, urgency or risk level/);
  assert.equal(riskLabel('Unknown', true), 'Not assessed (under 18)'); assert.equal(riskLabel('Unknown'), 'Risk not assessed');
});
test('SAFE5 result page removes the risk badge while retaining the unvalidated calculation disclaimer', () => {
  assert.equal(riskLabel('High'), 'High (unvalidated)');
  assert.doesNotMatch(view, /risk-pill/);
  assert.doesNotMatch(view, /Limitations of this analysis|data\.limitations\.length/);
  assert.doesNotMatch(view, /label="Abnormality index/);
  assert.match(RISK_UNVALIDATED_NOTE, /not a validated clinical risk score/); assert.match(RISK_UNVALIDATED_NOTE, /not a probability/);
  assert.match(view, /className="source-note risk-note"/);
  assert.match(read('pages/Home/Home.jsx'), /label="Risk level \(unvalidated\)"/);

});
test('Report History hides the unvalidated risk indicator while preserving report details and actions', () => {
  const history = read('pages/ReportHistory/ReportHistory.jsx');
  assert.doesNotMatch(history, /unvalidated|risk-pill/i);
  for (const item of ['Report History', 'report.originalName', 'report.savedAt', 'Values within range', 'View Report', 'Download PDF', 'Delete']) assert.ok(history.includes(item), `${item} remains available`);
});
test('SAFE6 the page never says "no major abnormality" or "no out-of-range values" beside a laboratory flag, an unreadable flagged result or an under-18 patient', () => {
  assert.equal(noReassurance({ labAlerts: [{}] }), true);
  assert.equal(noReassurance({ unrecognisedResults: [{ flags: ['H'] }] }), true);
  assert.equal(noReassurance({ unrecognisedResults: [{ flags: [] }] }), false, 'an unflagged unreadable line keeps the existing text');
  assert.equal(noReassurance({ paediatricNotInterpreted: true }), true);
  assert.equal(noReassurance({}), false); assert.equal(noReassurance(undefined), false);
  assert.match(view, /neutral\?NO_FINDING_NEUTRAL:/); assert.match(view, /showOutOfRange&&/);
  assert.doesNotMatch(NO_FINDING_NEUTRAL + NO_OUT_OF_RANGE_NEUTRAL, /no major abnormality|routine|within (the )?range|normal/i);
  assert.match(NO_FINDING_NEUTRAL, /does not make the report reassuring/);
});
test('SAFE7 the lab-alert and under-18 wording never claims urgency that no approved policy defines', () => {
  const words = [LAB_ALERT_NOTE, UNRECOGNISED_NOTE, PAEDIATRIC_NOTE].join(' ').replace(/how urgent they are/g, '');
  assert.doesNotMatch(words, /urgent|emergency|immediate|promptly|right away|as soon as possible/i);
  assert.doesNotMatch(view.slice(view.indexOf('lab-alert-banner'), view.indexOf('unrecognised-banner')), /urgent/i, 'the lab-alert banner markup does not use the urgent style');
});

test('upload report has no AI opt-in checkbox, state, label, or consent form field', () => {
  assert.doesNotMatch(upload, /externalDataConsent|Allow an AI explanation|external-ai-consent/);
  assert.match(upload, /data\.append\('report', file\)/);
});
test('imaging research is absent from the sidebar unless an imaging Vite flag is exactly true', () => {
  const layout = read('layouts/DashboardLayout.jsx');
  assert.match(layout, /VITE_ENABLE_SKIN_LESION/);
  assert.match(layout, /toLowerCase\(\)==='true'/);
  assert.match(layout, /research-predictions\/imaging/);
});
test('PHASE1 partial OCR is visible and report persistence failure has a distinct user message', () => {
  assert.match(view, /data\.extraction\?\.partial/);
  assert.match(view, /Extraction is incomplete\./);
  assert.match(view, /Review the original report before relying on any displayed measurements/);
  assert.match(upload, /REPORT_PERSISTENCE_UNAVAILABLE/);
  assert.match(upload, /report storage is unavailable/);
});
