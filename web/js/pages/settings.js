import { html, raw, icon, toast, formValues, downloadFile, confirmDialog, todayISO } from '../ui.js';
import { store, settings, saveSettings, audit } from '../core.js';
import { TESTS, GROUPS, STAT_SECTIONS, SPECIAL_COUNTERS, getTest, specialStatCode } from '../catalog.js';
import { APP_VERSION } from '../config.js';

const codeOptions = sel => html`<option value="">— بدون رمز —</option>${STAT_SECTIONS.map(s => html`<optgroup label="${s.code} – ${s.title}">${s.items.map(([c, n]) => html`<option value="${c}" ${raw(c === sel ? 'selected' : '')}>${c} – ${n}</option>`)}</optgroup>`)}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const numOrNull = v => (v === '' || v == null ? null : Number(v));

export default {
  title: 'الإعدادات',
  perm: 'settings',
  async render(el, { params, navigate }) {
    const tab = params.get('tab') || 'org';
    const s = settings();
    const TABS = [['org', 'بيانات المؤسسة'], ['catalog', 'دليل الفحوصات ورموز الإحصاء'], ['backup', 'النسخ الاحتياطي'], ['about', 'حول النظام']];
    el.innerHTML = String(html`<div class="tabs tabs-page">${TABS.map(([k, l]) => html`<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${l}</button>`)}</div><div id="tb"></div>`);
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => navigate(`settings?tab=${b.dataset.tab}`));
    const tb = el.querySelector('#tb');

    if (tab === 'org') {
      const F = (name, label, extra = '') => html`<label class="field ${extra}"><span>${label}</span><input name="${name}" value="${s[name] || ''}"></label>`;
      tb.innerHTML = String(html`<form class="stack" id="org">
        <div class="card"><div class="card-head"><h3>الترويسة الرسمية</h3></div><div class="grid grid-3">
          ${F('ministry', 'الوزارة')}${F('directorate', 'دائرة الصحة')}${F('sector', 'القطاع')}
          ${F('center', 'اسم المؤسسة الصحية')}${F('centerShort', 'الاسم المختصر (للاستمارة)')}${F('governorate', 'المحافظة')}${F('district', 'القضاء')}
        </div></div>
        <div class="card"><div class="card-head"><h3>التواقيع في التقارير</h3></div><div class="grid grid-3">
          ${F('labHead', 'مسؤول المختبر')}${F('manager', 'مدير المؤسسة الصحية')}${F('organizer', 'منظم الاستمارة الإحصائية')}${F('organizerTitle', 'العنوان الوظيفي لمنظم الاستمارة')}
        </div></div>
        <div class="card"><div class="card-head"><h3>قائمة الأطباء</h3></div>
          <label class="field"><span>اسم طبيب في كل سطر (تظهر كاقتراحات عند تسجيل المراجع)</span><textarea name="doctors" rows="6">${(s.doctors || []).join('\n')}</textarea></label></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${icon('check')} حفظ الإعدادات</button></div></form>`);
      tb.querySelector('#org').addEventListener('submit', async e => {
        e.preventDefault();
        const v = formValues(e.target);
        v.doctors = v.doctors.split('\n').map(x => x.trim()).filter(Boolean);
        try { await saveSettings(v); toast('تم حفظ الإعدادات', 'success'); } catch (ex) { toast(ex.message, 'error'); }
      });
    }

    if (tab === 'catalog') {
      const refInputs = t => {
        if (t.type !== 'num') return html`<span class="muted">—</span>`;
        const cur = getTest(t.key).ref;
        if (cur.all) return html`<div class="ref-edit"><input data-k="${t.key}" data-r="all0" value="${cur.all[0] ?? ''}" placeholder="أدنى"><span>–</span><input data-k="${t.key}" data-r="all1" value="${cur.all[1] ?? ''}" placeholder="أعلى"></div>`;
        return html`<div class="ref-edit"><b>ذ</b><input data-k="${t.key}" data-r="M0" value="${cur.M[0] ?? ''}"><span>–</span><input data-k="${t.key}" data-r="M1" value="${cur.M[1] ?? ''}"></div>
          <div class="ref-edit"><b>إ</b><input data-k="${t.key}" data-r="F0" value="${cur.F[0] ?? ''}"><span>–</span><input data-k="${t.key}" data-r="F1" value="${cur.F[1] ?? ''}"></div>`;
      };
      tb.innerHTML = String(html`<div class="card">
        <p class="muted">${icon('sparkle')} ربط كل فحص برمز في «استمارة إحصاء الفحوص المختبرية» يحدد أين يُحتسب في التقرير الشهري. ويمكن تعديل القيم الطبيعية حسب الطريقة والعُدّة المستخدمة في المختبر. الفحص «المخفي» لا يظهر عند تسجيل المراجعين.</p>
        <div class="table-wrap"><table class="table compact catalog-table">
          <thead><tr><th>الفحص</th><th>القسم</th><th>رمز الإحصاء</th><th>الوحدة</th><th>القيم الطبيعية</th><th>مخفي</th></tr></thead>
          <tbody>
            ${TESTS.map(t => html`<tr><td><b>${t.name}</b><br><small class="muted">${t.ar || ''}</small></td><td>${(GROUPS.find(g => g.key === t.group) || {}).label}</td>
              <td><select data-stat="${t.key}">${codeOptions(getTest(t.key).stat)}</select></td><td dir="ltr">${t.unit || ''}</td><td>${refInputs(t)}</td>
              <td><input type="checkbox" data-hide="${t.key}" ${raw(getTest(t.key).hidden ? 'checked' : '')}></td></tr>`)}
            <tr class="group-row"><td colspan="6">السجلات الخاصة</td></tr>
            ${SPECIAL_COUNTERS.map(c => html`<tr><td><b>${c.name}</b></td><td>—</td><td><select data-stat="${c.key}">${codeOptions(specialStatCode(c.key))}</select></td><td></td><td></td><td></td></tr>`)}
          </tbody></table></div>
        <div class="form-actions"><button class="btn btn-ghost" id="reset-cat">إرجاع الافتراضي</button><button class="btn btn-primary" id="save-cat">${icon('check')} حفظ الدليل</button></div></div>`);

      tb.querySelector('#save-cat').onclick = async () => {
        const catalog = {};
        for (const t of TESTS) {
          const o = {};
          const stat = tb.querySelector(`[data-stat="${t.key}"]`).value;
          if (stat !== t.stat) o.stat = stat;
          if (tb.querySelector(`[data-hide="${t.key}"]`).checked) o.hidden = true;
          if (t.type === 'num') {
            const g = r => numOrNull((tb.querySelector(`[data-k="${t.key}"][data-r="${r}"]`) || {}).value);
            const ref = t.ref.all ? { all: [g('all0'), g('all1')] } : { M: [g('M0'), g('M1')], F: [g('F0'), g('F1')] };
            if (!same(ref, t.ref)) o.ref = ref;
          }
          if (Object.keys(o).length) catalog[t.key] = o;
        }
        for (const c of SPECIAL_COUNTERS) {
          const stat = tb.querySelector(`[data-stat="${c.key}"]`).value;
          if (stat !== c.stat) catalog[c.key] = { stat };
        }
        try { await saveSettings({ catalog }); toast('تم حفظ دليل الفحوصات', 'success'); } catch (ex) { toast(ex.message, 'error'); }
      };
      tb.querySelector('#reset-cat').onclick = async () => {
        if (!(await confirmDialog('إرجاع رموز الإحصاء والقيم الطبيعية إلى الإعدادات الافتراضية؟'))) return;
        await saveSettings({ catalog: {} });
        toast('تم الإرجاع', 'success');
        navigate('settings?tab=catalog&r=' + Date.now());
      };
    }

    if (tab === 'backup') {
      tb.innerHTML = String(html`<div class="grid grid-2">
        <div class="card"><div class="card-head"><h3>${icon('download')} تصدير نسخة احتياطية</h3></div>
          <p class="muted">ملف واحد (JSON) يحتوي جميع السجلات والإعدادات. احفظه دورياً (أسبوعياً على الأقل) في مكان آمن، فهو يحتوي بيانات صحية سرية.</p>
          <button class="btn btn-primary" id="export">${icon('download')} تنزيل النسخة الاحتياطية</button></div>
        <div class="card"><div class="card-head"><h3>${icon('upload')} استعادة نسخة احتياطية</h3></div>
          ${store.mode === 'server' ? html`<p class="muted">البيانات محفوظة في قاعدة بيانات على حاسوب المختبر، ويحفظ نسخة احتياطية تلقائية <b>كل يوم</b> (آخر 60 يوماً) في مجلد <b dir="ltr">backups</b> داخل مجلد البيانات:
              <br>• برنامج سطح المكتب: <b dir="ltr">Documents\ZawraaLab-Data</b> (أو من أيقونة البرنامج بجانب الساعة ← «فتح مجلد البيانات»)
              <br>• التشغيل عبر START.bat: <b dir="ltr">server\data</b></p>
            <p class="muted">للاستعادة: أغلق البرنامج، وانسخ ملف النسخة المطلوبة باسم <b dir="ltr">zawraa-lab.db</b> داخل مجلد البيانات، ثم شغّله مجدداً.</p>
            <p class="muted">يُنصح بنسخ مجلد <b dir="ltr">backups</b> أسبوعياً إلى قرص خارجي (فلاش).</p>`
          : store.canImport ? html`<p class="muted">تُدمج السجلات الموجودة في الملف مع البيانات الحالية (السجل بنفس المعرّف يُستبدل).</p>
            <input type="file" id="import-file" accept=".json,application/json">` : html`<p class="muted">في الوضع السحابي تُحفظ البيانات تلقائياً على خوادم Firebase مع نسخ احتياطي من Google. الاستعادة من ملف متاحة في الوضع المحلي فقط.</p>`}</div></div>`);
      tb.querySelector('#export').onclick = async () => {
        const data = await store.exportAll();
        downloadFile(`zawraa-lab-backup-${todayISO()}.json`, JSON.stringify(data), 'application/json');
        audit('export', 'system', '', 'نسخة احتياطية كاملة');
      };
      const inp = tb.querySelector('#import-file');
      if (inp) inp.onchange = async () => {
        const file = inp.files[0]; if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          const n = Object.values(data.collections || {}).reduce((a, r) => a + r.length, 0);
          if (!(await confirmDialog(`استعادة ${n} سجل من الملف «${file.name}»؟`, { okLabel: 'استعادة' }))) return;
          await store.importAll(data);
          audit('import', 'system', '', `استعادة ${n} سجل`);
          toast('تمت الاستعادة بنجاح', 'success');
        } catch (ex) { toast(ex.message || 'ملف غير صالح', 'error'); }
        inp.value = '';
      };
    }

    if (tab === 'about') {
      tb.innerHTML = String(html`<div class="card">
        <div class="card-head"><h3>نظام إدارة مختبر ${s.center}</h3></div>
        <table class="table compact"><tbody>
          <tr><th>الإصدار</th><td>${APP_VERSION}</td></tr>
          <tr><th>وضع التشغيل</th><td>${store.mode === 'server' ? html`حاسوب المختبر – <span dir="ltr">${store.serverUrl}</span>` : store.mode === 'cloud' ? 'سحابي (Firebase) – متعدد المستخدمين والأجهزة' : 'محلي – هذا الجهاز فقط'}</td></tr>
          <tr><th>الجهة</th><td>${s.ministry} / ${s.directorate} / ${s.sector}</td></tr>
        </tbody></table></div>`);
    }
  }
};
