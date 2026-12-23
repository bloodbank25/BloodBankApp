import { html, raw, todayISO, fmtDate, sexLabel, ageText, selectOptions, num } from '../ui.js';
import { latinDigits, MALARIA_RESULTS } from '../catalog.js';
import { kpi } from './common.js';
import { createRegisterPage, fv } from './register-base.js';

const resultBadge = r => !r.result ? html`<span class="badge st-pending">قيد الفحص</span>`
  : r.result === 'Negative' ? html`<span class="badge st-done">Negative</span>`
  : html`<span class="badge st-pos">${r.result}</span>`;

export default {
  ...createRegisterPage({
    coll: 'malaria',
    route: 'malaria',
    title: 'سجل فحص الملاريا',
    addLabel: 'إضافة شريحة',
    registerType: 'malaria',
    icon: 'bug',
    modalSize: '',
    name: r => r.name || '',
    searchText: r => [r.name, r.familyNo, r.slideNo, r.address].join(' '),
    defaults: rows => {
      const nums = rows.map(r => parseInt(r.slideNo, 10)).filter(n => !isNaN(n));
      return { date: todayISO(), slideDate: todayISO(), slideNo: nums.length ? String(Math.max(...nums) + 1) : '', ageUnit: 'y' };
    },
    kpis: rows => {
      const pos = rows.filter(r => r.result && r.result !== 'Negative').length;
      const pend = rows.filter(r => !r.result).length;
      return html`${kpi('شريحة هذا الشهر', num(rows.length), { icon: 'bug' })}${kpi('موجبة', num(pos), { icon: 'alert', tone: pos ? 'danger' : '' })}${kpi('قيد الفحص', num(pend), { icon: 'clock', tone: pend ? 'warn' : '' })}`;
    },
    columns: [
      { label: 'رقم الأسرة', cell: r => r.familyNo || '—' },
      { label: 'الاسم الثلاثي', cell: r => html`<strong>${r.name}</strong>`, cls: 'name-cell' },
      { label: 'العمر', cell: r => ageText(r.age, r.ageUnit) },
      { label: 'الجنس', cell: r => sexLabel(r.sex) },
      { label: 'رقم الشريحة', cell: r => r.slideNo || '—' },
      { label: 'تاريخ أخذ الشريحة', cell: r => fmtDate(r.slideDate || r.date) },
      { label: 'العنوان', cell: r => r.address || '—' },
      { label: 'النتيجة', cell: resultBadge }
    ],
    formHTML: d => html`
      <div class="grid grid-3">
        <label class="field span-2"><span>الاسم الثلاثي *</span><input name="name" value="${d.name || ''}" required></label>
        <label class="field"><span>رقم الأسرة</span><input name="familyNo" value="${d.familyNo || ''}" inputmode="numeric"></label>
        <div class="field"><span>العمر *</span><div class="input-group"><input name="age" type="text" inputmode="decimal" value="${d.age ?? ''}"><select name="ageUnit">${selectOptions([{ v: 'y', l: 'سنة' }, { v: 'm', l: 'شهر' }, { v: 'd', l: 'يوم' }], d.ageUnit || 'y')}</select></div></div>
        <div class="field"><span>الجنس *</span><div class="seg seg-fill">
          <label><input type="radio" name="sex" value="M" ${raw(d.sex === 'M' ? 'checked' : '')}><span>ذكر</span></label>
          <label><input type="radio" name="sex" value="F" ${raw(d.sex === 'F' ? 'checked' : '')}><span>أنثى</span></label></div></div>
        <label class="field"><span>رقم الشريحة *</span><input name="slideNo" value="${d.slideNo || ''}" inputmode="numeric"></label>
        <label class="field"><span>تاريخ أخذ الشريحة *</span><input type="date" name="slideDate" value="${d.slideDate || d.date}" max="${todayISO()}"></label>
        <label class="field span-2"><span>العنوان</span><input name="address" value="${d.address || ''}" placeholder="المنطقة / المحلة / أقرب نقطة دالة"></label>
        <label class="field"><span>النتيجة</span><select name="result">${selectOptions(MALARIA_RESULTS, d.result, { empty: 'قيد الفحص' })}</select></label>
        <label class="field span-2"><span>ملاحظات</span><input name="notes" value="${d.notes || ''}"></label>
      </div>`,
    readForm: form => {
      const data = {
        name: fv(form, 'name').replace(/\s+/g, ' '), familyNo: fv(form, 'familyNo'), age: latinDigits(fv(form, 'age')).replace(/[,٫]/g, '.'), ageUnit: fv(form, 'ageUnit'),
        sex: fv(form, 'sex'), slideNo: fv(form, 'slideNo'), slideDate: fv(form, 'slideDate'), address: fv(form, 'address'),
        result: fv(form, 'result'), notes: fv(form, 'notes')
      };
      if (!data.name || data.age === '' || !data.sex || !data.slideNo || !data.slideDate) throw new Error('يرجى إكمال الحقول الإلزامية (*)');
      if (!/^\d+(\.\d+)?$/.test(data.age)) throw new Error('العمر غير صحيح');
      data.date = data.slideDate;
      return data;
    }
  })
};
