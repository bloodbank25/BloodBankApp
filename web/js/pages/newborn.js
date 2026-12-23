import { html, raw, todayISO, fmtDate, sexLabel, selectOptions, num, daysBetween, isValidIraqiMobile } from '../ui.js';
import { latinDigits, NB_SAMPLE_TYPES, NB_FEEDING, NB_STATUS } from '../catalog.js';
import { settings, currentUser } from '../core.js';
import { kpi } from './common.js';
import { createRegisterPage, fv } from './register-base.js';

const ageDays = r => (r.birthDate && (r.collectionDate || r.date)) ? daysBetween(r.birthDate, r.collectionDate || r.date) : '';

const statusBadge = s => {
  if (!s) return '';
  const cls = /غير طبيعية|مرفوضة/.test(s) ? 'st-pos' : /طبيعية/.test(s) ? 'st-done' : 'st-pending';
  return html`<span class="badge ${cls}">${s}</span>`;
};

const yesNo = (name, val) => html`<div class="seg seg-fill">
  <label><input type="radio" name="${name}" value="yes" ${raw(val === 'yes' ? 'checked' : '')}><span>نعم</span></label>
  <label><input type="radio" name="${name}" value="no" ${raw(val !== 'yes' ? 'checked' : '')}><span>لا</span></label></div>`;

