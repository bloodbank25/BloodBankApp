import { html, icon, todayISO, sexLabel, ageText, fmtTime, num, debounce, emptyState, confirmDialog, toast } from '../ui.js';
import { store, can, deleteRecord } from '../core.js';
import { normalizeName } from '../text.js';
import { sortByCreated, visitStatus, visitAbnormalCount } from '../stats.js';
import { statusBadge, testChips, dateNav, bindDateNav, printVisit, printWorklist, sampleNo } from './common.js';

export default {
  title: 'السجل اليومي للمراجعين',
  async render(el, { params, navigate }) {
    const date = params.get('date') || todayISO();
    let rows = [];
    let q = params.get('q') || '';
    let filter = params.get('st') || 'all';

    el.innerHTML = String(html`
      <div class="page-head">
        ${dateNav(date)}
        <div class="page-actions">
          <a class="btn btn-ghost" href="#/registers?type=daily&from=${date}&to=${date}">${icon('book')} السجل الورقي</a>
          <button class="btn btn-ghost" id="worklist" data-print>${icon('print')} قائمة العمل</button>
          <a class="btn btn-ghost" href="#/report-daily?date=${date}">${icon('report')} تقرير اليوم</a>
          ${can('write') ? html`<a class="btn btn-primary" href="#/visit/new?date=${date}">${icon('plus')} مراجع جديد</a>` : ''}
        </div>
      </div>
      <div class="summary-strip" id="summary"></div>
      <div class="card">
        <div class="toolbar">
          <label class="search">${icon('search')}<input type="search" id="q" placeholder="بحث بالاسم أو رقم الأسرة أو الطبيب…" value="${q}"></label>
          <div class="seg seg-sm" id="filter">
            ${[['all', 'الكل'], ['open', 'بانتظار النتائج'], ['done', 'مكتمل'], ['verified', 'مُصادق'], ['abn', 'غير طبيعي']].map(([k, l]) => html`<button type="button" data-f="${k}" class="${filter === k ? 'active' : ''}">${l}</button>`)}
          </div>
        </div>
        <div id="list"></div>
      </div>`);

    bindDateNav(el, d => navigate(`visits?date=${d}`));
    el.querySelector('#worklist').onclick = () => printWorklist(rows, date);
    const list = el.querySelector('#list');
    const summary = el.querySelector('#summary');

    function filtered() {
      const s = q.trim().toLowerCase();
      return rows.map((v, i) => ({ v, n: i + 1, st: visitStatus(v), abn: visitAbnormalCount(v) })).filter(({ v, st, abn }) => {
        if (filter === 'open' && !(st === 'pending' || st === 'partial')) return false;
        if (filter === 'done' && st !== 'done') return false;
        if (filter === 'verified' && st !== 'verified') return false;
        if (filter === 'abn' && !abn) return false;
        if (!s) return true;
        return normalizeName(v.patientName).includes(normalizeName(s)) || [v.familyNo, v.doctor, v.phone, sampleNo(v)].some(x => String(x || '').toLowerCase().includes(s));
      });
    }

    function draw() {
      const tests = rows.reduce((a, v) => a + (v.tests || []).length, 0);
      const open = rows.filter(v => ['pending', 'partial'].includes(visitStatus(v))).length;
      const m = rows.filter(v => v.sex === 'M').length, f = rows.filter(v => v.sex === 'F').length;
      summary.innerHTML = String(html`
        <div class="sum"><b>${num(rows.length)}</b><span>مراجع</span></div>
        <div class="sum"><b>${num(tests)}</b><span>فحص</span></div>
        <div class="sum"><b>${num(m)}</b><span>ذكور</span></div>
        <div class="sum"><b>${num(f)}</b><span>إناث</span></div>
        <div class="sum ${open ? 'warn' : ''}"><b>${num(open)}</b><span>بانتظار النتائج</span></div>`);

      const data = filtered();
      if (!rows.length) {
        list.innerHTML = String(emptyState('لا يوجد مراجعون مسجلون في هذا اليوم', can('write') ? 'اضغط «مراجع جديد» لتسجيل أول مراجع.' : '', 'list'));
        return;
      }
      if (!data.length) { list.innerHTML = String(emptyState('لا توجد نتائج مطابقة للبحث', '', 'search')); return; }
      list.innerHTML = String(html`
        <div class="table-wrap"><table class="table table-cards">
          <thead><tr><th>العينة</th><th>اسم المراجع</th><th>العمر</th><th>الجنس</th><th>الفحوصات</th><th>الطبيب</th><th>الفاحص</th><th>الحالة</th><th></th></tr></thead>
          <tbody>${data.map(({ v, st, abn }) => html`
            <tr data-id="${v.id}" class="row-link" tabindex="0">
              <td data-label="العينة" class="num-cell"><b>${sampleNo(v)}</b></td>
              <td data-label="الاسم" class="name-cell"><strong>${v.patientName}</strong><small class="muted">${fmtTime(v.createdAt)}${v.familyNo ? ` · أسرة ${v.familyNo}` : ''}</small></td>
              <td data-label="العمر" class="nw">${ageText(v.age, v.ageUnit)}</td>
              <td data-label="الجنس">${sexLabel(v.sex)}</td>
              <td data-label="الفحوصات">${testChips(v.tests, v.results, v)}</td>
              <td data-label="الطبيب">${v.doctor || '—'}</td>
              <td data-label="الفاحص">${v.resultsByName || '—'}</td>
              <td data-label="الحالة">${statusBadge(st)}${abn ? html` <span class="flag flag-a">${abn} غير طبيعي</span>` : ''}</td>
              <td class="row-actions">
                <button class="icon-btn" data-act="open" data-tip="النتائج">${icon('flask')}</button>
                <button class="icon-btn" data-act="print" data-tip="طباعة النتيجة">${icon('print')}</button>
                ${can('delete') ? html`<button class="icon-btn danger" data-act="del" data-tip="حذف">${icon('trash')}</button>` : ''}
              </td>
            </tr>`)}
          </tbody></table></div>`);
    }

    list.addEventListener('click', async e => {
      const tr = e.target.closest('tr[data-id]');
      if (!tr) return;
      const v = rows.find(r => r.id === tr.dataset.id);
      if (!v) return;
      const act = e.target.closest('[data-act]')?.dataset.act || 'open';
      if (act === 'print') return printVisit(v);
      if (act === 'del') {
        if (!(await confirmDialog(`حذف سجل المراجع «${v.patientName}» ونتائجه؟ (يستطيع مدير النظام استعادته لاحقاً)`, { danger: true, okLabel: 'حذف' }))) return;
        try { await deleteRecord('visits', v.id, v.patientName); toast('تم الحذف', 'success'); } catch (er) { toast(er.message, 'error'); }
        return;
      }
      navigate(`visit/${v.id}`);
    });

    list.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-id]')) navigate(`visit/${e.target.dataset.id}`); });

    el.querySelector('#q').addEventListener('input', debounce(e => { q = e.target.value; draw(); }, 150));
    el.querySelector('#filter').addEventListener('click', e => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      filter = b.dataset.f;
      el.querySelectorAll('#filter button').forEach(x => x.classList.toggle('active', x === b));
      draw();
    });

    return store.watch('visits', { from: date, to: date }, r => { rows = sortByCreated(r); draw(); });
  }
};
