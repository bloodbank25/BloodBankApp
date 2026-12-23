import { html, raw, icon, toast, formValues, openModal, selectOptions } from '../ui.js';
import { store, settings, audit } from '../core.js';
import { LOGO_SVG } from '../print.js';
import { renderConnect } from './connect.js';
import { printDoc, printHeader } from '../print.js';

const USER_RE = /^[a-z0-9._-]{3,24}$/;

export async function render(el, { onDone }) {
  let setup = false;
  try { setup = await store.needsSetup(); } catch (e) { toast(e.message, 'error'); }
  const s = settings();
  const cloud = store.mode === 'cloud';
  const desk = store.mode === 'desktop';
  const srv = store.mode === 'server';
  const srvHost = srv ? store.serverUrl.replace(/^https?:\/\//, '') : '';
  const online = srv ? !!(await store.serverInfo()) : false;
  const onLabPC = desk || srv && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(store.serverUrl).hostname);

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
          <input name="username" required autofocus autocomplete="username" autocapitalize="off" spellcheck="false" dir="ltr" placeholder="username"></label>
        <label class="field"><span>كلمة المرور</span>
          <span class="pw-wrap"><input name="password" type="password" required autocomplete="${setup ? 'new-password' : 'current-password'}" dir="ltr"><button type="button" class="pw-eye icon-btn" tabindex="-1" aria-label="إظهار كلمة المرور">${icon('eye')}</button></span></label>
        ${setup ? html`<label class="field"><span>تأكيد كلمة المرور</span><input name="password2" type="password" required autocomplete="new-password" dir="ltr"></label>` : ''}
        <div class="form-error" id="auth-error" role="alert"></div>
        ${!setup && onLabPC ? html`<button type="button" class="link" id="forgot" style="align-self:flex-start">نسيت كلمة المرور؟</button>` : ''}
        <button class="btn btn-primary btn-block btn-lg" type="submit" id="auth-submit">${setup ? 'إنشاء حساب المدير والبدء' : 'دخول'}</button>
        ${desk ? (setup ? html`<button type="button" class="link" id="import-old">لديّ بيانات من حاسوب سابق أو فلاش: استعادتها</button>` : '') : srv ? html`<div class="auth-mode ${online ? 'cloud' : 'local'}">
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
  el.querySelectorAll('.pw-eye').forEach(b => b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; i.focus(); });
  const old = el.querySelector('#import-old');
  if (old) old.onclick = async () => {
    const path = await window.zlabDesktop.pickFile();
    if (!path) return;
    try {
      const r = await store.request('/local/first-import', { method: 'POST', auth: false, body: { path } });
      await openModal({ title: 'تمت استعادة البيانات', body: String(html`<p class="confirm-msg">أُضيف ${r.added} سجل و ${r.users} حساب. سجّل الدخول بحسابك السابق.</p>`), actions: [{ label: 'حسناً', value: true, cls: 'btn-primary' }] });
      location.reload();
    } catch (ex) { toast(ex.message, 'error', 8000); }
  };

  const form = el.querySelector('#auth-form');
  const firstField = form.elements.fullName || form.elements.username;
  if (window.innerWidth > 900) firstField.focus();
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
      if (setup) { const r = await store.setupAdmin(v); if (r && r.recoveryCode) await showRecoveryCode(r.recoveryCode); } else await store.login(v.username, v.password);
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
  let users = [], needCode = false;
  try {
    const r = await fetch(base + '/api/local/accounts', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'تعذر');
    users = j.users; needCode = !!j.needCode;
  } catch (e) { toast(e.message || 'تعذر الاتصال', 'error'); return; }
  const roleName = { admin: 'مدير النظام', supervisor: 'مسؤول المختبر', technician: 'فني مختبر', viewer: 'مشاهد' };
  const opts = users.map(u => ({ v: u.username, l: `${u.fullName} (${u.username}) – ${roleName[u.role] || u.role}` }));
  const firstAdmin = (users.find(u => u.role === 'admin') || users[0] || {}).username;
  await openModal({
    title: 'استعادة كلمة المرور',
    body: String(html`<form novalidate>
      <p class="muted">اختر الحساب واكتب كلمة مرور جديدة.</p>
      ${needCode ? html`<label class="field"><span>رمز الاستعادة (المطبوع عند مدير النظام)</span><input name="code" dir="ltr" autocomplete="off" placeholder="XXXX-XXXX-XXXX"></label>` : ''}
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
      const r = await fetch(base + '/api/local/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: f.elements.username.value, password: pw1, code: needCode ? f.elements.code.value : '' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err.textContent = j.error || 'تعذر الحفظ'; return false; }
      toast(`تم تعيين كلمة مرور جديدة للحساب ${f.elements.username.value}. سجّل الدخول الآن.`, 'success', 6000);
      return true;
    }
  });
}

/** عرض رمز الاستعادة مرة واحدة مع طباعته */
export function showRecoveryCode(code) {
  return openModal({
    title: 'رمز استعادة كلمة المرور',
    body: String(html`<p>اطبع هذا الرمز أو اكتبه، واحفظه في مكان مقفل. تحتاجه إذا نسيت كلمة المرور، ولن يظهر مرة أخرى.</p>
      <div class="big-code" dir="ltr">${code}</div>
      <button type="button" class="btn btn-ghost btn-block" id="print-code">${icon('print')} طباعة الرمز</button>`),
    actions: [{ label: 'حفظت الرمز', value: true, cls: 'btn-primary' }],
    onOpen: m => { m.querySelector('#print-code').onclick = () => printDoc(html`<div class="p-page">${printHeader('رمز استعادة كلمة المرور', 'سري – يُحفظ في مكان مقفل لدى مدير النظام')}<p style="text-align:center;font-size:30px;letter-spacing:3px;margin:40px 0" dir="ltr"><b>${code}</b></p></div>`); }
  });
}
