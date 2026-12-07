import { html, raw, icon, todayISO, addDays, fmtDate, weekday, sexLabel, ageText, fmtDateTime } from '../ui.js';
import { STATUS, visitStatus } from '../stats.js';
import { getTest, GROUPS, flagFor, fieldFlag, refText, resultText, hasResult } from '../catalog.js';
import { settings } from '../core.js';
import { printHeader, printFooter, printDoc } from '../print.js';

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

export function testChips(keys = [], results = {}, sex) {
  return html`<div class="chips-inline">${keys.map(k => {
    const t = getTest(k);
    const val = results[k];
    const f = t ? flagFor(t, val, sex) : null;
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

export const sampleNo = v => (v.id || '').slice(-6).toUpperCase();

// ---------- طباعة تقرير النتائج للمراجع ----------
export function visitReportHTML(v) {
  const s = settings();
  const res = v.results || {};
  const groups = GROUPS.map(g => ({ g, tests: (v.tests || []).map(getTest).filter(t => t && t.group === g.key) })).filter(x => x.tests.length);
  const rows = [];
  for (const { g, tests } of groups) {
    rows.push(html`<tr class="p-group"><td colspan="6">${g.label}</td></tr>`);
    for (const t of tests) {
      const val = res[t.key];
      const f = flagFor(t, val, v.sex);
      const ex = ((v.resultMeta || {})[t.key] || {}).byName || '';
      if (t.type === 'multi') {
        rows.push(html`<tr><td colspan="5" class="p-test-name"><b>${t.name}</b> <span class="p-ar">${t.ar || ''}</span>${f ? html` <span class="p-flag">*</span>` : ''}</td><td class="p-exam">${ex}</td></tr>`);
        const present = t.fields.filter(fl => val && val[fl.key]);
        if (!present.length) rows.push(html`<tr class="p-sub-row"><td></td><td class="p-val">—</td><td></td><td></td><td></td><td></td></tr>`);
        for (const fl of present) {
          const fv = val[fl.key];
          const ff = fieldFlag(fl, fv, v.sex);
          rows.push(html`<tr class="p-sub-row"><td>${fl.label}</td><td class="p-val ${ff ? 'p-abn' : ''}">${fv}</td><td dir="ltr">${fl.unit || ''}</td><td dir="ltr">${fl.type === 'num' ? refText(fl, v.sex) : ''}</td><td>${ff === 'H' ? 'H ↑' : ff === 'L' ? 'L ↓' : ''}</td><td></td></tr>`);
        }
      } else {
        const name = t.key === 'other' ? (v.otherTestName || t.name) : t.name;
        rows.push(html`<tr><td><b>${name}</b> <span class="p-ar">${t.ar || ''}</span></td><td class="p-val ${f ? 'p-abn' : ''}">${resultText(t, val) || '—'}</td><td dir="ltr">${t.unit || ''}</td><td dir="ltr">${refText(t, v.sex)}</td><td>${f === 'H' ? 'H ↑' : f === 'L' ? 'L ↓' : f === 'A' ? '*' : ''}</td><td class="p-exam">${ex}</td></tr>`);
      }
    }
  }
  return html`
    <div class="p-page">
      ${printHeader('تقرير نتائج الفحوصات المختبرية', 'Laboratory Report')}
      <table class="p-info">
        <tr><th>اسم المراجع</th><td colspan="3"><b>${v.patientName}</b></td><th>رقم العينة</th><td dir="ltr">${sampleNo(v)}</td></tr>
        <tr><th>العمر</th><td>${ageText(v.age, v.ageUnit)}</td><th>الجنس</th><td>${sexLabel(v.sex)}</td><th>التاريخ</th><td>${fmtDate(v.date)}</td></tr>
        <tr><th>رقم الأسرة</th><td>${v.familyNo || '—'}</td><th>الطبيب</th><td>${v.doctor || '—'}</td><th>نوع المراجع</th><td>${v.patientType === 'ipd' ? 'راقد' : 'مراجع'}</td></tr>
      </table>
      <table class="p-table p-results">
        <thead><tr><th>Test / الفحص</th><th>Result / النتيجة</th><th>Unit</th><th>Normal range</th><th>Flag</th><th>الفاحص</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${v.notes ? html`<div class="p-notes"><b>ملاحظات:</b> ${v.notes}</div>` : ''}
      <div class="p-legend">H: أعلى من الطبيعي — L: أقل من الطبيعي — *: نتيجة غير طبيعية / تستوجب المراجعة</div>
      ${printFooter({ signatures: [
        { label: 'الفاحص', name: v.resultsByName || v.createdByName || '' },
        { label: v.verified ? 'المُصادِق' : 'مسؤول المختبر', name: v.verifiedByName || s.labHead || '' }
      ] })}
      ${v.verified ? html`<div class="p-verified">✔ نتيجة مُصادق عليها بتاريخ ${fmtDateTime(v.verifiedAt)}</div>` : ''}
    </div>`;
}

export function printVisit(v) {
  printDoc(visitReportHTML(v), { orientation: 'portrait', size: 'A5' });
}

export { visitStatus };
