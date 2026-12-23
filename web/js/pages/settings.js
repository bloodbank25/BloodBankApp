import { html, raw, icon, toast, formValues, setLeaveGuard, downloadFile, confirmDialog, todayISO, openModal, selectOptions, fmtDate, fmtDateTime, num, emptyState } from '../ui.js';
import { showRecoveryCode } from './login.js';
import { store, settings, saveSettings, audit } from '../core.js';
import { TESTS, GROUPS, STAT_SECTIONS, SPECIAL_COUNTERS, getTest, allTests, CRITICAL, parseNum, specialStatCode } from '../catalog.js';
import { APP_VERSION } from '../config.js';

const codeOptions = sel => html`<option value="">— بدون رمز —</option>${STAT_SECTIONS.map(s => html`<optgroup label="${s.code} – ${s.title}">${s.items.map(([c, n]) => html`<option value="${c}" ${raw(c === sel ? 'selected' : '')}>${c} – ${n}</option>`)}</optgroup>`)}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cell = v => { const p = parseNum(v); if (p.error || (p.text && !Number.isFinite(p.n))) throw new Error(`«${v}» ليس رقماً صحيحاً`); return p.text === '' ? null : p.n; };
const KINDS = [{ v: 'num', l: 'رقم مع وحدة وقيمة طبيعية' }, { v: 'posneg', l: 'سالب / موجب' }, { v: 'text', l: 'نص حر' }];

export default {
  title: 'الإعدادات',
  perm: 'settings',
  async render(el, { params, navigate }) {
    const tab = params.get('tab') || 'org';
    const s = settings();
    const info = store.mode === 'server' ? await store.serverInfo() : null;
    const desk = store.mode === 'desktop' ? await window.zlabDesktop.info() : null;
    const onLabPC = (desk && desk.network && desk.tunnel) || store.mode === 'server' && /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(store.serverUrl) && !(info && info.offline);
    const TABS = [['org', 'بيانات المؤسسة'], ['catalog', 'دليل الفحوصات ورموز الإحصاء'], ...(onLabPC ? [['remote', 'الاتصال من أي شبكة']] : []), ['backup', 'الحماية والنسخ الاحتياطي'], ...(desk && !desk.portable ? [['phones', 'هواتف الموظفين']] : []), ['about', 'حول النظام']];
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
        <div class="card"><div class="card-head"><h3>المطبوعات والاستخدام</h3></div><div class="grid grid-3">
          <label class="field"><span>الترويسة الإنكليزية (سطر لكل جهة)</span><textarea name="headEn" rows="3" dir="ltr">${s.headEn || ''}</textarea></label>
          <label class="field"><span>ورق نتيجة المراجع</span><select name="paper">${selectOptions([{ v: 'A5', l: 'A5 (نصف ورقة)' }, { v: 'A4', l: 'A4 (ورقة كاملة)' }], s.paper)}</select></label>
          <label class="field"><span>قفل البرنامج عند ترك الحاسوب</span><select name="lockMinutes">${selectOptions([{ v: '0', l: 'لا يُقفل' }, { v: '10', l: 'بعد 10 دقائق' }, { v: '30', l: 'بعد 30 دقيقة' }, { v: '60', l: 'بعد ساعة' }], String(s.lockMinutes ?? 30))}</select></label>
        </div></div>
        <div class="grid grid-2">
          <div class="card"><div class="card-head"><h3>قائمة الأطباء</h3></div>
            <label class="field"><span>اسم طبيب في كل سطر (تظهر كاقتراحات عند تسجيل المراجع)</span><textarea name="doctors" rows="6">${(s.doctors || []).join('\n')}</textarea></label></div>
          <div class="card"><div class="card-head"><h3>أسماء الفاحصين</h3></div>
            <label class="field"><span>اسم فاحص في كل سطر (تظهر كاقتراحات في خانة «الفاحص» لكل فحص وعند المصادقة)</span><textarea name="examiners" rows="6">${(s.examiners || []).join('\n')}</textarea></label></div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit" data-save>${icon('check')} حفظ الإعدادات <kbd>F9</kbd></button></div></form>`);
      tb.querySelector('#org').addEventListener('submit', async e => {
        e.preventDefault();
        const v = formValues(e.target);
        v.doctors = v.doctors.split('\n').map(x => x.trim()).filter(Boolean);
        v.lockMinutes = Number(v.lockMinutes);
        v.examiners = v.examiners.split('\n').map(x => x.trim()).filter(Boolean);
        try { await saveSettings(v); toast('تم حفظ الإعدادات', 'success'); } catch (ex) { toast(ex.message, 'error'); }
      });
    }

    if (tab === 'catalog') {
      const cat = s.catalog || {};
      const inp = (k, r, v, ph = '') => html`<input data-k="${k}" data-r="${r}" value="${v ?? ''}" placeholder="${ph}" inputmode="decimal" dir="ltr">`;
      const range = (k, ref) => ref.all ? html`<div class="ref-edit">${inp(k, 'all0', ref.all[0], 'أدنى')}<span>–</span>${inp(k, 'all1', ref.all[1], 'أعلى')}</div>`
        : html`<div class="ref-edit"><b>ذ</b>${inp(k, 'M0', ref.M[0])}<span>–</span>${inp(k, 'M1', ref.M[1])}</div><div class="ref-edit"><b>إ</b>${inp(k, 'F0', ref.F[0])}<span>–</span>${inp(k, 'F1', ref.F[1])}</div>`;
      const critInputs = t => t.type === 'num' && CRITICAL[t.key] ? html`<div class="ref-edit crit">${inp(t.key, 'c0', (getTest(t.key).crit || [])[0], '—')}<span>–</span>${inp(t.key, 'c1', (getTest(t.key).crit || [])[1], '—')}</div>` : '';
      const OWN = ['hb', 'hct', 'wbc', 'plt']; // تتبع الفحوصات المفردة
      const cbcFields = getTest('cbc').fields.filter(f => !OWN.includes(f.key));
      const customs = s.customTests || [];
      tb.innerHTML = String(html`<div class="stack"><div class="card"><div class="card-head"><h3>فحوصات يضيفها المختبر</h3><button class="btn btn-primary btn-sm" id="add-test">${icon('plus')} إضافة فحص</button></div>
          ${customs.length ? html`<div class="table-wrap"><table class="table compact"><thead><tr><th>الفحص</th><th>القسم</th><th>النوع</th><th>الوحدة</th><th>الطبيعي</th><th>رمز الإحصاء</th><th></th></tr></thead><tbody>
            ${customs.map((c, i) => html`<tr class="row-link" data-custom="${i}"><td><b>${c.name}</b> <small class="muted">${c.ar || ''}</small>${c.hidden ? html` <span class="badge">مخفي</span>` : ''}</td><td>${(GROUPS.find(g => g.key === c.group) || {}).label}</td><td>${(KINDS.find(k => k.v === c.kind) || {}).l}</td><td dir="ltr">${c.unit || ''}</td><td dir="ltr">${c.kind === 'num' ? `${c.lo ?? ''} – ${c.hi ?? ''}` : ''}</td><td>${c.stat || '—'}</td><td class="row-actions"><button class="icon-btn">${icon('edit')}</button></td></tr>`)}</tbody></table></div>`
            : html`<p class="muted">إذا كان المختبر يجري فحصاً غير موجود في الدليل أدناه، أضفه هنا مع وحدته وقيمته الطبيعية ورمزه في الاستمارة الشهرية.</p>`}
          ${(s.packages || []).length ? html`<div class="subhead">حزم الاختيار السريع</div><div class="packages">${s.packages.map((p, i) => html`<button type="button" class="pkg" data-delpkg="${i}" data-tip="${p.tests.map(k => (getTest(k) || { name: k }).name).join(' + ')}">${p.label} ✕</button>`)}</div>` : ''}</div>
      <div class="card" id="cat">
        <div class="banner warn">${icon('alert')}<div>القيم الطبيعية والحدود الحرجة قيم مرجعية عامة. يجب أن يراجعها <b>مسؤول المختبر</b> حسب الأجهزة والعُدد المستخدمة قبل الاعتماد عليها.</div></div>
        <p class="muted">رمز الإحصاء يحدد أين يُحتسب الفحص في الاستمارة الشهرية. الفحص «المخفي» لا يظهر عند التسجيل. القيمة خارج «الحدود الحرجة» تُظهر تنبيهاً بإبلاغ الطبيب فوراً.</p>
        <div class="table-wrap"><table class="table compact catalog-table">
          <thead><tr><th>الفحص</th><th>القسم</th><th>رمز الإحصاء</th><th>الوحدة</th><th>القيم الطبيعية</th><th>الحدود الحرجة</th><th>مخفي</th></tr></thead>
          <tbody>
            ${TESTS.map(t => html`<tr><td><b>${t.name}</b><br><small class="muted">${t.ar || ''}</small></td><td>${(GROUPS.find(g => g.key === t.group) || {}).label}</td>
              <td><select data-stat="${t.key}">${codeOptions(getTest(t.key).stat)}</select></td><td dir="ltr">${t.unit || t.cutUnit || ''}</td><td>${t.ref ? range(t.key, getTest(t.key).ref) : ''}</td><td>${critInputs(t)}</td>
              <td><input type="checkbox" data-hide="${t.key}" ${raw(getTest(t.key).hidden ? 'checked' : '')}></td></tr>
              ${t.key === 'cbc' ? cbcFields.map(f => html`<tr class="sub-row"><td>↳ ${f.label}</td><td class="muted">CBC</td><td></td><td dir="ltr">${f.unit || ''}</td><td>${range('cbc.' + f.key, f.ref)}</td><td></td><td></td></tr>`) : ''}`)}
            <tr class="group-row"><td colspan="7">السجلات الخاصة</td></tr>
            ${SPECIAL_COUNTERS.map(c => html`<tr><td><b>${c.name}</b></td><td>—</td><td><select data-stat="${c.key}">${codeOptions(specialStatCode(c.key))}</select></td><td></td><td></td><td></td><td></td></tr>`)}
          </tbody></table></div>
        <div class="form-actions sticky-actions"><button class="btn btn-ghost" id="reset-cat">إرجاع الافتراضي</button><button class="btn btn-primary" id="save-cat" data-save>${icon('check')} حفظ الدليل <kbd>F9</kbd></button></div></div></div>`);

      const reload = () => navigate('settings?tab=catalog&r=' + Date.now());
      const testForm = async i => {
        const c = i == null ? { kind: 'num', group: 'chem' } : customs[i];
        await openModal({
          title: i == null ? 'إضافة فحص' : `تعديل: ${c.name}`,
          body: String(html`<form novalidate><div class="grid grid-2">
            <label class="field"><span>اسم الفحص *</span><input name="name" dir="ltr" value="${c.name || ''}" placeholder="TSH"></label>
            <label class="field"><span>الاسم بالعربية</span><input name="ar" value="${c.ar || ''}"></label>
            <label class="field"><span>القسم</span><select name="group">${selectOptions(GROUPS.map(g => ({ v: g.key, l: g.label })), c.group)}</select></label>
            <label class="field"><span>نوع النتيجة</span><select name="kind">${selectOptions(KINDS, c.kind)}</select></label>
            <label class="field"><span>الوحدة</span><input name="unit" dir="ltr" value="${c.unit || ''}"></label>
            <div class="field"><span>القيمة الطبيعية (أدنى – أعلى)</span><div class="input-group"><input name="lo" dir="ltr" inputmode="decimal" value="${c.lo ?? ''}"><input name="hi" dir="ltr" inputmode="decimal" value="${c.hi ?? ''}"></div></div>
            <label class="field span-2"><span>رمز الإحصاء في الاستمارة الشهرية</span><select name="stat">${codeOptions(c.stat || '')}</select></label>
            ${i == null ? '' : html`<label class="check span-2"><input type="checkbox" name="hidden" ${raw(c.hidden ? 'checked' : '')}> <span>إخفاء من التسجيل (تبقى النتائج القديمة محفوظة)</span></label>`}
          </div><div class="form-error" role="alert"></div></form>`),
          actions: [{ label: 'إلغاء', value: null }, { label: 'حفظ', value: 'ok', cls: 'btn-primary' }],
          onAction: async (x, m) => {
            const v = formValues(m.querySelector('form'));
            if (!v.name) throw new Error('اكتب اسم الفحص');
            if (allTests().some(t => t.name.toLowerCase() === v.name.toLowerCase() && t.key !== c.key)) throw new Error('يوجد فحص بهذا الاسم في الدليل');
            const next = { key: c.key || 'x_' + Date.now().toString(36), name: v.name, ar: v.ar, group: v.group, kind: v.kind, unit: v.unit, lo: cell(v.lo), hi: cell(v.hi), stat: v.stat, hidden: !!v.hidden };
            await saveSettings({ customTests: i == null ? [...customs, next] : customs.map((y, j) => j === i ? next : y) });
            toast('تم حفظ الفحص', 'success');
            reload();
          }
        });
      };
      tb.querySelector('#add-test').onclick = () => testForm(null);
      tb.querySelectorAll('[data-custom]').forEach(r => r.onclick = () => testForm(+r.dataset.custom));
      tb.querySelectorAll('[data-delpkg]').forEach(b => b.onclick = async () => {
        const p = s.packages[+b.dataset.delpkg];
        if (!(await confirmDialog(`حذف الحزمة «${p.label}» من الاختيار السريع؟`, { okLabel: 'حذف', danger: true }))) return;
        try { await saveSettings({ packages: s.packages.filter(x => x !== p) }); reload(); } catch (ex) { toast(ex.message, 'error'); }
      });

      let dirty = false;
      tb.querySelector('#cat').addEventListener('input', () => { dirty = true; });
      const saveCat = async () => {
        const catalog = {};
        const read = (k, r) => { const el = tb.querySelector(`[data-k="${k}"][data-r="${r}"]`); if (!el) return null; try { const n = cell(el.value); el.classList.remove('invalid'); return n; } catch (e) { el.classList.add('invalid'); el.focus(); throw e; } };
        const readRef = (k, ref) => {
          const out = ref.all ? { all: [read(k, 'all0'), read(k, 'all1')] } : { M: [read(k, 'M0'), read(k, 'M1')], F: [read(k, 'F0'), read(k, 'F1')] };
          for (const [lo, hi] of Object.values(out)) if (lo != null && hi != null && lo >= hi) { tb.querySelector(`[data-k="${k}"]`).focus(); throw new Error('الحد الأدنى يجب أن يكون أصغر من الأعلى'); }
          return out;
        };
        try {
          for (const t of TESTS) {
            const o = {};
            const stat = tb.querySelector(`[data-stat="${t.key}"]`).value;
            if (stat !== t.stat) o.stat = stat;
            if (tb.querySelector(`[data-hide="${t.key}"]`).checked) o.hidden = true;
            if (t.ref) { const ref = readRef(t.key, t.ref); if (!same(ref, t.ref)) o.ref = ref; }
            if (CRITICAL[t.key]) { const c = [read(t.key, 'c0'), read(t.key, 'c1')]; if (!same(c, CRITICAL[t.key])) o.crit = c; }
            if (t.key === 'cbc') for (const f of t.fields.filter(x => !OWN.includes(x.key))) { const ref = readRef('cbc.' + f.key, f.ref); if (!same(ref, f.ref)) (o.fields = o.fields || {})[f.key] = ref; }
            if (Object.keys(o).length) catalog[t.key] = o;
          }
          for (const c of SPECIAL_COUNTERS) {
            const stat = tb.querySelector(`[data-stat="${c.key}"]`).value;
            if (stat !== c.stat) catalog[c.key] = { stat };
          }
          await saveSettings({ catalog });
          dirty = false;
          toast('تم حفظ دليل الفحوصات', 'success');
          return true;
        } catch (ex) { toast(ex.message, 'error'); return false; }
      };
      tb.querySelector('#save-cat').onclick = saveCat;
      tb.querySelector('#reset-cat').onclick = async () => {
        if (!(await confirmDialog('إرجاع رموز الإحصاء والقيم الطبيعية والحدود الحرجة إلى الافتراضي؟', { danger: true, okLabel: 'إرجاع' }))) return;
        try { await saveSettings({ catalog: {} }); dirty = false; toast('تم الإرجاع', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
      };
      setLeaveGuard({ dirty: () => dirty, save: saveCat });
      return () => setLeaveGuard(null);
    }

    if (tab === 'phones' && desk) {
      tb.innerHTML = String(html`<div class="card"><div class="card-head"><h3>${icon('phone')} ربط هواتف الموظفين (اختياري)</h3>${desk.network ? html`<span class="badge st-done">مفعّل</span>` : html`<span class="badge">غير مفعّل</span>`}</div>
        <p>البرنامج يعمل كاملاً على هذا الحاسوب <b>دون شبكة ودون إنترنت</b>. لا تفعّل هذا الخيار إلا إذا أردت أن يسجّل الموظفون من هواتفهم على شبكة Wi-Fi المركز.</p>
        <p class="muted">عند التفعيل يبقى البرنامج يعمل بجانب الساعة بعد إغلاق نافذته، وتظهر طريقة ربط الهواتف في صفحة «المستخدمون». يُعاد تشغيل البرنامج عند تغيير هذا الخيار.</p>
        <div class="form-actions"><button class="btn ${desk.network ? 'btn-ghost danger' : 'btn-primary'}" id="net">${desk.network ? 'إيقاف ربط الهواتف' : 'تفعيل ربط الهواتف'}</button></div></div>`);
      tb.querySelector('#net').onclick = async () => {
        if (!(await confirmDialog(desk.network ? 'إيقاف ربط الهواتف وإعادة تشغيل البرنامج؟' : 'تفعيل ربط الهواتف وإعادة تشغيل البرنامج؟', { okLabel: 'متابعة' }))) return;
        try { await store.request('/local/config', { method: 'POST', body: { network: !desk.network } }); await window.zlabDesktop.relaunch(); } catch (e) { toast(e.message, 'error'); }
      };
    }

    if (tab === 'backup' && desk) return desktopBackup(tb, desk, navigate);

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
          <tr><th>وضع التشغيل</th><td>${desk ? (desk.portable ? 'نسخة محمولة تعمل من الفلاش دون شبكة' : desk.network ? 'برنامج حاسوب مع ربط الهواتف' : 'برنامج حاسوب مستقل يعمل دون شبكة') : store.mode === 'server' ? html`حاسوب المختبر – <span dir="ltr">${store.serverUrl}</span>` : store.mode === 'cloud' ? 'سحابي (Firebase) – متعدد المستخدمين والأجهزة' : 'محلي – هذا الجهاز فقط'}</td></tr>
          <tr><th>الجهة</th><td>${s.ministry} / ${s.directorate} / ${s.sector}</td></tr>
        </tbody></table></div>`);
    }
  }
};

// =====================================================================
//  الحماية والنسخ الاحتياطي في برنامج الحاسوب
// =====================================================================
async function desktopBackup(tb, desk, navigate) {
  const req = (p, body) => store.request('/local/' + p, body ? { method: 'POST', body } : undefined);
  const b = await req('backups');
  const coded = (await store.request('/local/accounts', { auth: false })).needCode;
  const size = n => n > 1048576 ? `${(n / 1048576).toFixed(1)} م.ب` : `${Math.round(n / 1024)} ك.ب`;
  const kind = n => /before-restore/.test(n) ? 'قبل استعادة' : /before-merge/.test(n) ? 'قبل دمج' : 'يومية';
  const reload = () => navigate('settings?tab=backup&r=' + Date.now());
  tb.innerHTML = String(html`<div class="stack">
    <div class="grid grid-2">
      <div class="card"><div class="card-head"><h3>${icon('shield')} النسخ التلقائي</h3>${b.lastError ? html`<span class="badge st-pos">فشلت آخر نسخة</span>` : b.lastAt ? html`<span class="badge st-done">${icon('check')} سليمة</span>` : ''}</div>
        <p>يحفظ البرنامج نسخة كل ساعتين وعند إغلاقه، ويفحص سلامة كل نسخة.</p>
        <p class="muted">آخر نسخة: <b>${b.lastAt ? fmtDateTime(b.lastAt) : 'لا توجد بعد'}</b>${b.lastAt ? ` (${num(b.records)} سجل)` : ''}</p>
        ${b.lastError ? html`<div class="banner danger">${icon('alert')}<div>${b.lastError}</div></div>` : ''}
        <div class="form-actions"><button class="btn btn-ghost" id="open-data">فتح مجلد البيانات</button><button class="btn btn-primary" id="now">${icon('download')} نسخة احتياطية الآن</button></div></div>
      <div class="card"><div class="card-head"><h3>${icon('usb')} نسخة ثانية على فلاش أو قرص آخر</h3>${b.copyDir ? (b.copyError ? html`<span class="badge st-pos">${b.copyError}</span>` : html`<span class="badge st-done">${icon('check')} تعمل</span>`) : html`<span class="badge st-pending">غير محددة</span>`}</div>
        <p>إذا تعطل الحاسوب أو سُرق تبقى بياناتك على الفلاش. اترك الفلاش موصولاً أو أوصله مرة كل أسبوع، والنسخ يتم تلقائياً.</p>
        ${b.copyDir ? html`<p class="muted">المكان: <b dir="ltr">${b.copyDir}</b><br>آخر نسخ: ${b.copyAt ? fmtDateTime(b.copyAt) : 'لم يتم بعد'}</p>` : ''}
        <div class="form-actions">${b.copyDir ? html`<button class="btn btn-ghost" id="copy-off">إلغاء</button>` : ''}<button class="btn btn-primary" id="copy-dir">${b.copyDir ? 'تغيير المكان' : 'اختيار الفلاش'}</button></div>
        <p class="hint">الملفات فيها بيانات صحية سرية. احتفظ بالفلاش في مكان مقفل.</p></div>
    </div>
    <div class="grid grid-2">
      <div class="card"><div class="card-head"><h3>${icon('upload')} دمج بيانات من ملف قديم</h3></div>
        <p>يضيف مراجعي الملف القديم <b dir="ltr">zawraa-lab.db</b> إلى البيانات الحالية <b>دون حذف أي شيء</b> ودون تكرار.</p>
        <div class="form-actions"><button class="btn btn-primary" id="merge">اختيار الملف ودمجه</button></div></div>
      <div class="card"><div class="card-head"><h3>${icon('key')} رمز استعادة كلمة المرور</h3>${coded ? html`<span class="badge st-done">${icon('check')} موجود</span>` : html`<span class="badge st-pos">غير موجود</span>`}</div>
        <p>إذا نسي المدير كلمة المرور يدخل بهذا الرمز. اطبعه واحفظه في مكان مقفل.</p>
        <div class="form-actions"><button class="btn btn-primary" id="code">${coded ? 'إنشاء رمز جديد' : 'إنشاء الرمز'}</button></div></div>
    </div>
    <div class="card"><div class="card-head"><h3>${icon('history')} استعادة نسخة احتياطية</h3><button class="btn btn-ghost btn-sm" id="restore-file">استعادة من فلاش…</button></div>
      <p class="muted">الاستعادة تُرجع البيانات <b>كما كانت</b> وقت النسخة، ويحفظ البرنامج نسخة من الوضع الحالي قبلها حتى تستطيع التراجع.</p>
      ${b.backups.length ? html`<div class="table-wrap backups"><table class="table compact"><thead><tr><th>التاريخ</th><th>النوع</th><th>الحجم</th><th></th></tr></thead><tbody>
        ${b.backups.map(x => html`<tr><td>${fmtDateTime(x.at)}</td><td>${kind(x.name)}</td><td>${size(x.size)}</td><td class="row-actions"><button class="btn btn-ghost btn-sm" data-restore="${x.name}">استعادة</button></td></tr>`)}</tbody></table></div>` : emptyState('لا توجد نسخ بعد', '', 'history')}</div>
  </div>`);

  const busy = async (btn, fn) => { const h = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner sm"></span> يرجى الانتظار…'; try { await fn(); } catch (e) { toast(e.message, 'error', 8000); } finally { btn.disabled = false; btn.innerHTML = h; } };
  const describe = i => `${num(i.records)} سجل (${num(i.visits)} مراجع)${i.from ? ` من ${fmtDate(i.from)} إلى ${fmtDate(i.to)}` : ''}`;
  const doRestore = (btn, src) => busy(btn, async () => {
    const i = await req('inspect', src);
    if (!i.users) throw new Error('هذه النسخة لا تحتوي على حسابات ولا يمكن استعادتها');
    if (!(await confirmDialog(`النسخة سليمة وفيها ${describe(i)}.\nستحل محل البيانات الحالية، وكل ما أُدخل بعد وقتها لن يظهر. هل تريد الاستعادة؟`, { title: 'استعادة نسخة احتياطية', okLabel: 'استعادة', danger: true }))) return;
    const r = await req('restore', src);
    await store.logout(); // جلسة الدخول لم تعد صالحة بعد الاستعادة
    await openModal({ title: 'تمت الاستعادة', body: String(html`<p class="confirm-msg">استُعيد ${num(r.records)} سجل. سجّل الدخول من جديد بحسابات النسخة المستعادة.</p>`), actions: [{ label: 'حسناً', value: true, cls: 'btn-primary' }] });
  });
  tb.querySelector('#open-data').onclick = () => window.zlabDesktop.openData();
  tb.querySelector('#now').onclick = e => busy(e.currentTarget, async () => { const r = await req('backup', {}); toast(r.copyError ? `حُفظت النسخة على الحاسوب، أما الفلاش: ${r.copyError}` : 'حُفظت نسخة احتياطية سليمة', r.copyError ? 'warn' : 'success', 6000); reload(); });
  tb.querySelector('#copy-dir').onclick = e => busy(e.currentTarget, async () => { const dir = await window.zlabDesktop.pickFolder(); if (!dir) return; const r = await req('config', { copyDir: dir }); toast(r.copyError ? r.copyError : 'تم. حُفظت أول نسخة في المكان المختار', r.copyError ? 'error' : 'success', 6000); reload(); });
  const off = tb.querySelector('#copy-off'); if (off) off.onclick = e => busy(e.currentTarget, async () => { await req('config', { copyDir: '' }); reload(); });
  tb.querySelector('#merge').onclick = e => busy(e.currentTarget, async () => {
    const path = await window.zlabDesktop.pickFile(); if (!path) return;
    const i = await req('inspect', { path });
    if (!(await confirmDialog(`في الملف ${describe(i)}. هل تريد إضافتها إلى البيانات الحالية؟`, { okLabel: 'دمج' }))) return;
    const r = await req('merge', { path });
    await openModal({ title: 'تم الدمج', body: String(html`<p class="confirm-msg">أُضيف ${num(r.added)} سجل، وحُدّث ${num(r.updated)}، وحسابات جديدة: ${num(r.users)}.${r.deleted ? html`<br>لم يُضف ${num(r.deleted)} سجل لأنه محذوف سابقاً من هذا الحاسوب.` : ''}</p>`), actions: [{ label: 'حسناً', value: true, cls: 'btn-primary' }] });
    reload();
  });
  tb.querySelector('#code').onclick = e => busy(e.currentTarget, async () => {
    if (coded && !(await confirmDialog('إنشاء رمز جديد يُلغي الرمز القديم. هل تريد المتابعة؟', { okLabel: 'إنشاء' }))) return;
    await showRecoveryCode((await req('recovery', {})).code); reload();
  });
  tb.querySelector('#restore-file').onclick = async e => { const btn = e.currentTarget; const path = await window.zlabDesktop.pickFile(); if (path) doRestore(btn, { path }); };
  tb.querySelectorAll('[data-restore]').forEach(x => x.onclick = () => doRestore(x, { name: x.dataset.restore }));
}
