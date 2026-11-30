// =====================================================================
//  المخزن السحابي (Firebase Auth + Cloud Firestore)
//  متعدد المستخدمين، تحديث فوري بين الأجهزة، ويعمل دون اتصال مؤقتاً
// =====================================================================

import { USERNAME_DOMAIN } from '../config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
export const RECORD_COLLECTIONS = ['visits', 'malaria', 'prenatal', 'newborn', 'audit'];

const AUTH_ERRORS = {
  'auth/invalid-credential': 'اسم المستخدم أو كلمة المرور غير صحيحة',
  'auth/invalid-login-credentials': 'اسم المستخدم أو كلمة المرور غير صحيحة',
  'auth/wrong-password': 'اسم المستخدم أو كلمة المرور غير صحيحة',
  'auth/user-not-found': 'اسم المستخدم أو كلمة المرور غير صحيحة',
  'auth/invalid-email': 'اسم المستخدم غير صالح',
  'auth/too-many-requests': 'محاولات كثيرة خاطئة. انتظر قليلاً ثم حاول مجدداً',
  'auth/network-request-failed': 'تعذر الاتصال بالإنترنت',
  'auth/email-already-in-use': 'اسم المستخدم مستخدم مسبقاً',
  'auth/weak-password': 'كلمة المرور ضعيفة (6 أحرف على الأقل)',
  'auth/operation-not-allowed': 'يجب تفعيل تسجيل الدخول بالبريد وكلمة المرور في Firebase',
  'auth/requires-recent-login': 'يرجى تسجيل الخروج والدخول مجدداً ثم إعادة المحاولة',
  'permission-denied': 'لا تملك صلاحية تنفيذ هذه العملية',
  'unavailable': 'الخادم غير متاح حالياً – تحقق من الاتصال'
};

export function translateError(e) {
  const code = e && (e.code || '');
  return new Error(AUTH_ERRORS[code] || (e && e.message) || 'حدث خطأ غير متوقع');
}

const reportBackground = e => window.dispatchEvent(new CustomEvent('lab:error', { detail: translateError(e).message }));

/** ينتظر تأكيد الخادم عند وجود اتصال، ويكتفي بالحفظ المحلي عند انقطاعه */
async function commit(promise) {
  if (!navigator.onLine) { promise.catch(reportBackground); window.dispatchEvent(new CustomEvent('lab:queued')); return; }
  let timer;
  const timeout = new Promise(res => { timer = setTimeout(() => res('timeout'), 9000); });
  try {
    const r = await Promise.race([promise.then(() => 'ok'), timeout]);
    if (r === 'timeout') { promise.catch(reportBackground); window.dispatchEvent(new CustomEvent('lab:queued')); }
  } catch (e) { throw translateError(e); } finally { clearTimeout(timer); }
}

