import { html, raw, icon, esc, toast, todayISO, addDays, sexLabel, ageText, fmtDate, fmtDateTime, confirmDialog, selectOptions, $$, isValidIraqiMobile, openModal } from '../ui.js';
import { store, can, settings, createRecord, updateRecord, deleteRecord, setVerified, currentUser } from '../core.js';
import { GROUPS, PACKAGES, activeTests, getTest, flagFor, fieldFlag, refText, hasResult } from '../catalog.js';
import { visitStatus } from '../stats.js';
import { statusBadge, flagBadge, printVisit, sampleNo } from './common.js';

export default {
  title: ({ segs }) => segs[0] === 'new' ? 'تسجيل مراجع جديد' : segs[1] === 'edit' ? 'تعديل بيانات المراجع' : 'نتائج الفحوصات',
  async render(el, ctx) {
    const [id, mode] = ctx.segs;
    if (!id || id === 'new') return renderForm(el, ctx, null);
    const v = await store.get('visits', id);
    if (!v) { el.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<h4>السجل غير موجود (ربما حُذف)</h4><a class="btn btn-primary" href="#/visits">العودة للسجل اليومي</a></div></div>`; return; }
    if (mode === 'edit') return renderForm(el, ctx, v);
    return renderResults(el, ctx, v);
  }
};

// =====================================================================
//  نموذج التسجيل / التعديل
// =====================================================================
let patientCache = null;
async function recentPatients() {
  if (patientCache && Date.now() - patientCache.at < 120000) return patientCache.map;
  const rows = await store.query('visits', { from: addDays(todayISO(), -120), to: todayISO() });
  const map = new Map();
  rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(r => r.patientName && map.set(r.patientName.trim(), r));
  patientCache = { at: Date.now(), map };
  return map;
}

function renderForm(el, { navigate, params }, v) {
  if (!can('write')) { el.innerHTML = `<div class="card"><div class="empty">${icon('lock')}<h4>لا تملك صلاحية تسجيل المراجعين</h4></div></div>`; return; }
  if (v && v.verified && !can('editVerified')) { el.innerHTML = `<div class="card"><div class="empty">${icon('lock')}<h4>السجل مُصادق عليه ولا يمكن تعديله</h4></div></div>`; return; }
  const s = settings();
  const isNew = !v;
  const d = v || { date: params.get('date') || todayISO(), sex: '', ageUnit: 'y', patientType: 'opd', tests: [] };
  const selected = new Set(d.tests || []);
  const tests = activeTests();

  el.innerHTML = String(html`
  <form id="vf" class="stack" novalidate autocomplete="off">
    <div class="card">
      <div class="card-head"><h3>${icon('user')} بيانات المراجع</h3>${!isNew ? html`<span class="muted">رقم العينة: ${sampleNo(v)}</span>` : ''}</div>
      <div class="grid grid-4">
        <label class="field span-2"><span>الاسم الثلاثي <i class="req">*</i></span>
          <input name="patientName" required value="${d.patientName || ''}" list="dl-patients" placeholder="اسم المراجع الثلاثي"></label>
        <div class="field"><span>العمر <i class="req">*</i></span>
          <div class="input-group">
            <input name="age" type="number" min="0" max="130" step="any" inputmode="decimal" value="${d.age ?? ''}" required>
            <select name="ageUnit">${selectOptions([{ v: 'y', l: 'سنة' }, { v: 'm', l: 'شهر' }, { v: 'd', l: 'يوم' }], d.ageUnit || 'y')}</select>
          </div></div>
        <div class="field"><span>الجنس <i class="req">*</i></span>
          <div class="seg seg-fill" role="radiogroup">
            <label><input type="radio" name="sex" value="M" ${raw(d.sex === 'M' ? 'checked' : '')}><span>ذكر</span></label>
            <label><input type="radio" name="sex" value="F" ${raw(d.sex === 'F' ? 'checked' : '')}><span>أنثى</span></label>
          </div></div>
        <label class="field"><span>رقم الأسرة / الملف</span><input name="familyNo" value="${d.familyNo || ''}" inputmode="numeric"></label>
        <label class="field"><span>رقم الهاتف</span><input name="phone" value="${d.phone || ''}" inputmode="tel" dir="ltr" placeholder="07xxxxxxxxx"></label>
        <label class="field"><span>اسم الطبيب <i class="req">*</i></span><input name="doctor" value="${d.doctor || ''}" list="dl-doctors" placeholder="د. …" required></label>
        <div class="field"><span>نوع المراجع</span>
          <div class="seg seg-fill">
            <label><input type="radio" name="patientType" value="opd" ${raw(d.patientType !== 'ipd' ? 'checked' : '')}><span>مراجع</span></label>
            <label><input type="radio" name="patientType" value="ipd" ${raw(d.patientType === 'ipd' ? 'checked' : '')}><span>راقد</span></label>
          </div></div>
        <label class="field"><span>تاريخ التسجيل</span><input type="date" name="date" value="${d.date}" max="${todayISO()}" ${raw(can('backdate') ? '' : 'readonly')}></label>
      </div>
      <datalist id="dl-doctors">${(s.doctors || []).map(x => html`<option value="${x}">`)}</datalist>
      <datalist id="dl-patients"></datalist>
      <div class="hint" id="patient-hint"></div>
    </div>

    <div class="card">
      <div class="card-head"><h3>${icon('flask')} الفحوصات المطلوبة</h3><span class="count-pill" id="sel-count">0</span></div>
      <div class="packages">
        <span class="muted">اختيار سريع:</span>
        ${PACKAGES.map((p, i) => html`<button type="button" class="pkg" data-pkg="${i}">${p.label}</button>`)}
        <button type="button" class="pkg pkg-clear" data-clear>مسح الكل</button>
      </div>
      <label class="search search-block">${icon('search')}<input type="search" id="tsearch" placeholder="ابحث عن فحص…"></label>
      <div id="test-groups">
        ${GROUPS.map(g => {
          const list = tests.filter(t => t.group === g.key);
          if (!list.length) return '';
          return html`<div class="tgroup" data-group="${g.key}"><div class="tgroup-title">${g.label}</div><div class="chips">
            ${list.map(t => html`<label class="chip" data-search="${(t.name + ' ' + (t.ar || '') + ' ' + t.key).toLowerCase()}">
              <input type="checkbox" name="t" value="${t.key}" ${raw(selected.has(t.key) ? 'checked' : '')}>
              <span class="chip-name">${t.name}</span><span class="chip-ar">${t.ar || ''}</span></label>`)}
          </div></div>`;
        })}
      </div>
      <label class="field other-name ${selected.has('other') ? '' : 'hidden'}" id="other-wrap"><span>اسم الفحص الآخر</span><input name="otherTestName" value="${d.otherTestName || ''}" placeholder="اكتب اسم الفحص"></label>
    </div>

    <div class="card">
      <label class="field"><span>ملاحظات</span><textarea name="notes" rows="2" placeholder="اختياري">${d.notes || ''}</textarea></label>
    </div>

    <div class="form-actions sticky-actions">
      <div class="form-error" id="form-error" role="alert"></div>
      <a class="btn btn-ghost" href="${isNew ? '#/visits' : '#/visit/' + v.id}">إلغاء</a>
      ${isNew ? html`<button type="submit" class="btn btn-ghost" data-next="another">${icon('plus')} حفظ وتسجيل آخر</button>` : ''}
      <button type="submit" class="btn btn-primary" data-next="results">${icon('check')} ${isNew ? 'حفظ والانتقال للنتائج' : 'حفظ التعديلات'}</button>
    </div>
  </form>`);

  const form = el.querySelector('#vf');
  const countEl = el.querySelector('#sel-count');
  const otherWrap = el.querySelector('#other-wrap');
  const syncCount = () => {
    const n = $$('input[name=t]:checked', form).length;
    countEl.textContent = n ? `${n} فحص` : 'لم يُختر فحص';
    otherWrap.classList.toggle('hidden', !form.querySelector('input[name=t][value=other]').checked);
    $$('.chip', form).forEach(c => c.classList.toggle('on', c.querySelector('input').checked));
  };
  syncCount();
  form.addEventListener('change', e => { if (e.target.name === 't') syncCount(); });

  el.querySelector('.packages').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-clear')) $$('input[name=t]', form).forEach(i => (i.checked = false));
    else PACKAGES[+b.dataset.pkg].tests.forEach(k => { const i = form.querySelector(`input[name=t][value="${k}"]`); if (i) i.checked = true; });
    syncCount();
  });

  el.querySelector('#tsearch').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    $$('.chip', form).forEach(c => c.classList.toggle('hidden', !!q && !c.dataset.search.includes(q)));
    $$('.tgroup', form).forEach(g => g.classList.toggle('hidden', !!q && !g.querySelector('.chip:not(.hidden)')));
  });

  // اقتراح بيانات المراجعين السابقين
  const nameInput = form.elements.patientName;
  const hint = el.querySelector('#patient-hint');
  if (isNew) {
    let loaded = false;
    nameInput.addEventListener('focus', async () => {
      if (loaded) return; loaded = true;
      try {
        const map = await recentPatients();
        el.querySelector('#dl-patients').innerHTML = [...map.keys()].slice(-400).map(n => `<option value="${esc(n)}">`).join('');
      } catch (e) { /* تجاهل */ }
    });
    nameInput.addEventListener('change', async () => {
      const map = await recentPatients().catch(() => null);
      const p = map && map.get(nameInput.value.trim());
      if (!p) { hint.innerHTML = ''; return; }
      hint.innerHTML = String(html`${icon('history')} مراجع سابق (آخر زيارة ${fmtDate(p.date)}). <button type="button" class="link" id="fill-prev">تعبئة بياناته</button>`);
      hint.querySelector('#fill-prev').onclick = () => {
        for (const k of ['age', 'ageUnit', 'familyNo', 'phone']) if (p[k] != null && form.elements[k]) form.elements[k].value = p[k];
        if (p.sex) form.querySelector(`input[name=sex][value="${p.sex}"]`).checked = true;
        hint.innerHTML = '';
      };
    });
  }

  let nextAction = 'results';
  form.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => { nextAction = b.dataset.next; }));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const err = el.querySelector('#form-error');
    err.textContent = '';
    const fd = new FormData(form);
    const data = {
      patientName: String(fd.get('patientName') || '').trim().replace(/\s+/g, ' '),
      age: String(fd.get('age') || '').trim(),
      ageUnit: fd.get('ageUnit') || 'y',
      sex: fd.get('sex') || '',
      familyNo: String(fd.get('familyNo') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      doctor: String(fd.get('doctor') || '').trim(),
      patientType: fd.get('patientType') || 'opd',
      date: fd.get('date') || todayISO(),
      notes: String(fd.get('notes') || '').trim(),
      otherTestName: String(fd.get('otherTestName') || '').trim(),
      tests: fd.getAll('t')
    };
    const problems = [];
    if (!data.patientName) problems.push('اسم المراجع');
    if (data.age === '') problems.push('العمر');
    if (!data.sex) problems.push('الجنس');
    if (!data.doctor) problems.push('اسم الطبيب');
    if (!data.tests.length) problems.push('فحص واحد على الأقل');
    if (problems.length) { err.textContent = 'يرجى إكمال: ' + problems.join('، '); return; }
    if (!isValidIraqiMobile(data.phone)) { err.textContent = 'رقم الهاتف يجب أن يكون 11 رقماً ويبدأ بـ 07'; return; }
    if (data.date > todayISO()) { err.textContent = 'لا يمكن التسجيل بتاريخ مستقبلي'; return; }
    if (data.tests.includes('other') && !data.otherTestName) { err.textContent = 'اكتب اسم «الفحص الآخر»'; return; }

    const btns = $$('button[type=submit]', form);
    btns.forEach(b => (b.disabled = true));
    try {
      if (isNew) {
        const id = await createRecord('visits', { ...data, results: {}, verified: false }, data.patientName);
        patientCache = null;
        toast('تم تسجيل المراجع', 'success');
        if (nextAction === 'another') {
          form.reset();
          form.elements.date.value = data.date;
          syncCount();
          hint.innerHTML = '';
          window.scrollTo({ top: 0, behavior: 'smooth' });
          nameInput.focus();
          btns.forEach(b => (b.disabled = false));
        } else navigate(`visit/${id}`);
      } else {
        // إزالة نتائج الفحوصات التي أُلغيت
        const results = { ...(v.results || {}) };
        Object.keys(results).forEach(k => { if (!data.tests.includes(k)) delete results[k]; });
        await updateRecord('visits', v.id, { ...data, results }, { summary: data.patientName, current: v });
        toast('تم حفظ التعديلات', 'success');
        navigate(`visit/${v.id}`);
      }
    } catch (ex) {
      err.textContent = ex.message;
      btns.forEach(b => (b.disabled = false));
    }
  });
}

// =====================================================================
//  إدخال النتائج
// =====================================================================
function inputFor(name, { options, free, value, disabled, type = 'text', placeholder = '' }) {
  const dis = raw(disabled ? 'disabled' : '');
  if (options && !free) {
    return html`<select name="${name}" ${dis}><option value="">—</option>${selectOptions(options, value)}</select>`;
  }
  if (options && free) {
    const dl = 'dl-' + name.replace(/[^a-z0-9]/gi, '');
    return html`<input name="${name}" value="${value || ''}" list="${dl}" ${dis} dir="ltr" placeholder="${placeholder}"><datalist id="${dl}">${options.map(o => html`<option value="${o}">`)}</datalist>`;
  }
  return html`<input name="${name}" type="${type}" value="${value || ''}" ${dis} dir="ltr" ${raw(type === 'number' ? 'step="any" inputmode="decimal"' : '')} placeholder="${placeholder}">`;
}

function testRow(t, val, sex, disabled, v) {
  const f = flagFor(t, val, sex);
  if (t.type === 'multi') {
    return html`
    <div class="res-multi" data-test="${t.key}">
      <div class="res-multi-head">
        <div><b>${t.name}</b> <span class="muted">${t.ar || ''}</span> <span class="flag-slot">${flagBadge(f)}</span></div>
        ${t.normal && !disabled ? html`<button type="button" class="btn btn-ghost btn-sm" data-normal="${t.key}">${icon('sparkle')} تعبئة القيم الطبيعية</button>` : ''}
      </div>
      <div class="res-fields">
        ${t.fields.map(fl => {
          const fv = val ? val[fl.key] : '';
          const ff = fieldFlag(fl, fv, sex);
          return html`<label class="field field-sm ${ff ? 'fld-' + ff.toLowerCase() : ''}" data-field="${fl.key}"><span>${fl.label}${fl.unit ? html` <small class="muted" dir="ltr">${fl.unit}</small>` : ''}</span>
          ${inputFor(`r.${t.key}.${fl.key}`, { options: fl.options, free: fl.free, value: fv, disabled, type: fl.type === 'num' ? 'number' : 'text' })}
          ${fl.type === 'num' && refText(fl, sex) ? html`<small class="muted fld-ref" dir="ltr">${refText(fl, sex)}</small>` : ''}</label>`;
        })}
      </div>
      ${examinerField(t, v, disabled)}
    </div>`;
  }
  const name = t.key === 'other' ? (v.otherTestName || t.name) : t.name;
  return html`
    <div class="res-row" data-test="${t.key}">
      <div class="res-name"><b>${name}</b><span class="muted">${t.key === 'other' ? '' : (t.ar || '')}</span></div>
      <div class="res-input">
        ${t.type === 'num' ? inputFor(`r.${t.key}`, { type: 'number', value: val, disabled })
          : t.type === 'select' ? inputFor(`r.${t.key}`, { options: t.options, free: t.free, value: val, disabled })
          : inputFor(`r.${t.key}`, { options: t.suggestions, free: true, value: val, disabled })}
        ${t.unit ? html`<span class="unit">${t.unit}</span>` : ''}
      </div>
      <div class="res-ref">${refText(t, sex) ? html`<span class="muted">الطبيعي:</span> <span dir="ltr">${refText(t, sex)}</span>` : ''}</div>
      <div class="flag-slot">${flagBadge(f)}</div>
      ${examinerField(t, v, disabled)}
    </div>`;
}

/** حقل «اسم الفاحص» لكل فحص */
function examinerField(t, v, disabled) {
  const meta = (v.resultMeta || {})[t.key];
  const val = meta ? meta.byName : '';
  return html`<label class="res-exam"><span>${icon('user')} الفاحص <i class="req">*</i></span>
    <input name="ex.${t.key}" list="dl-examiners" value="${val || ''}" placeholder="اسم الفاحص" ${raw(disabled ? 'disabled' : '')}></label>`;
}

function collectResults(form, v) {
  const res = {};
  for (const k of v.tests || []) {
    const t = getTest(k);
    if (!t) { res[k] = (v.results || {})[k]; continue; }
    if (t.type === 'multi') {
      const o = {};
      for (const fl of t.fields) { const el = form.elements[`r.${k}.${fl.key}`]; o[fl.key] = el ? el.value.trim() : ''; }
      res[k] = Object.values(o).some(x => x) ? o : '';
    } else {
      const el = form.elements[`r.${k}`];
      res[k] = el ? el.value.trim() : '';
    }
  }
  return res;
}

function renderResults(el, { navigate }, initial) {
  let v = initial;
  let dirty = false;

  const draw = () => {
    const locked = (v.verified && !can('editVerified')) || !can('write');
    const st = visitStatus(v);
    const tests = (v.tests || []).map(getTest).filter(Boolean);
    const byGroup = GROUPS.map(g => ({ g, list: tests.filter(t => t.group === g.key) })).filter(x => x.list.length);
    const missing = (v.tests || []).filter(k => !getTest(k));

    el.innerHTML = String(html`
    <div class="stack">
      <div class="card patient-card">
        <div class="patient-main">
          <div class="avatar lg">${(v.patientName || '?').charAt(0)}</div>
          <div>
            <h3>${v.patientName}</h3>
            <div class="meta-line">
              <span>${ageText(v.age, v.ageUnit)}</span><span>${sexLabel(v.sex)}</span>
              ${v.familyNo ? html`<span>رقم الأسرة: ${v.familyNo}</span>` : ''}
              ${v.doctor ? html`<span>${v.doctor}</span>` : ''}
              <span>${v.patientType === 'ipd' ? 'راقد' : 'مراجع'}</span>
              <span>${fmtDate(v.date)}</span>
              <span><bdi>#${sampleNo(v)}</bdi></span>
            </div>
          </div>
          <div class="patient-status">${statusBadge(st)}</div>
        </div>
        <div class="patient-actions">
          <a class="btn btn-ghost btn-sm" href="#/visits?date=${v.date}">${icon('list')} سجل اليوم</a>
          ${!locked ? html`<a class="btn btn-ghost btn-sm" href="#/visit/${v.id}/edit">${icon('edit')} تعديل البيانات والفحوصات</a>` : ''}
          <button class="btn btn-ghost btn-sm" id="print-btn">${icon('print')} طباعة النتيجة</button>
          ${can('verify') && v.verified ? html`<button class="btn btn-ghost btn-sm" id="unverify-btn">${icon('x')} إلغاء المصادقة</button>` : ''}
          ${can('delete') ? html`<button class="btn btn-ghost btn-sm danger" id="del-btn">${icon('trash')} حذف</button>` : ''}
        </div>
        <div class="audit-line">
          سُجّل بواسطة ${v.createdByName || '—'} (${fmtDateTime(v.createdAt)})
          ${v.resultsByName ? html` — النتائج: ${v.resultsByName} (${fmtDateTime(v.resultsAt)})` : ''}
          ${v.verified ? html` — صادق عليها: ${v.verifiedByName} (${fmtDateTime(v.verifiedAt)})` : ''}
        </div>
      </div>

      ${v.verified ? html`<div class="banner ok">${icon('checkCircle')} النتائج مُصادق عليها${locked ? ' ولا يمكن تعديلها إلا من مسؤول المختبر' : ''}.</div>` : ''}
      ${!can('write') ? html`<div class="banner">${icon('eye')} وضع الاطلاع فقط.</div>` : ''}

      <form id="rf" class="stack" novalidate autocomplete="off">
        <datalist id="dl-examiners">${examinerNames(v).map(n => html`<option value="${n}">`)}</datalist>
        ${byGroup.map(({ g, list }) => html`
          <div class="card">
            <div class="card-head"><h3>${g.label}</h3></div>
            <div class="res-list">${list.map(t => testRow(t, (v.results || {})[t.key], v.sex, locked, v))}</div>
          </div>`)}
        ${missing.length ? html`<div class="banner warn">${icon('alert')} فحوصات غير موجودة في الدليل: ${missing.join('، ')}</div>` : ''}
        ${v.notes ? html`<div class="card"><b>ملاحظات:</b> ${v.notes}</div>` : ''}
        ${!locked ? html`
          <div class="form-actions sticky-actions">
            <span class="muted save-state" id="save-state"></span>
            <button type="submit" class="btn btn-primary" data-verify="0">${icon('check')} حفظ النتائج</button>
            ${can('verify') ? html`<button type="submit" class="btn btn-success" data-verify="1">${icon('checkCircle')} حفظ ومصادقة</button>` : ''}
          </div>` : ''}
      </form>
    </div>`);
    bind(locked);
  };

  const bind = locked => {
    const form = el.querySelector('#rf');
    el.querySelector('#print-btn').onclick = () => {
      if (dirty && !locked) toast('تنبيه: توجد تغييرات غير محفوظة – ستُطبع النتائج المحفوظة فقط', 'warn');
      printVisit(v);
    };
    const del = el.querySelector('#del-btn');
    if (del) del.onclick = async () => {
      if (!(await confirmDialog(`حذف سجل «${v.patientName}» ونتائجه نهائياً؟`, { danger: true, okLabel: 'حذف' }))) return;
      try { await deleteRecord('visits', v.id, v.patientName); toast('تم الحذف', 'success'); navigate(`visits?date=${v.date}`); } catch (e) { toast(e.message, 'error'); }
    };
    const unv = el.querySelector('#unverify-btn');
    if (unv) unv.onclick = async () => {
      try { await setVerified('visits', v, false); v = { ...v, verified: false, verifiedByName: '' }; toast('أُلغيت المصادقة', 'success'); draw(); } catch (e) { toast(e.message, 'error'); }
    };
    if (locked) return;

    const updateFlags = target => {
      const row = target.closest('[data-test]');
      if (!row) return;
      const t = getTest(row.dataset.test);
      const val = collectResults(form, { tests: [t.key], results: v.results })[t.key];
      row.querySelector('.flag-slot').innerHTML = String(flagBadge(flagFor(t, val, v.sex)));
      row.classList.toggle('abn', !!flagFor(t, val, v.sex));
      if (t.type === 'multi') for (const fl of t.fields) {
        const lab = row.querySelector(`[data-field="${fl.key}"]`);
        const ff = fieldFlag(fl, val ? val[fl.key] : '', v.sex);
        if (lab) { lab.classList.toggle('fld-h', ff === 'H'); lab.classList.toggle('fld-l', ff === 'L'); }
      }
      // اسم الفاحص: يُقترح اسم المستخدم الحالي عند إدخال نتيجة
      const ex = form.elements['ex.' + t.key];
      if (ex && !ex.value && hasResult(val) && !target.name.startsWith('ex.')) ex.value = currentUser().fullName;
    };
    form.addEventListener('input', e => { dirty = true; el.querySelector('#save-state').textContent = 'تغييرات غير محفوظة'; updateFlags(e.target); });
    form.addEventListener('change', e => updateFlags(e.target));
    $$('[data-test]', form).forEach(r => { const t = getTest(r.dataset.test); r.classList.toggle('abn', !!flagFor(t, (v.results || {})[t.key], v.sex)); });

    form.addEventListener('click', e => {
      const b = e.target.closest('[data-normal]'); if (!b) return;
      const t = getTest(b.dataset.normal);
      for (const [k, val] of Object.entries(t.normal)) {
        const inp = form.elements[`r.${t.key}.${k}`];
        if (inp && !inp.value) inp.value = val;
      }
      dirty = true;
      updateFlags(b);
    });

    let verifyFlag = '0';
    $$('button[type=submit]', form).forEach(b => b.addEventListener('click', () => { verifyFlag = b.dataset.verify; }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const results = collectResults(form, v);
      const u = currentUser();
      const filled = Object.values(results).filter(hasResult).length;

      // اسم الفاحص إلزامي لكل فحص له نتيجة
      const now = Date.now();
      const prevMeta = v.resultMeta || {};
      const resultMeta = {};
      const missingEx = [];
      $$('.res-exam', form).forEach(l => l.classList.remove('invalid'));
      for (const k of v.tests || []) {
        if (!hasResult(results[k])) continue;
        const exEl = form.elements['ex.' + k];
        const name = exEl ? exEl.value.trim().replace(/\s+/g, ' ') : '';
        if (!name) { missingEx.push((getTest(k) || {}).name || k); if (exEl) exEl.closest('.res-exam').classList.add('invalid'); continue; }
        const prev = prevMeta[k] || {};
        const changed = prev.byName !== name || JSON.stringify((v.results || {})[k]) !== JSON.stringify(results[k]);
        resultMeta[k] = { byName: name, by: name === u.fullName ? u.uid : (prev.byName === name ? prev.by || '' : ''), at: changed ? now : (prev.at || now), enteredBy: changed ? u.fullName : (prev.enteredBy || u.fullName) };
      }
      if (missingEx.length) { toast('اكتب اسم الفاحص للفحوصات: ' + missingEx.join('، '), 'error', 6000); return; }

      if (verifyFlag === '1' && filled < (v.tests || []).length) {
        if (!(await confirmDialog('بعض الفحوصات بلا نتائج. هل تريد المصادقة رغم ذلك؟', { okLabel: 'مصادقة' }))) return;
      }
      let verifierName = '';
      if (verifyFlag === '1') {
        verifierName = await askVerifier(v);
        if (!verifierName) return;
      }
      const btns = $$('button[type=submit]', form); btns.forEach(b => (b.disabled = true));
      try {
        const examiners = [...new Set(Object.values(resultMeta).map(m => m.byName))];
        const patch = { results, resultMeta, resultsBy: u.uid, resultsByName: examiners.join('، ') || u.fullName, resultsAt: now };
        await updateRecord('visits', v.id, patch, { action: 'results', summary: `${v.patientName} – الفاحص: ${patch.resultsByName}`, current: v });
        v = { ...v, ...patch };
        if (verifyFlag === '1') {
          await setVerified('visits', v, true, verifierName);
          v = { ...v, verified: true, verifiedByName: verifierName, verifiedAt: Date.now() };
        }
        dirty = false;
        toast(verifyFlag === '1' ? 'تم حفظ النتائج والمصادقة عليها' : 'تم حفظ النتائج', 'success');
        draw();
      } catch (ex) { toast(ex.message, 'error'); btns.forEach(b => (b.disabled = false)); }
    });
  };

  draw();
  const onLeave = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onLeave);
  return () => window.removeEventListener('beforeunload', onLeave);
}

/** أسماء الفاحصين المقترحة: المستخدم الحالي + القائمة في الإعدادات + من سجّل سابقاً */
function examinerNames(v) {
  const names = new Set();
  const u = currentUser();
  if (u) names.add(u.fullName);
  (settings().examiners || []).forEach(n => n && names.add(n));
  Object.values(v.resultMeta || {}).forEach(m => m && m.byName && names.add(m.byName));
  return [...names];
}

/** طلب اسم المُصادِق (إلزامي) */
async function askVerifier(v) {
  const u = currentUser();
  const s = settings();
  const names = [...new Set([u.fullName, s.labHead, ...(s.examiners || [])].filter(Boolean))];
  return openModal({
    title: 'المصادقة على النتائج',
    body: String(html`<form novalidate>
      <p class="muted">سيظهر اسم المُصادِق في تقرير النتيجة المطبوع.</p>
      <label class="field"><span>اسم المُصادِق <i class="req">*</i></span>
        <input name="verifier" list="dl-verifiers" value="${u.fullName}"></label>
      <datalist id="dl-verifiers">${names.map(n => html`<option value="${n}">`)}</datalist>
      <div class="form-error" role="alert"></div></form>`),
    actions: [{ label: 'إلغاء', value: null }, { label: 'مصادقة', value: 'ok', cls: 'btn-success' }],
    onAction: (val, m) => {
      const name = m.querySelector('input[name=verifier]').value.trim().replace(/\s+/g, ' ');
      if (!name) { m.querySelector('.form-error').textContent = 'اكتب اسم المُصادِق'; return false; }
      return name;
    }
  });
}
