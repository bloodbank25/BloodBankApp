// =====================================================================
//  الطباعة: ترويسة رسمية + طباعة أي محتوى بالاتجاه المناسب
// =====================================================================

import { html, raw, fmtDateTime } from './ui.js';
import { settings, currentUser } from './core.js';

export function printHeader(title, subtitle = '') {
  const s = settings();
  return html`
    <div class="p-head">
      <div class="p-head-r">
        <div>${s.ministry}</div>
        <div>${s.directorate}</div>
        <div>${s.sector} / ${s.center}</div>
        <div>المختبر</div>
      </div>
      <div class="p-head-c">
        <div class="p-logo">${raw(LOGO_SVG)}</div>
      </div>
      <div class="p-head-l">
        <div>Ministry of Health – Iraq</div>
        <div>Nineveh Health Directorate</div>
        <div>Al-Zawraa PHC – Laboratory</div>
      </div>
    </div>
    <h1 class="p-title">${title}</h1>
    ${subtitle ? html`<div class="p-sub">${subtitle}</div>` : ''}`;
}

export function printFooter({ signatures = [] } = {}) {
  const u = currentUser();
  return html`
    ${signatures.length ? html`<div class="p-signs">${signatures.map(s => html`<div class="p-sign"><div>${s.label}</div><div class="p-sign-name">${s.name || ''}</div><div class="p-sign-line"></div></div>`)}</div>` : ''}
    <div class="p-foot">طُبع بواسطة: ${u ? u.fullName : ''} — ${fmtDateTime(Date.now())} — نظام مختبر ${settings().center}</div>`;
}

/** طباعة محتوى HTML. orientation: portrait | landscape */
export function printDoc(content, { orientation = 'portrait', size = 'A4' } = {}) {
  const root = document.getElementById('print-root');
  root.innerHTML = String(content);
  let st = document.getElementById('page-style');
  if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
  st.textContent = `@page { size: ${size} ${orientation}; margin: 10mm 9mm; }`;
  const cleanup = () => { root.innerHTML = ''; window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  // انتظار تحميل الخط قبل الطباعة
  const go = () => setTimeout(() => window.print(), 120);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
}

export const LOGO_SVG = `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#0b6e8a"/><path d="M26 14h12M28 14v12L18.5 43.5A4 4 0 0 0 22 49.5h20a4 4 0 0 0 3.5-6L36 26V14" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21.5 40h21" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M22 43.5h20l2.4 4.2a1.5 1.5 0 0 1-1.3 1.8H21a1.5 1.5 0 0 1-1.3-1.8z" fill="#7fe0c9"/></svg>`;
