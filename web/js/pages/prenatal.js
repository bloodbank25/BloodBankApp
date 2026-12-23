import { html, raw, todayISO, selectOptions, num, isValidIraqiMobile } from '../ui.js';
import { latinDigits, MARITAL, PRENATAL_TESTS, PRENATAL_OPTIONS } from '../catalog.js';
import { positivity } from '../stats.js';
import { kpi } from './common.js';
import { createRegisterPage, fv } from './register-base.js';

export const prenatalCell = v => !v ? html`<span class="muted">—</span>`
  : v === 'pending' ? html`<span class="badge st-pending">انتظار</span>`
  : v === 'Positive' ? html`<span class="badge st-pos">Positive</span>`
  : html`<span class="badge st-done">Negative</span>`;

export default createRegisterPage({
  coll: 'prenatal',
  route: 'prenatal',
  title: 'سجل فيروسات الحوامل',
  addLabel: 'إضافة حامل',
  registerType: 'prenatal',
  icon: 'shield',
  name: r => r.name || '',
  searchText: r => [r.name, r.phone, r.address, r.fileNo].join(' '),
  defaults: () => ({ date: todayISO(), sex: 'F', marital: 'متزوجة', pregnant: 'yes', tests: { hiv: 'pending', hcv: 'pending', hbsag: 'pending', vdrl: 'pending' } }),
  kpis: rows => {
    const p = positivity(rows);
    const pos = p.reduce((a, x) => a + x.pos, 0);
    const pend = p.reduce((a, x) => a + x.pending, 0);
    return html`${kpi('حوامل هذا الشهر', num(rows.length), { icon: 'shield' })}
      ${kpi('نتائج موجبة', num(pos), { icon: 'alert', tone: pos ? 'danger' : '', sub: p.filter(x => x.pos).map(x => `${x.label}: ${x.pos}`).join(' · ') })}
      ${kpi('بانتظار النتيجة', num(pend), { icon: 'clock', tone: pend ? 'warn' : '' })}`;
  },
  columns: [
    { label: 'الاسم الثلاثي', cell: r => html`<strong>${r.name}</strong>${r.fileNo ? html`<small>ملف: ${r.fileNo}</small>` : ''}`, cls: 'name-cell' },
    { label: 'العمر', cell: r => r.age ? `${r.age} سنة` : '—' },
    { label: 'الحالة الزوجية', cell: r => r.marital || '' },
    { label: 'حمل', cell: r => r.pregnant === 'yes' ? 'نعم' : r.pregnant === 'no' ? 'لا' : '' },
    { label: 'العنوان', cell: r => r.address || '—' },
    { label: 'الهاتف', cell: r => html`<span dir="ltr">${r.phone || '—'}</span>` },
    ...PRENATAL_TESTS.map(t => ({ label: t.label, cell: r => prenatalCell((r.tests || {})[t.key]) }))
  ],
  formHTML: d => html`
    <div class="grid grid-3">
      <label class="field span-2"><span>الاسم الثلاثي *</span><input name="name" value="${d.name || ''}"></label>
      <label class="field"><span>العمر (سنة) *</span><input name="age" type="text" inputmode="numeric" value="${d.age ?? ''}"></label>
      <label class="field"><span>رقم الملف / الأسرة</span><input name="fileNo" value="${d.fileNo || ''}" inputmode="numeric"></label>
      <label class="field"><span>الحالة الزوجية</span><select name="marital">${selectOptions(MARITAL, d.marital)}</select></label>
      <div class="field"><span>هل يوجد حمل؟</span><div class="seg seg-fill">
        <label><input type="radio" name="pregnant" value="yes" ${raw(d.pregnant !== 'no' ? 'checked' : '')}><span>نعم</span></label>
        <label><input type="radio" name="pregnant" value="no" ${raw(d.pregnant === 'no' ? 'checked' : '')}><span>لا</span></label></div></div>
      <label class="field span-2"><span>العنوان الكامل</span><input name="address" value="${d.address || ''}"></label>
      <label class="field"><span>رقم الهاتف</span><input name="phone" value="${d.phone || ''}" dir="ltr" inputmode="tel" placeholder="07xxxxxxxxx"></label>
      <label class="field"><span>تاريخ التسجيل</span><input type="date" name="date" value="${d.date}" max="${todayISO()}"></label>
    </div>
    <div class="subhead">نتائج الفحوصات</div>
    <div class="grid grid-4">
      ${PRENATAL_TESTS.map(t => html`<label class="field"><span>${t.label}</span><select name="t_${t.key}">${selectOptions(PRENATAL_OPTIONS, (d.tests || {})[t.key])}</select></label>`)}
    </div>
    <label class="field"><span>ملاحظات</span><input name="notes" value="${d.notes || ''}"></label>`,
  readForm: form => {
    const tests = {};
    PRENATAL_TESTS.forEach(t => { tests[t.key] = fv(form, 't_' + t.key); });
    const data = {
      name: fv(form, 'name').replace(/\s+/g, ' '), age: latinDigits(fv(form, 'age')), fileNo: fv(form, 'fileNo'), marital: fv(form, 'marital'),
      pregnant: fv(form, 'pregnant'), address: fv(form, 'address'), phone: latinDigits(fv(form, 'phone')).replace(/[\s-]/g, ''), date: fv(form, 'date') || todayISO(),
      notes: fv(form, 'notes'), sex: 'F', tests
    };
    if (!data.name || !data.age) throw new Error('يرجى إدخال الاسم والعمر');
    if (!(Number(data.age) >= 10 && Number(data.age) <= 70)) throw new Error('العمر غير صحيح');
    if (!isValidIraqiMobile(data.phone)) throw new Error('رقم الهاتف يجب أن يكون 11 رقماً ويبدأ بـ 07');
    if (!Object.values(tests).some(Boolean)) throw new Error('اختر فحصاً واحداً على الأقل');
    return data;
  }
});
