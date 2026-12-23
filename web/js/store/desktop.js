// =====================================================================
//  مخزن «برنامج الحاسوب»: اتصال مباشر بقاعدة البيانات داخل البرنامج نفسه
//  - كل حفظ يُكتب في قاعدة البيانات فوراً، ولا تظهر رسالة «تم الحفظ» إلا بعد تأكيد الكتابة
//  - لا مزامنة ولا نسخة وسيطة ولا شبكة
// =====================================================================

const SESSION_KEY = 'zlab.desktop.session';

const uuid = () => crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '')
  : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

// الجلسة تبقى حتى إغلاق البرنامج فقط: على الحاسوب المشترك يدخل كل موظف باسمه عند كل تشغيل
const readSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { return null; } };
const writeSession = s => { try { s ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) : sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* */ } };

export async function createDesktopStore() {
  let session = readSession();
  let user = session ? session.user : null;
  const authCbs = new Set();
  const listeners = new Map();
  const setUser = u => { user = u; authCbs.forEach(f => f(u)); };
  const saveSession = s => { session = s; writeSession(s); };

  async function call(path, { method = 'GET', body, auth = true } = {}) {
    let res;
    try {
      res = await fetch('/api' + path, {
        method, cache: 'no-store',
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && session ? { Authorization: 'Bearer ' + session.token } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new Error('تعذر الوصول إلى قاعدة البيانات. لم يُحفظ شيء. أغلق البرنامج وافتحه من جديد');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'خطأ في البرنامج');
      err.status = res.status;
      if (res.status === 401 && auth && session) {
        saveSession(null);
        window.dispatchEvent(new CustomEvent('lab:error', { detail: err.message }));
        setUser(null);
      }
      throw err;
    }
    return data;
  }

  // ---------- إشعارات التغيير ----------
  const emit = key => (listeners.get(key) || new Set()).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  const listen = (key, fn) => {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(fn);
    return () => listeners.get(key).delete(fn);
  };
  // تغييرات من خارج هذه النافذة (هواتف مرتبطة أو نافذة ثانية)
  let seq = null;
  async function poll() {
    if (!session) return;
    try {
      const r = await call('/changes?since=' + (seq == null ? '' : seq));
      if (seq != null && r.seq !== seq) r.keys.forEach(emit);
      seq = r.seq;
    } catch (e) { /* تُعاد المحاولة */ }
  }
  setInterval(() => { if (document.visibilityState === 'visible') poll(); }, 4000);

  /** تنفيذ عملية وانتظار تأكيد حفظها */
  async function commit(op) {
    const r = (await call('/sync', { method: 'POST', body: { ops: [{ ...op, opId: uuid() }] } })).results[0];
    if (!r.ok) throw Object.assign(new Error(r.error), { conflict: r.conflict || null, current: r.current });
    return r;
  }

  const start = (token, u) => { saveSession({ token, user: u }); seq = null; setUser(u); poll(); };

  const api = {
    mode: 'desktop',
    serverUrl: location.origin,
    canResetPasswords: true,
    canImport: false,
    get user() { return user; },
    onAuth(cb) { authCbs.add(cb); return () => authCbs.delete(cb); },
    request: (path, opts) => call(path, opts),
    serverInfo: () => call('/info', { auth: false }).catch(() => null),

    async restoreSession() {
      if (!session) return null;
      try { const r = await call('/me'); saveSession({ ...session, user: r.user }); user = r.user; poll(); return user; } catch (e) { return null; }
    },
    async needsSetup() { return (await call('/info', { auth: false })).needsSetup; },
    async setupAdmin({ username, fullName, password }) {
      const r = await call('/setup', { method: 'POST', auth: false, body: { username, fullName, password, device: 'desktop' } });
      start(r.token, r.user);
      return r;
    },
    async login(username, password) {
      const r = await call('/login', { method: 'POST', auth: false, body: { username, password, device: 'desktop' } });
      start(r.token, r.user);
      return r.user;
    },
    async logout() {
      const had = session;
      if (had) { const end = call('/logout', { method: 'POST' }); saveSession(null); await end.catch(() => {}); }
      saveSession(null);
      setUser(null);
    },
    async checkPassword(password) { await call('/check-password', { method: 'POST', body: { password } }); return true; },
    async changePassword(oldPassword, newPassword) { await call('/password', { method: 'POST', body: { oldPassword, newPassword } }); },
    async listUsers() { return (await call('/users')).users; },
    async createUser(data) { return (await call('/users', { method: 'POST', body: data })).user; },
    async updateUser(uid, patch) {
      const r = await call('/users/' + uid, { method: 'PATCH', body: patch });
      if (user && user.uid === uid) { saveSession({ ...session, user: r.user }); setUser(r.user); }
    },
    async resetPassword(uid, password) { await call(`/users/${uid}/password`, { method: 'POST', body: { password } }); },

    // ---------- السجلات ----------
    async add(coll, data) {
      const id = data.id || uuid();
      await commit({ type: 'put', coll, id, data: { ...data, id } });
      if (coll !== 'audit') emit(coll);
      return id;
    },
    /** merge: تعديل مفاتيح محددة داخل حقل (النتائج) دون المساس بما كتبه غيرك – expect: القيم التي كانت ظاهرة عند فتح الصفحة */
    async update(coll, id, patch, { merge, expect } = {}) {
      const r = await commit({ type: 'patch', coll, id, data: patch, merge, expect });
      emit(coll);
      return r.record || null;
    },
    async remove(coll, id) { await commit({ type: 'delete', coll, id }); emit(coll); },
    async get(coll, id) { return (await call(`/record?coll=${coll}&id=${encodeURIComponent(id)}`)).record; },
    async query(coll, { from, to } = {}) {
      if (coll === 'audit') return (await call(`/audit?from=${from || ''}&to=${to || ''}`)).rows;
      return (await call(`/records?coll=${coll}&from=${from || ''}&to=${to || ''}`)).rows;
    },
    async search(q, limit = 60) { return (await call(`/search?q=${encodeURIComponent(q)}&limit=${limit}`)).rows; },
    watch(coll, range, cb) {
      let alive = true, n = 0;
      const run = () => { const me = ++n; api.query(coll, range).then(rows => { if (alive && me === n) cb(rows); }).catch(e => console.error(e)); };
      run();
      const off = listen(coll, run);
      return () => { alive = false; off(); };
    },
    async getDoc(path) { return (await call(`/record?coll=kv&id=${encodeURIComponent(path)}`, { auth: !!session })).record; },
    async setDoc(path, value) { await commit({ type: 'put', coll: 'kv', id: path, data: value }); emit('kv:' + path); },
    watchDoc(path, cb) {
      let alive = true;
      const run = () => api.getDoc(path).then(v => alive && cb(v)).catch(e => console.error(e));
      run();
      const off = listen('kv:' + path, run);
      return () => { alive = false; off(); };
    },
    async exportAll() { return call('/backup'); },
    async importAll() { throw new Error('استخدم «استعادة نسخة احتياطية» من الإعدادات'); }
  };
  return api;
}
