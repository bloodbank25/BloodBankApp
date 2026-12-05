import { html, raw, icon, toast, formValues, openModal, selectOptions } from '../ui.js';
import { store, settings, audit } from '../core.js';
import { LOGO_SVG } from '../print.js';
import { renderConnect } from './connect.js';

const USER_RE = /^[a-z0-9._-]{3,24}$/;

export async function render(el, { onDone }) {
  let setup = false;
  try { setup = await store.needsSetup(); } catch (e) { toast(e.message, 'error'); }
  const s = settings();
  const cloud = store.mode === 'cloud';
  const srv = store.mode === 'server';
  const srvHost = srv ? store.serverUrl.replace(/^https?:\/\//, '') : '';
  const online = srv ? !!(await store.serverInfo()) : false;
  const onLabPC = srv && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(store.serverUrl).hostname);

  // الهاتف لا يعرض صفحة إنشاء المدير: الإعداد الأولي يتم من الحاسوب فقط
  if (setup && srv && !onLabPC) {
    el.innerHTML = String(html`
    <div class="auth"><section class="auth-form-wrap" style="grid-column:1/-1">
      <div class="auth-form">
        <div class="auth-logo-sm" style="display:block">${raw(LOGO_SVG)}</div>
        <h2>النظام لم يُجهَّز بعد</h2>
        <p class="muted">حاسوب المختبر (<span dir="ltr">${srvHost}</span>) لا يحتوي على أي حساب حتى الآن.</p>
        <div class="banner warn">${icon('alert')}<div>
          1. افتح برنامج <b>مختبر الزوراء</b> على حاسوب المختبر وأنشئ حساب <b>مدير النظام</b>.<br>
          2. من صفحة <b>المستخدمون</b> أنشئ حساباً لكل موظف.<br>
          3. ارجع هنا واضغط «إعادة المحاولة» وسجّل الدخول باسم المستخدم وكلمة المرور.</div></div>
        <button class="btn btn-primary btn-block btn-lg" id="retry">إعادة المحاولة</button>
        <button type="button" class="link" id="change-server">البحث عن حاسوب المختبر / تغيير العنوان</button>
      </div></section></div>`);
    el.querySelector('#retry').onclick = () => render(el, { onDone });
    el.querySelector('#change-server').onclick = () => renderConnect(el, { current: store.serverUrl, canCancel: true });
    return;
  }

  el.innerHTML = String(html`
  <div class="auth">
    <section class="auth-brand">
      <div class="auth-brand-inner">
        <div class="auth-logo">${raw(LOGO_SVG)}</div>
        <div class="auth-org">${s.ministry}<br>${s.directorate} – ${s.sector}</div>
        <h1>نظام إدارة مختبر<br>${s.center}</h1>
        <ul class="auth-points">
          <li>${icon('check')} السجل اليومي للمراجعين ونتائج الفحوصات</li>
          <li>${icon('check')} سجلات الملاريا وفيروسات الحوامل وغربلة حديثي الولادة</li>
          <li>${icon('check')} التقارير اليومية والاستمارة الإحصائية الشهرية تلقائياً</li>
          <li>${icon('check')} حسابات للعاملين بصلاحيات محددة وسجل نشاط كامل</li>
        </ul>
      </div>
    </section>
    <section class="auth-form-wrap">
      <form class="auth-form" id="auth-form" autocomplete="on" novalidate>
        <div class="auth-logo-sm">${raw(LOGO_SVG)}</div>
        <h2>${setup ? 'الإعداد الأولي للنظام' : 'تسجيل الدخول'}</h2>
        <p class="muted">${setup ? 'أنشئ حساب مدير النظام. سيتمكن المدير لاحقاً من إضافة حسابات العاملين في المختبر.' : `مختبر ${s.center}`}</p>
        ${setup ? html`
          <label class="field"><span>الاسم الكامل</span><input name="fullName" required placeholder="مثال: أحمد محمد علي"></label>` : ''}
        <label class="field"><span>اسم المستخدم</span>
          <input name="username" required autocomplete="username" autocapitalize="off" spellcheck="false" dir="ltr" placeholder="username"></label>
        <label class="field"><span>كلمة المرور</span>
          <input name="password" type="password" required autocomplete="${setup ? 'new-password' : 'current-password'}" dir="ltr"></label>
        ${setup ? html`<label class="field"><span>تأكيد كلمة المرور</span><input name="password2" type="password" required autocomplete="new-password" dir="ltr"></label>` : ''}
        <div class="form-error" id="auth-error" role="alert"></div>
        ${!setup && onLabPC ? html`<button type="button" class="link" id="forgot" style="align-self:flex-start">نسيت كلمة المرور؟</button>` : ''}
        <button class="btn btn-primary btn-block btn-lg" type="submit" id="auth-submit">${setup ? 'إنشاء حساب المدير والبدء' : 'دخول'}</button>
        ${srv ? html`<div class="auth-mode ${online ? 'cloud' : 'local'}">
          ${icon(online ? 'cloud' : 'cloudOff')}
          <span>${online ? html`متصل بحاسوب المختبر <b dir="ltr">${srvHost}</b>` : html`غير متصل بحاسوب المختبر (<span dir="ltr">${srvHost}</span>). يمكن الدخول بحساب سبق استخدامه على هذا الجهاز، وتُرفع البيانات لاحقاً.`}
          <br><button type="button" class="link" id="change-server">البحث عن حاسوب المختبر / تغيير العنوان</button></span>
        </div>` : html`<div class="auth-mode ${cloud ? 'cloud' : 'local'}">
          ${icon(cloud ? 'cloud' : 'device')}
          <span>${cloud ? 'الوضع السحابي: يمكن للعاملين الدخول من هواتفهم وأي جهاز' : 'الوضع المحلي: البيانات محفوظة على هذا الجهاز فقط'}
          <br><button type="button" class="link" id="change-server">ربط بحاسوب المختبر</button></span>
        </div>`}
      </form>
    </section>
  </div>`);

  const chg = el.querySelector('#change-server');
  if (chg) chg.onclick = async () => {
    const pending = store.pendingCount ? await store.pendingCount().catch(() => 0) : 0;
    renderConnect(el, { current: srv ? store.serverUrl : '', pending, canCancel: true });
  };

  const forgot = el.querySelector('#forgot');
  if (forgot) forgot.onclick = () => resetFromLabPC(store.serverUrl);

  const form = el.querySelector('#auth-form');
  const err = el.querySelector('#auth-error');
  const btn = el.querySelector('#auth-submit');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.textContent = '';
    const v = formValues(form);
    v.username = (v.username || '').toLowerCase();
    if (!v.username || !v.password) { err.textContent = 'أدخل اسم المستخدم وكلمة المرور'; return; }
    if (setup) {
      if (!v.fullName) { err.textContent = 'أدخل الاسم الكامل'; return; }
      if (!USER_RE.test(v.username)) { err.textContent = 'اسم المستخدم: أحرف إنكليزية صغيرة أو أرقام (3 – 24 حرفاً) دون مسافات'; return; }
      if (v.password.length < 6) { err.textContent = 'كلمة المرور 6 أحرف على الأقل'; return; }
      if (v.password !== v.password2) { err.textContent = 'كلمتا المرور غير متطابقتين'; return; }
    }
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner sm"></span> جارِ التحقق…';
    try {
      if (setup) await store.setupAdmin(v); else await store.login(v.username, v.password);
      audit(setup ? 'create' : 'login', setup ? 'users' : 'system', store.user.uid, setup ? 'إنشاء حساب مدير النظام' : '');
      await onDone();
    } catch (ex) {
      err.textContent = ex.message || String(ex);
      btn.disabled = false;
      btn.textContent = setup ? 'إنشاء حساب المدير والبدء' : 'دخول';
    }
  });
}


