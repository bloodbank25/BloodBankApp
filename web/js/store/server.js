// =====================================================================
//  مخزن «حاسوب المختبر»: نسخة محلية كاملة على الجهاز + مزامنة مع الخادم
//  - كل العمليات تُحفظ فوراً على الجهاز (تعمل دون اتصال)
//  - تُرفع تلقائياً إلى حاسوب المختبر عند توفر الاتصال
// =====================================================================

const DB_NAME = 'zawraa-lab-sync';
const DB_VER = 1;
const RECORDS = ['visits', 'malaria', 'prenatal', 'newborn'];
export const SERVER_KEY = 'zlab.server';
const SESSION_KEY = 'zlab.srv.session';
const CREDS_KEY = 'zlab.srv.creds';

// معرّف عشوائي (يعمل حتى خارج الاتصالات الآمنة)
function uuid() {
  if (crypto.randomUUID) { try { return crypto.randomUUID().replace(/-/g, ''); } catch (e) { /* */ } }
  return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const readJSON = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const writeJSON = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };

export function normalizeServerUrl(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  // عنوان باسم نطاق (مثل xxx.ngrok-free.app) يكون https، وعنوان رقمي محلي يكون http
  if (!/^https?:\/\//i.test(s)) s = (/[a-z]/i.test(s.split(/[:/]/)[0]) && !/^localhost/i.test(s) ? 'https://' : 'http://') + s;
  try {
    const u = new URL(s);
    if (!u.port && u.protocol === 'http:' && /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) u.port = '8080';
    return u.origin;
  } catch (e) { return ''; }
}

export async function probeServer(base, timeout = 3000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(base + '/api/info', { signal: ctrl.signal, cache: 'no-store', headers: base.startsWith('https:') ? { 'ngrok-skip-browser-warning': '1' } : {} });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.app === 'zawraa-lab' ? j : null;
  } catch (e) { return null; } finally { clearTimeout(t); }
}

/**
 * البحث عن حاسوب المختبر في الشبكة المحلية (المنفذ 8080).
 * يبدأ بالشبكة الفرعية للعنوان السابق ثم الشبكات الشائعة في الراوترات.
 * accept(info): لقبول حاسوب معيّن فقط (مثلاً بنفس المعرّف).
 */
export async function scanNetwork(hint, onProgress = () => {}, { accept = () => true, onlyHintSubnet = false } = {}) {
  const prefixes = [];
  const m = String(hint || '').match(/(\d+\.\d+\.\d+)\.\d+/);
  if (m) prefixes.push(m[1]);
  if (!onlyHintSubnet || !m) {
    for (const p of ['192.168.0', '192.168.1', '192.168.100', '192.168.8', '192.168.2', '192.168.10', '192.168.43', '10.0.0', '192.168.18']) {
      if (!prefixes.includes(p)) prefixes.push(p);
    }
  }
  const targets = [];
  if (m) targets.push(normalizeServerUrl(m[0]));
  for (const p of prefixes) for (let i = 1; i <= 254; i++) targets.push(`http://${p}.${i}:8080`);
  const list = [...new Set(targets)];
  let done = 0, result = null, idx = 0;
  const worker = async () => {
    while (!result && idx < list.length) {
      const url = list[idx++];
      const info = await probeServer(url, 1800);
      done++;
      if (done % 8 === 0 || info) onProgress(done, list.length);
      if (info && !result && accept(info)) result = { url, info };
    }
  };
  await Promise.all(Array.from({ length: 48 }, worker));
  onProgress(list.length, list.length);
  return result;
}

export const SERVER_ID_KEY = 'zlab.serverId';
export const ALT_KEY = 'zlab.altAddrs';

/** حفظ كل عناوين حاسوب المختبر (المحلية + من أي شبكة) لاستخدامها عند انقطاع العنوان الحالي */
export function rememberServerInfo(info) {
  if (!info) return;
  try {
    if (info.id) localStorage.setItem(SERVER_ID_KEY, info.id);
    const all = [...(info.addresses || []), ...(info.remote || [])].map(normalizeServerUrl).filter(Boolean);
    if (all.length) localStorage.setItem(ALT_KEY, JSON.stringify([...new Set(all)]));
  } catch (e) { /* */ }
}

