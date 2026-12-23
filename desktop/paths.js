// =====================================================================
//  أماكن حفظ البيانات
//  - النسخة المثبّتة: مجلد واحد مشترك لكل مستخدمي الحاسوب  ProgramData\ZawraaLab\data
//    (لا يتأثر بتغيير اسم مستخدم Windows ولا بمزامنة OneDrive للمستندات)
//  - النسخة المحمولة: المجلد data بجانب البرنامج
//  - إذا وُجدت بيانات نسخة سابقة في المستندات\ZawraaLab-Data تُنسخ تلقائياً (ويبقى الأصل كما هو)
// =====================================================================
const path = require('node:path');
const fs = require('node:fs');

const DB_NAME = 'zawraa-lab.db';

/** هل يمكن الكتابة فعلاً في المجلد؟ (ينشئه إن لم يوجد) */
function writable(dir) {
  const probe = path.join(dir, `.write-test-${process.pid}`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch (e) { return false; }
}

const hasDb = dir => { try { return fs.statSync(path.join(dir, DB_NAME)).size > 0; } catch (e) { return false; } };

/** مجلدات محتملة لبيانات النسخ السابقة على هذا الحاسوب */
function legacyDirs({ documents, env = process.env }) {
  const list = [
    documents && path.join(documents, 'ZawraaLab-Data'),
    env.USERPROFILE && path.join(env.USERPROFILE, 'Documents', 'ZawraaLab-Data'),
    env.OneDrive && path.join(env.OneDrive, 'Documents', 'ZawraaLab-Data')
  ].filter(Boolean);
  const seen = new Set();
  return list.filter(d => { const k = path.resolve(d).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/**
 * نسخ بيانات نسخة سابقة إلى المجلد الجديد. النسخ يتم أولاً في ملف مؤقت ثم يُعتمد،
 * فإذا انقطعت الكهرباء أثناء النسخ يُعاد في التشغيل التالي. لا يُحذف الأصل أبداً.
 */
function migrate(from, to) {
  const target = path.join(to, DB_NAME);
  const wal = path.join(from, DB_NAME + '-wal');
  if (fs.existsSync(wal) && fs.statSync(wal).size > 0) fs.copyFileSync(wal, target + '-wal');
  for (const f of ['tunnel.json', 'config.json', 'merged-sources.json']) {
    try { if (fs.existsSync(path.join(from, f)) && !fs.existsSync(path.join(to, f))) fs.copyFileSync(path.join(from, f), path.join(to, f)); } catch (e) { /* غير أساسي */ }
  }
  fs.copyFileSync(path.join(from, DB_NAME), target + '.migrating');
  const fd = fs.openSync(target + '.migrating', 'r+');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(target + '.migrating', target);
}

/** تذكّر أن هذا الملف نُقل، حتى لا يُعرض دمجه مرة أخرى */
function markMerged(dataDir, file) {
  const doneFile = path.join(dataDir, 'merged-sources.json');
  let done = {};
  try { done = JSON.parse(fs.readFileSync(doneFile, 'utf8')); } catch (e) { done = {}; }
  done[path.resolve(file).toLowerCase()] = signature(file);
  try { fs.writeFileSync(doneFile, JSON.stringify(done, null, 2)); } catch (e) { /* */ }
}

function signature(file) {
  const st = fs.statSync(file);
  let walSize = 0;
  try { walSize = fs.statSync(file + '-wal').size; } catch (e) { /* لا يوجد */ }
  return `${st.size}:${walSize}:${Math.round(st.mtimeMs)}`;
}

/**
 * يحدد مجلد البيانات. يعيد { dataDir, migratedFrom }
 * portable: النسخة المحمولة – appDir: مجلد البرنامج
 */
function resolveDataDir({ portable, appDir, documents, env = process.env, platform = process.platform }) {
  if (env.DATA_DIR) return { dataDir: env.DATA_DIR, migratedFrom: '' };
  if (portable) {
    const dataDir = path.join(appDir, 'data');
    if (!writable(dataDir)) {
      const e = new Error(`لا يمكن الحفظ في مجلد البرنامج:\n${dataDir}\n\nالقرص محمي من الكتابة أو ممتلئ. انقل مجلد البرنامج إلى سطح المكتب أو إلى فلاش آخر ثم أعد التشغيل.`);
      e.friendly = true;
      throw e;
    }
    return { dataDir, migratedFrom: '' };
  }
  const docs = legacyDirs({ documents, env });
  const shared = platform === 'win32' && env.ProgramData ? path.join(env.ProgramData, 'ZawraaLab', 'data') : '';
  const old = docs.find(hasDb) || '';
  if (shared && writable(shared)) {
    if (hasDb(shared) || !old) return { dataDir: shared, migratedFrom: '' };
    try {
      migrate(old, shared);
      markMerged(shared, path.join(old, DB_NAME));
      return { dataDir: shared, migratedFrom: old };
    } catch (e) {
      // تعذر النقل: نستمر على المكان القديم دون فقدان أي شيء
      for (const x of ['.migrating', '-wal']) { try { fs.unlinkSync(path.join(shared, DB_NAME + x)); } catch (er) { /* */ } }
      return { dataDir: old, migratedFrom: '' };
    }
  }
  return { dataDir: old || docs[0], migratedFrom: '' };
}

module.exports = { resolveDataDir, legacyDirs, signature, writable, DB_NAME };
