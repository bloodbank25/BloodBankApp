// =====================================================================
//  أدوات الواجهة: قوالب آمنة، أيقونات، نوافذ، تنبيهات، تواريخ
// =====================================================================

// ---------- قوالب HTML آمنة (تمنع حقن الشيفرة) ----------
export class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(String(s ?? ''));

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderVal(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(renderVal).join('');
  return esc(v);
}

export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += renderVal(vals[i]) + strings[i + 1];
  return new Safe(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- الأيقونات (SVG مضمّنة) ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7.5 15h9"/>',
  drop: '<path d="M12 2.7S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.7 12 2.7z"/>',
  bug: '<rect x="8" y="6" width="8" height="14" rx="4"/><path d="M12 20v-9M8 13H4M20 13h-4M9 7 7 4M15 7l2-3M8.5 17 5 19M15.5 17l3.5 2"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  baby: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/><path d="M10.5 8h.01M13.5 8h.01"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>',
  report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 17v-3M12 17v-6M16 17v-4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16v-8"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  cloud: '<path d="M17.5 19H7a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 4 4 0 0 1 17.5 19z"/>',
  cloudOff: '<path d="m2 2 20 20M5.8 5.8A5 5 0 0 0 7 19h10.5M21 16.5A4 4 0 0 0 19.5 11a6 6 0 0 0-8.8-5"/>',
  device: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14 9l2 2"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1"/>',
  usb: '<path d="M12 2v16M9 5l3-3 3 3M12 14l5-3V8M12 12 7 9V7"/><circle cx="12" cy="20" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.7M12 17h.01"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>'
};

