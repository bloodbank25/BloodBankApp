import { html, icon, todayISO, addDays, fmtDateTime, emptyState, debounce, downloadCSV } from '../ui.js';
import { store, COLL_LABELS, ACTION_LABELS } from '../core.js';

export default {
  title: 'سجل النشاط',
  perm: 'audit',
  async render(el, { params, navigate }) {
    const to = params.get('to') || todayISO();
    const from = params.get('from') || addDays(to, -6);
    const rows = (await store.query('audit', { from, to })).sort((a, b) => b.at - a.at);
    let q = '';

    el.innerHTML = String(html`
      <div class="card">
        <div class="toolbar wrap">
          <label class="field field-inline"><span>من</span><input type="date" id="from" value="${from}" max="${todayISO()}"></label>
          <label class="field field-inline"><span>إلى</span><input type="date" id="to" value="${to}" max="${todayISO()}"></label>
          <label class="search">${icon('search')}<input type="search" id="q" placeholder="بحث بالمستخدم أو العملية…"></label>
          <span class="spacer"></span>
          <button class="btn btn-ghost" id="csv">${icon('download')} تصدير</button>
        </div>
        <div id="list"></div>
      </div>`);

    const list = el.querySelector('#list');
    const draw = () => {
      const s = q.toLowerCase();
      const data = rows.filter(r => !s || [r.userName, ACTION_LABELS[r.action], COLL_LABELS[r.coll], r.summary].join(' ').toLowerCase().includes(s));
      list.innerHTML = String(data.length ? html`<div class="table-wrap"><table class="table compact table-cards">
        <thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>القسم</th><th>التفاصيل</th></tr></thead>
        <tbody>${data.slice(0, 1000).map(r => html`<tr>
          <td data-label="الوقت" dir="ltr">${fmtDateTime(r.at)}</td><td data-label="المستخدم">${r.userName}</td>
          <td data-label="العملية"><span class="badge act-${r.action}">${ACTION_LABELS[r.action] || r.action}</span></td>
          <td data-label="القسم">${COLL_LABELS[r.coll] || r.coll}</td><td data-label="التفاصيل">${r.summary}</td></tr>`)}</tbody></table></div>`
        : emptyState('لا يوجد نشاط في هذه الفترة', '', 'history'));
    };
    draw();
    el.querySelector('#q').oninput = debounce(e => { q = e.target.value; draw(); }, 150);
    el.querySelector('#from').onchange = e => e.target.value && navigate(`audit?from=${e.target.value}&to=${to}`);
    el.querySelector('#to').onchange = e => e.target.value && navigate(`audit?from=${from}&to=${e.target.value}`);
    el.querySelector('#csv').onclick = () => downloadCSV(`سجل النشاط ${from}_${to}`, [['الوقت', 'المستخدم', 'العملية', 'القسم', 'التفاصيل'], ...rows.map(r => [fmtDateTime(r.at), r.userName, ACTION_LABELS[r.action] || r.action, COLL_LABELS[r.coll] || r.coll, r.summary])]);
  }
};