export async function createFirebaseStore(config) {
  const [appMod, A, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`)
  ]);
  const app = appMod.initializeApp(config);
  const auth = A.getAuth(app);
  let db;
  try {
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    db = F.getFirestore(app);
  }

  const emailOf = username => `${String(username).trim().toLowerCase()}@${USERNAME_DOMAIN}`;
  const pathRef = path => F.doc(db, ...path.split('/'));

  let user = null;
  const authCbs = new Set();
  const setUser = u => { user = u; authCbs.forEach(f => f(u)); };

  async function loadProfile(fu) {
    const snap = await F.getDoc(F.doc(db, 'users', fu.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (d.active === false) return null;
    return { uid: fu.uid, ...d, active: true };
  }

  let resolveReady;
  const ready = new Promise(r => { resolveReady = r; });
  A.onAuthStateChanged(auth, async fu => {
    if (!fu) { if (user) setUser(null); resolveReady(); return; }
    try {
      const p = await loadProfile(fu);
      if (!p) { await A.signOut(auth); if (user) setUser(null); }
      else if (!user || user.uid !== p.uid) setUser(p);
      else user = p;
    } catch (e) {
      console.error(e);
    }
    resolveReady();
  });

  const api = {
    mode: 'cloud',
    canResetPasswords: false,
    canImport: false,
    get user() { return user; },
    onAuth(cb) { authCbs.add(cb); return () => authCbs.delete(cb); },

    async restoreSession() { await ready; return user; },

    async needsSetup() {
      try {
        const s = await F.getDoc(F.doc(db, 'meta', 'setup'));
        return !s.exists();
      } catch (e) { throw translateError(e); }
    },

    async setupAdmin({ username, fullName, password }) {
      try {
        const cred = await A.createUserWithEmailAndPassword(auth, emailOf(username), password);
        const profile = { username: username.toLowerCase(), fullName, role: 'admin', active: true, createdAt: Date.now(), jobTitle: '' };
        const b = F.writeBatch(db);
        b.set(F.doc(db, 'users', cred.user.uid), profile);
        b.set(F.doc(db, 'meta', 'setup'), { done: true, at: Date.now(), by: cred.user.uid });
        await b.commit();
        const p = { uid: cred.user.uid, ...profile };
        setUser(p);
        return p;
      } catch (e) { throw translateError(e); }
    },

    async login(username, password) {
      try {
        const cred = await A.signInWithEmailAndPassword(auth, emailOf(username), password);
        const p = await loadProfile(cred.user);
        if (!p) { await A.signOut(auth); throw new Error('هذا الحساب معطّل أو غير مسجّل في النظام. راجع مدير النظام'); }
        setUser(p);
        return p;
      } catch (e) { throw e.code ? translateError(e) : e; }
    },

    async logout() { await A.signOut(auth); setUser(null); },

    async changePassword(oldPw, newPw) {
      try {
        const cu = auth.currentUser;
        await A.reauthenticateWithCredential(cu, A.EmailAuthProvider.credential(cu.email, oldPw));
        await A.updatePassword(cu, newPw);
      } catch (e) { throw translateError(e); }
    },

    async listUsers() {
      const snap = await F.getDocs(F.collection(db, 'users'));
      return snap.docs.map(d => ({ uid: d.id, ...d.data(), active: d.data().active !== false }));
    },

    /** إنشاء مستخدم دون تسجيل خروج المدير (باستخدام نسخة ثانوية من التطبيق) */
    async createUser({ username, fullName, role, password, jobTitle }) {
      const secondary = appMod.initializeApp(config, 'secondary-' + Date.now());
      try {
        const sAuth = A.getAuth(secondary);
        const cred = await A.createUserWithEmailAndPassword(sAuth, emailOf(username), password);
        await A.signOut(sAuth);
        const profile = { username: username.toLowerCase(), fullName, role, jobTitle: jobTitle || '', active: true, createdAt: Date.now() };
        await F.setDoc(F.doc(db, 'users', cred.user.uid), profile);
        return { uid: cred.user.uid, ...profile };
      } catch (e) { throw translateError(e); }
      finally { appMod.deleteApp(secondary).catch(() => {}); }
    },

    async updateUser(uid, patch) {
      const allowed = {};
      for (const k of ['fullName', 'role', 'active', 'jobTitle']) if (k in patch) allowed[k] = patch[k];
      await commit(F.updateDoc(F.doc(db, 'users', uid), allowed));
      if (user && user.uid === uid) setUser({ ...user, ...allowed });
    },

    async resetPassword() { throw new Error('في الوضع السحابي يغيّر كل مستخدم كلمة مروره من صفحة «حسابي». للحساب المنسي: عطّل الحساب وأنشئ حساباً جديداً.'); },

    // ---------- السجلات ----------
    async add(coll, data) {
      const ref = F.doc(F.collection(db, coll));
      await commit(F.setDoc(ref, data));
      return ref.id;
    },
    async update(coll, id, patch) { await commit(F.updateDoc(F.doc(db, coll, id), patch)); },
    async remove(coll, id) { await commit(F.deleteDoc(F.doc(db, coll, id))); },
    async get(coll, id) {
      try {
        const s = await F.getDoc(F.doc(db, coll, id));
        return s.exists() ? { id: s.id, ...s.data() } : null;
      } catch (e) { throw translateError(e); }
    },
    _q(coll, { from, to } = {}) {
      const c = F.collection(db, coll);
      const cons = [];
      if (from) cons.push(F.where('date', '>=', from));
      if (to) cons.push(F.where('date', '<=', to));
      return cons.length ? F.query(c, ...cons) : c;
    },
    async query(coll, range = {}) {
      try {
        const snap = await F.getDocs(api._q(coll, range));
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
      } catch (e) { throw translateError(e); }
    },
    watch(coll, range, cb) {
      return F.onSnapshot(api._q(coll, range), snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))), reportBackground);
    },

    async getDoc(path) {
      try { const s = await F.getDoc(pathRef(path)); return s.exists() ? s.data() : null; }
      catch (e) { throw translateError(e); }
    },
    async setDoc(path, value) { await commit(F.setDoc(pathRef(path), value)); },
    watchDoc(path, cb) { return F.onSnapshot(pathRef(path), s => cb(s.exists() ? s.data() : null), reportBackground); },

    async exportAll() {
      const out = { app: 'zawraa-lab', mode: 'cloud', exportedAt: new Date().toISOString(), collections: {}, kv: {} };
      for (const c of RECORD_COLLECTIONS) out.collections[c] = await api.query(c);
      const settings = await api.getDoc('settings/main');
      if (settings) out.kv['settings/main'] = settings;
      return out;
    },
    async importAll() { throw new Error('الاستيراد متاح في الوضع المحلي فقط'); }
  };
  return api;
}
