import { html, raw, icon, toast, openModal, selectOptions, fmtDate, toISO, emptyState } from '../ui.js';
import { store, ROLES, currentUser, audit } from '../core.js';
import qrcode from '../vendor/qrcode.js';

function qrSvg(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

const USER_RE = /^[a-z0-9._-]{3,24}$/;
const roleOptions = Object.entries(ROLES).map(([v, r]) => ({ v, l: r.label }));

export default {
  title: 'المستخدمون والصلاحيات',
  perm: 'users',
  async render(el) {
    const appUrl = location.origin + location.pathname;
    let users = [];
    let serverAddrs = [];
    let primary = '', remoteAddrs = [], offline = false;
    if (['server', 'desktop'].includes(store.mode)) { const info = await store.serverInfo(); serverAddrs = (info && info.addresses) || []; remoteAddrs = (info && info.remote) || []; primary = serverAddrs[0] || ''; offline = !!(info && info.offline); }
    const remoteHttps = remoteAddrs.find(a => a.startsWith('https:')) || '';

    const phoneBox = () => html`<div class="banner ok connect-banner">${icon('phone')} <div class="connect-text"><b>ربط هواتف الموظفين</b> (على شبكة Wi-Fi المركز نفسها)<br>
      <b>Android:</b> يفتح تطبيق «مختبر الزوراء» ويضغط «البحث تلقائياً».<br><b>iPhone:</b> يوجّه الكاميرا إلى الرمز ثم يضغط الرابط الظاهر.</div>
      <div class="qr-list"><figure class="qr-box">${raw(qrSvg(primary))}<figcaption dir="ltr">${primary.replace(/^http:\/\//, '')}</figcaption></figure></div></div>`;
    const load = async () => { users = (await store.listUsers()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); draw(); };

    function draw() {
      const me = currentUser();
      el.innerHTML = String(html`
        <div class="page-head">
          <div class="muted">${users.length} حساب — ${users.filter(u => u.active).length} مفعّل</div>
          <div class="page-actions"><button class="btn btn-primary" id="add">${icon('plus')} إضافة مستخدم</button></div>
        </div>
        ${store.mode === 'desktop' ? (serverAddrs.length ? phoneBox() : '') : offline ? html`<div class="banner">${icon('device')} <div><b>النسخة المحمولة – دون اتصال:</b> النظام يعمل على هذا الحاسوب فقط، والبيانات محفوظة على الفلاش بجانب البرنامج. يدخل كل موظف بحسابه من هذا الحاسوب.</div></div>`
          : store.mode === 'server' ? html`<div class="banner ok connect-banner">${icon('device')} <div class="connect-text"><b>ربط هواتف الموظفين بهذا الحاسوب</b><br>
            <b>Android:</b> يفتح تطبيق «مختبر الزوراء» ويضغط «البحث تلقائياً» أو يكتب العنوان:
            ${primary ? html` <b dir="ltr" class="url">${primary.replace(/^http:\/\//, '')}</b>` : html` <b dir="ltr">${store.serverUrl}</b>`}<br>
            <b>iPhone:</b> يفتح <b>الكاميرا</b> ويوجّهها إلى الرمز ← يضغط الرابط الظاهر فيفتح في Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية».<br>
            <span class="muted">يجب أن يكون الهاتف على شبكة Wi-Fi المركز نفسها.</span>
            ${serverAddrs.length > 1 ? html`<br><span class="muted">إذا لم يعمل العنوان أعلاه جرّب: ${serverAddrs.slice(1).map(a => html` <span dir="ltr">${a.replace(/^http:\/\//, '')}</span>`)}</span>` : ''}</div>
            ${primary ? html`<div class="qr-list"><figure class="qr-box">${raw(qrSvg(primary))}<figcaption dir="ltr">${primary.replace(/^http:\/\//, '')}</figcaption></figure></div>` : ''}</div>`
          : store.mode === 'local' ? html`<div class="banner warn">${icon('device')} <div><b>الوضع المحلي:</b> الحسابات تعمل على هذا الجهاز فقط. لكي يدخل العاملون من هواتفهم شغّل «خادم المختبر» على حاسوب المختبر (راجع README).</div></div>`
          : html`<div class="banner ok">${icon('cloud')} <div>يدخل العاملون من هواتفهم عبر الرابط: <b dir="ltr" class="url">${appUrl}</b> <button class="btn btn-ghost btn-sm" id="copy">نسخ الرابط</button><br><span class="muted">نصيحة: من متصفح الهاتف اختر «إضافة إلى الشاشة الرئيسية» ليعمل كتطبيق.</span></div></div>`}
        ${store.mode === 'server' && !offline ? html`<div class="card"><div class="card-head"><h3>${icon('cloud')} الاتصال من أي شبكة (خارج المركز وبيانات الهاتف)</h3>
            ${remoteHttps ? html`<span class="badge st-done">يعمل</span>` : html`<span class="badge st-pending">غير مفعّل</span>`}</div>
          ${remoteHttps ? html`<p>الهواتف تتصل بهذا الحاسوب من أي شبكة على العنوان: <b dir="ltr" class="url">${remoteHttps.replace(/^https:\/\//, '')}</b></p>
              <p class="muted">يحفظه تطبيق الهاتف تلقائياً عند فتحه مرة واحدة على شبكة المركز، ثم يتحول إليه خارج المركز ويعود إلى شبكة المركز عند الدخول إليها.</p>`
            : html`<p class="muted">لكي يعمل التطبيق من أي شبكة دون VPN ودون تثبيت شيء على الهواتف: <a href="#/settings?tab=remote">الإعدادات ← الاتصال من أي شبكة</a> (من هذا الحاسوب).</p>`}
        </div>` : ''}
        <div class="card">
          ${users.length ? html`<div class="table-wrap"><table class="table table-cards">
            <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>العنوان الوظيفي</th><th>الصلاحية</th><th>الحالة</th><th>تاريخ الإنشاء</th><th></th></tr></thead>
            <tbody>${users.map(u => html`<tr data-uid="${u.uid}" class="row-link ${u.active ? '' : 'inactive'}">
              <td data-label="الاسم" class="name-cell"><strong>${u.fullName}</strong>${u.uid === me.uid ? html`<small>(أنت)</small>` : ''}</td>
              <td data-label="اسم المستخدم" dir="ltr">${u.username}</td>
              <td data-label="العنوان الوظيفي">${u.jobTitle || '—'}</td>
              <td data-label="الصلاحية"><span class="badge role-${u.role}">${(ROLES[u.role] || {}).label || u.role}</span></td>
              <td data-label="الحالة">${u.active ? html`<span class="badge st-done">مفعّل</span>` : html`<span class="badge st-pos">معطّل</span>`}</td>
              <td data-label="الإنشاء">${u.createdAt ? fmtDate(toISO(new Date(u.createdAt))) : ''}</td>
              <td class="row-actions"><button class="icon-btn">${icon('edit')}</button></td>
            </tr>`)}</tbody></table></div>` : emptyState('لا يوجد مستخدمون', '', 'users')}
        </div>
        <div class="card"><div class="card-head"><h3>الصلاحيات</h3></div>
          <div class="roles-grid">${Object.entries(ROLES).map(([k, r]) => html`<div class="role-card"><span class="badge role-${k}">${r.label}</span><p>${r.desc}</p></div>`)}</div></div>`);

      el.querySelector('#add').onclick = () => userForm(null);
      const copy = el.querySelector('#copy');
      if (copy) copy.onclick = () => navigator.clipboard.writeText(appUrl).then(() => toast('تم نسخ الرابط', 'success'));
      el.querySelectorAll('tr[data-uid]').forEach(tr => tr.onclick = () => userForm(users.find(u => u.uid === tr.dataset.uid)));
    }

    async function userForm(u) {
      const me = currentUser();
      const self = u && u.uid === me.uid;
      const actions = [{ label: 'إلغاء', value: null }];
      if (u && store.canResetPasswords) actions.unshift({ label: 'تعيين كلمة مرور جديدة', value: 'reset', cls: 'btn-ghost' });
      actions.push({ label: u ? 'حفظ' : 'إنشاء الحساب', value: 'save', cls: 'btn-primary' });
      await openModal({
        title: u ? `تعديل: ${u.fullName}` : 'إضافة مستخدم جديد',
        body: String(html`<form novalidate autocomplete="off"><div class="grid grid-2">
          <label class="field span-2"><span>الاسم الكامل *</span><input name="fullName" value="${u ? u.fullName : ''}"></label>
          <label class="field"><span>اسم المستخدم *</span><input name="username" dir="ltr" autocapitalize="off" value="${u ? u.username : ''}" ${raw(u ? 'disabled' : '')} placeholder="مثال: ahmed.ali"></label>
          <label class="field"><span>العنوان الوظيفي</span><input name="jobTitle" value="${u ? u.jobTitle || '' : ''}" placeholder="فني مختبر / مساعد مختبر…"></label>
          <label class="field"><span>الصلاحية *</span><select name="role" ${raw(self ? 'disabled' : '')}>${selectOptions(roleOptions, u ? u.role : 'technician')}</select></label>
          ${u ? html`<label class="field"><span>حالة الحساب</span><select name="active" ${raw(self ? 'disabled' : '')}>${selectOptions([{ v: '1', l: 'مفعّل' }, { v: '0', l: 'معطّل' }], u.active ? '1' : '0')}</select></label>` : html`
          <label class="field"><span>كلمة المرور *</span><input name="password" type="password" dir="ltr" autocomplete="new-password"></label>
          <label class="field"><span>تأكيد كلمة المرور *</span><input name="password2" type="password" dir="ltr" autocomplete="new-password"></label>`}
        </div>
        ${!u ? html`<p class="hint">اسم المستخدم: أحرف إنكليزية صغيرة وأرقام فقط. كلمة المرور 6 أحرف على الأقل. أبلغ الموظف بهما بشكل شخصي.</p>` : ''}
        ${self ? html`<p class="hint">لا يمكنك تغيير صلاحيتك أو تعطيل حسابك.</p>` : ''}
        <div class="form-error" role="alert"></div></form>`),
        actions,
        onAction: async (val, m) => {
          const f = m.querySelector('form');
          const err = m.querySelector('.form-error');
          err.textContent = '';
          const g = n => (f.elements[n] ? String(f.elements[n].value).trim() : '');
          if (val === 'reset') {
            const pw = await openModal({
              title: `كلمة مرور جديدة لـ ${u.fullName}`,
              body: String(html`<form novalidate><label class="field"><span>كلمة المرور الجديدة (6 أحرف على الأقل)</span><input name="npw" type="password" dir="ltr" autocomplete="new-password"></label><div class="form-error" role="alert"></div></form>`),
              actions: [{ label: 'إلغاء', value: null }, { label: 'تعيين', value: 'ok', cls: 'btn-primary' }],
              onAction: (v, m2) => {
                const val = m2.querySelector('input[name=npw]').value;
                if (val.length < 6) { m2.querySelector('.form-error').textContent = 'كلمة المرور 6 أحرف على الأقل'; return false; }
                return val;
              }
            });
            if (!pw) return false;
            await store.resetPassword(u.uid, pw);
            audit('user', 'users', u.uid, 'تعيين كلمة مرور: ' + u.username);
            toast('تم تعيين كلمة المرور', 'success');
            return true;
          }
          const fullName = g('fullName');
          if (!fullName) { err.textContent = 'أدخل الاسم الكامل'; return false; }
          if (u) {
            const patch = { fullName, jobTitle: g('jobTitle') };
            if (!self) { patch.role = g('role'); patch.active = g('active') === '1'; }
            await store.updateUser(u.uid, patch);
            audit('user', 'users', u.uid, `تعديل حساب ${u.username}: ${ROLES[patch.role || u.role].label}${patch.active === false ? ' (معطّل)' : ''}`);
          } else {
            const username = g('username').toLowerCase();
            if (!USER_RE.test(username)) { err.textContent = 'اسم المستخدم غير صالح (أحرف إنكليزية صغيرة/أرقام، 3 – 24)'; return false; }
            if (g('password').length < 6) { err.textContent = 'كلمة المرور 6 أحرف على الأقل'; return false; }
            if (g('password') !== g('password2')) { err.textContent = 'كلمتا المرور غير متطابقتين'; return false; }
            const nu = await store.createUser({ username, fullName, role: g('role'), password: g('password'), jobTitle: g('jobTitle') });
            audit('user', 'users', nu.uid, `إنشاء حساب ${username} (${ROLES[nu.role].label})`);
          }
          toast('تم الحفظ', 'success');
          await load();
          return true;
        }
      });
    }

    await load();
  }
};
