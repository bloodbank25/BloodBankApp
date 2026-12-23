import { html, icon, toast, todayISO, monthRange, num, debounce, emptyState, openModal, confirmDialog, fmtDateTime } from '../ui.js';
import { store, can, createRecord, updateRecord, deleteRecord } from '../core.js';
import { sortByCreated } from '../stats.js';
import { normalizeName } from '../text.js';

/**
 * صفحة سجل عامة (الملاريا / فيروسات الحوامل / الغربلة)
 * cfg: { coll, title, addLabel, registerType, formHTML(d), readForm(form, d), columns, kpis(rows), searchText(r), name(r), modalSize, defaults() }
 */
export function createRegisterPage(cfg) {
  return {
    title: cfg.title,
    async render(el, { params, navigate }) {
      const ym = params.get('m') || todayISO().slice(0, 7);
      const { from, to } = monthRange(ym);
      let rows = [];
      let q = '';

      el.innerHTML = String(html`
        <div class="page-head">
          <div class="month-pick">${icon('calendar')}<input type="month" id="ym" value="${ym}" max="${todayISO().slice(0, 7)}"></div>
          <div class="page-actions">
            <a class="btn btn-ghost" href="#/registers?type=${cfg.registerType}&from=${from}&to=${to}">${icon('print')} طباعة السجل</a>
            ${can('write') ? html`<button class="btn btn-primary" id="add-btn">${icon('plus')} ${cfg.addLabel}</button>` : ''}
          </div>
        </div>
        <div class="summary-strip" id="kpis"></div>
        <div class="card">
          <div class="toolbar"><label class="search">${icon('search')}<input type="search" id="q" placeholder="بحث…"></label><span class="muted" id="count"></span></div>
          <div id="list"></div>
        </div>`);

      el.querySelector('#ym').addEventListener('change', e => e.target.value && navigate(`${cfg.route}?m=${e.target.value}`));
      const list = el.querySelector('#list');

      const draw = () => {
        el.querySelector('#kpis').innerHTML = String(cfg.kpis(rows));
        const s = q.trim().toLowerCase();
        const data = rows.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => !s || normalizeName(cfg.searchText(r)).includes(normalizeName(s)));
        el.querySelector('#count').textContent = `${num(data.length)} سجل`;
        if (!rows.length) { list.innerHTML = String(emptyState('لا توجد سجلات في هذا الشهر', can('write') ? `اضغط «${cfg.addLabel}» للإضافة.` : '', cfg.icon)); return; }
        if (!data.length) { list.innerHTML = String(emptyState('لا توجد نتائج مطابقة', '', 'search')); return; }
        list.innerHTML = String(html`<div class="table-wrap"><table class="table table-cards">
          <thead><tr><th>ت</th>${cfg.columns.map(c => html`<th>${c.label}</th>`)}<th></th></tr></thead>
          <tbody>${data.map(({ r, n }) => html`<tr class="row-link" tabindex="0" data-id="${r.id}">
            <td data-label="ت" class="num-cell">${n}</td>
            ${cfg.columns.map(c => html`<td data-label="${c.label}" class="${c.cls || ''}">${c.cell(r)}</td>`)}
            <td class="row-actions"><button class="icon-btn" data-tip="عرض / تعديل">${icon(can('write') ? 'edit' : 'eye')}</button></td>
          </tr>`)}</tbody></table></div>`);
      };

      el.querySelector('#q').addEventListener('input', debounce(e => { q = e.target.value; draw(); }, 150));
      const add = el.querySelector('#add-btn');
      if (add) add.onclick = () => openForm(null);
      list.addEventListener('click', e => {
        const tr = e.target.closest('tr[data-id]'); if (!tr) return;
        const r = rows.find(x => x.id === tr.dataset.id);
        if (r) openForm(r);
      });

      list.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-id]')) { const r = rows.find(x => x.id === e.target.dataset.id); if (r) openForm(r); } });

      async function openForm(rec) {
        const editable = can('write');
        const d = rec || (cfg.defaults ? cfg.defaults(rows) : { date: todayISO() });
        const actions = [{ label: 'إغلاق', value: null }];
        if (rec && can('delete')) actions.unshift({ label: 'حذف', value: 'delete', cls: 'btn-ghost danger' });
        if (editable) actions.push({ label: rec ? 'حفظ التعديلات' : 'حفظ', value: 'save', cls: 'btn-primary' });
        await openModal({
          title: rec ? `${cfg.title} – ${cfg.name(rec)}` : cfg.addLabel,
          size: cfg.modalSize || 'lg',
          body: String(html`<form class="modal-form" novalidate autocomplete="off"><fieldset ${editable ? '' : 'disabled'}>${cfg.formHTML(d)}</fieldset>
            ${rec ? html`<div class="audit-line">أُضيف بواسطة ${rec.createdByName || '—'} (${fmtDateTime(rec.createdAt)})${rec.updatedByName ? html` — آخر تعديل: ${rec.updatedByName} (${fmtDateTime(rec.updatedAt)})` : ''}</div>` : ''}
            <div class="form-error" role="alert"></div></form>`),
          actions,
          onOpen: m => cfg.onOpen && cfg.onOpen(m.querySelector('form'), d),
          onAction: async (val, m) => {
            const form = m.querySelector('form');
            const err = m.querySelector('.form-error');
            err.textContent = '';
            if (val === 'delete') {
              if (!(await confirmDialog(`حذف سجل «${cfg.name(rec)}»؟ (يستطيع مدير النظام استعادته لاحقاً)`, { danger: true, okLabel: 'حذف' }))) return false;
              await deleteRecord(cfg.coll, rec.id, cfg.name(rec));
              toast('تم الحذف', 'success');
              return true;
            }
            let data;
            try { data = cfg.readForm(form, d); } catch (ex) { err.textContent = ex.message; return false; }
            if (data.date > todayISO()) { err.textContent = 'لا يمكن إدخال تاريخ مستقبلي'; return false; }
            if (rec) await updateRecord(cfg.coll, rec.id, data, { summary: cfg.name(data) });
            else await createRecord(cfg.coll, data, cfg.name(data));
            toast('تم الحفظ', 'success');
            return true;
          }
        });
      }

      if (params.get('new') && can('write')) setTimeout(() => openForm(null), 50);
      const openId = params.get('open');
      if (openId) store.get(cfg.coll, openId).then(r => r && openForm(r)).catch(() => {});
      return store.watch(cfg.coll, { from, to }, r => { rows = sortByCreated(r); draw(); });
    }
  };
}

/** قراءة قيم النموذج كنص */
export function fv(form, name) {
  const el = form.elements[name];
  if (!el) return '';
  if (el instanceof RadioNodeList) return el.value || '';
  if (el.type === 'checkbox') return el.checked;
  return String(el.value || '').trim();
}
