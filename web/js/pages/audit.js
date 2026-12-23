import { html, icon, todayISO, addDays, fmtDate, fmtDateTime, emptyState, openModal, toast, debounce, downloadCSV } from '../ui.js';
import { store, currentUser, COLL_LABELS, ACTION_LABELS } from '../core.js';

export default {
  title: 'سجل النشاط',
  perm: 'audit',
  async render(el, { params, navigate }) {
    const to = params.get('to') || todayISO();
    const from = params.get('from') || addDays(to, -6);
    const rows = (await store.query('audit', { from, to })).sort((a, b) => b.at - a.at);
    const isAdmin = currentUser().role === 'admin' && store.mode === 'desktop';
    let q = '';

    el.innerHTML = String(html`
      <div class="card">
        <div class="toolbar wrap">
          <label class="field field-inline"><span>من</span><input type="date" id="from" value="${from}" max="${todayISO()}"></label>
          <label class="field field-inline"><span>إلى</span><input type="date" id="to" value="${to}" max="${todayISO()}"></label>
          <label class="search">${icon('search')}<input type="search" id="q" placeholder="بحث بالمستخدم أو العملية…"></label>
          <span class="spacer"></span>
          <button class="btn btn-ghost" id="csv">${icon('download')} تصدير</button>
          ${isAdmin ? html`<button class="btn btn-ghost" id="deleted">${icon('trash')} السجلات المحذوفة</button>` : ''}
        </div>
        <div id="list"></div>
      </div>`);

    if (isAdmin) el.querySelector('#deleted').onclick = async () => {
      const del = (await store.request('/deleted')).rows;
      openModal({
        title: 'السجلات المحذوفة', size: 'lg',
        body: String(del.length ? html`<div class="table-wrap"><table class="table compact"><thead><tr><th>الاسم</th><th>السجل</th><th>تاريخ السجل</th><th>حُذف في</th><th>بواسطة</th><th></th></tr></thead><tbody>
          ${del.map((r, i) => html`<tr><td><b>${r.name}</b></td><td>${COLL_LABELS[r.coll]}</td><td>${fmtDate(r.date)}</td><td>${fmtDateTime(r.deletedAt)}</td><td>${r.deletedByName}</td><td><button type="button" class="btn btn-ghost btn-sm" data-undel="${i}">استعادة</button></td></tr>`)}</tbody></table></div>` : emptyState('لا توجد سجلات محذوفة', '', 'checkCircle')),
        onOpen: m => m.querySelectorAll('[data-undel]').forEach(b => b.onclick = async () => {
          const r = del[+b.dataset.undel];
          b.disabled = true;
          try { await store.request('/undelete', { method: 'POST', body: { coll: r.coll, id: r.id } }); b.textContent = 'أُعيد'; toast(`أُعيد سجل «${r.name}»`, 'success'); } catch (e) { b.disabled = false; toast(e.message, 'error'); }
        })
      });
    };
    const list = el.querySelector('#list');
    const draw = () => {
      const s = q.toLowerCase();
      const data = rows.filter(r => !s || [r.userName, ACTION_LABELS[r.action], COLL_LABELS[r.coll], r.summary].join(' ').toLowerCase().includes(s));
      list.innerHTML = String(data.length ? html`<div class="table-wrap"><table class="table compact table-cards">
        <thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>القسم</th><th>التفاصيل</th></tr></thead>
        <tbody>${data.slice(0, 1000).map(r => html`<tr>
          <td data-label="الوقت" dir="ltr">${fmtDateTime(r.at)}</td><td data-label="المستخدم">${r.userName}</td>
          <td data-label="العملية"><span class="badge act-${r.action}">${ACTION_LABELS[r.action] || r.action}</span></td>
          <td data-label="القسم">${COLL_LABELS[r.coll] || r.coll}</td><td data-label="التفاصيل" class="audit-sum">${r.summary}</td></tr>`)}</tbody></table></div>`
        : emptyState('لا يوجد نشاط في هذه الفترة', '', 'history'));
    };
    draw();
    el.querySelector('#q').oninput = debounce(e => { q = e.target.value; draw(); }, 150);
    el.querySelector('#from').onchange = e => e.target.value && navigate(`audit?from=${e.target.value}&to=${to}`);
    el.querySelector('#to').onchange = e => e.target.value && navigate(`audit?from=${from}&to=${e.target.value}`);
    el.querySelector('#csv').onclick = () => downloadCSV(`سجل النشاط ${from}_${to}`, [['الوقت', 'المستخدم', 'العملية', 'القسم', 'التفاصيل'], ...rows.map(r => [fmtDateTime(r.at), r.userName, ACTION_LABELS[r.action] || r.action, COLL_LABELS[r.coll] || r.coll, r.summary])]);
  }
};
