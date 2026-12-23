import { html, raw, icon, toast, todayISO, addDays, sexLabel, ageText, fmtDate, fmtDateTime, confirmDialog, selectOptions, $$, isValidIraqiMobile, openModal, setLeaveGuard } from '../ui.js';
import { store, can, settings, saveSettings, createRecord, updateRecord, deleteRecord, setVerified, currentUser, searchPatients, previousVisits } from '../core.js';
import { GROUPS, PACKAGES, allTests, getTest, flagFor, fieldFlag, fieldIsAbnormal, refText, hasResult, resultText, parseNum, latinDigits, implausible, visitCriticals, cbcNotes, isComplete, missingFields, testLabel, ageInYears } from '../catalog.js';
import { visitStatus } from '../stats.js';
import { statusBadge, flagBadge, printVisit, printLabel, sampleNo, typeahead } from './common.js';
import { canPdf } from '../print.js';
import { normalizeName } from '../text.js';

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
/** أشخاص مختلفون من نتائج البحث (أحدث زيارة لكل شخص) */
async function findPeople(q) {
  const seen = new Map();
  for (const r of await searchPatients(q, 120)) {
    if (r.coll !== 'visits') continue;
    const key = normalizeName(r.patientName) + '|' + (r.familyNo || r.phone || '');
    if (!seen.has(key)) seen.set(key, { ...r, visits: 1 }); else seen.get(key).visits++;
  }
  return [...seen.values()].slice(0, 7);
}
/** العمر اليوم محسوباً من العمر في زيارة سابقة */
function ageNow(p) {
  if (p.ageUnit && p.ageUnit !== 'y') return null; // الرضيع: يُسأل عن عمره من جديد
  const years = Math.floor((new Date(todayISO()) - new Date(p.date)) / (365.25 * 86400000));
  return Number(p.age) + Math.max(0, years);
}

