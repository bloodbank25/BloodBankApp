// =====================================================================
//  النواة: اختيار المخزن، الصلاحيات، حفظ السجلات مع سجل النشاط، الإعدادات
// =====================================================================

import { FIREBASE_CONFIG, DEFAULT_SETTINGS } from './config.js';
import { applyCatalogOverrides } from './catalog.js';
import { todayISO } from './ui.js';

export let store = null;

/** هل يعمل النظام داخل تطبيق الهاتف (Android/iOS)؟ */
export const isNativeApp = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());

/**
 * اختيار مصدر البيانات:
 * 1) Firebase إذا وُضعت إعداداته
 * 2) حاسوب المختبر: إذا فُتح النظام من الحاسوب نفسه، أو حُفظ عنوانه في التطبيق
 * 3) محلي: البيانات على هذا الجهاز فقط
 * يعيد null إذا كان تطبيق الهاتف يحتاج إدخال عنوان حاسوب المختبر.
 */
export async function initStore() {
  if (FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey) {
    const m = await import('./store/firebase.js');
    store = await m.createFirebaseStore(FIREBASE_CONFIG);
    return store;
  }
  const srv = await import('./store/server.js');
  let base = '';
  try { base = localStorage.getItem(srv.SERVER_KEY) || ''; } catch (e) { /* */ }
  if (!base && !isNativeApp() && location.protocol.startsWith('http') && await srv.probeServer(location.origin, 2500)) base = location.origin;
  if (base) {
    store = await srv.createServerStore(base);
    return store;
  }
  if (isNativeApp()) return null;
  const m = await import('./store/local.js');
  store = await m.createLocalStore();
  return store;
}

// ---------- الأدوار والصلاحيات ----------
export const ROLES = {
  admin:      { label: 'مدير النظام',    desc: 'كل الصلاحيات: المستخدمون، الإعدادات، الحذف، المصادقة' },
  supervisor: { label: 'مسؤول المختبر',  desc: 'إدخال وتعديل وحذف السجلات، مصادقة النتائج، التقارير وسجل النشاط' },
  technician: { label: 'فني مختبر',      desc: 'تسجيل المراجعين وإدخال النتائج وطباعتها والتقارير' },
  viewer:     { label: 'مشاهد',          desc: 'الاطلاع على السجلات والتقارير فقط (مثل مدير المركز)' }
};

const PERMS = {
  write:     ['admin', 'supervisor', 'technician'],
  delete:    ['admin', 'supervisor'],
  verify:    ['admin', 'supervisor'],
  editVerified: ['admin', 'supervisor'],
  backdate:  ['admin', 'supervisor'],
  overrides: ['admin', 'supervisor'],
  users:     ['admin'],
  settings:  ['admin'],
  audit:     ['admin', 'supervisor']
};

export const currentUser = () => store && store.user;
export function can(perm, u = currentUser()) { return !!u && !!PERMS[perm] && PERMS[perm].includes(u.role); }

function requirePerm(perm) {
  if (!can(perm)) throw new Error('لا تملك صلاحية تنفيذ هذه العملية');
}

// ---------- الإعدادات ----------
let settingsCache = { ...DEFAULT_SETTINGS };
export const settings = () => settingsCache;

export async function loadSettings() {
  let s = null;
  try { s = await store.getDoc('settings/main'); } catch (e) { console.warn(e); }
  settingsCache = { ...DEFAULT_SETTINGS, ...(s || {}) };
  applyCatalogOverrides(settingsCache.catalog || {});
  return settingsCache;
}

export async function saveSettings(patch) {
  requirePerm('settings');
  const next = { ...settingsCache, ...patch };
  await store.setDoc('settings/main', next);
  settingsCache = next;
  applyCatalogOverrides(next.catalog || {});
  audit('settings', 'settings', 'main', 'تعديل إعدادات النظام');
  return next;
}

// ---------- سجل النشاط ----------
export const COLL_LABELS = {
  visits: 'السجل اليومي', malaria: 'سجل الملاريا', prenatal: 'فيروسات الحوامل', newborn: 'غربلة حديثي الولادة',
  users: 'المستخدمون', settings: 'الإعدادات', overrides: 'الاستمارة الشهرية', system: 'النظام'
};
export const ACTION_LABELS = {
  create: 'إضافة', update: 'تعديل', delete: 'حذف', results: 'إدخال نتائج', verify: 'مصادقة', unverify: 'إلغاء مصادقة',
  login: 'تسجيل دخول', logout: 'تسجيل خروج', settings: 'إعدادات', user: 'إدارة مستخدم', print: 'طباعة', export: 'تصدير', import: 'استيراد'
};

export function audit(action, coll, recId, summary = '') {
  const u = currentUser();
  if (!u || !store) return;
  const entry = { date: todayISO(), at: Date.now(), uid: u.uid, userName: u.fullName, action, coll, recId: recId || '', summary: String(summary).slice(0, 300) };
  store.add('audit', entry).catch(e => console.warn('audit', e));
}

// ---------- عمليات السجلات ----------
function stamp(extra = {}) {
  const u = currentUser();
  return { updatedAt: Date.now(), updatedBy: u.uid, updatedByName: u.fullName, ...extra };
}

export async function createRecord(coll, data, summary = '') {
  requirePerm('write');
  const u = currentUser();
  const now = Date.now();
  const rec = { ...data, date: data.date || todayISO(), createdAt: now, createdBy: u.uid, createdByName: u.fullName, updatedAt: now, updatedBy: u.uid, updatedByName: u.fullName };
  const id = await store.add(coll, rec);
  audit('create', coll, id, summary);
  return id;
}

export async function updateRecord(coll, id, patch, { action = 'update', summary = '', current } = {}) {
  requirePerm('write');
  if (current && current.verified && !can('editVerified')) throw new Error('هذا السجل مُصادق عليه ولا يمكن تعديله إلا من مسؤول المختبر');
  await store.update(coll, id, { ...patch, ...stamp() });
  audit(action, coll, id, summary);
}

export async function deleteRecord(coll, id, summary = '') {
  requirePerm('delete');
  await store.remove(coll, id);
  audit('delete', coll, id, summary);
}

export async function setVerified(coll, rec, on, verifierName) {
  requirePerm('verify');
  const u = currentUser();
  const patch = on
    ? { verified: true, verifiedBy: u.uid, verifiedByName: verifierName || u.fullName, verifiedAt: Date.now() }
    : { verified: false, verifiedBy: '', verifiedByName: '', verifiedAt: 0 };
  await store.update(coll, rec.id, { ...patch, ...stamp() });
  audit(on ? 'verify' : 'unverify', coll, rec.id, (rec.patientName || rec.name || '') + (on && verifierName ? ` – المُصادِق: ${verifierName}` : ''));
}
