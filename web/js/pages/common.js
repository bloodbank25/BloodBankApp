import { html, raw, icon, todayISO, addDays, fmtDate, weekday, sexLabel, ageText, fmtDateTime, fmtTime, toast, confirmDialog } from '../ui.js';
import { STATUS, visitStatus } from '../stats.js';
import { getTest, GROUPS, flagFor, fieldFlag, fieldIsAbnormal, refText, resultText, hasResult, isComplete } from '../catalog.js';
import { settings, audit } from '../core.js';
import { printHeader, printFooter, printDoc, pdfDoc } from '../print.js';

export function statusBadge(st) {
  const s = STATUS[st] || STATUS.pending;
  const ic = { pending: 'clock', partial: 'clock', done: 'check', verified: 'checkCircle' }[st] || 'clock';
  return html`<span class="badge ${s.cls}">${icon(ic)}${s.label}</span>`;
}

export function flagBadge(flag) {
  if (!flag) return '';
  const map = { H: ['مرتفع', 'flag-h', '↑'], L: ['منخفض', 'flag-l', '↓'], A: ['غير طبيعي', 'flag-a', '!'] };
  const [l, c, s] = map[flag];
  return html`<span class="flag ${c}" title="${l}">${s} ${l}</span>`;
}

export function testChips(keys = [], results = {}, who) {
  return html`<div class="chips-inline">${keys.map(k => {
    const t = getTest(k);
    const val = results[k];
    const f = t ? flagFor(t, val, who) : null;
    const cls = f ? 'abn' : hasResult(val) ? 'ok' : '';
    return html`<span class="tchip ${cls}">${t ? t.name : k}</span>`;
  })}</div>`;
}

/** شريط التنقل بين الأيام */
export function dateNav(date, { label = true } = {}) {
  const isToday = date === todayISO();
  return html`
    <div class="date-nav">
      <button class="icon-btn" data-date="${addDays(date, -1)}" aria-label="اليوم السابق">${icon('chevronRight')}</button>
      <label class="date-pick">${icon('calendar')}<input type="date" value="${date}" max="${todayISO()}" data-date-input></label>
      <button class="icon-btn" data-date="${addDays(date, 1)}" ${raw(isToday ? 'disabled' : '')} aria-label="اليوم التالي">${icon('chevronLeft')}</button>
      ${!isToday ? html`<button class="btn btn-ghost btn-sm" data-date="${todayISO()}">اليوم</button>` : ''}
      ${label ? html`<span class="date-label">${weekday(date)} ${fmtDate(date)}</span>` : ''}
    </div>`;
}

export function bindDateNav(root, onChange) {
  root.querySelectorAll('[data-date]').forEach(b => b.addEventListener('click', () => onChange(b.dataset.date)));
  const inp = root.querySelector('[data-date-input]');
  if (inp) inp.addEventListener('change', () => inp.value && onChange(inp.value));
}

export function kpi(label, value, { icon: ic = 'activity', tone = '', sub = '' } = {}) {
  return html`<div class="kpi ${tone}"><div class="kpi-ic">${icon(ic)}</div><div class="kpi-body"><div class="kpi-val">${value}</div><div class="kpi-label">${label}</div>${sub ? html`<div class="kpi-sub">${sub}</div>` : ''}</div></div>`;
}

/** رقم العينة: تسلسل اليوم الذي يُكتب على الأنبوب (السجلات القديمة: آخر 6 رموز من المعرّف) */
export const sampleNo = v => v.serial ? String(v.serial) : (v.id || '').slice(-6).toUpperCase();

/**
 * اقتراحات أثناء الكتابة. fetch(text) → مصفوفة، row(item) → html، onPick(item)
 * يعمل بالأسهم و Enter و Esc
 */
export function typeahead(input, { fetch, row, onPick, onEnter, min = 2 }) {
  const box = document.createElement('div');
  box.className = 'suggest hidden';
  box.setAttribute('role', 'listbox');
  input.parentElement.classList.add('has-suggest');
  input.after(box);
  let items = [], idx = -1, timer, token = 0;
  const hide = () => { box.classList.add('hidden'); idx = -1; };
  const mark = () => box.querySelectorAll('[data-i]').forEach((x, i) => { x.classList.toggle('active', i === idx); if (i === idx) x.scrollIntoView({ block: 'nearest' }); });
  const pick = i => { const it = items[i]; hide(); if (it) onPick(it); };
  const run = async () => {
    const q = input.value.trim(), me = ++token;
    if (q.length < min) return hide();
    let r = [];
    try { r = await fetch(q); } catch (e) { r = []; }
    if (me !== token || document.activeElement !== input) return;
    items = r; idx = -1;
    box.innerHTML = String(html`${items.map((it, i) => html`<button type="button" tabindex="-1" class="suggest-row" role="option" data-i="${i}">${row(it)}</button>`)}`);
    box.classList.toggle('hidden', !items.length);
  };
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 160); });
  input.addEventListener('blur', () => { token++; setTimeout(hide, 150); });
  box.addEventListener('mousedown', e => { e.preventDefault(); const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); });
  input.addEventListener('keydown', e => {
    const open = !box.classList.contains('hidden');
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length + (idx < 0 && e.key === 'ArrowUp' ? 1 : 0)) % items.length; mark(); }
    else if (open && e.key === 'Escape') { e.stopPropagation(); hide(); }
    else if (e.key === 'Enter') {
      if (open && idx >= 0) { e.preventDefault(); e.stopPropagation(); pick(idx); }
      else { hide(); if (onEnter) { e.preventDefault(); clearTimeout(timer); token++; onEnter(input.value.trim()); } }
    }
  });
}

