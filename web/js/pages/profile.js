import { html, icon, toast, formValues } from '../ui.js';
import { store, ROLES, currentUser, audit, isNativeApp } from '../core.js';

export default {
  title: 'حسابي',
  async render(el) {
    let cleanup = null;
    const u = currentUser();
    el.innerHTML = String(html`
      <div class="grid grid-2">
        <div class="card">
          <div class="patient-main"><div class="avatar lg">${u.fullName.charAt(0)}</div>
            <div><h3>${u.fullName}</h3><div class="meta-line"><span dir="ltr">${u.username}</span><span>${(ROLES[u.role] || {}).label}</span>${u.jobTitle ? html`<span>${u.jobTitle}</span>` : ''}</div></div></div>
          <p class="muted mt">${(ROLES[u.role] || {}).desc}</p>
          ${store.mode === 'server' ? html`<div class="card-head mt"><h3>${icon('device')} حاسوب المختبر</h3></div>
            <div class="meta-line"><span dir="ltr">${store.serverUrl}</span><span id="sync-info"></span></div>
            <div class="form-actions"><button class="btn btn-ghost btn-sm" id="sync-now">${icon('cloud')} مزامنة الآن</button>
            ${isNativeApp() ? html`<button class="btn btn-ghost btn-sm" id="change-srv">${icon('edit')} تغيير عنوان الحاسوب</button>` : ''}</div>` : ''}
        </div>
        <form class="card" id="pw" novalidate>
          <div class="card-head"><h3>${icon('key')} تغيير كلمة المرور</h3></div>
          <label class="field"><span>كلمة المرور الحالية</span><input type="password" name="old" dir="ltr" autocomplete="current-password"></label>
          <label class="field"><span>كلمة المرور الجديدة</span><input type="password" name="pw1" dir="ltr" autocomplete="new-password"></label>
          <label class="field"><span>تأكيد كلمة المرور الجديدة</span><input type="password" name="pw2" dir="ltr" autocomplete="new-password"></label>
          <div class="form-error" role="alert"></div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">حفظ كلمة المرور</button></div>
        </form>
      </div>`);
    if (store.mode === 'server') {
      const info = el.querySelector('#sync-info');
      const off = store.onStatus(st => {
        info.textContent = (st.pending ? `${st.pending} عملية بانتظار الرفع · ` : 'لا توجد عمليات معلّقة · ') + (st.lastSync ? 'آخر مزامنة ' + new Date(st.lastSync).toLocaleString('en-GB') : 'لم تتم مزامنة بعد');
      });
      el.querySelector('#sync-now').onclick = async () => { await store.syncNow(); const st = store.status; toast(st.state === 'online' ? 'تمت المزامنة' : 'تعذر الاتصال بحاسوب المختبر', st.state === 'online' ? 'success' : 'warn'); };
      const chg = el.querySelector('#change-srv');
      if (chg) chg.onclick = async () => {
        const { renderConnect } = await import('./connect.js');
        renderConnect(document.getElementById('app'), { current: store.serverUrl, pending: await store.pendingCount(), canCancel: true });
      };
      cleanup = off;
    }
    const f = el.querySelector('#pw');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = formValues(f);
      const err = f.querySelector('.form-error');
      err.textContent = '';
      if (!v.old || !v.pw1) { err.textContent = 'أكمل الحقول'; return; }
      if (v.pw1.length < 6) { err.textContent = 'كلمة المرور الجديدة 6 أحرف على الأقل'; return; }
      if (v.pw1 !== v.pw2) { err.textContent = 'كلمتا المرور غير متطابقتين'; return; }
      try {
        await store.changePassword(v.old, v.pw1);
        audit('user', 'users', u.uid, 'تغيير كلمة المرور');
        toast('تم تغيير كلمة المرور', 'success');
        f.reset();
      } catch (ex) { err.textContent = ex.message; }
    });
    return () => cleanup && cleanup();
  }
};
