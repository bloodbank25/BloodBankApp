import { html, raw, icon, toast, formValues } from '../ui.js';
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
        <button type="button" class="link" id="change-server">تغيير عنوان حاسوب المختبر</button>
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
        <button class="btn btn-primary btn-block btn-lg" type="submit" id="auth-submit">${setup ? 'إنشاء حساب المدير والبدء' : 'دخول'}</button>
        ${srv ? html`<div class="auth-mode ${online ? 'cloud' : 'local'}">
          ${icon(online ? 'cloud' : 'cloudOff')}
          <span>${online ? html`متصل بحاسوب المختبر <b dir="ltr">${srvHost}</b>` : html`غير متصل بحاسوب المختبر (<span dir="ltr">${srvHost}</span>). يمكن الدخول بحساب سبق استخدامه على هذا الجهاز، وتُرفع البيانات لاحقاً.`}
          <br><button type="button" class="link" id="change-server">تغيير عنوان حاسوب المختبر</button></span>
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