export function icon(name, cls = '') {
  return raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`);
}

// ---------- التنبيهات ----------
export function toast(msg, type = 'info', ms = 3800) {
  const box = document.getElementById('toasts');
  if (!box) return alert(msg);
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const ic = { success: 'checkCircle', error: 'alert', warn: 'alert', info: 'sparkle' }[type] || 'sparkle';
  el.innerHTML = `${icon(ic)}<span>${esc(msg)}</span>`;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  if (type === 'success') box.querySelectorAll('.toast-success').forEach(x => { if (x !== el) x.remove(); });
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
}

// ---------- النوافذ المنبثقة ----------
/**
 * openModal({ title, body, actions:[{label, value, cls}], size, onOpen(el), onAction(value, el) })
 * onAction: إن أعاد false تبقى النافذة مفتوحة، وإلا تُغلق وتعيد القيمة.
 */
export function openModal({ title, body = '', actions = [{ label: 'إغلاق', value: null }], size = '', onOpen, onAction }) {
  return new Promise(resolve => {
    const opener = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
        <header class="modal-head"><h3>${esc(title)}</h3>
          <button type="button" class="icon-btn" data-close aria-label="إغلاق">${icon('x')}</button></header>
        <div class="modal-body">${body}</div>
        <footer class="modal-foot">${actions.map((a, i) => `<button type="button" class="btn ${a.cls || 'btn-ghost'}" data-idx="${i}">${esc(a.label)}</button>`).join('')}</footer>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('modal-open');
    const modal = wrap.querySelector('.modal');
    const form = modal.querySelector('form');
    const snapshot = () => form ? JSON.stringify(formValues(form)) : '';
    let initial = '';
    let done = false, busy = false;
    const mainIdx = actions.findIndex(a => /btn-(primary|danger|success)/.test(a.cls || ''));
    const isTop = () => { const all = document.querySelectorAll('.modal-backdrop:not(.closing)'); return all[all.length - 1] === wrap; };
    const close = v => {
      if (done) return; done = true;
      wrap.classList.remove('show');
      wrap.classList.add('closing');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => { wrap.remove(); if (!document.querySelector('.modal-backdrop')) document.body.classList.remove('modal-open'); }, 150);
      if (opener && opener.isConnected && opener.focus) opener.focus();
      resolve(v);
    };
    // نموذج فيه بيانات مكتوبة لا يُغلق بالخطأ
    const dismiss = async () => {
      if (busy) return;
      if (form && snapshot() !== initial && !(await confirmDialog('ما كتبته في هذه النافذة لم يُحفظ. هل تريد إغلاقها وفقدانه؟', { okLabel: 'إغلاق دون حفظ', danger: true }))) return;
      close(null);
    };
    const run = async (i, btn) => {
      const a = actions[i];
      if (busy) return;
      if (a.value == null) return dismiss();
      if (!onAction) return close(a.value);
      busy = true;
      if (btn) btn.disabled = true;
      try {
        const r = await onAction(a.value, modal);
        busy = false;
        if (btn) btn.disabled = false;
        if (r !== false) close(r === undefined || r === true ? a.value : r);
      } catch (err) {
        busy = false;
        if (btn) btn.disabled = false;
        const box = modal.querySelector('.form-error');
        if (box) box.textContent = err.message || String(err); else toast(err.message || String(err), 'error');
      }
    };
    const onKey = e => {
      if (!isTop()) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); return; }
      if (e.key === 'F9' && mainIdx >= 0) { e.preventDefault(); e.stopPropagation(); run(mainIdx, wrap.querySelector(`.modal-foot [data-idx="${mainIdx}"]`)); return; }
      if (e.key !== 'Tab') return;
      const f = [...modal.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    wrap.addEventListener('mousedown', e => { if (e.target === wrap && !form) close(null); });
    wrap.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) return dismiss();
      const b = e.target.closest('.modal-foot [data-idx]');
      if (b) run(+b.dataset.idx, b);
    });
    if (form) {
      // زر خفي يجعل مفتاح Enter يحفظ النموذج مهما كان عدد خاناته
      form.insertAdjacentHTML('beforeend', '<button type="submit" class="sr-only" tabindex="-1" aria-hidden="true"></button>');
      form.addEventListener('submit', e => { e.preventDefault(); if (mainIdx >= 0) run(mainIdx, modal.querySelector(`.modal-foot [data-idx="${mainIdx}"]`)); });
    }
    requestAnimationFrame(() => wrap.classList.add('show'));
    if (onOpen) onOpen(modal);
    initial = snapshot();
    const btns = [...modal.querySelectorAll('.modal-foot [data-idx]')];
    const danger = mainIdx >= 0 && /btn-danger/.test(actions[mainIdx].cls || '');
    const target = (window.innerWidth > 700 && modal.querySelector('.modal-body input:not([type=hidden]):not([readonly]):not(:disabled),.modal-body select:not(:disabled),.modal-body textarea:not(:disabled)'))
      || btns[danger ? actions.findIndex(a => a.value == null) : mainIdx] || btns[0] || modal;
    target.focus({ preventScroll: true });
  });
}

export function confirmDialog(message, { title = 'تأكيد', okLabel = 'تأكيد', danger = false } = {}) {
  return openModal({
    title,
    body: `<p class="confirm-msg">${esc(message)}</p>`,
    actions: [{ label: 'إلغاء', value: null }, { label: okLabel, value: true, cls: danger ? 'btn-danger' : 'btn-primary' }]
  }).then(v => v === true);
}

// ---------- حماية ما لم يُحفظ ----------
/** تُسجّل الصفحة حارساً { dirty: () => bool, save?: async () => bool }، فيُسأل المستخدم قبل مغادرتها */
let guard = null;
export const setLeaveGuard = g => { guard = g; };
export const hasUnsaved = () => !!(guard && guard.dirty());
window.addEventListener('beforeunload', e => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } });
/** يعيد true إذا سُمح بالمغادرة */
export async function confirmLeave() {
  if (!hasUnsaved()) return true;
  const g = guard;
  const r = await openModal({
    title: 'توجد بيانات غير محفوظة',
    body: '<p class="confirm-msg">ما كتبته في هذه الصفحة لم يُحفظ بعد.</p>',
    actions: [{ label: 'البقاء في الصفحة', value: null }, { label: 'خروج دون حفظ', value: 'drop', cls: 'btn-ghost danger' }, ...(g.save ? [{ label: 'حفظ ثم خروج', value: 'save', cls: 'btn-primary' }] : [])]
  });
  if (r === 'drop') { guard = null; return true; }
  if (r === 'save') { const ok = await g.save(); if (ok) guard = null; return !!ok; }
  return false;
}

// ---------- النماذج ----------
export function formValues(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; else if (!(el.name in out)) out[el.name] = ''; }
    else out[el.name] = el.value.trim();
  }
  return out;
}

export function selectOptions(list, selected, { empty } = {}) {
  const opts = [];
  if (empty !== undefined) opts.push(html`<option value="">${empty}</option>`);
  for (const o of list) {
    const v = typeof o === 'object' ? o.v : o;
    const l = typeof o === 'object' ? o.l : o;
    opts.push(html`<option value="${v}" ${raw(String(v) === String(selected ?? '') ? 'selected' : '')}>${l}</option>`);
  }
  return opts;
}

// ---------- التواريخ ----------
const pad = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };
export const fmtTime = ms => { if (!ms) return ''; const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fmtDateTime = ms => ms ? `${fmtDate(toISO(new Date(ms)))} ${fmtTime(ms)}` : '';
export const monthKey = iso => String(iso).slice(0, 7);
export const monthRange = ym => {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}`, days: last };
};
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const weekday = iso => WEEKDAYS[parseISO(iso).getDay()];
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);

// ---------- متفرقات ----------
export const SEX = { M: 'ذكر', F: 'أنثى' };
export const sexLabel = s => SEX[s] || '';
export const ageText = (age, unit) => age === '' || age == null ? '' : `${age} ${({ y: 'سنة', m: 'شهر', d: 'يوم' })[unit || 'y'] || ''}`;
export const num = n => Number(n || 0).toLocaleString('en-US');

export function debounce(fn, ms = 250) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function downloadFile(name, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** تصدير CSV متوافق مع Excel (يدعم العربية) */
export function downloadCSV(name, rows) {
  const cell = v => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  downloadFile(name.endsWith('.csv') ? name : name + '.csv', text, 'text/csv;charset=utf-8');
}

export function emptyState(title, text = '', iconName = 'list') {
  return html`<div class="empty">${icon(iconName)}<h4>${title}</h4>${text ? html`<p>${text}</p>` : ''}</div>`;
}

export function isValidIraqiMobile(s) {
  return !s || /^07\d{9}$/.test(String(s).replace(/\s|-/g, ''));
}