// تشفير محلي لكلمة المرور (للدخول دون اتصال فقط)
const b64e = u8 => btoa(String.fromCharCode(...u8));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function localHash(password, saltB64) {
  if (!crypto.subtle) return null;
  const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256);
  return { salt: b64e(salt), hash: b64e(new Uint8Array(bits)) };
}

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of RECORDS) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'n', autoIncrement: true });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function createServerStore(baseUrl) {
  let base = baseUrl.replace(/\/+$/, '');
  const db = await openDB();
  const os = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
  const write = (names, fn) => new Promise((res, rej) => {
    const t = db.transaction(names, 'readwrite');
    const out = fn(t);
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('تعذر الحفظ على الجهاز'));
  });

  // ---------- إشعارات التغيير ----------
  const listeners = new Map();
  const bc = ('BroadcastChannel' in self) ? new BroadcastChannel('zawraa-lab-sync') : null;
  const emit = (coll, remote = false) => {
    (listeners.get(coll) || new Set()).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    if (!remote && bc) bc.postMessage({ coll });
  };
  if (bc) bc.onmessage = e => { if (e.data.coll === '__status') refreshPending(); else emit(e.data.coll, true); };
  const listen = (coll, fn) => {
    if (!listeners.has(coll)) listeners.set(coll, new Set());
    listeners.get(coll).add(fn);
    return () => listeners.get(coll).delete(fn);
  };

  // ---------- الجلسة ----------
  let session = readJSON(SESSION_KEY);
  if (session && session.base !== base) session = null;
  let user = session ? session.user : null;
  const authCbs = new Set();
  const setUser = u => { user = u; authCbs.forEach(f => f(u)); };
  const saveSession = s => { session = s; writeJSON(SESSION_KEY, s); };

  // ---------- حالة الاتصال والمزامنة ----------
  const status = { state: 'idle', pending: 0, lastSync: Number(localStorage.getItem('zlab.lastSync')) || 0, error: '' };
  const statusCbs = new Set();
  const pushStatus = patch => { Object.assign(status, patch); statusCbs.forEach(f => f({ ...status })); };
  const countOutbox = () => req(os('outbox').count());
  const refreshPending = async () => pushStatus({ pending: await countOutbox() });

  async function call(path, { method = 'GET', body, auth = true, timeout = 15000 } = {}) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    let res;
    try {
      res = await fetch(base + '/api' + path, {
        method, cache: 'no-store', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', ...(base.startsWith('https:') ? { 'ngrok-skip-browser-warning': '1' } : {}), ...(auth && session ? { Authorization: 'Bearer ' + session.token } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      const err = new Error('تعذر الاتصال بحاسوب المختبر. تأكد من الاتصال بشبكة المركز وأن الخادم يعمل');
      err.offline = true;
      throw err;
    } finally { clearTimeout(t); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'خطأ من الخادم');
      err.status = res.status;
      if (res.status === 401 && auth && session) handleExpired(err.message);
      throw err;
    }
    return data;
  }

  function handleExpired(msg) {
    saveSession(null);
    window.dispatchEvent(new CustomEvent('lab:error', { detail: msg }));
    setUser(null);
  }

  // ---------- قائمة الانتظار (العمليات غير المرفوعة) ----------
  async function enqueue(op, applyLocal) {
    op.opId = uuid();
    await write(['outbox', ...(applyLocal ? [applyLocal.store] : [])], t => {
      if (applyLocal) applyLocal.fn(t.objectStore(applyLocal.store));
      t.objectStore('outbox').add({ op, at: Date.now() });
    });
    refreshPending();
    if (bc) bc.postMessage({ coll: '__status' });
    kick();
  }

  let syncing = false, again = false, kickTimer = null;
  const kick = (ms = 400) => { clearTimeout(kickTimer); kickTimer = setTimeout(sync, ms); };

  async function applyServerRecord(coll, id, data) {
    if (coll === 'kv') {
      await write(['kv'], t => { const s = t.objectStore('kv'); data ? s.put({ key: id, value: data }) : s.delete(id); });
      return 'kv:' + id;
    }
    if (!RECORDS.includes(coll)) return null;
    await write([coll], t => { const s = t.objectStore(coll); data ? s.put({ ...data, id }) : s.delete(id); });
    return coll;
  }

  async function sync() {
    if (!session) return;
    if (syncing) { again = true; return; }
    syncing = true;
    pushStatus({ state: 'syncing' });
    const changed = new Set();
    try {
      // 1) رفع العمليات المحفوظة على الجهاز
      for (;;) {
        const items = await req(os('outbox').getAll(null, 200));
        if (!items.length) break;
        const r = await call('/sync', { method: 'POST', body: { ops: items.map(i => i.op) }, timeout: 60000 });
        const rejected = [];
        await write(['outbox'], t => { const s = t.objectStore('outbox'); items.forEach(i => s.delete(i.n)); });
        for (let i = 0; i < items.length; i++) {
          const res = r.results[i];
          if (res && !res.ok) {
            rejected.push(res.error);
            const op = items[i].op;
            if (op.coll !== 'audit') { const c = await applyServerRecord(op.coll, op.id, res.current); if (c) changed.add(c); }
          }
        }
        if (rejected.length) window.dispatchEvent(new CustomEvent('lab:error', { detail: `رفض حاسوب المختبر ${rejected.length} عملية: ${rejected[0]}` }));
      }
      // 2) جلب التغييرات من حاسوب المختبر
      const pendingKeys = new Set((await req(os('outbox').getAll())).map(i => i.op.coll + '/' + i.op.id));
      let since = ((await req(os('meta').get('cursor'))) || {}).value || 0;
      let mirrorOf = ((await req(os('meta').get('mirrorOf'))) || {}).value || '';
      for (;;) {
        const r = await call('/sync?since=' + since, { timeout: 60000 });
        // تغيّرت قاعدة البيانات على الحاسوب (استبدال الملف/نقل البيانات): نعيد تحميل كل شيء من البداية
        if (r.id && r.id !== mirrorOf && (mirrorOf || since > 0)) {
          await write([...RECORDS, 'kv', 'meta'], t => {
            for (const st of [...RECORDS, 'kv']) t.objectStore(st).clear();
            t.objectStore('meta').put({ key: 'cursor', value: 0 });
            t.objectStore('meta').put({ key: 'mirrorOf', value: r.id });
          });
          [...RECORDS].forEach(c => changed.add(c));
          since = 0;
          mirrorOf = r.id;
          window.dispatchEvent(new CustomEvent('lab:info', { detail: 'تم تحميل البيانات من حاسوب المختبر من جديد' }));
          continue;
        }
        if (r.id && !mirrorOf) { mirrorOf = r.id; await write(['meta'], t => t.objectStore('meta').put({ key: 'mirrorOf', value: r.id })); }
        if (r.changes.length) {
          const byStore = new Map();
          for (const ch of r.changes) {
            if (pendingKeys.has(ch.coll + '/' + ch.id)) continue;
            const store = ch.coll === 'kv' ? 'kv' : RECORDS.includes(ch.coll) ? ch.coll : null;
            if (!store) continue;
            if (!byStore.has(store)) byStore.set(store, []);
            byStore.get(store).push(ch);
          }
          if (byStore.size) {
            await write([...byStore.keys()], t => {
              for (const [store, list] of byStore) {
                const s = t.objectStore(store);
                for (const ch of list) {
                  if (store === 'kv') { ch.deleted ? s.delete(ch.id) : s.put({ key: ch.id, value: ch.data }); changed.add('kv:' + ch.id); }
                  else { ch.deleted ? s.delete(ch.id) : s.put({ ...ch.data, id: ch.id }); changed.add(store); }
                }
              }
            });
          }
        }
        since = r.seq;
        await write(['meta'], t => t.objectStore('meta').put({ key: 'cursor', value: since }));
        if (!r.more) break;
      }
      const now = Date.now();
      failures = 0;
      try { localStorage.setItem('zlab.lastSync', String(now)); } catch (e) { /* */ }
      pushStatus({ state: 'online', lastSync: now, error: '' });
    } catch (e) {
      pushStatus({ state: e.offline ? 'offline' : 'error', error: e.message });
      if (e.offline) { failures++; maybeRediscover(); }
    } finally {
      syncing = false;
      changed.forEach(c => emit(c));
      await refreshPending();
      if (again) { again = false; kick(100); }
    }
  }

  // ---------- إعادة اكتشاف حاسوب المختبر إذا تغيّر عنوانه ----------
  let failures = 0, lastScan = 0, scanning = false;
  const knownId = () => { try { return localStorage.getItem(SERVER_ID_KEY) || ''; } catch (e) { return ''; } };
  probeServer(base).then(rememberServerInfo);
  // تحديث العناوين المعروفة كل 10 دقائق (عند الاتصال)
  setInterval(() => probeServer(base).then(rememberServerInfo), 10 * 60 * 1000);

  async function maybeRediscover() {
    const id = knownId();
    // لا نبحث إذا كانت الصفحة نفسها محمّلة من الحاسوب (مثل iPhone/المتصفح) أو لا نعرف معرّفه
    if (!id || scanning || location.origin === base) return;
    scanning = true;
    try {
      // 1) العناوين المعروفة للحاسوب (المحلية + عنوان «من أي شبكة») – سريع
      const alts = readJSON(ALT_KEY, []).filter(a => a !== base);
      for (const a of alts) {
        const info = await probeServer(a, 4000);
        if (info && info.id === id) { switchBase(a); rememberServerInfo(info); return; }
      }
      // 2) البحث في الشبكة المحلية (إذا تغيّر عنوان الحاسوب)
      if (failures < 2 || Date.now() - lastScan < 120000 || !/^http:\/\/\d+\.\d+\.\d+\.\d+/.test(base)) return;
      lastScan = Date.now();
      const found = await scanNetwork(base, () => {}, { accept: info => info.id === id, onlyHintSubnet: true })
        || await scanNetwork(base, () => {}, { accept: info => info.id === id });
      if (found && found.url !== base) { switchBase(found.url); rememberServerInfo(found.info); }
    } finally { scanning = false; }
  }

  function switchBase(next) {
    const old = base;
    base = next;
    api.serverUrl = next;
    try { localStorage.setItem(SERVER_KEY, next); } catch (e) { /* */ }
    // نقل بيانات الدخول دون اتصال إلى العنوان الجديد
    const creds = readJSON(CREDS_KEY, {});
    for (const k of Object.keys(creds)) if (k.startsWith(old + '|')) creds[next + k.slice(old.length)] = creds[k];
    writeJSON(CREDS_KEY, creds);
    if (session) saveSession({ ...session, base: next });
    failures = 0;
    const remote = /^https:/.test(next) || /^http:\/\/100\./.test(next);
    window.dispatchEvent(new CustomEvent('lab:info', { detail: remote ? 'أنت خارج شبكة المركز: تم الاتصال بحاسوب المختبر عبر الإنترنت' : 'تم الاتصال بحاسوب المختبر عبر شبكة المركز' }));
    kick(100);
  }

  // مزامنة دورية + عند عودة الاتصال أو فتح التطبيق
  // عبر الإنترنت (الاتصال من أي شبكة) نزامن كل دقيقتين لتوفير حصة الخدمة المجانية، ومحلياً كل 20 ثانية
  let lastAuto = 0;
  setInterval(() => {
    if (!session) return;
    const remote = base.startsWith('https:');
    if (remote && Date.now() - lastAuto < 120000) return;
    lastAuto = Date.now();
    sync();
    if (remote) preferLocal();
  }, 20000);

  // العودة إلى الشبكة المحلية (أسرع ومجانية) عند دخول المركز
  async function preferLocal() {
    const id = knownId();
    if (!id) return;
    for (const a of readJSON(ALT_KEY, []).filter(x => x.startsWith('http:') && x !== base)) {
      const info = await probeServer(a, 1500);
      if (info && info.id === id) { switchBase(a); return; }
    }
  }
  window.addEventListener('online', () => kick(300));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(300); });

  async function rememberCredentials(username, password, u, token) {
    try {
      const h = await localHash(password);
      if (!h) return;
      const creds = readJSON(CREDS_KEY, {});
      creds[base + '|' + username] = { ...h, user: u, token };
      writeJSON(CREDS_KEY, creds);
    } catch (e) { /* الدخول دون اتصال غير متاح على هذا المتصفح */ }
  }

  function startSession(token, u, extra = {}) {
    saveSession({ base, token, user: u, at: Date.now(), ...extra });
    setUser(u);
    kick(50);
  }

  const api = {
    mode: 'server',
    serverUrl: base,
    canResetPasswords: true,
    canImport: false,
    get user() { return user; },
    get status() { return { ...status }; },
    onAuth(cb) { authCbs.add(cb); return () => authCbs.delete(cb); },
    onStatus(cb) { statusCbs.add(cb); cb({ ...status }); return () => statusCbs.delete(cb); },
    syncNow: () => sync(),
    request: (path, opts) => call(path, opts),
    pendingCount: countOutbox,
    serverInfo: () => probeServer(base),

    async restoreSession() {
      if (!session) return null;
      refreshPending();
      // التحقق من الجلسة في الخلفية دون تعطيل العمل دون اتصال
      call('/me').then(r => {
        if (r.user && (!user || JSON.stringify(r.user) !== JSON.stringify(user))) { saveSession({ ...session, user: r.user }); setUser(r.user); }
      }).catch(() => {});
      kick(50);
      return user;
    },

    async needsSetup() {
      const info = await probeServer(base);
      return !!(info && info.needsSetup);
    },

    async setupAdmin({ username, fullName, password }) {
      const r = await call('/setup', { method: 'POST', auth: false, body: { username, fullName, password, device: navigator.userAgent } });
      await rememberCredentials(username, password, r.user, r.token);
      startSession(r.token, r.user);
      return r.user;
    },

    async login(username, password) {
      username = String(username).trim().toLowerCase();
      try {
        const r = await call('/login', { method: 'POST', auth: false, body: { username, password, device: navigator.userAgent } });
        await rememberCredentials(username, password, r.user, r.token);
        startSession(r.token, r.user);
        return r.user;
      } catch (e) {
        if (!e.offline) throw e;
        // الدخول دون اتصال لحساب سبق استخدامه على هذا الجهاز
        const c = readJSON(CREDS_KEY, {})[base + '|' + username];
        if (!c) throw new Error('لا يوجد اتصال بحاسوب المختبر. أول دخول لأي حساب على هذا الجهاز يحتاج اتصالاً بشبكة المركز');
        const h = await localHash(password, c.salt);
        if (!h || h.hash !== c.hash) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
        startSession(c.token, c.user, { offline: true });
        return c.user;
      }
    },

    async logout() {
      if (session) call('/logout', { method: 'POST', timeout: 4000 }).catch(() => {});
      saveSession(null);
      setUser(null);
    },

    async changePassword(oldPassword, newPassword) {
      await call('/password', { method: 'POST', body: { oldPassword, newPassword } });
      await rememberCredentials(user.username, newPassword, user, session.token);
    },

    async listUsers() { return (await call('/users')).users; },
    async createUser(data) { return (await call('/users', { method: 'POST', body: data })).user; },
    async updateUser(uid, patch) {
      const r = await call('/users/' + uid, { method: 'PATCH', body: patch });
      if (user && user.uid === uid) { saveSession({ ...session, user: r.user }); setUser(r.user); }
    },
    async resetPassword(uid, password) { await call(`/users/${uid}/password`, { method: 'POST', body: { password } }); },

    // ---------- السجلات (تُحفظ على الجهاز ثم تُرفع) ----------
    async add(coll, data) {
      const id = data.id || uuid();
      const rec = { ...data, id };
      if (coll === 'audit') await enqueue({ type: 'put', coll, id, data: rec });
      else { await enqueue({ type: 'put', coll, id, data: rec }, { store: coll, fn: s => s.put(rec) }); emit(coll); }
      return id;
    },
    async update(coll, id, patch, { merge = [] } = {}) {
      const cur = await req(os(coll).get(id));
      if (!cur) throw new Error('السجل غير موجود (ربما حُذف)');
      const next = { ...cur, ...patch, id };
      for (const k of merge) next[k] = { ...(cur[k] || {}), ...(patch[k] || {}) };
      await enqueue({ type: 'patch', coll, id, data: patch, merge }, { store: coll, fn: s => s.put(next) });
      emit(coll);
      return next;
    },
    async remove(coll, id) {
      await enqueue({ type: 'delete', coll, id }, { store: coll, fn: s => s.delete(id) });
      emit(coll);
    },
    async get(coll, id) { return (await req(os(coll).get(id))) || null; },
    async query(coll, { from, to } = {}) {
      if (coll === 'audit') {
        const r = await call(`/audit?from=${from || ''}&to=${to || ''}`);
        return r.rows;
      }
      if (from || to) return req(os(coll).index('date').getAll(IDBKeyRange.bound(from || '0000-00-00', to || '9999-99-99')));
      return req(os(coll).getAll());
    },
    watch(coll, range, cb) {
      let alive = true;
      const run = () => api.query(coll, range).then(rows => { if (alive) cb(rows); }).catch(e => console.error(e));
      run();
      const off = listen(coll, run);
      return () => { alive = false; off(); };
    },

    async getDoc(path) { const r = await req(os('kv').get(path)); return r ? r.value : null; },
    async setDoc(path, value) {
      await enqueue({ type: 'put', coll: 'kv', id: path, data: value }, { store: 'kv', fn: s => s.put({ key: path, value }) });
      emit('kv:' + path);
    },
    watchDoc(path, cb) {
      let alive = true;
      const run = () => api.getDoc(path).then(v => alive && cb(v));
      run();
      const off = listen('kv:' + path, run);
      return () => { alive = false; off(); };
    },

    async exportAll() { return call('/backup', { timeout: 120000 }); },
    async importAll() { throw new Error('في وضع حاسوب المختبر تُحفظ نسخ احتياطية تلقائية يومية على الحاسوب'); }
  };
  return api;
}