export default createRegisterPage({
  coll: 'newborn',
  route: 'newborn',
  title: 'سجل غربلة حديثي الولادة',
  addLabel: 'تسجيل عينة غربلة',
  registerType: 'newborn',
  icon: 'baby',
  modalSize: 'xl',
  name: r => r.childName || '',
  searchText: r => [r.childName, r.motherName, r.cardSN, r.careFileNo, r.mobile1].join(' '),
  defaults: () => {
    const s = settings();
    return { date: todayISO(), collectionDate: todayISO(), sampleType: NB_SAMPLE_TYPES[0], status: NB_STATUS[0], governorate: s.governorate, district: s.district, collector: (currentUser() || {}).fullName || '', premature: 'no', twin: 'no', feeding: 'طبيعية' };
  },
  kpis: rows => {
    const abn = rows.filter(r => /غير طبيعية/.test(r.status || '')).length;
    const rej = rows.filter(r => /مرفوضة/.test(r.status || '')).length;
    const waiting = rows.filter(r => !r.status || /سحب|أُرسلت/.test(r.status)).length;
    return html`${kpi('عينات هذا الشهر', num(rows.length), { icon: 'baby' })}
      ${kpi('بانتظار النتيجة', num(waiting), { icon: 'clock', tone: waiting ? 'warn' : '' })}
      ${kpi('غير طبيعية', num(abn), { icon: 'alert', tone: abn ? 'danger' : '' })}
      ${kpi('مرفوضة / تُعاد', num(rej), { icon: 'alert', tone: rej ? 'warn' : '' })}`;
  },
  columns: [
    { label: 'رقم البطاقة', cell: r => html`<span dir="ltr">${r.cardSN || '—'}</span>` },
    { label: 'اسم الطفل الرباعي', cell: r => html`<strong>${r.childName}</strong>${r.careFileNo ? html`<small>ملف الرعاية: ${r.careFileNo}</small>` : ''}`, cls: 'name-cell' },
    { label: 'اسم الأم', cell: r => r.motherName || '' },
    { label: 'الجنس', cell: r => sexLabel(r.sex) },
    { label: 'العمر بالأيام', cell: r => ageDays(r) === '' ? '—' : `${ageDays(r)} يوم` },
    { label: 'تاريخ الولادة', cell: r => fmtDate(r.birthDate) },
    { label: 'نوع العينة', cell: r => (r.sampleType || '').replace('عينة ', '') },
    { label: 'الموبايل', cell: r => html`<span dir="ltr">${r.mobile1 || ''}</span>` },
    { label: 'الحالة', cell: r => statusBadge(r.status) }
  ],
  onOpen: form => {
    const upd = () => {
      const b = form.elements.birthDate.value, c = form.elements.collectionDate.value;
      const out = form.querySelector('#nb-age');
      if (!out) return;
      if (b && c) {
        const d = daysBetween(b, c);
        out.textContent = d < 0 ? 'تاريخ الولادة بعد تاريخ السحب!' : `عمر الطفل عند السحب: ${d} يوم`;
        out.className = 'hint ' + (d < 0 ? 'error' : '');
      } else out.textContent = '';
    };
    form.addEventListener('change', upd);
    upd();
  },
  formHTML: d => html`
    <div class="subhead">بطاقة العينة</div>
    <div class="grid grid-4">
      <label class="field"><span>الرقم التسلسلي للبطاقة (SN) *</span><input name="cardSN" value="${d.cardSN || ''}" dir="ltr" inputmode="numeric" placeholder="3012031243951"></label>
      <label class="field"><span>نوع العينة</span><select name="sampleType">${selectOptions(NB_SAMPLE_TYPES, d.sampleType)}</select></label>
      <label class="field"><span>تاريخ جمع العينة *</span><input type="date" name="collectionDate" value="${d.collectionDate || d.date}" max="${todayISO()}"></label>
      <label class="field"><span>اسم جامع العينة</span><input name="collector" value="${d.collector || ''}"></label>
      <label class="field"><span>رقم ملف الرعاية / طب الأسرة</span><input name="careFileNo" value="${d.careFileNo || ''}"></label>
      <label class="field span-3"><span>حالة العينة / النتيجة</span><select name="status">${selectOptions(NB_STATUS, d.status)}</select></label>
    </div>
    <div class="subhead">بيانات الطفل</div>
    <div class="grid grid-4">
      <label class="field span-2"><span>اسم الطفل الرباعي *</span><input name="childName" value="${d.childName || ''}"></label>
      <div class="field"><span>جنس الطفل *</span><div class="seg seg-fill">
        <label><input type="radio" name="sex" value="M" ${raw(d.sex === 'M' ? 'checked' : '')}><span>ذكر</span></label>
        <label><input type="radio" name="sex" value="F" ${raw(d.sex === 'F' ? 'checked' : '')}><span>أنثى</span></label></div></div>
      <label class="field"><span>تاريخ الميلاد *</span><input type="date" name="birthDate" value="${d.birthDate || ''}" max="${todayISO()}"></label>
      <div class="field"><span>خديج</span>${yesNo('premature', d.premature)}</div>
      <div class="field"><span>توأم</span>${yesNo('twin', d.twin)}</div>
      <label class="field"><span>عدد أسابيع الحمل</span><input name="gestWeeks" type="text" inputmode="numeric" value="${d.gestWeeks || ''}"></label>
      <label class="field"><span>نوع الرضاعة</span><select name="feeding">${selectOptions(NB_FEEDING, d.feeding)}</select></label>
      <label class="field"><span>الوزن عند الولادة (غم)</span><input name="birthWeight" type="text" inputmode="numeric" value="${d.birthWeight || ''}"></label>
      <label class="field"><span>الوزن الحالي (غم)</span><input name="currentWeight" type="text" inputmode="numeric" value="${d.currentWeight || ''}"></label>
    </div>
    <div class="hint" id="nb-age"></div>
    <div class="subhead">الأم والعنوان</div>
    <div class="grid grid-4">
      <label class="field span-2"><span>اسم الأم الرباعي *</span><input name="motherName" value="${d.motherName || ''}"></label>
      <label class="field"><span>رقم موبايل 1 *</span><input name="mobile1" value="${d.mobile1 || ''}" dir="ltr" inputmode="tel" placeholder="07xxxxxxxxx"></label>
      <label class="field"><span>رقم موبايل 2</span><input name="mobile2" value="${d.mobile2 || ''}" dir="ltr" inputmode="tel"></label>
      <label class="field"><span>المحافظة</span><input name="governorate" value="${d.governorate || ''}"></label>
      <label class="field"><span>القضاء</span><input name="district" value="${d.district || ''}"></label>
      <label class="field"><span>المحلة</span><input name="mahalla" value="${d.mahalla || ''}"></label>
      <div class="field"><span>الزقاق / الدار</span><div class="input-group"><input name="zuqaq" value="${d.zuqaq || ''}" placeholder="زقاق"><input name="dar" value="${d.dar || ''}" placeholder="دار"></div></div>
      <label class="field span-4"><span>أقرب نقطة دالة</span><input name="landmark" value="${d.landmark || ''}"></label>
    </div>
    <label class="field"><span>ملاحظات</span><input name="notes" value="${d.notes || ''}"></label>`,
  readForm: form => {
    const keys = ['cardSN', 'sampleType', 'collectionDate', 'collector', 'careFileNo', 'status', 'childName', 'sex', 'birthDate', 'premature', 'twin', 'gestWeeks', 'feeding', 'birthWeight', 'currentWeight', 'motherName', 'mobile1', 'mobile2', 'governorate', 'district', 'mahalla', 'zuqaq', 'dar', 'landmark', 'notes'];
    const data = {};
    keys.forEach(k => { data[k] = fv(form, k); });
    for (const k of ['cardSN', 'mobile1', 'mobile2', 'gestWeeks', 'birthWeight', 'currentWeight']) data[k] = latinDigits(data[k]).replace(/[\s-]/g, '');
    data.childName = data.childName.replace(/\s+/g, ' ');
    data.motherName = data.motherName.replace(/\s+/g, ' ');
    if (!data.cardSN || !data.childName || !data.sex || !data.birthDate || !data.collectionDate || !data.motherName || !data.mobile1) throw new Error('يرجى إكمال الحقول الإلزامية (*)');
    if (data.birthDate > data.collectionDate) throw new Error('تاريخ الميلاد لا يمكن أن يكون بعد تاريخ جمع العينة');
    if (!isValidIraqiMobile(data.mobile1) || !isValidIraqiMobile(data.mobile2)) throw new Error('رقم الموبايل يجب أن يكون 11 رقماً ويبدأ بـ 07');
    data.date = data.collectionDate;
    data.ageDays = daysBetween(data.birthDate, data.collectionDate);
    return data;
  }
});

export { ageDays };