// ---------- طباعة تقرير النتائج للمراجع ----------
const flagMark = f => f === 'H' ? 'H ↑' : f === 'L' ? 'L ↓' : f === 'A' ? '*' : '';

export function visitReportHTML(v) {
  const s = settings();
  const res = v.results || {};
  const groups = GROUPS.map(g => ({ g, tests: (v.tests || []).map(getTest).filter(t => t && t.group === g.key) })).filter(x => x.tests.length);
  const partial = (v.tests || []).some(k => !isComplete(k, res[k]));
  const rows = [];
  for (const { g, tests } of groups) {
    rows.push(html`<tr class="p-group"><td colspan="6">${g.label}</td></tr>`);
    for (const t of tests) {
      const val = res[t.key];
      const f = flagFor(t, val, v);
      const ex = ((v.resultMeta || {})[t.key] || {}).byName || '';
      if (t.type === 'multi') {
        const present = t.fields.filter(fl => val && val[fl.key]);
        rows.push(html`<tr class="p-keep"><td colspan="5" class="p-test-name"><b>${t.name}</b> <span class="p-ar">${t.ar || ''}</span>${f ? html` <span class="p-flag">*</span>` : ''}${present.length ? '' : html` <span class="p-ar">— لم تُنجز</span>`}</td><td class="p-exam">${ex}</td></tr>`);
        if (present.some(fl => fl.type === 'num')) {
          for (const fl of present) {
            const fv = val[fl.key];
            const ff = fieldFlag(fl, fv, v) || (fieldIsAbnormal(fl, fv, v) ? 'A' : '');
            rows.push(html`<tr class="p-sub-row"><td>${fl.label}</td><td class="p-val ${ff ? 'p-abn' : ''}" dir="ltr">${fv}</td><td dir="ltr">${fl.unit || ''}</td><td dir="ltr">${refText(fl, v)}</td><td>${flagMark(ff)}</td><td></td></tr>`);
          }
        } else if (present.length) {
          // فحوصات وصفية (GUE / GSE / Widal): حقلان في كل سطر لتوفير الورق
          rows.push(html`<tr><td colspan="6" class="p-pairs"><div>${present.map(fl => {
            const bad = fieldIsAbnormal(fl, val[fl.key], v);
            const ref = refText(fl, v);
            return html`<span class="p-pair"><i>${fl.label}</i><b class="${bad ? 'p-abn' : ''}" dir="ltr">${val[fl.key]}${bad ? ' *' : ''}</b>${ref ? html`<small dir="ltr">(${ref})</small>` : ''}</span>`;
          })}</div></td></tr>`);
        }
      } else {
        const name = t.key === 'other' ? (v.otherTestName || t.name) : t.name;
        const text = resultText(t, val);
        rows.push(html`<tr><td><b>${name}</b> <span class="p-ar">${t.ar || ''}</span></td><td class="p-val ${f ? 'p-abn' : ''}" dir="${text ? 'ltr' : 'rtl'}">${text || 'لم تُنجز'}</td><td dir="ltr">${t.unit || ''}</td><td dir="ltr">${refText(t, v)}</td><td>${flagMark(f)}</td><td class="p-exam">${ex}</td></tr>`);
      }
    }
  }
  return html`
    <div class="p-page ${s.paper === 'A4' ? '' : 'p-a5'}">
      ${printHeader('تقرير نتائج الفحوصات المختبرية', 'Laboratory Report')}
      ${!v.verified ? html`<div class="p-draft">نتيجة أولية – غير مُصادق عليها${partial ? ' (لم تكتمل جميع الفحوصات)' : ''}</div>` : partial ? html`<div class="p-draft">نتائج جزئية – لم تكتمل جميع الفحوصات</div>` : ''}
      <table class="p-info">
        <tr><th>العمر</th><td>${ageText(v.age, v.ageUnit)}</td><th>الجنس</th><td>${sexLabel(v.sex)}${v.pregnant ? ' (حامل)' : ''}</td><th>نوع المراجع</th><td>${v.patientType === 'ipd' ? 'راقد' : 'مراجع'}</td></tr>
        <tr><th>رقم الأسرة</th><td>${v.familyNo || '—'}</td><th>الطبيب</th><td>${v.doctor || '—'}</td><th>وقت النتيجة</th><td>${v.resultsAt ? fmtDateTime(v.resultsAt) : '—'}</td></tr>
      </table>
      <table class="p-table p-results">
        <thead>
          <tr class="p-who"><td colspan="6"><span>المراجع: <b>${v.patientName}</b></span><span>رقم العينة: <b dir="ltr">${sampleNo(v)}</b></span><span>التاريخ: <b>${fmtDate(v.date)}</b> ${fmtTime(v.createdAt)}</span></td></tr>
          <tr><th>Test / الفحص</th><th>Result / النتيجة</th><th>Unit</th><th>Normal range</th><th>Flag</th><th>الفاحص</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${v.notes ? html`<div class="p-notes"><b>ملاحظات:</b> ${v.notes}</div>` : ''}
      <div class="p-legend">H: أعلى من الطبيعي — L: أقل من الطبيعي — *: نتيجة غير طبيعية / تستوجب المراجعة</div>
      ${printFooter({ signatures: [
        { label: 'الفاحص', name: v.resultsByName || '' },
        { label: v.verified ? 'المُصادِق' : 'مسؤول المختبر', name: v.verifiedByName || s.labHead || '' }
      ] })}
      ${v.verified ? html`<div class="p-verified">✔ نتيجة مُصادق عليها بتاريخ ${fmtDateTime(v.verifiedAt)}</div>` : ''}
    </div>`;
}

