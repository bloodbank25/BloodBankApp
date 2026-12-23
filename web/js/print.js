// =====================================================================
//  الطباعة: ترويسة رسمية + طباعة أي محتوى بالاتجاه المناسب
// =====================================================================

import { html, raw, fmtDateTime, toast } from './ui.js';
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
        ${String(s.headEn || '').split('\n').map(x => html`<div>${x}</div>`)}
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

function mount(content, { orientation = 'portrait', size = 'A4', margin = '10mm 9mm' }) {
  const root = document.getElementById('print-root');
  root.innerHTML = String(content);
  let st = document.getElementById('page-style');
  if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
  st.textContent = `@page { size: ${/^\d/.test(size) ? size : size + ' ' + orientation}; margin: ${margin}; }`;
  // انتظار تحميل الخط قبل الطباعة
  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  return fonts.then(() => new Promise(r => setTimeout(r, 120))).then(() => root);
}

/** طباعة محتوى HTML. orientation: portrait | landscape */
export function printDoc(content, opts = {}) {
  const cleanup = () => { document.getElementById('print-root').innerHTML = ''; window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  return mount(content, opts).then(() => window.print());
}

/** حفظ المستند نفسه ملف PDF (في برنامج الحاسوب) */
export const canPdf = () => !!(window.zlabDesktop && window.zlabDesktop.savePdf);
export async function pdfDoc(content, opts = {}) {
  const root = await mount(content, opts);
  try {
    const file = await window.zlabDesktop.savePdf({ name: opts.name, landscape: opts.orientation === 'landscape', size: opts.size });
    if (file) toast('حُفظ الملف: ' + file, 'success', 5000);
    return file;
  } catch (e) { toast('تعذر حفظ الملف: ' + e.message, 'error'); } finally { root.innerHTML = ''; }
}

export const LOGO_SVG = `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#0b6e8a"/><path d="M26 14h12M28 14v12L18.5 43.5A4 4 0 0 0 22 49.5h20a4 4 0 0 0 3.5-6L36 26V14" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21.5 40h21" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M22 43.5h20l2.4 4.2a1.5 1.5 0 0 1-1.3 1.8H21a1.5 1.5 0 0 1-1.3-1.8z" fill="#7fe0c9"/></svg>`;
