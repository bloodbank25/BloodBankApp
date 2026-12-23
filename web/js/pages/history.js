import { html, icon, fmtDate, sexLabel, ageText, emptyState } from '../ui.js';
import { store, previousVisits } from '../core.js';
import { GROUPS, getTest, resultText, flagFor, fieldFlag, fieldIsAbnormal, refText, hasResult, testLabel } from '../catalog.js';
import { visitStatus } from '../stats.js';
import { printDoc, printHeader, printFooter } from '../print.js';
import { statusBadge, testChips, sampleNo } from './common.js';

const MAX = 6; // أعمدة التواريخ

/** جدول تراكمي: صف لكل فحص (أو حقل) وعمود لكل زيارة */
function cumulative(visits) {
  const cols = visits.filter(v => (v.tests || []).some(k => hasResult((v.results || {})[k]))).slice(0, MAX);
  const keys = [...new Set(cols.flatMap(v => (v.tests || []).filter(k => k !== 'other' && hasResult((v.results || {})[k]))))].filter(getTest);
  const rows = [];
  for (const g of GROUPS) for (const k of keys.filter(x => getTest(x).group === g.key)) {
    const t = getTest(k);
    if (t.type === 'multi' && k !== 'bg') {
      rows.push({ head: t.name });
      for (const f of t.fields) if (cols.some(v => ((v.results || {})[k] || {})[f.key])) rows.push({
        name: f.label, sub: true, unit: f.unit || '', ref: refText(f, cols[0]),
        cells: cols.map(v => { const x = ((v.results || {})[k] || {})[f.key]; return { text: x || '', bad: !!x && !!(fieldFlag(f, x, v) || fieldIsAbnormal(f, x, v)) }; })
      });
    } else rows.push({ name: t.name, unit: t.unit || '', ref: refText(t, cols[0]), cells: cols.map(v => { const r = (v.results || {})[k]; return { text: resultText(t, r), bad: !!flagFor(t, r, v) }; }) });
  }
  return { cols, rows };
}

const table = ({ cols, rows }, print) => html`<table class="${print ? 'p-table p-cum' : 'table compact cum'}"><thead><tr><th>الفحص</th>${cols.map(v => html`<th>${fmtDate(v.date)}</th>`)}<th>الوحدة</th><th>الطبيعي</th></tr></thead>
  <tbody>${rows.map(r => r.head ? html`<tr class="${print ? 'p-group' : 'group-row'}"><td colspan="${cols.length + 3}">${r.head}</td></tr>`
    : html`<tr><td class="cum-name ${r.sub ? 'sub' : ''}" dir="ltr">${r.name}</td>${r.cells.map(c => html`<td dir="ltr" class="${c.bad ? (print ? 'p-abn' : 'abn') : ''}">${c.text}${c.bad && print ? ' *' : ''}</td>`)}<td dir="ltr">${r.unit}</td><td dir="${/[\u0600-\u06ff]/.test(r.ref) ? 'rtl' : 'ltr'}">${r.ref}</td></tr>`)}</tbody></table>`;

/** تاريخ المراجع: كل زياراته ونتائجه جنباً إلى جنب */
export default {
  title: 'النتائج السابقة للمراجع',
  async render(el, { segs, navigate }) {
    const v = await store.get('visits', segs[0]);
    if (!v) { el.innerHTML = String(html`<div class="card">${emptyState('السجل غير موجود', '', 'alert')}</div>`); return; }
    const all = [v, ...await previousVisits(v, 100, { all: true })].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
    const cum = cumulative(all);
    el.innerHTML = String(html`
      <div class="card"><div class="card-head"><h3>${icon('user')} ${v.patientName}</h3>
        <div class="page-actions"><a class="btn btn-ghost btn-sm" href="#/visit/${v.id}">رجوع إلى الزيارة</a>
        ${cum.rows.length ? html`<button class="btn btn-primary btn-sm" id="print" data-print>${icon('print')} طباعة التقرير التراكمي</button>` : ''}</div></div>
        <div class="meta-line"><span>${ageText(v.age, v.ageUnit)}</span><span>${sexLabel(v.sex)}</span>${v.familyNo ? html`<span>رقم الأسرة: ${v.familyNo}</span>` : ''}${v.phone ? html`<span dir="ltr">${v.phone}</span>` : ''}<span>${all.length} زيارة</span></div>
        <p class="hint">تُجمع الزيارات حسب الاسم والجنس مع رقم الأسرة أو الهاتف أو العمر المتقارب. تأكد أنها للشخص نفسه.</p></div>
      <div class="card"><div class="card-head"><h3>مقارنة النتائج</h3>${all.length > MAX ? html`<span class="muted">آخر ${MAX} زيارات لها نتائج</span>` : ''}</div>
        ${cum.rows.length ? html`<div class="table-wrap">${table(cum)}</div>` : emptyState('لا توجد نتائج محفوظة بعد', '', 'flask')}</div>
      <div class="card"><div class="card-head"><h3>الزيارات</h3></div><div class="pending-list">${all.map(x => html`<a class="pending-item" href="#/visit/${x.id}">
        <div class="pi-main"><strong>${fmtDate(x.date)}</strong><span class="muted">عينة ${sampleNo(x)}${x.doctor ? ' · ' + x.doctor : ''}</span></div>${testChips(x.tests, x.results, x)}${statusBadge(visitStatus(x))}</a>`)}</div></div>`);
    const p = el.querySelector('#print');
    if (p) p.onclick = () => printDoc(html`<div class="p-page">${printHeader('التقرير التراكمي للنتائج', v.patientName)}
      <table class="p-info"><tr><th>الاسم</th><td><b>${v.patientName}</b></td><th>العمر</th><td>${ageText(v.age, v.ageUnit)}</td><th>الجنس</th><td>${sexLabel(v.sex)}</td><th>رقم الأسرة</th><td>${v.familyNo || '—'}</td></tr></table>
      ${table(cum, true)}<div class="p-legend">*: نتيجة خارج الحدود الطبيعية</div>${printFooter()}</div>`);
  }
};