/** استعادة كلمة المرور – تعمل فقط على حاسوب المختبر نفسه */
async function resetFromLabPC(base) {
  let users = [];
  try {
    const r = await fetch(base + '/api/local/accounts', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'تعذر');
    users = j.users;
  } catch (e) { toast(e.message || 'تعذر الاتصال', 'error'); return; }
  const roleName = { admin: 'مدير النظام', supervisor: 'مسؤول المختبر', technician: 'فني مختبر', viewer: 'مشاهد' };
  const opts = users.map(u => ({ v: u.username, l: `${u.fullName} (${u.username}) – ${roleName[u.role] || u.role}` }));
  const firstAdmin = (users.find(u => u.role === 'admin') || users[0] || {}).username;
  await openModal({
    title: 'استعادة كلمة المرور',
    body: String(html`<form novalidate>
      <p class="muted">هذه الخدمة متاحة فقط على حاسوب المختبر. اختر الحساب واكتب كلمة مرور جديدة.</p>
      <label class="field"><span>الحساب</span><select name="username">${selectOptions(opts, firstAdmin)}</select></label>
      <label class="field"><span>كلمة المرور الجديدة</span><input name="pw1" type="password" dir="ltr" autocomplete="new-password"></label>
      <label class="field"><span>تأكيد كلمة المرور</span><input name="pw2" type="password" dir="ltr" autocomplete="new-password"></label>
      <div class="form-error" role="alert"></div></form>`),
    actions: [{ label: 'إلغاء', value: null }, { label: 'حفظ كلمة المرور', value: 'ok', cls: 'btn-primary' }],
    onAction: async (v, m) => {
      const f = m.querySelector('form'); const err = m.querySelector('.form-error');
      const pw1 = f.elements.pw1.value, pw2 = f.elements.pw2.value;
      if (pw1.length < 6) { err.textContent = 'كلمة المرور 6 أحرف على الأقل'; return false; }
      if (pw1 !== pw2) { err.textContent = 'كلمتا المرور غير متطابقتين'; return false; }
      const r = await fetch(base + '/api/local/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: f.elements.username.value, password: pw1 }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err.textContent = j.error || 'تعذر الحفظ'; return false; }
      toast(`تم تعيين كلمة مرور جديدة للحساب ${f.elements.username.value}. سجّل الدخول الآن.`, 'success', 6000);
      return true;
    }
  });
}
