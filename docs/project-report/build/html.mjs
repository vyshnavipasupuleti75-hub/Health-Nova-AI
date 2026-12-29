// Small HTML helpers for the report. Content is plain strings; nothing here touches the network.
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const code = (s) => `<code>${esc(s)}</code>`;
export const pre = (s) => `<pre>${esc(s)}</pre>`;
export const p = (s) => `<p>${s}</p>`;
export const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
export const ol = (items) => `<ol>${items.map((i) => `<li>${i}</li>`).join('')}</ol>`;
export const callout = (kind, title, body) => `<div class="callout ${kind === 'info' ? '' : kind}">${title ? `<b class="t">${title}</b>` : ''}${body}</div>`;
export const eq = (s) => `<div class="eq">${s}</div>`;
export const BADGE = {
  impl: '<span class="badge b-impl">Implemented</span>', part: '<span class="badge b-part">Partially implemented</span>', none: '<span class="badge b-none">Not found</span>',
  unused: '<span class="badge b-none">Unused</span>', gap: '<span class="badge b-gap">Gap</span>', unv: '<span class="badge b-unv">Not verified</span>', exp: '<span class="badge b-part">Experiment only</span>',
};
export function table(headers, rows, { cls = '', caption = '' } = {}) {
  return `<table class="${cls}">${caption ? `<caption>${caption}</caption>` : ''}<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
export const fig = (svg, caption) => `<figure>${svg}<figcaption>${caption}</figcaption></figure>`;
export function chapter(id, num, title, body, { level = 1 } = {}) {
  return { id, num, title, html: `<section class="chapter" id="${id}"><h1><span class="num">${num}</span>${esc(title)}</h1>${body}</section>` };
}
export const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
export const f3 = (v) => v.toFixed(3);
