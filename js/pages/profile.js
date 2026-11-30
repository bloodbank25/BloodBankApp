import { html, icon, toast, formValues } from '../ui.js';
import { store, ROLES, currentUser, audit } from '../core.js';

export default {
  title: 'حسابي',
  async render(el) {
    const u = currentUser();
    el.innerHTML = String(html`
      <div class="grid grid-2">
        <div class="card">
          <div class="patient-main"><div class="avatar lg">${u.fullName.charAt(0)}</div>
            <div><h3>${u.fullName}</h3><div class="meta-line"><span dir="ltr">${u.username}</span><span>${(ROLES[u.role] || {}).label}</span>${u.jobTitle ? html`<span>${u.jobTitle}</span>` : ''}</div></div></div>
          <p class="muted mt">${(ROLES[u.role] || {}).desc}</p>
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
  }
};
