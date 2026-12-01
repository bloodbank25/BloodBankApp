// =====================================================================
//  المخزن المحلي (IndexedDB) – يعمل على جهاز واحد بدون إنترنت
// =====================================================================

const DB_NAME = 'zawraa-lab';
const DB_VER = 1;
export const RECORD_COLLECTIONS = ['visits', 'malaria', 'prenatal', 'newborn', 'audit'];
const SESSION_KEY = 'zlab.session';

const uuid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of RECORD_COLLECTIONS) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }).createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('users')) db.createObjectStore('users', { keyPath: 'uid' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('قاعدة البيانات مقفلة من نافذة أخرى'));
  });
}

// ---------- تشفير كلمات المرور (PBKDF2) ----------
const b64e = u8 => btoa(String.fromCharCode(...u8));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return { salt: b64e(salt), hash: b64e(new Uint8Array(bits)) };
}

const publicUser = u => u && ({ uid: u.uid, username: u.username, fullName: u.fullName, role: u.role, active: u.active !== false, createdAt: u.createdAt, jobTitle: u.jobTitle || '' });

export async function createLocalStore() {
  const db = await openDB();

  const store = name => db.transaction(name, 'readonly').objectStore(name);
  const write = (name, fn) => new Promise((res, rej) => {
    const t = db.transaction(name, 'readwrite');
    const out = fn(t.objectStore(name));
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('تعذر الحفظ'));
  });

  // ---------- إشعارات التغيير (بين النوافذ أيضاً) ----------
  const listeners = new Map();
  const bc = ('BroadcastChannel' in self) ? new BroadcastChannel('zawraa-lab') : null;
  const emit = (coll, remote = false) => {
    (listeners.get(coll) || new Set()).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    if (!remote && bc) bc.postMessage({ coll });
  };
  if (bc) bc.onmessage = e => emit(e.data.coll, true);
  const listen = (coll, fn) => {
    if (!listeners.has(coll)) listeners.set(coll, new Set());
    listeners.get(coll).add(fn);
    return () => listeners.get(coll).delete(fn);
  };

  // ---------- المستخدم الحالي ----------
  let user = null;
  const authCbs = new Set();
  const setUser = u => { user = u ? publicUser(u) : null; authCbs.forEach(f => f(user)); };

  const allUsers = () => req(store('users').getAll());
  const findByUsername = async username => (await allUsers()).find(u => u.username === username.toLowerCase());

  const api = {
    mode: 'local',
    canResetPasswords: true,
    canImport: true,
    get user() { return user; },
    onAuth(cb) { authCbs.add(cb); return () => authCbs.delete(cb); },

    async restoreSession() {
      const uid = localStorage.getItem(SESSION_KEY);
      if (!uid) return null;
      const u = await req(store('users').get(uid));
      if (u && u.active !== false) { user = publicUser(u); return user; }
      localStorage.removeItem(SESSION_KEY);
      return null;
    },

    async needsSetup() { return (await req(store('users').count())) === 0; },

    async setupAdmin({ username, fullName, password }) {
      if (!(await api.needsSetup())) throw new Error('تم إعداد النظام مسبقاً');
      const uid = uuid();
      const pw = await hashPassword(password);
      const u = { uid, username: username.toLowerCase(), fullName, role: 'admin', active: true, createdAt: Date.now(), pw };
      await write('users', s => s.put(u));
      localStorage.setItem(SESSION_KEY, uid);
      setUser(u);
      return publicUser(u);
    },

    async login(username, password) {
      const u = await findByUsername(username);
      if (!u) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
      const h = await hashPassword(password, u.pw.salt);
      if (h.hash !== u.pw.hash) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
      if (u.active === false) throw new Error('هذا الحساب معطّل. راجع مدير النظام');
      localStorage.setItem(SESSION_KEY, u.uid);
      setUser(u);
      return publicUser(u);
    },

    async logout() { localStorage.removeItem(SESSION_KEY); setUser(null); },

    async changePassword(oldPw, newPw) {
      const u = await req(store('users').get(user.uid));
      const h = await hashPassword(oldPw, u.pw.salt);
      if (h.hash !== u.pw.hash) throw new Error('كلمة المرور الحالية غير صحيحة');
      u.pw = await hashPassword(newPw);
      await write('users', s => s.put(u));
    },

    async listUsers() { return (await allUsers()).map(publicUser); },

    async createUser({ username, fullName, role, password, jobTitle }) {
      if (await findByUsername(username)) throw new Error('اسم المستخدم مستخدم مسبقاً');
      const u = { uid: uuid(), username: username.toLowerCase(), fullName, role, jobTitle: jobTitle || '', active: true, createdAt: Date.now(), pw: await hashPassword(password) };
      await write('users', s => s.put(u));
      emit('users');
      return publicUser(u);
    },

    async updateUser(uid, patch) {
      const u = await req(store('users').get(uid));
      if (!u) throw new Error('المستخدم غير موجود');
      const allowed = ['fullName', 'role', 'active', 'jobTitle'];
      for (const k of allowed) if (k in patch) u[k] = patch[k];
      await write('users', s => s.put(u));
      if (user && user.uid === uid) setUser(u);
      emit('users');
    },

    async resetPassword(uid, password) {
      const u = await req(store('users').get(uid));
      u.pw = await hashPassword(password);
      await write('users', s => s.put(u));
    },

    // ---------- السجلات ----------
    async add(coll, data) {
      const id = data.id || uuid();
      await write(coll, s => s.put({ ...data, id }));
      emit(coll);
      return id;
    },
    async update(coll, id, patch) {
      const cur = await req(store(coll).get(id));
      if (!cur) throw new Error('السجل غير موجود');
      await write(coll, s => s.put({ ...cur, ...patch, id }));
      emit(coll);
    },
    async remove(coll, id) {
      await write(coll, s => s.delete(id));
      emit(coll);
    },
    async get(coll, id) { return (await req(store(coll).get(id))) || null; },
    async query(coll, { from, to } = {}) {
      if (from || to) {
        const range = IDBKeyRange.bound(from || '0000-00-00', to || '9999-99-99');
        return req(store(coll).index('date').getAll(range));
      }
      return req(store(coll).getAll());
    },
    watch(coll, range, cb) {
      let alive = true;
      const run = () => api.query(coll, range).then(rows => { if (alive) cb(rows); }).catch(e => console.error(e));
      run();
      const off = listen(coll, run);
      return () => { alive = false; off(); };
    },

    // ---------- مستندات مفردة (الإعدادات، التعديلات الشهرية) ----------
    async getDoc(path) { const r = await req(store('kv').get(path)); return r ? r.value : null; },
    async setDoc(path, value) { await write('kv', s => s.put({ key: path, value })); emit('kv:' + path); },
    watchDoc(path, cb) {
      let alive = true;
      const run = () => api.getDoc(path).then(v => alive && cb(v));
      run();
      const off = listen('kv:' + path, run);
      return () => { alive = false; off(); };
    },

    // ---------- النسخ الاحتياطي ----------
    async exportAll() {
      const out = { app: 'zawraa-lab', mode: 'local', exportedAt: new Date().toISOString(), collections: {}, kv: {}, users: [] };
      for (const c of RECORD_COLLECTIONS) out.collections[c] = await api.query(c);
      for (const r of await req(store('kv').getAll())) out.kv[r.key] = r.value;
      out.users = await allUsers();
      return out;
    },
    async importAll(data, { replace = false } = {}) {
      if (!data || data.app !== 'zawraa-lab') throw new Error('ملف النسخة الاحتياطية غير صالح');
      for (const c of RECORD_COLLECTIONS) {
        const rows = (data.collections || {})[c] || [];
        await write(c, s => { if (replace) s.clear(); rows.forEach(r => r && r.id && s.put(r)); });
        emit(c);
      }
      const kv = data.kv || {};
      await write('kv', s => { Object.entries(kv).forEach(([key, value]) => s.put({ key, value })); });
      if (Array.isArray(data.users) && data.users.length && data.users.every(u => u.pw)) {
        await write('users', s => { data.users.forEach(u => s.put(u)); });
      }
      Object.keys(kv).forEach(k => emit('kv:' + k));
    }
  };
  return api;
}