export async function printVisit(v, { pdf = false } = {}) {
  const res = v.results || {};
  if (!(v.tests || []).some(k => hasResult(res[k]))) { toast('لا توجد نتائج محفوظة لطباعتها بعد', 'warn'); return; }
  if (!v.verified && !(await confirmDialog('النتائج غير مُصادق عليها. ستُطبع بعبارة «نتيجة أولية – غير مُصادق عليها». هل تريد المتابعة؟', { okLabel: pdf ? 'حفظ PDF' : 'طباعة' }))) return;
  const opts = { orientation: 'portrait', size: settings().paper === 'A4' ? 'A4' : 'A5', name: `${v.patientName} ${v.date}` };
  audit('print', 'visits', v.id, v.patientName);
  return pdf ? pdfDoc(visitReportHTML(v), opts) : printDoc(visitReportHTML(v), opts);
}

/** ملصق أنبوب العينة (50 × 25 ملم) */
export function printLabel(v) {
  return printDoc(html`<div class="p-label"><div class="pl-top"><b class="pl-no">${sampleNo(v)}</b><span>${fmtDate(v.date)} ${fmtTime(v.createdAt)}</span></div>
    <div class="pl-name">${v.patientName}</div><div>${ageText(v.age, v.ageUnit)} – ${sexLabel(v.sex)}</div>
    <div class="pl-tests" dir="ltr">${(v.tests || []).map(k => k === 'other' ? (v.otherTestName || 'Other') : (getTest(k) || { name: k }).name).join(', ')}</div></div>`, { size: '50mm 25mm', margin: '1mm' });
}

/** قائمة عمل: العينات التي تنتظر نتائج، مرتبة حسب القسم مع خانات فارغة للكتابة */
export function printWorklist(rows, date) {
  const pending = rows.flatMap(v => (v.tests || []).filter(k => !isComplete(k, (v.results || {})[k])).map(k => ({ v, k, t: getTest(k) })));
  if (!pending.length) { toast('لا توجد عينات بانتظار النتائج في هذا اليوم', 'success'); return; }
  const by = GROUPS.map(g => ({ g, list: pending.filter(x => (x.t ? x.t.group : 'other') === g.key) })).filter(x => x.list.length);
  return printDoc(html`<div class="p-page">${printHeader('قائمة عمل المختبر – عينات بانتظار النتائج', fmtDate(date))}
    ${by.map(({ g, list }) => html`<h3 class="p-h3">${g.label}</h3><table class="p-table"><thead><tr><th style="width:9%">رقم العينة</th><th style="width:30%">الاسم</th><th style="width:13%">العمر / الجنس</th><th style="width:20%">الفحص</th><th>النتيجة</th></tr></thead>
      <tbody>${list.map(({ v, k, t }) => html`<tr><td><b>${sampleNo(v)}</b></td><td>${v.patientName}</td><td>${ageText(v.age, v.ageUnit)} / ${sexLabel(v.sex)}</td><td dir="ltr">${k === 'other' ? (v.otherTestName || 'Other') : t ? t.name : k}</td><td></td></tr>`)}</tbody></table>`)}
    ${printFooter()}</div>`);
}

export { visitStatus };
