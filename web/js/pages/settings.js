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
    const info = store.mode === 'server' ? await store.serverInfo() : null;
    const onLabPC = store.mode === 'server' && /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(store.serverUrl) && !(info && info.offline);
    const TABS = [['org', 'بيانات المؤسسة'], ['catalog', 'دليل الفحوصات ورموز الإحصاء'], ...(onLabPC ? [['remote', 'الاتصال من أي شبكة']] : []), ['backup', 'النسخ الاحتياطي'], ['about', 'حول النظام']];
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
        <div class="grid grid-2">
          <div class="card"><div class="card-head"><h3>قائمة الأطباء</h3></div>
            <label class="field"><span>اسم طبيب في كل سطر (تظهر كاقتراحات عند تسجيل المراجع)</span><textarea name="doctors" rows="6">${(s.doctors || []).join('\n')}</textarea></label></div>
          <div class="card"><div class="card-head"><h3>أسماء الفاحصين</h3></div>
            <label class="field"><span>اسم فاحص في كل سطر (تظهر كاقتراحات في خانة «الفاحص» لكل فحص وعند المصادقة)</span><textarea name="examiners" rows="6">${(s.examiners || []).join('\n')}</textarea></label></div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${icon('check')} حفظ الإعدادات</button></div></form>`);
      tb.querySelector('#org').addEventListener('submit', async e => {
        e.preventDefault();
        const v = formValues(e.target);
        v.doctors = v.doctors.split('\n').map(x => x.trim()).filter(Boolean);
        v.examiners = v.examiners.split('\n').map(x => x.trim()).filter(Boolean);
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

    if (tab === 'remote' && onLabPC) {
      let st = {};
      try { st = await store.request('/local/tunnel'); } catch (e) { st = { available: false, error: e.message }; }
      const statusBadge = st.status === 'connected' ? html`<span class="badge st-done">${icon('check')} يعمل</span>`
        : st.status === 'connecting' ? html`<span class="badge st-pending">جارِ الاتصال…</span>`
        : st.status === 'error' ? html`<span class="badge st-pos">خطأ</span>` : html`<span class="badge">غير مفعّل</span>`;
      tb.innerHTML = String(html`<div class="grid grid-2-1">
        <form class="card" id="tun">
          <div class="card-head"><h3>${icon('cloud')} الاتصال من أي شبكة (بدون VPN)</h3>${statusBadge}</div>
          ${st.available === false ? html`<div class="banner warn">${icon('alert')}<div>هذه الميزة متاحة في برنامج «مختبر الزوراء» المثبّت على الحاسوب فقط.</div></div>` : html`
          <p class="muted">يجعل التطبيق يعمل على الهواتف من <b>أي شبكة</b> (بيانات الهاتف، البيت، أي Wi-Fi) دون تثبيت أي شيء على الهواتف. الاتصال مشفّر (HTTPS).</p>
          ${st.status === 'connected' ? html`<div class="banner ok">${icon('checkCircle')}<div>يعمل. العنوان من أي شبكة: <b dir="ltr" class="url">${st.url}</b><br><span class="muted">الهواتف تحفظه تلقائياً عند فتح التطبيق على شبكة المركز مرة واحدة.</span></div></div>` : ''}
          ${st.status === 'error' ? html`<div class="banner warn">${icon('alert')}<div>تعذر الاتصال: <span dir="ltr">${st.error}</span><br>تأكد من الرمزين ومن وجود إنترنت على الحاسوب. يعيد البرنامج المحاولة كل دقيقة.</div></div>` : ''}
          <label class="field"><span>Authtoken (رمز الحساب)</span><input name="authtoken" type="password" dir="ltr" autocomplete="off" placeholder="${st.hasToken ? 'محفوظ – اتركه فارغاً لعدم تغييره' : 'الصق الرمز هنا'}"></label>
          <label class="field"><span>Domain (العنوان الثابت)</span><input name="domain" dir="ltr" value="${st.domain || ''}" placeholder="zawraa-lab.ngrok-free.app"></label>
          <label class="field-inline" style="gap:8px;margin:10px 0"><input type="checkbox" name="enabled" ${raw(st.enabled ? 'checked' : '')}> <span>تفعيل الاتصال من أي شبكة</span></label>
          <div class="form-error" role="alert"></div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">${icon('check')} حفظ وتشغيل</button></div>`}
        </form>
        <div class="card"><div class="card-head"><h3>كيف أحصل على الرمزين؟ (مرة واحدة، مجاناً)</h3></div>
          <ol class="steps">
            <li>على هذا الحاسوب افتح <b dir="ltr">dashboard.ngrok.com/signup</b> وأنشئ حساباً مجانياً (يمكن بحساب Google الخاص بالمختبر).</li>
            <li>من القائمة اختر <b>Your Authtoken</b> واضغط <b>Copy</b>، ثم الصقه في خانة <b>Authtoken</b>.</li>
            <li>من القائمة اختر <b>Domains</b> ثم <b>Create Domain</b> (أو انسخ النطاق المجاني الظاهر)، ثم انسخه إلى خانة <b>Domain</b>.</li>
            <li>فعّل الخيار واضغط <b>حفظ وتشغيل</b>. عند ظهور «يعمل» افتح تطبيق الهاتف مرة واحدة على شبكة المركز.</li>
          </ol>
          <p class="muted">ملاحظة: الخطة المجانية لها حد شهري لعدد الطلبات؛ لذلك يزامن التطبيق عبر الإنترنت كل دقيقتين، ويعود تلقائياً إلى شبكة المركز (دون حدود) عند الدخول إليها.</p>
        </div></div>`);
      const f = tb.querySelector('#tun');
      if (f && f.elements.domain) f.addEventListener('submit', async e => {
        e.preventDefault();
        const err = f.querySelector('.form-error'); err.textContent = '';
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.innerHTML = '<span class="spinner sm"></span> جارِ الاتصال…';
        try {
          const r = await store.request('/local/tunnel', { method: 'POST', timeout: 60000, body: { enabled: f.elements.enabled.checked, domain: f.elements.domain.value, authtoken: f.elements.authtoken.value } });
          toast(r.status === 'connected' ? 'الاتصال من أي شبكة يعمل الآن' : r.enabled ? 'تم الحفظ – ' + (r.error || 'جارِ الاتصال') : 'تم إيقاف الاتصال من أي شبكة', r.status === 'connected' ? 'success' : 'warn', 6000);
          audit('settings', 'settings', 'tunnel', r.enabled ? 'تفعيل الاتصال من أي شبكة' : 'إيقاف الاتصال من أي شبكة');
          navigate('settings?tab=remote&r=' + Date.now());
        } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'حفظ وتشغيل'; }
      });
    }

    if (tab === 'backup') {
      const canMerge = store.mode === 'server' && /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(store.serverUrl);
      tb.innerHTML = String(html`${canMerge ? html`<div class="card"><div class="card-head"><h3>${icon('upload')} دمج بيانات من ملف قديم</h3></div>
          <p class="muted">لإضافة بيانات مراجعين قديمة (من البرنامج القديم أو حاسوب آخر) إلى البيانات الحالية <b>دون حذف أي شيء</b>. اختر الملف <b dir="ltr">zawraa-lab.db</b> (ومعه <b dir="ltr">zawraa-lab.db-wal</b> إن وُجد).</p>
          <input type="file" id="merge-file" multiple>
          <div class="form-actions"><button class="btn btn-primary" id="merge-btn">${icon('upload')} دمج البيانات</button></div>
          <div id="merge-result"></div></div>` : ''}
        <div class="grid grid-2">
        <div class="card"><div class="card-head"><h3>${icon('download')} تصدير نسخة احتياطية</h3></div>
          <p class="muted">ملف واحد (JSON) يحتوي جميع السجلات والإعدادات. احفظه دورياً (أسبوعياً على الأقل) في مكان آمن، فهو يحتوي بيانات صحية سرية.</p>
          <button class="btn btn-primary" id="export">${icon('download')} تنزيل النسخة الاحتياطية</button></div>
        <div class="card"><div class="card-head"><h3>${icon('upload')} استعادة نسخة احتياطية</h3></div>
          ${store.mode === 'server' ? html`<p class="muted">البيانات محفوظة في قاعدة بيانات على حاسوب المختبر، ويحفظ نسخة احتياطية تلقائية <b>كل يوم</b> (آخر 60 يوماً) في مجلد <b dir="ltr">backups</b> داخل مجلد البيانات:
              <br>• برنامج سطح المكتب: <b dir="ltr">Documents\ZawraaLab-Data</b> (أو من أيقونة البرنامج بجانب الساعة ← «فتح مجلد البيانات»)
              <br>• النسخة المحمولة (الفلاش): المجلد <b dir="ltr">data</b> بجانب البرنامج على الفلاش
              <br>• التشغيل عبر START.bat: <b dir="ltr">server\data</b></p>
            <p class="muted">للاستعادة: أغلق البرنامج، وانسخ ملف النسخة المطلوبة باسم <b dir="ltr">zawraa-lab.db</b> داخل مجلد البيانات، ثم شغّله مجدداً.</p>
            <p class="muted">يُنصح بنسخ مجلد <b dir="ltr">backups</b> أسبوعياً إلى قرص خارجي (فلاش).</p>`
          : store.canImport ? html`<p class="muted">تُدمج السجلات الموجودة في الملف مع البيانات الحالية (السجل بنفس المعرّف يُستبدل).</p>
            <input type="file" id="import-file" accept=".json,application/json">` : html`<p class="muted">في الوضع السحابي تُحفظ البيانات تلقائياً على خوادم Firebase مع نسخ احتياطي من Google. الاستعادة من ملف متاحة في الوضع المحلي فقط.</p>`}</div></div>`);
      const mergeBtn = tb.querySelector('#merge-btn');
      if (mergeBtn) mergeBtn.onclick = async () => {
        const files = [...tb.querySelector('#merge-file').files];
        const dbFile = files.find(f => !/-wal$|-shm$/i.test(f.name));
        const walFile = files.find(f => /-wal$/i.test(f.name));
        if (!dbFile) { toast('اختر ملف البيانات القديم zawraa-lab.db', 'error'); return; }
        const b64 = async f => { const u8 = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
        mergeBtn.disabled = true; mergeBtn.innerHTML = '<span class="spinner sm"></span> جارِ الدمج…';
        try {
          const r = await store.request('/local/merge', { method: 'POST', timeout: 300000, body: { db: await b64(dbFile), wal: walFile ? await b64(walFile) : null } });
          tb.querySelector('#merge-result').innerHTML = String(html`<div class="banner ok">${icon('checkCircle')}<div><b>تم الدمج بنجاح.</b> أُضيف ${r.added} سجل، وحُدّث ${r.updated}، ولم يتكرر ${r.skipped} (موجود مسبقاً)، وحسابات جديدة: ${r.users}.</div></div>`);
          audit('import', 'system', '', `دمج بيانات قديمة: +${r.added} سجل`);
          store.syncNow && store.syncNow();
        } catch (ex) { toast(ex.message, 'error', 8000); }
        mergeBtn.disabled = false; mergeBtn.innerHTML = 'دمج البيانات';
      };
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
