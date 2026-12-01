import { html, raw, icon, esc } from '../ui.js';
import { LOGO_SVG } from '../print.js';
import { isNativeApp } from '../core.js';
import { SERVER_KEY, normalizeServerUrl, probeServer } from '../store/server.js';

/** شاشة ربط التطبيق بحاسوب المختبر */
export async function renderConnect(el, { current = '', pending = 0, canCancel = false } = {}) {
  el.innerHTML = String(html`
  <div class="auth">
    <section class="auth-brand">
      <div class="auth-brand-inner">
        <div class="auth-logo">${raw(LOGO_SVG)}</div>
        <h1>ربط التطبيق<br>بحاسوب المختبر</h1>
        <ul class="auth-points">
          <li>${icon('device')} جميع البيانات محفوظة على حاسوب المختبر</li>
          <li>${icon('cloudOff')} يعمل التطبيق دون اتصال ويحفظ على الهاتف</li>
          <li>${icon('cloud')} يرفع البيانات تلقائياً عند الاتصال بشبكة المركز</li>
        </ul>
      </div>
    </section>
    <section class="auth-form-wrap">
      <form class="auth-form" id="connect-form" novalidate>
        <div class="auth-logo-sm">${raw(LOGO_SVG)}</div>
        <h2>عنوان حاسوب المختبر</h2>
        <p class="muted">اكتب العنوان الظاهر في نافذة الخادم على حاسوب المختبر (يجب أن يكون الهاتف متصلاً بشبكة Wi-Fi المركز).</p>
        <label class="field"><span>العنوان</span>
          <input name="url" dir="ltr" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="192.168.1.10:8080" value="${current.replace(/^https?:\/\//, '')}"></label>
        ${pending ? html`<div class="banner warn">${icon('alert')} <div>توجد ${pending} عملية على هذا الجهاز لم تُرفع بعد. تغيير العنوان قد يؤخر رفعها.</div></div>` : ''}
        <div class="form-error" id="c-error" role="alert"></div>
        <div class="hint" id="c-ok"></div>
        <button class="btn btn-primary btn-block btn-lg" type="submit" id="c-submit">${icon('cloud')} اتصال</button>
        ${canCancel ? html`<a class="btn btn-ghost btn-block" href="#" id="c-cancel">إلغاء</a>` : ''}
        ${!isNativeApp() && current ? html`<button type="button" class="link" id="c-local">استخدام النظام على هذا الجهاز فقط (بدون حاسوب المختبر)</button>` : ''}
        <div class="auth-mode local">${icon('sparkle')}<span>لا تعرف العنوان؟ شغّل الخادم على حاسوب المختبر (ملف start-windows.bat) وسيظهر العنوان في نافذته.</span></div>
      </form>
    </section>
  </div>`);

  const form = el.querySelector('#connect-form');
  const err = el.querySelector('#c-error');
  const ok = el.querySelector('#c-ok');
  const btn = el.querySelector('#c-submit');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.textContent = ''; ok.textContent = '';
    const url = normalizeServerUrl(form.elements.url.value);
    if (!url) { err.textContent = 'اكتب عنواناً صحيحاً، مثل 192.168.1.10:8080'; return; }
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner sm"></span> جارِ الاتصال…';
    const info = await probeServer(url, 6000);
    if (!info) {
      err.textContent = `تعذر الوصول إلى ${url}. تأكد أن الهاتف على شبكة المركز وأن الخادم يعمل على الحاسوب وأن العنوان صحيح.`;
      btn.disabled = false;
      btn.innerHTML = `${icon('cloud')} اتصال`;
      return;
    }
    ok.innerHTML = `${icon('checkCircle')} تم الاتصال بـ ${esc(info.center || 'حاسوب المختبر')}`;
    localStorage.setItem(SERVER_KEY, url);
    setTimeout(() => { history.replaceState(null, '', location.pathname + location.search + '#/dashboard'); location.reload(); }, 500);
  });
  const cancel = el.querySelector('#c-cancel');
  if (cancel) cancel.onclick = e => { e.preventDefault(); location.reload(); };
  const local = el.querySelector('#c-local');
  if (local) local.onclick = () => { localStorage.removeItem(SERVER_KEY); location.reload(); };
}
