import { html, icon, fmtDate, sexLabel, ageText, num, emptyState } from '../ui.js';
import { searchPatients } from '../core.js';
import { visitStatus } from '../stats.js';
import { statusBadge, testChips, sampleNo } from './common.js';

export const COLL_SHORT = { visits: 'مراجع', malaria: 'ملاريا', prenatal: 'حامل', newborn: 'غربلة' };
export const hitName = r => r.patientName || r.name || r.childName || '';
export const hitLink = r => r.coll === 'visits' ? `visit/${r.id}` : `${r.coll}?m=${String(r.date).slice(0, 7)}&open=${r.id}`;

/** نتائج البحث في كل السجلات وكل التواريخ */
export default {
  title: 'نتائج البحث',
  async render(el, { params, navigate }) {
    const q = params.get('q') || '';
    const rows = await searchPatients(q, 200);
    el.innerHTML = String(html`<div class="card">
      <div class="card-head"><h3>${icon('search')} «${q}»</h3><span class="muted">${rows.length >= 200 ? 'أحدث 200 نتيجة' : `${num(rows.length)} نتيجة`}</span></div>
      ${rows.length ? html`<div class="table-wrap"><table class="table table-cards">
        <thead><tr><th>التاريخ</th><th>الاسم</th><th>العمر</th><th>الجنس</th><th>رقم الأسرة</th><th>السجل</th><th>الفحوصات</th><th>الحالة</th></tr></thead>
        <tbody>${rows.map((r, i) => html`<tr class="row-link" tabindex="0" data-i="${i}">
          <td class="nw" data-label="التاريخ">${fmtDate(r.date)}</td><td class="name-cell" data-label="الاسم"><strong>${hitName(r)}</strong>${r.coll === 'visits' ? html`<small class="muted">عينة ${sampleNo(r)}</small>` : ''}</td>
          <td class="nw" data-label="العمر">${ageText(r.age, r.ageUnit)}</td><td data-label="الجنس">${sexLabel(r.sex)}</td><td data-label="رقم الأسرة">${r.familyNo || r.fileNo || r.careFileNo || '—'}</td>
          <td data-label="السجل">${COLL_SHORT[r.coll]}</td><td data-label="الفحوصات">${r.coll === 'visits' ? testChips(r.tests, r.results, r) : ''}</td>
          <td data-label="الحالة">${r.coll === 'visits' ? statusBadge(visitStatus(r)) : (r.result || r.status || '')}</td></tr>`)}</tbody></table></div>`
        : emptyState('لا توجد نتائج', 'جرّب جزءاً من الاسم، أو رقم الأسرة، أو رقم الهاتف.', 'search')}</div>`);
    const open = e => { const tr = e.target.closest('[data-i]'); if (tr) navigate(hitLink(rows[+tr.dataset.i])); };
    el.addEventListener('click', open);
    const key = e => { if (e.key === 'Enter' && e.target.matches('tr[data-i]')) open(e); };
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('click', open); el.removeEventListener('keydown', key); };
  }
};