function renderForm(el, { navigate, params }, v) {
  if (!can('write')) { el.innerHTML = `<div class="card"><div class="empty">${icon('lock')}<h4>لا تملك صلاحية تسجيل المراجعين</h4></div></div>`; return; }
  if (v && v.verified && !can('editVerified')) { el.innerHTML = `<div class="card"><div class="empty">${icon('lock')}<h4>السجل مُصادق عليه ولا يمكن تعديله</h4></div></div>`; return; }
  const s = settings();
  const isNew = !v;
  const d = v || { date: params.get('date') || todayISO(), sex: '', ageUnit: 'y', patientType: 'opd', tests: [] };
  const selected = new Set(d.tests || []);
  const tests = allTests().filter(t => !t.hidden || selected.has(t.key));
  const packages = [...PACKAGES, ...(s.packages || [])];

  el.innerHTML = String(html`
  <form id="vf" class="stack" novalidate autocomplete="off">
    <div class="card">
      <div class="card-head"><h3>${icon('user')} بيانات المراجع</h3>${!isNew ? html`<span class="muted">رقم العينة: ${sampleNo(v)}</span>` : ''}</div>
      <div class="grid grid-4">
        <label class="field span-2"><span>الاسم الثلاثي <i class="req">*</i></span>
          <input name="patientName" required autofocus value="${d.patientName || ''}" placeholder="اكتب الاسم الثلاثي (يظهر المراجعون السابقون أثناء الكتابة)"></label>
        <div class="field"><span>العمر <i class="req">*</i></span>
          <div class="input-group">
            <input name="age" type="text" inputmode="decimal" value="${d.age ?? ''}" required>
            <select name="ageUnit">${selectOptions([{ v: 'y', l: 'سنة' }, { v: 'm', l: 'شهر' }, { v: 'd', l: 'يوم' }], d.ageUnit || 'y')}</select>
          </div></div>
        <div class="field"><span>الجنس <i class="req">*</i></span>
          <div class="seg seg-fill" role="radiogroup">
            <label><input type="radio" name="sex" value="M" ${raw(d.sex === 'M' ? 'checked' : '')}><span>ذكر</span></label>
            <label><input type="radio" name="sex" value="F" ${raw(d.sex === 'F' ? 'checked' : '')}><span>أنثى</span></label>
          </div>
          <label class="check hidden" id="preg-wrap"><input type="checkbox" name="pregnant" value="1" ${raw(d.pregnant ? 'checked' : '')}> <span>حامل</span></label></div>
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
      <div class="hint" id="patient-hint"></div>
    </div>

    <div class="card">
      <div class="card-head"><h3>${icon('flask')} الفحوصات المطلوبة</h3><span class="count-pill" id="sel-count">0</span></div>
      <div class="packages">
        <span class="muted">اختيار سريع:</span>
        ${packages.map((p, i) => html`<button type="button" class="pkg" data-pkg="${i}">${p.label}</button>`)}
        <button type="button" class="pkg pkg-clear" data-clear>مسح الكل</button>
        ${can('settings') ? html`<button type="button" class="pkg pkg-clear" data-savepkg data-tip="يضيف الفحوصات المختارة الآن زراً جاهزاً للاختيار السريع">+ حفظ الاختيار كحزمة</button>` : ''}
      </div>
      <label class="search search-block">${icon('search')}<input type="search" id="tsearch" placeholder="ابحث عن فحص ثم اضغط Enter لاختياره…"></label>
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
      ${isNew ? html`<button type="submit" class="btn btn-ghost" data-next="another" data-save-next>${icon('plus')} حفظ وتسجيل آخر <kbd>Ctrl+Enter</kbd></button>` : ''}
      <button type="submit" class="btn btn-primary" data-next="results" data-save>${icon('check')} ${isNew ? 'حفظ والانتقال للنتائج' : 'حفظ التعديلات'} <kbd>F9</kbd></button>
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
  const pregWrap = el.querySelector('#preg-wrap');
  const syncPreg = () => {
    const a = ageInYears({ age: form.elements.age.value, ageUnit: form.elements.ageUnit.value });
    const show = form.elements.sex.value === 'F' && (a == null || (a >= 12 && a <= 55));
    pregWrap.classList.toggle('hidden', !show);
    if (!show) form.elements.pregnant.checked = false;
  };
  syncPreg();
  let dirty = false;
  form.addEventListener('input', e => { if (e.target.id !== 'tsearch') dirty = true; });
  form.addEventListener('change', e => { if (e.target.name === 't') syncCount(); if (['sex', 'age', 'ageUnit'].includes(e.target.name)) syncPreg(); });

  el.querySelector('.packages').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-savepkg')) {
      const keys = $$('input[name=t]:checked', form).map(i => i.value).filter(k => k !== 'other');
      if (!keys.length) { toast('اختر الفحوصات أولاً ثم احفظها كحزمة', 'warn'); return; }
      const name = await openModal({
        title: 'حزمة اختيار سريع جديدة',
        body: String(html`<form novalidate><p class="muted" dir="ltr">${keys.map(testLabel).join(' + ')}</p><label class="field"><span>اسم الحزمة</span><input name="label" maxlength="30"></label><div class="form-error" role="alert"></div></form>`),
        actions: [{ label: 'إلغاء', value: null }, { label: 'حفظ', value: 'ok', cls: 'btn-primary' }],
        onAction: (x, m) => { const n = m.querySelector('input').value.trim(); if (!n) throw new Error('اكتب اسم الحزمة'); return n; }
      });
      if (!name) return;
      try {
        await saveSettings({ packages: [...(settings().packages || []).filter(p => p.label !== name), { label: name, tests: keys }] });
        packages.push({ label: name, tests: keys });
        b.previousElementSibling.insertAdjacentHTML('beforebegin', String(html`<button type="button" class="pkg" data-pkg="${packages.length - 1}">${name}</button>`));
        toast('حُفظت الحزمة', 'success');
      } catch (ex) { toast(ex.message, 'error'); }
      return;
    }
    if (b.hasAttribute('data-clear')) $$('input[name=t]', form).forEach(i => (i.checked = false));
    else packages[+b.dataset.pkg].tests.forEach(k => { const i = form.querySelector(`input[name=t][value="${k}"]`); if (i) i.checked = true; });
    dirty = true;
    syncCount();
  });

  const tsearch = el.querySelector('#tsearch');
  const filterTests = () => {
    const q = tsearch.value.trim().toLowerCase();
    $$('.chip', form).forEach(c => c.classList.toggle('hidden', !!q && !c.dataset.search.includes(q)));
    $$('.tgroup', form).forEach(g => g.classList.toggle('hidden', !!q && !g.querySelector('.chip:not(.hidden)')));
  };
  tsearch.addEventListener('input', filterTests);
  // Enter: في البحث يختار أول فحص ظاهر، وفي بقية الخانات ينتقل للخانة التالية (الحفظ بـ F9)
  form.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.ctrlKey || e.defaultPrevented || !e.target.matches('input,select')) return;
    e.preventDefault();
    if (e.target === tsearch) {
      const q = tsearch.value.trim().toLowerCase();
      if (!q) return;
      const vis = $$('.chip:not(.hidden)', form);
      const hit = vis.find(c => c.querySelector('input').value === q || c.querySelector('.chip-name').textContent.toLowerCase() === q) || vis[0];
      if (hit) { hit.querySelector('input').checked = true; dirty = true; syncCount(); toast(`اختير: ${hit.querySelector('.chip-name').textContent}`, 'success', 1200); }
      else toast('لا يوجد فحص بهذا الاسم', 'warn');
      tsearch.value = ''; filterTests();
      return;
    }
    const f = $$('input:not([type=hidden]):not([readonly]),select,textarea', form).filter(x => x.offsetParent !== null && (x.type !== 'radio' || x.checked || !form.querySelector(`input[name=${x.name}]:checked`)));
    const at = f.indexOf(e.target);
    let n = f[at + 1];
    while (n && n.type === 'radio' && n.name === e.target.name) n = f[f.indexOf(n) + 1];
    if (n && n.name !== 't') n.focus(); else tsearch.focus();
  });

  // المراجعون السابقون: الاختيار يملأ البيانات كلها
  const nameInput = form.elements.patientName;
  const hint = el.querySelector('#patient-hint');
  if (isNew) typeahead(nameInput, {
    fetch: findPeople,
    row: p => html`<b>${p.patientName}</b><span>${ageText(p.age, p.ageUnit)} · ${sexLabel(p.sex)}${p.familyNo ? ` · أسرة ${p.familyNo}` : ''}</span><small>آخر زيارة ${fmtDate(p.date)}${p.visits > 1 ? ` · ${p.visits} زيارات` : ''}</small>`,
    onPick: p => {
      const a = ageNow(p);
      nameInput.value = p.patientName;
      form.elements.age.value = a == null || isNaN(a) ? '' : a;
      form.elements.ageUnit.value = 'y';
      for (const k of ['familyNo', 'phone', 'doctor']) if (p[k] && !form.elements[k].value) form.elements[k].value = p[k];
      const r = p.sex && form.querySelector(`input[name=sex][value="${p.sex}"]`); if (r) r.checked = true;
      syncPreg();
      dirty = true;
      hint.innerHTML = String(html`${icon('history')} مراجع سابق، آخر زيارة ${fmtDate(p.date)}. <a class="link" href="#/history/${p.id}">عرض نتائجه السابقة</a>`);
      (form.elements.age.value ? tsearch : form.elements.age).focus();
    }
  });

  let nextAction = 'results';
  form.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => { nextAction = b.dataset.next; }));
  let saving = false;
  const save = async () => {
    if (saving) return false;
    const err = el.querySelector('#form-error');
    err.textContent = '';
    $$('.invalid', form).forEach(x => x.classList.remove('invalid'));
    const fd = new FormData(form);
    const data = {
      patientName: String(fd.get('patientName') || '').trim().replace(/\s+/g, ' '),
      age: latinDigits(fd.get('age') || '').trim().replace(/[,٫]/g, '.'),
      ageUnit: fd.get('ageUnit') || 'y',
      sex: fd.get('sex') || '',
      pregnant: fd.get('sex') === 'F' && fd.get('pregnant') === '1',
      familyNo: latinDigits(fd.get('familyNo') || '').trim(),
      phone: latinDigits(fd.get('phone') || '').replace(/[\s-]/g, ''),
      doctor: String(fd.get('doctor') || '').trim(),
      patientType: fd.get('patientType') || 'opd',
      date: fd.get('date') || todayISO(),
      notes: String(fd.get('notes') || '').trim(),
      otherTestName: String(fd.get('otherTestName') || '').trim(),
      tests: fd.getAll('t')
    };
    const bad = (msg, name) => {
      err.textContent = msg;
      const f = form.elements[name] instanceof RadioNodeList ? form.elements[name][0] : form.elements[name];
      if (f) { (f.closest('.field') || f).classList.add('invalid'); f.focus(); }
      return false;
    };
    const problems = [];
    if (!data.patientName) problems.push(['اسم المراجع', 'patientName']);
    if (data.age === '') problems.push(['العمر', 'age']);
    if (!data.sex) problems.push(['الجنس', 'sex']);
    if (!data.doctor) problems.push(['اسم الطبيب', 'doctor']);
    if (!data.tests.length) problems.push(['فحص واحد على الأقل', 'tsearch']);
    if (problems.length) { bad('يرجى إكمال: ' + problems.map(x => x[0]).join('، '), problems[0][1]); if (problems[0][1] === 'tsearch') tsearch.focus(); return false; }
    const years = ageInYears(data);
    if (!/^\d+(\.\d+)?$/.test(data.age) || years > 120) return bad('العمر غير صحيح', 'age');
    if (!isValidIraqiMobile(data.phone)) return bad('رقم الهاتف يجب أن يكون 11 رقماً ويبدأ بـ 07', 'phone');
    if (data.date > todayISO()) return bad('لا يمكن التسجيل بتاريخ مستقبلي', 'date');
    if (data.tests.includes('other') && !data.otherTestName) return bad('اكتب اسم «الفحص الآخر»', 'otherTestName');

    saving = true;
    try {
      if (isNew) {
        const twin = (await store.query('visits', { from: data.date, to: data.date })).find(x => normalizeName(x.patientName) === normalizeName(data.patientName) && x.sex === data.sex);
        if (twin && !(await confirmDialog(`«${twin.patientName}» مسجّل في هذا اليوم برقم عينة ${sampleNo(twin)} (${(twin.tests || []).map(testLabel).join('، ')}). هل هو تسجيل جديد فعلاً؟`, { okLabel: 'نعم، تسجيل جديد' }))) { saving = false; return false; }
      } else {
        const lost = Object.keys(v.results || {}).filter(k => !data.tests.includes(k) && hasResult(v.results[k]));
        if (lost.length && !(await confirmDialog(`أزلت فحوصات لها نتائج محفوظة: ${lost.map(testLabel).join('، ')}. ستُحذف نتائجها. هل تريد المتابعة؟`, { danger: true, okLabel: 'حذف النتائج والمتابعة' }))) { saving = false; return false; }
      }
    } catch (ex) { saving = false; return bad(ex.message); }

    const btns = $$('button[type=submit]', form);
    btns.forEach(b => (b.disabled = true));
    try {
      if (isNew) {
        const id = await createRecord('visits', { ...data, results: {}, verified: false }, data.patientName);
        dirty = false;
        const rec = await store.get('visits', id).catch(() => null);
        toast(rec && rec.serial ? `تم تسجيل المراجع – رقم العينة ${rec.serial}` : 'تم تسجيل المراجع', 'success', 6000);
        if (nextAction === 'another') {
          form.reset();
          form.elements.date.value = data.date;
          form.elements.doctor.value = data.doctor;
          syncCount(); filterTests(); syncPreg();
          hint.innerHTML = rec ? String(html`${icon('checkCircle')} آخر تسجيل: <b>${rec.patientName}</b> – رقم العينة <b class="big-no">${sampleNo(rec)}</b> <button type="button" class="link" id="last-label">طباعة ملصق الأنبوب</button>`) : '';
          const lb = hint.querySelector('#last-label'); if (lb) lb.onclick = () => printLabel(rec);
          window.scrollTo({ top: 0 });
          nameInput.focus();
          btns.forEach(b => (b.disabled = false));
        } else if (nextAction !== 'stay') navigate(`visit/${id}`);
      } else {
        const r = await updateRecord('visits', v.id, { ...data, results: {}, resultMeta: {} }, { summary: data.patientName, current: v, merge: ['results', 'resultMeta'] });
        dirty = false;
        toast(v.verified && r && !r.verified ? 'تم حفظ التعديلات. أُلغيت المصادقة لأن بيانات النتيجة تغيّرت، ويجب المصادقة من جديد' : 'تم حفظ التعديلات', v.verified && r && !r.verified ? 'warn' : 'success', 6000);
        if (nextAction !== 'stay') navigate(`visit/${v.id}`);
      }
      saving = false;
      return true;
    } catch (ex) {
      saving = false;
      err.textContent = ex.message;
      btns.forEach(b => (b.disabled = false));
      return false;
    }
  };
  form.addEventListener('submit', e => { e.preventDefault(); save(); });
  setLeaveGuard({ dirty: () => dirty, save: async () => { nextAction = 'stay'; return save(); } });
  return () => setLeaveGuard(null);
}

// =====================================================================
//  إدخال النتائج
// =====================================================================
function inputFor(name, { options, free, value, disabled, num = false, placeholder = '' }) {
  const dis = raw(disabled ? 'disabled' : '');
  if (options && !free) {
    // قيمة قديمة غير موجودة في القائمة تبقى ظاهرة ولا تُفقد عند الحفظ
    const list = value && !options.includes(value) ? [value, ...options] : options;
    return html`<select name="${name}" ${dis}><option value="">—</option>${selectOptions(list, value)}</select>`;
  }
  if (options && free) {
    const dl = 'dl-' + name.replace(/[^a-z0-9]/gi, '');
    return html`<input name="${name}" value="${value || ''}" list="${dl}" ${dis} dir="ltr" placeholder="${placeholder}"><datalist id="${dl}">${options.map(o => html`<option value="${o}">`)}</datalist>`;
  }
  return html`<input name="${name}" type="text" value="${value || ''}" ${dis} dir="ltr" ${raw(num ? 'inputmode="decimal" data-num autocomplete="off"' : '')} placeholder="${placeholder}">`;
}

/** النتيجة السابقة للمقارنة: { value, date } */
function prevOf(prev, key, field) {
  for (const p of prev) {
    const r = (p.results || {})[key];
    const x = field ? r && r[field] : resultText(getTest(key), r);
    if (x) return { value: x, date: p.date };
  }
  return null;
}
const prevText = (p, now) => {
  if (!p) return '';
  const a = parseNum(p.value), b = parseNum(now);
  const jump = Number.isFinite(a.n) && Number.isFinite(b.n) && a.n && Math.abs(b.n - a.n) / Math.abs(a.n) >= 0.3;
  return html`<small class="prev ${jump ? 'jump' : ''}" data-prev="${p.value}">السابق: <b dir="ltr">${p.value}</b> (${fmtDate(p.date)})</small>`;
};

function testRow(t, val, disabled, v, prev) {
  const f = flagFor(t, val, v);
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
          const ref = refText(fl, v);
          return html`<label class="field field-sm" data-field="${fl.key}"><span>${fl.label}${fl.unit ? html` <small class="muted" dir="ltr">${fl.unit}</small>` : ''}</span>
          ${inputFor(`r.${t.key}.${fl.key}`, { options: fl.options, free: fl.free, value: fv, disabled, num: fl.type === 'num' })}
          ${ref ? html`<small class="muted fld-ref" dir="${/[\u0600-\u06ff]/.test(ref) ? 'rtl' : 'ltr'}">${ref}</small>` : ''}${prevText(prevOf(prev, t.key, fl.key), fv)}</label>`;
        })}
      </div>
      <div class="res-notes"></div>
      ${examinerField(t, v, disabled)}
    </div>`;
  }
  const name = t.key === 'other' ? (v.otherTestName || t.name) : t.name;
  const ref = refText(t, v);
  return html`
    <div class="res-row" data-test="${t.key}">
      <div class="res-name"><b>${name}</b><span class="muted">${t.key === 'other' ? '' : (t.ar || '')}</span></div>
      <div class="res-input">
        ${t.type === 'num' ? inputFor(`r.${t.key}`, { num: true, value: val, disabled })
          : t.type === 'select' ? inputFor(`r.${t.key}`, { options: t.options, free: t.free, value: val, disabled })
          : inputFor(`r.${t.key}`, { options: t.suggestions, free: true, value: val, disabled })}
        ${t.unit ? html`<span class="unit">${t.unit}</span>` : ''}
      </div>
      <div class="res-ref">${ref ? html`<span class="muted">الطبيعي:</span> <span dir="${/[\u0600-\u06ff]/.test(ref) ? 'rtl' : 'ltr'}">${ref}</span>` : ''}${prevText(prevOf(prev, t.key), val)}</div>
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

/** قراءة النتائج من الشاشة. الأرقام غير الصحيحة تُعاد في errors ولا تُحفظ ولا تُغيَّر بصمت */
function readResults(form, v, keys = v.tests || []) {
  const results = {}, errors = [];
  const read = (name, isNum, label) => {
    const el = form.elements[name];
    if (!el) return undefined;
    const lab = el.closest('.field, .res-row');
    lab && lab.classList.remove('invalid');
    const s = el.value.trim();
    if (!isNum || !s) return s;
    const p = parseNum(s);
    if (p.error) { errors.push({ el, label, msg: `${label}: ${p.error} («${s}»)` }); lab && lab.classList.add('invalid'); return s; }
    return p.text;
  };
  for (const k of keys) {
    const t = getTest(k);
    if (!t) { results[k] = (v.results || {})[k]; continue; }
    if (t.type === 'multi') {
      const o = {};
      for (const fl of t.fields) o[fl.key] = read(`r.${k}.${fl.key}`, fl.type === 'num', `${t.name} – ${fl.label}`) || '';
      results[k] = Object.values(o).some(x => x) ? o : '';
    } else results[k] = read(`r.${k}`, t.type === 'num', t.name) || '';
  }
  return { results, errors };
}
const sameRes = (a, b) => {
  const n = x => x && typeof x === 'object' ? JSON.stringify(Object.entries(x).filter(([, y]) => y).sort()) : JSON.stringify(x || '');
  return n(a) === n(b);
};

function renderResults(el, { navigate, isCurrent }, initial) {
  let v = initial;
  let dirty = false;
  let prev = [];
  let saveFn = null;

  const draw = () => {
    const locked = (v.verified && !can('editVerified')) || !can('write');
    const st = visitStatus(v);
    const tests = (v.tests || []).map(getTest).filter(Boolean);
    const byGroup = GROUPS.map(g => ({ g, list: tests.filter(t => t.group === g.key) })).filter(x => x.list.length);
    const missing = (v.tests || []).filter(k => !getTest(k));
    const crit = visitCriticals(v);
    const cn = v.criticalNotice;
    const told = cn && crit.every(c => (cn.values || []).includes(`${c.label} ${c.value}`));

    el.innerHTML = String(html`
    <div class="stack">
      <div class="card patient-card">
        <div class="patient-main">
          <div class="sample-no" data-tip="رقم العينة"><small>عينة</small><b class="${String(sampleNo(v)).length > 4 ? 'long' : ''}">${sampleNo(v)}</b></div>
          <div>
            <h3>${v.patientName}</h3>
            <div class="meta-line">
              <span>${ageText(v.age, v.ageUnit)}</span><span>${sexLabel(v.sex)}${v.pregnant ? ' (حامل)' : ''}</span>
              ${v.familyNo ? html`<span>رقم الأسرة: ${v.familyNo}</span>` : ''}
              ${v.doctor ? html`<span>${v.doctor}</span>` : ''}
              <span>${v.patientType === 'ipd' ? 'راقد' : 'مراجع'}</span>
              <span>${fmtDate(v.date)}</span>
            </div>
          </div>
          <div class="patient-status">${statusBadge(st)}</div>
        </div>
        <div class="patient-actions">
          <a class="btn btn-ghost btn-sm" href="#/visits?date=${v.date}">${icon('list')} سجل اليوم</a>
          <a class="btn btn-ghost btn-sm" href="#/history/${v.id}">${icon('history')} النتائج السابقة${prev.length ? ` (${prev.length})` : ''}</a>
          ${!locked ? html`<a class="btn btn-ghost btn-sm" href="#/visit/${v.id}/edit">${icon('edit')} تعديل البيانات والفحوصات</a>` : ''}
          <button class="btn btn-ghost btn-sm" id="print-btn" data-print>${icon('print')} طباعة النتيجة</button>
          ${canPdf() ? html`<button class="btn btn-ghost btn-sm" id="pdf-btn">${icon('file')} PDF</button>` : ''}
          <button class="btn btn-ghost btn-sm" id="label-btn">${icon('tag')} ملصق الأنبوب</button>
          ${can('verify') && v.verified ? html`<button class="btn btn-ghost btn-sm" id="unverify-btn">${icon('x')} إلغاء المصادقة</button>` : ''}
          ${can('delete') ? html`<button class="btn btn-ghost btn-sm danger" id="del-btn">${icon('trash')} حذف</button>` : ''}
        </div>
        <div class="audit-line">
          سُجّل بواسطة ${v.createdByName || '—'} (${fmtDateTime(v.createdAt)})
          ${v.resultsByName ? html` — النتائج: ${v.resultsByName} (${fmtDateTime(v.resultsAt)})` : ''}
          ${v.verified ? html` — صادق عليها: ${v.verifiedByName} (${fmtDateTime(v.verifiedAt)})` : v.amendedAt ? html` — عُدّلت بعد المصادقة: ${v.amendedByName} (${fmtDateTime(v.amendedAt)})` : ''}
        </div>
      </div>

      ${crit.length ? html`<div class="banner ${told ? 'warn' : 'danger'}">${icon('alert')}<div><b>قيم حرجة:</b> ${crit.map(c => html`<bdi dir="ltr">${c.label} = ${c.value} ${c.unit}</bdi>  `)}
        ${told ? html`<br>أُبلغ: <b>${cn.to}</b> في ${fmtDateTime(cn.at)} بواسطة ${cn.byName}` : html`<br>يجب إبلاغ الطبيب فوراً. ${can('write') ? html`<button type="button" class="btn btn-danger btn-sm" id="crit-btn">تسجيل الإبلاغ</button>` : ''}`}</div></div>` : ''}
      ${v.verified ? html`<div class="banner ok">${icon('checkCircle')}<div>النتائج مُصادق عليها${locked ? ' ولا يمكن تعديلها إلا من مسؤول المختبر' : '. تعديل أي نتيجة يُلغي المصادقة'}.</div></div>` : ''}
      ${!can('write') ? html`<div class="banner">${icon('eye')} وضع الاطلاع فقط.</div>` : ''}

      <form id="rf" class="stack" novalidate autocomplete="off">
        <datalist id="dl-examiners">${examinerNames(v).map(n => html`<option value="${n}">`)}</datalist>
        ${byGroup.map(({ g, list }) => html`
          <div class="card">
            <div class="card-head"><h3>${g.label}</h3></div>
            <div class="res-list">${list.map(t => testRow(t, (v.results || {})[t.key], locked, v, prev))}</div>
          </div>`)}
        ${missing.length ? html`<div class="banner warn">${icon('alert')} فحوصات غير موجودة في الدليل: ${missing.join('، ')}</div>` : ''}
        ${v.notes ? html`<div class="card"><b>ملاحظات:</b> ${v.notes}</div>` : ''}
        ${!locked ? html`
          <div class="form-actions sticky-actions">
            <span class="muted save-state" id="save-state"></span>
            <button type="submit" class="btn btn-ghost" data-mode="next" data-save-next>${icon('chevronLeft')} حفظ والتالي <kbd>Ctrl+Enter</kbd></button>
            <button type="submit" class="btn btn-primary" data-mode="save" data-save>${icon('check')} حفظ النتائج <kbd>F9</kbd></button>
            ${can('verify') ? html`<button type="submit" class="btn btn-success" data-mode="verify">${icon('checkCircle')} حفظ ومصادقة</button>` : ''}
          </div>` : ''}
      </form>
    </div>`);
    bind(locked);
  };

  async function reportCritical() {
    const crit = visitCriticals(v);
    if (!crit.length) return;
    const to = await openModal({
      title: 'إبلاغ الطبيب بقيم حرجة',
      body: String(html`<form novalidate><div class="banner danger">${icon('alert')}<div>${crit.map(c => html`<div dir="ltr"><b>${c.label} = ${c.value} ${c.unit}</b></div>`)}</div></div>
        <label class="field"><span>من أُبلغ؟ (الطبيب أو من ينوب عنه)</span><input name="to" value="${v.doctor || ''}"></label>
        <p class="hint">يُسجَّل اسم المُبلَّغ والوقت واسمك.</p><div class="form-error" role="alert"></div></form>`),
      actions: [{ label: 'لم يُبلَّغ بعد', value: null }, { label: 'تم الإبلاغ', value: 'ok', cls: 'btn-danger' }],
      onAction: (x, m) => { const n = m.querySelector('input').value.trim(); if (!n) throw new Error('اكتب اسم من أُبلغ'); return n; }
    });
    if (!to) return;
    try {
      const criticalNotice = { to, at: Date.now(), byName: currentUser().fullName, values: crit.map(c => `${c.label} ${c.value}`) };
      v = await updateRecord('visits', v.id, { criticalNotice }, { summary: `${v.patientName} – إبلاغ بقيم حرجة: ${to}`, current: v }) || { ...v, criticalNotice };
      toast('سُجّل الإبلاغ', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  /** المراجع التالي الذي ينتظر نتائج (اليوم أولاً ثم الأيام السابقة) */
  async function nextPending() {
    const rows = (await store.query('visits', { from: addDays(todayISO(), -30), to: todayISO() }))
      .filter(x => x.id !== v.id && ['pending', 'partial'].includes(visitStatus(x)));
    const same = rows.filter(x => x.date === v.date).sort((a, b) => a.createdAt - b.createdAt);
    return same.find(x => x.createdAt > v.createdAt) || same[0] || rows.sort((a, b) => b.date.localeCompare(a.date) || a.createdAt - b.createdAt)[0] || null;
  }

  const bind = locked => {
    const form = el.querySelector('#rf');
    const guardPrint = fn => async () => {
      if (dirty && !locked && !(await confirmDialog('توجد تغييرات لم تُحفظ. ستُطبع النتائج المحفوظة فقط. هل تريد المتابعة؟', { okLabel: 'متابعة' }))) return;
      fn();
    };
    el.querySelector('#print-btn').onclick = guardPrint(() => printVisit(v));
    const pdf = el.querySelector('#pdf-btn'); if (pdf) pdf.onclick = guardPrint(() => printVisit(v, { pdf: true }));
    el.querySelector('#label-btn').onclick = () => printLabel(v);
    const cb = el.querySelector('#crit-btn'); if (cb) cb.onclick = async () => { if (dirty) { toast('احفظ النتائج أولاً', 'warn'); return; } await reportCritical(); draw(); };
    const del = el.querySelector('#del-btn');
    if (del) del.onclick = async () => {
      if (!(await confirmDialog(`حذف سجل «${v.patientName}» ونتائجه؟ (يستطيع مدير النظام استعادته لاحقاً)`, { danger: true, okLabel: 'حذف' }))) return;
      try { await deleteRecord('visits', v.id, v.patientName); dirty = false; toast('تم الحذف', 'success'); navigate(`visits?date=${v.date}`); } catch (e) { toast(e.message, 'error'); }
    };
    const unv = el.querySelector('#unverify-btn');
    if (unv) unv.onclick = async () => {
      if (dirty) { toast('احفظ النتائج أولاً', 'warn'); return; }
      try { await setVerified('visits', v, false); v = await store.get('visits', v.id) || { ...v, verified: false }; toast('أُلغيت المصادقة', 'success'); draw(); } catch (e) { toast(e.message, 'error'); }
    };

    const paint = (row, val) => {
      const t = getTest(row.dataset.test);
      const f = flagFor(t, val, v);
      row.querySelector('.flag-slot').innerHTML = String(flagBadge(f));
      row.classList.toggle('abn', !!f);
      if (t.type === 'multi') for (const fl of t.fields) {
        const lab = row.querySelector(`[data-field="${fl.key}"]`);
        const fv = val ? val[fl.key] : '';
        const ff = fieldFlag(fl, fv, v);
        if (lab) { lab.classList.toggle('fld-h', ff === 'H'); lab.classList.toggle('fld-l', ff === 'L'); lab.classList.toggle('fld-a', !ff && fieldIsAbnormal(fl, fv, v)); }
      }
      const notes = row.querySelector('.res-notes');
      if (notes) notes.innerHTML = t.key === 'cbc' ? String(html`${cbcNotes(val).map(n => html`<div class="note-warn">${icon('alert')} ${n}</div>`)}`) : '';
    };
    $$('[data-test]', form).forEach(r => paint(r, (v.results || {})[r.dataset.test]));
    if (locked) return;

    const update = target => {
      const row = target.closest('[data-test]');
      if (!row) return;
      const key = row.dataset.test;
      const { results } = readResults(form, v, [key]);
      paint(row, results[key]);
      // اسم الفاحص: يُقترح اسم المستخدم الحالي عند إدخال نتيجة
      const ex = form.elements['ex.' + key];
      if (ex && !ex.value && hasResult(results[key]) && !(target.name || '').startsWith('ex.')) ex.value = currentUser().fullName;
    };
    const markDirty = () => { dirty = true; const x = el.querySelector('#save-state'); if (x) x.textContent = 'تغييرات غير محفوظة'; };
    form.addEventListener('input', e => { markDirty(); update(e.target); });
    // عند مغادرة الخانة يظهر الرقم كما سيُحفظ (9,8 ← 9.8)
    form.addEventListener('change', e => {
      if (e.target.matches('[data-num]')) { const p = parseNum(e.target.value); if (!p.error) e.target.value = p.text; else toast(p.error, 'warn'); }
      update(e.target);
    });
    form.addEventListener('keydown', e => {
      const move = e.key === 'Enter' && !e.ctrlKey ? 1 : e.target.matches('[data-num]') && e.key === 'ArrowDown' ? 1 : e.target.matches('[data-num]') && e.key === 'ArrowUp' ? -1 : 0;
      if (!move || !e.target.matches('input,select')) return;
      e.preventDefault();
      const f = $$('input,select', form).filter(x => !x.disabled && x.offsetParent !== null && (!x.name.startsWith('ex.') || (!x.value && move > 0 && hasResultNear(x))));
      const n = f[f.indexOf(e.target) + move];
      if (n) { n.focus(); n.select && n.select(); } else if (move > 0) form.querySelector('[data-save]').focus();
    });
    const hasResultNear = x => [...x.closest('[data-test]').querySelectorAll('input,select')].some(y => y.name.startsWith('r.') && y.value);

    form.addEventListener('click', e => {
      const b = e.target.closest('[data-normal]'); if (!b) return;
      const t = getTest(b.dataset.normal);
      for (const [k, val] of Object.entries(t.normal)) {
        const inp = form.elements[`r.${t.key}.${k}`];
        if (inp && !inp.value) inp.value = val;
      }
      markDirty();
      update(b);
    });

    let busy = false;
    const save = async mode => {
      if (busy) return false;
      const { results, errors } = readResults(form, v);
      if (errors.length) { toast(errors.map(x => x.msg).join('\n'), 'error', 7000); errors[0].el.focus(); return false; }
      const u = currentUser();
      const now = Date.now();
      const old = v.results || {}, prevMeta = v.resultMeta || {};
      // نحفظ ما تغيّر فقط، فلا تُمس نتائج أدخلها موظف آخر أثناء عملك
      const patchRes = {}, patchMeta = {}, seen = {}, missingEx = [];
      $$('.res-exam', form).forEach(l => l.classList.remove('invalid'));
      for (const k of v.tests || []) {
        if (!getTest(k)) continue;
        const changed = !sameRes(old[k], results[k]);
        if (!hasResult(results[k])) { if (changed) { patchRes[k] = ''; patchMeta[k] = null; seen[k] = old[k] ?? ''; } continue; }
        const exEl = form.elements['ex.' + k];
        const name = exEl ? exEl.value.trim().replace(/\s+/g, ' ') : '';
        if (!name) { missingEx.push(getTest(k).name); if (exEl) { exEl.closest('.res-exam').classList.add('invalid'); if (missingEx.length === 1) exEl.focus(); } continue; }
        const pm = prevMeta[k] || {};
        if (!changed && pm.byName === name) continue;
        patchRes[k] = results[k]; seen[k] = old[k] ?? '';
        patchMeta[k] = { byName: name, by: name === u.fullName ? u.uid : (pm.byName === name ? pm.by || '' : ''), at: now, enteredBy: u.fullName };
      }
      if (missingEx.length) { toast('اكتب اسم الفاحص للفحوصات: ' + missingEx.join('، '), 'error', 6000); return false; }

      const odd = Object.keys(patchRes).flatMap(k => implausible(getTest(k), patchRes[k]));
      if (odd.length && !(await confirmDialog(`قيم غير معتادة، تأكد أنها ليست خطأ في الكتابة:\n${odd.map(o => `${o.label} = ${o.value} ${o.unit} (المتوقع بين ${o.range})`).join('\n')}`, { title: 'هل القيمة صحيحة؟', okLabel: 'القيمة صحيحة، احفظ', danger: true }))) return false;

      if (mode === 'verify') {
        const lack = (v.tests || []).filter(k => !isComplete(k, results[k]));
        if (lack.length && !(await confirmDialog(`نتائج ناقصة: ${lack.map(k => testLabel(k) + (hasResult(results[k]) ? ` (${missingFields(k, results[k]).join('، ')})` : '')).join('، ')}. هل تريد المصادقة رغم ذلك؟`, { okLabel: 'مصادقة' }))) return false;
      }
      let verifierName = '';
      if (mode === 'verify') { verifierName = await askVerifier(v); if (!verifierName) return false; }

      busy = true;
      const btns = $$('button[type=submit]', form); btns.forEach(b => (b.disabled = true));
      const wasVerified = v.verified;
      const hadCrit = visitCriticals(v).map(c => c.label + c.value).join();
      try {
        if (Object.keys(patchRes).length) {
          const meta = { ...prevMeta, ...patchMeta };
          const examiners = [...new Set((v.tests || []).map(k => meta[k] && meta[k].byName).filter(Boolean))];
          const patch = { results: patchRes, resultMeta: patchMeta, resultsBy: u.uid, resultsByName: examiners.join('، '), resultsAt: now };
          const send = expect => updateRecord('visits', v.id, patch, { action: 'results', summary: `${v.patientName} – الفاحص: ${patch.resultsByName}`, current: v, merge: ['results', 'resultMeta'], expect });
          try { v = await send({ results: seen }); } catch (ex) {
            if (!ex.conflict) throw ex;
            const cur = (ex.current || {}).results || {};
            const ok = await confirmDialog(`أدخل موظف آخر نتائج مختلفة أثناء عملك:\n${ex.conflict.map(k => `${testLabel(k)}: المحفوظ الآن «${resultText(getTest(k), cur[k]) || 'فارغ'}»، وأنت كتبت «${resultText(getTest(k), patchRes[k]) || 'فارغ'}»`).join('\n')}\nأيهما الصحيح؟`, { title: 'نتيجة مختلفة من موظف آخر', okLabel: 'اعتماد ما كتبته أنا', danger: true });
            if (!ok) { v = ex.current || v; dirty = false; draw(); toast('عُرضت النتائج المحفوظة، ولم يُحفظ ما كتبته', 'warn', 6000); return false; }
            v = await send();
          }
        }
        if (mode === 'verify') { await setVerified('visits', v, true, verifierName); v = await store.get('visits', v.id) || { ...v, verified: true, verifiedByName: verifierName, verifiedAt: Date.now() }; }
        dirty = false;
        busy = false;
        toast(mode === 'verify' ? 'تم حفظ النتائج والمصادقة عليها' : wasVerified && !v.verified ? 'حُفظت النتائج وأُلغيت المصادقة بسبب التعديل' : 'تم حفظ النتائج', wasVerified && !v.verified ? 'warn' : 'success');
        const crit = visitCriticals(v).map(c => c.label + c.value).join();
        if (crit && crit !== hadCrit) await reportCritical();
        if (mode === 'next') {
          const n = await nextPending();
          if (n) { navigate(`visit/${n.id}`); return true; }
          toast('لا توجد عينات أخرى بانتظار النتائج', 'success');
        }
        if (mode !== 'leave') draw();
        return true;
      } catch (ex) {
        busy = false;
        toast(ex.message, 'error', 8000);
        return false;
      } finally { btns.forEach(b => (b.disabled = false)); }
    };
    saveFn = save;
    let mode = 'save';
    $$('button[type=submit]', form).forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; }));
    form.addEventListener('submit', e => { e.preventDefault(); save(mode); });
    // المؤشر في أول نتيجة فارغة
    if (window.innerWidth > 900) { const first = $$('input[name^="r."],select[name^="r."]', form).find(x => !x.value); if (first) first.focus({ preventScroll: true }); }
  };

  draw();
  previousVisits(v).then(r => { if (r.length && isCurrent() && !dirty) { prev = r; draw(); } }).catch(e => console.warn(e));
  setLeaveGuard({ dirty: () => dirty, save: () => saveFn ? saveFn('leave') : true });
  return () => setLeaveGuard(null);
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
  const names = [...new Set([u.fullName, s.labHead].filter(Boolean))];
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
