'use strict';
// =====================================================================
//  خادم مختبر مركز صحي الزوراء – يعمل على حاسوب المختبر
//  Al-Zawraa PHC Laboratory server (runs on the lab computer)
//
//  - قاعدة بيانات SQLite محفوظة على الحاسوب (server/data/zawraa-lab.db)
//  - يخدم واجهة النظام للمتصفح ويستقبل اتصالات تطبيق الهاتف
//  - مزامنة تدعم العمل دون اتصال (الهواتف تحفظ محلياً ثم ترفع)
//  - نسخ احتياطي تلقائي يومي
//
//  التشغيل:  node server.js      (يتطلب Node.js 22.13 أو أحدث، دون أي حزم إضافية)
// =====================================================================

// إخفاء تحذير "experimental" الخاص بـ node:sqlite
process.removeAllListeners('warning');
process.on('warning', w => { if (w.name !== 'ExperimentalWarning') console.warn(w.message); });

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { promisify } = require('node:util');
const { Readable, Writable } = require('node:stream');
// محرك قاعدة البيانات:
//  1) SQLite المدمج في Node.js الحديث (Windows 10 / 11)
//  2) better-sqlite3 (Windows 7 / 8 و 32-بت) – يكتب على القرص مباشرة مثل الأول
//  3) sql.js (WebAssembly) كاحتياط أخير إذا تعذر تحميل المحركين
let DatabaseSync = null, BetterSqlite = null, initSqlJs = null, SQL = null;
if (process.env.ZLAB_DB !== 'sqljs') {
  try { if (process.env.ZLAB_DB !== 'better') ({ DatabaseSync } = require('node:sqlite')); } catch (e) { DatabaseSync = null; }
  if (!DatabaseSync) {
    try { const B = global.__zlabBetterSqlite || require('better-sqlite3'); new B(':memory:').close(); BetterSqlite = B; } catch (e) { BetterSqlite = null; }
  }
}
if (!DatabaseSync && !BetterSqlite) {
  try { initSqlJs = global.__zlabSqlJs || require('sql.js'); }
  catch (e) {
    if (require.main === module) { console.error(`\n  Node.js ${process.version} is too old. Install the LTS version (22.13 or newer) from https://nodejs.org\n`); process.exit(1); }
    throw new Error('لا يوجد محرك قاعدة بيانات مناسب لهذا الحاسوب');
  }
}
const NATIVE = !!(DatabaseSync || BetterSqlite);
const openNative = (file, readOnly = false) => DatabaseSync ? new DatabaseSync(file, { readOnly }) : new BetterSqlite(file, { readonly: readOnly });

/** كتابة ملف كاملاً على القرص فعلياً (لا في ذاكرة Windows المؤقتة) ثم اعتماده باسمه النهائي دفعة واحدة */
function writeDurable(target, buf) {
  const tmp = target + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, buf, 0, buf.length); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, target);
}
function copyDurable(from, target) {
  const tmp = target + '.tmp';
  fs.copyFileSync(from, tmp);
  const fd = fs.openSync(tmp, 'r+');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, target);
}
const unlinkQuiet = f => { try { fs.unlinkSync(f); } catch { /* غير موجود */ } };
const sizeOf = f => { try { return fs.statSync(f).size; } catch { return 0; } };

/**
 * دمج ملف السجل (-wal) في ملف قاعدة البيانات (لمحرك sql.js فقط، فهو لا يقرأ ملف -wal).
 * يطبّق الصفحات المؤكدة والسليمة فقط: يُتحقق من المجموع الاختباري لكل صفحة ويتوقف عند أول صفحة ناقصة.
 */
function mergeWal(dbBuf, walBuf) {
  if (!walBuf || walBuf.length < 32) return dbBuf;
  const magic = walBuf.readUInt32BE(0);
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return dbBuf;
  const read = magic & 1 ? (b, o) => b.readUInt32BE(o) : (b, o) => b.readUInt32LE(o);
  const sum = (b, from, to, s) => {
    let [x, y] = s;
    for (let o = from; o < to; o += 8) { x = (x + read(b, o) + y) >>> 0; y = (y + read(b, o + 4) + x) >>> 0; }
    return [x, y];
  };
  let s = sum(walBuf, 0, 24, [0, 0]);
  if (s[0] !== walBuf.readUInt32BE(24) || s[1] !== walBuf.readUInt32BE(28)) return dbBuf;
  const pageSize = walBuf.readUInt32BE(8);
  const salt1 = walBuf.readUInt32BE(16), salt2 = walBuf.readUInt32BE(20);
  const frameSize = 24 + pageSize;
  const frames = [];
  let lastCommit = -1, dbPages = 0;
  for (let off = 32; off + frameSize <= walBuf.length; off += frameSize) {
    if (walBuf.readUInt32BE(off + 8) !== salt1 || walBuf.readUInt32BE(off + 12) !== salt2) break;
    s = sum(walBuf, off, off + 8, s);
    s = sum(walBuf, off + 24, off + frameSize, s);
    if (s[0] !== walBuf.readUInt32BE(off + 16) || s[1] !== walBuf.readUInt32BE(off + 20)) break;
    frames.push({ pgno: walBuf.readUInt32BE(off), data: walBuf.subarray(off + 24, off + 24 + pageSize) });
    const commitSize = walBuf.readUInt32BE(off + 4);
    if (commitSize > 0) { lastCommit = frames.length - 1; dbPages = commitSize; }
  }
  if (lastCommit < 0) return dbBuf;
  const out = Buffer.alloc(dbPages * pageSize);
  dbBuf.copy(out, 0, 0, Math.min(dbBuf.length, out.length));
  for (let i = 0; i <= lastCommit; i++) {
    const f = frames[i];
    if (f.pgno >= 1 && f.pgno <= dbPages) f.data.copy(out, (f.pgno - 1) * pageSize);
  }
  out[18] = 1; out[19] = 1; // وضع السجل التقليدي بدل WAL
  out.writeUInt32BE(dbPages, 28);
  return out;
}

const sqlJsRows = (odb, sql) => { const r = odb.exec(sql)[0]; return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; };
const isSqliteFile = buf => buf.length >= 512 && buf.toString('latin1', 0, 15) === 'SQLite format 3';

/** فتح نسخة من ملف قاعدة بيانات آخر للقراءة فقط (الأصل لا يُمس) – يعيد دالة all(sql) */
async function openUploadedDb(dbBuf, walBuf) {
  if (!isSqliteFile(dbBuf)) throw httpError(400, 'الملف المختار ليس ملف بيانات المختبر (zawraa-lab.db)');
  if (NATIVE) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zlab-merge-'));
    const file = path.join(dir, 'old.db');
    fs.writeFileSync(file, dbBuf);
    if (walBuf && walBuf.length) fs.writeFileSync(file + '-wal', walBuf);
    const odb = openNative(file);
    return { all: sql => odb.prepare(sql).all(), close: () => { try { odb.close(); } catch { /* */ } try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ } } };
  }
  SQL = SQL || await initSqlJs();
  let buf = walBuf && walBuf.length ? mergeWal(dbBuf, walBuf) : dbBuf;
  if (buf.length > 19 && buf[18] === 2) { buf = Buffer.from(buf); buf[18] = 1; buf[19] = 1; }
  const odb = new SQL.Database(buf);
  return { all: sql => sqlJsRows(odb, sql), close: () => { try { odb.close(); } catch { /* */ } } };
}

/** فحص سلامة ملف قاعدة بيانات (نسخة احتياطية): يعيد { ok, records, users, last } */
function inspectDb(file) {
  const bad = error => ({ ok: false, records: 0, users: 0, last: 0, error });
  if (sizeOf(file) < 512) return bad('ملف فارغ');
  let q, close;
  try {
    if (NATIVE) { const d = openNative(file, true); q = sql => d.prepare(sql).all(); close = () => d.close(); }
    else { const d = new SQL.Database(fs.readFileSync(file)); q = sql => sqlJsRows(d, sql); close = () => d.close(); }
    const check = Object.values(q('PRAGMA quick_check(1)')[0] || {})[0];
    if (check !== 'ok') return bad(String(check));
    const r = q("SELECT COUNT(*) AS n, MAX(updated_at) AS last FROM records WHERE deleted = 0 AND coll IN ('visits','malaria','prenatal','newborn')")[0];
    return { ok: true, records: Number(r.n), users: Number(q('SELECT COUNT(*) AS n FROM users')[0].n), last: Number(r.last) || 0 };
  } catch (e) { return bad(e.message); } finally { try { close && close(); } catch { /* */ } }
}

/** إضافة سجلات قديمة إلى البيانات الحالية دون حذف شيء (داخل معاملة واحدة) */
function mergeRows(oldRecords, oldUsers) {
  const stats = { added: 0, updated: 0, skipped: 0, deleted: 0, users: 0, settings: 0 };
  tx(() => {
    for (const r of oldRecords) {
      if (r.deleted || !r.data || !ALL_COLLS.has(r.coll)) { stats.skipped++; continue; }
      let incoming;
      try { incoming = JSON.parse(r.data); } catch { stats.skipped++; continue; }
      const row = stmt.getRecord.get(r.coll, r.id);
      if (row && row.deleted) { stats.deleted++; continue; } // حُذف هنا عمداً: لا نعيده
      const cur = row ? JSON.parse(row.data) : null;
      if (r.coll === 'kv') {
        if (cur) {
          // الإعدادات: نُبقي الحالية ونضيف أسماء الأطباء والفاحصين القديمة
          if (r.id === 'settings/main') {
            const mergedList = k => [...new Set([...(cur[k] || []), ...(incoming[k] || [])])];
            const next = { ...incoming, ...cur, doctors: mergedList('doctors'), examiners: mergedList('examiners') };
            if (JSON.stringify(next) !== JSON.stringify(cur)) { stmt.putRecord.run('kv', r.id, null, JSON.stringify(next), 0, nextSeq(), Date.now()); stats.settings++; }
          } else stats.skipped++;
          continue;
        }
        stmt.putRecord.run('kv', r.id, null, r.data, 0, nextSeq(), Date.now()); stats.settings++;
        continue;
      }
      if (!cur) { stmt.putRecord.run(r.coll, r.id, r.date, r.data, 0, nextSeq(), Date.now()); if (r.coll !== 'audit') stats.added++; continue; }
      if ((incoming.updatedAt || 0) > (cur.updatedAt || 0)) { stmt.putRecord.run(r.coll, r.id, r.date, r.data, 0, nextSeq(), Date.now()); stats.updated++; }
      else stats.skipped++;
    }
    for (const u of oldUsers) {
      if (stmt.userByName.get(u.username) || stmt.userById.get(u.uid)) continue;
      stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, u.job_title || '', u.active ? 1 : 0, u.created_at || Date.now(), u.salt, u.hash);
      stats.users++;
    }
  });
  searchIndex = null;
  return stats;
}

/** قراءة ملف بيانات آخر: السجلات والحسابات */
async function readLabFile(dbBuf, walBuf) {
  let odb;
  try { odb = await openUploadedDb(dbBuf, walBuf); } catch (e) { if (e.status) throw e; throw httpError(400, 'تعذر فتح الملف: ' + e.message); }
  try {
    return { records: odb.all('SELECT coll, id, date, data, deleted, updated_at FROM records'), users: odb.all('SELECT * FROM users') };
  } catch (e) { throw httpError(400, 'الملف تالف أو لا يحتوي على بيانات مختبر الزوراء'); } finally { odb.close(); }
}

/** دمج بيانات ملف قديم مع البيانات الحالية دون حذف شيء. يعيد إحصائية الدمج */
async function mergeFromBuffers(dbBuf, walBuf) {
  const old = await readLabFile(dbBuf, walBuf);
  if (stmt.countUsers.get().n > 0) makeBackup('before-merge');
  const stats = mergeRows(old.records, old.users);
  flushDb();
  return stats;
}

/** قاعدة بيانات sql.js بنفس واجهة المحركات الأصلية: تعمل في الذاكرة وتُكتب كاملة عند flush() */
function openSqlJs(file) {
  let inner = null, dirty = false;
  const norm = v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  const load = () => {
    let buf = sizeOf(file) ? fs.readFileSync(file) : null;
    const wal = file + '-wal';
    const hasWal = buf && sizeOf(wal) > 0;
    if (hasWal) buf = mergeWal(buf, fs.readFileSync(wal));
    if (buf && buf.length > 19 && buf[18] === 2) { buf = Buffer.from(buf); buf[18] = 1; buf[19] = 1; }
    inner = buf ? new SQL.Database(buf) : new SQL.Database();
    if (hasWal) {
      if (sqlJsRows(inner, 'PRAGMA quick_check(1)')[0].quick_check !== 'ok') throw Object.assign(new Error('database disk image is malformed'), { code: 'SQLITE_CORRUPT' });
      // نحفظ الملف المدمج أولاً ثم نُبعد ملف السجل، حتى لا يضيع شيء إذا فشل الحفظ
      writeDurable(file, Buffer.from(inner.export()));
      for (const ext of ['-wal', '-shm']) { try { if (fs.existsSync(file + ext)) fs.renameSync(file + ext, file + ext + '.merged-' + Date.now()); } catch { /* */ } }
    }
  };
  load();
  const rows = (sql, params) => {
    const st = inner.prepare(sql);
    try {
      st.bind(params.map(norm));
      const out = [];
      while (st.step()) out.push(st.getAsObject());
      return out;
    } finally { st.free(); }
  };
  const db = {
    kind: 'sql.js',
    exec(sql) { inner.exec(sql); if (!/^\s*(BEGIN|PRAGMA|ROLLBACK)/i.test(sql)) dirty = true; },
    prepare(sql) {
      return { get: (...p) => rows(sql, p)[0], all: (...p) => rows(sql, p), run: (...p) => { inner.run(sql, p.map(norm)); dirty = true; } };
    },
    flush() {
      if (!dirty) return;
      const buf = Buffer.from(inner.export());
      try { writeDurable(file, buf); dirty = false; }
      catch (e) { // لم يُكتب على القرص: نعود إلى آخر حالة محفوظة حتى لا نعرض ما لم يُحفظ
        dirty = false;
        try { inner.close(); } catch { /* */ }
        load();
        throw e;
      }
    },
    backupTo(target) { fs.writeFileSync(target, Buffer.from(inner.export())); },
    close() { db.flush(); inner.close(); }
  };
  return db;
}

const VERSION = '2.0.0';
const PORT = Number(process.env.PORT) || 8080;
// النسخة المحمولة «دون اتصال»: تعمل على هذا الحاسوب فقط (لا هواتف ولا شبكة)
const OFFLINE_ONLY = process.env.ZLAB_OFFLINE === '1';
const HOST = process.env.HOST || (OFFLINE_ONLY ? '127.0.0.1' : '0.0.0.0');
const WEB_DIR = path.resolve(process.env.WEB_DIR || path.join(__dirname, '..', 'web'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const KEEP_DAILY = 60;      // نسخة لكل يوم عمل
const KEEP_MONTHLY = 24;    // ونسخة لكل شهر
const KEEP_SPECIAL = 10;    // ونسخ الأمان قبل الاستعادة أو الدمج
const RECORD_COLLS = new Set(['visits', 'malaria', 'prenatal', 'newborn']);
const ALL_COLLS = new Set([...RECORD_COLLS, 'audit', 'kv']);
const PROTECTED = ['verified', 'verifiedBy', 'verifiedByName', 'verifiedAt', 'createdBy', 'createdAt', 'createdByName'];
const ROLES = ['admin', 'supervisor', 'technician', 'viewer'];
const USER_RE = /^[a-z0-9._-]{3,24}$/;

fs.mkdirSync(BACKUP_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'zawraa-lab.db');
const MARKER = path.join(DATA_DIR, 'lab.json');          // يثبت أن المختبر أُنشئ هنا (حتى لا يُفهم فقدان الملف كبداية جديدة)
const RUNNING = path.join(DATA_DIR, 'running.lock');     // موجود أثناء العمل: بقاؤه يعني إغلاقاً مفاجئاً
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const readJson = (f, d = {}) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) || d; } catch { return d; } };
const config = () => readJson(CONFIG_FILE);
const saveConfig = patch => { const next = { ...config(), ...patch }; writeDurable(CONFIG_FILE, Buffer.from(JSON.stringify(next, null, 2))); return next; };

let db = null;
let stmt = null;
let recovered = null;

const isCorrupt = e => !!e && ([11, 26].includes((e.errcode || 0) & 0xff) || /SQLITE_(CORRUPT|NOTADB)/.test(e.code || '') || /malformed|not a database/i.test(e.message || ''));
/** أخطاء التخزين (قرص ممتلئ، حماية من الكتابة، ملف مشغول أو تالف): لم يُحفظ شيء */
function storageMessage(e) {
  const code = `${e && e.code} ${e && e.errcode} ${e && e.message}`;
  if (/ENOSPC|SQLITE_FULL|disk is full|\b13\b/i.test(code)) return 'لم يُحفظ: القرص ممتلئ. احذف ملفات غير ضرورية من الحاسوب ثم أعد المحاولة';
  if (/BUSY|LOCKED|database is locked/i.test(code)) return 'لم يُحفظ: قاعدة البيانات مشغولة. أعد المحاولة بعد لحظات';
  if (/READONLY|readonly|EACCES|EPERM|EROFS/i.test(code)) return 'لم يُحفظ: مجلد البيانات محمي من الكتابة';
  if (isCorrupt(e)) { checkOnNextStart = true; return 'لم يُحفظ: ملف البيانات متضرر. أغلق البرنامج وافتحه من جديد ليُصلَح تلقائياً'; }
  return 'لم يُحفظ: حدث خطأ في التخزين. أعد المحاولة';
}
let checkOnNextStart = false;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, full_name TEXT NOT NULL, role TEXT NOT NULL,
    job_title TEXT DEFAULT '', active INTEGER DEFAULT 1, created_at INTEGER, salt TEXT, hash TEXT);
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, uid TEXT NOT NULL, created_at INTEGER, last_seen INTEGER, device TEXT, ip TEXT);
  CREATE TABLE IF NOT EXISTS records (
    coll TEXT NOT NULL, id TEXT NOT NULL, date TEXT, data TEXT, deleted INTEGER DEFAULT 0,
    seq INTEGER NOT NULL, updated_at INTEGER, PRIMARY KEY (coll, id));
  CREATE INDEX IF NOT EXISTS records_seq ON records(seq);
  CREATE INDEX IF NOT EXISTS records_coll_date ON records(coll, date);
  CREATE TABLE IF NOT EXISTS ops (op_id TEXT PRIMARY KEY, at INTEGER);
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`;

/** فتح الملف وتجهيزه. check: فحص سلامة كامل (بعد إغلاق مفاجئ) */
function openFile(check) {
  const d = NATIVE ? openNative(DB_FILE) : openSqlJs(DB_FILE);
  try {
    // FULL: كل حفظ يصل إلى القرص فعلياً قبل تأكيده، فلا يضيع عند انقطاع الكهرباء
    d.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
    if (check) {
      const r = Object.values(d.prepare('PRAGMA quick_check(1)').get() || {})[0];
      if (r !== 'ok') throw Object.assign(new Error('database disk image is malformed: ' + r), { code: 'SQLITE_CORRUPT' });
    }
    d.exec(SCHEMA);
    d.prepare('SELECT COUNT(*) AS n FROM users').get();
    if (d.flush) d.flush();
    return d;
  } catch (e) { try { d.close(); } catch { /* */ } throw e; }
}

const backupFiles = () => { try { return fs.readdirSync(BACKUP_DIR).filter(f => /^zawraa-lab-.*\.db$/.test(f)); } catch { return []; } };
/** النسخ مرتبة من الأحدث إلى الأقدم */
const backupsNewestFirst = () => backupFiles().map(name => ({ name, file: path.join(BACKUP_DIR, name), at: fs.statSync(path.join(BACKUP_DIR, name)).mtimeMs })).sort((a, b) => b.at - a.at);

/** إنقاذ ما يمكن قراءته من ملف متضرر (السجلات الأحدث من النسخة الاحتياطية) */
function salvage(file) {
  if (!NATIVE || sizeOf(file) < 512) return [];
  const out = new Map();
  let d;
  try {
    d = openNative(file);
    for (const dir of ['DESC', 'ASC']) {
      try { for (const r of d.prepare(`SELECT rowid AS rid, coll, id, date, data, deleted FROM records ORDER BY rowid ${dir}`).iterate()) out.set(r.coll + '/' + r.id, r); } catch { /* نتوقف عند الصفحة التالفة */ }
    }
  } catch { /* لا يمكن فتحه */ } finally { try { d && d.close(); } catch { /* */ } }
  return [...out.values()].filter(r => typeof r.data === 'string' && !r.deleted);
}

function openDatabase() {
  const size = sizeOf(DB_FILE);
  const known = fs.existsSync(MARKER) || backupFiles().length > 0;
  const unclean = fs.existsSync(RUNNING);
  let failure = null;
  if (size > 0 || !known) {
    try { db = openFile(unclean && size > 0); } catch (e) { if (!isCorrupt(e)) throw e; failure = e; }
  }
  if (!db) {
    // الملف مفقود أو فارغ أو متضرر: نحتفظ به جانباً ونستعيد أحدث نسخة احتياطية سليمة
    const dir = path.join(DATA_DIR, 'damaged', new Date().toISOString().replace(/[:.]/g, '-'));
    fs.mkdirSync(dir, { recursive: true });
    for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(DB_FILE + ext)) fs.renameSync(DB_FILE + ext, path.join(dir, 'zawraa-lab.db' + ext));
    const good = backupsNewestFirst().find(b => inspectDb(b.file).ok);
    if (!good) {
      for (const ext of ['', '-wal', '-shm']) { const f = path.join(dir, 'zawraa-lab.db' + ext); if (fs.existsSync(f)) fs.renameSync(f, DB_FILE + ext); }
      try { fs.rmdirSync(dir); } catch { /* */ }
      throw Object.assign(new Error(`ملف بيانات المختبر ${failure ? 'متضرر' : 'مفقود أو فارغ'} ولا توجد نسخة احتياطية سليمة بجانبه.\n\nلم يُنشئ البرنامج ملفاً جديداً حفاظاً على بياناتك. إذا كانت لديك نسخة على فلاش فانسخها باسم zawraa-lab.db إلى المجلد:\n${DATA_DIR}\n\nأو احذف الملف lab.json من المجلد نفسه للبدء من جديد.`), { friendly: true });
    }
    copyDurable(good.file, DB_FILE);
    db = openFile(true);
    recovered = { from: good.name, at: good.at, damaged: dir, saved: 0 };
  }
  prepareStatements();
  if (recovered) {
    const rows = salvage(path.join(recovered.damaged, 'zawraa-lab.db'));
    if (rows.length) { const st = mergeRows(rows.map(r => ({ ...r })), []); recovered.saved = st.added + st.updated; }
    // معرّف جديد: الهواتف المرتبطة تعيد تحميل نسختها من الحاسوب
    stmt.setMeta.run('serverId', crypto.randomBytes(12).toString('hex'));
    flushDb();
  }
  fs.writeFileSync(RUNNING, String(process.pid));
}
const flushDb = () => { if (db.flush) db.flush(); };
function writeMarker() {
  try { writeDurable(MARKER, Buffer.from(JSON.stringify({ app: 'zawraa-lab', serverId: serverId(), at: new Date().toISOString() }))); } catch { /* يُعاد لاحقاً */ }
}

// ---------------------------------------------------------------------
//  أدوات
// ---------------------------------------------------------------------
const pbkdf2 = promisify(crypto.pbkdf2);
async function hashPassword(password, salt = crypto.randomBytes(16).toString('base64')) {
  const buf = await pbkdf2(String(password), Buffer.from(salt, 'base64'), 150000, 32, 'sha256');
  return { salt, hash: buf.toString('base64') };
}
const safeEqual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const uid = () => crypto.randomUUID().replace(/-/g, '');
const httpError = (status, message) => Object.assign(new Error(message), { status });

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { try { db.exec('ROLLBACK'); } catch { /* أُلغيت المعاملة أصلاً */ } throw e; }
}

function prepareStatements() { stmt = {
  getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
  setMeta: db.prepare('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
  countUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT * FROM users WHERE uid = ?'),
  allUsers: db.prepare('SELECT * FROM users ORDER BY created_at'),
  insertUser: db.prepare('INSERT INTO users(uid, username, full_name, role, job_title, active, created_at, salt, hash) VALUES(?,?,?,?,?,?,?,?,?)'),
  session: db.prepare('SELECT s.token, s.last_seen, u.* FROM sessions s JOIN users u ON u.uid = s.uid WHERE s.token = ?'),
  insertSession: db.prepare('INSERT INTO sessions(token, uid, created_at, last_seen, device, ip) VALUES(?,?,?,?,?,?)'),
  touchSession: db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  deleteUserSessions: db.prepare('DELETE FROM sessions WHERE uid = ?'),
  getRecord: db.prepare('SELECT data, deleted, updated_at FROM records WHERE coll = ? AND id = ?'),
  putRecord: db.prepare(`INSERT INTO records(coll, id, date, data, deleted, seq, updated_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(coll, id) DO UPDATE SET date = excluded.date, data = excluded.data, deleted = excluded.deleted, seq = excluded.seq, updated_at = excluded.updated_at`),
  changes: db.prepare("SELECT coll, id, data, deleted, seq FROM records WHERE seq > ? AND coll != 'audit' ORDER BY seq LIMIT ?"),
  hasOp: db.prepare('SELECT 1 FROM ops WHERE op_id = ?'),
  addOp: db.prepare('INSERT OR IGNORE INTO ops(op_id, at) VALUES(?, ?)'),
  auditRange: db.prepare("SELECT data FROM records WHERE coll = 'audit' AND deleted = 0 AND date >= ? AND date <= ? ORDER BY seq DESC LIMIT 5000"),
  allLive: db.prepare('SELECT coll, data FROM records WHERE deleted = 0 ORDER BY coll, seq'),
  range: db.prepare('SELECT data FROM records WHERE coll = ? AND deleted = 0 AND date >= ? AND date <= ?'),
  allOf: db.prepare('SELECT data FROM records WHERE coll = ? AND deleted = 0'),
  maxSerial: db.prepare("SELECT MAX(CAST(json_extract(data, '$.serial') AS INTEGER)) AS n FROM records WHERE coll = 'visits' AND date = ? AND data IS NOT NULL"),
  changedKeys: db.prepare("SELECT DISTINCT coll, CASE WHEN coll = 'kv' THEN id ELSE '' END AS id FROM records WHERE seq > ?"),
  removed: db.prepare("SELECT coll, id, date, data, updated_at FROM records WHERE deleted = 1 AND data IS NOT NULL AND coll != 'kv' ORDER BY updated_at DESC LIMIT 200"),
  undelete: db.prepare('UPDATE records SET deleted = 0, data = ?, seq = ?, updated_at = ? WHERE coll = ? AND id = ?')
}; }

// معرّف ثابت لهذا الحاسوب (حتى تتعرف عليه الهواتف عند تغيّر عنوانه)
let SERVER_ID_CACHE = '';
function serverId() {
  if (SERVER_ID_CACHE) return SERVER_ID_CACHE;
  const r = stmt.getMeta.get('serverId');
  if (r) return (SERVER_ID_CACHE = r.value);
  SERVER_ID_CACHE = crypto.randomBytes(12).toString('hex');
  stmt.setMeta.run('serverId', SERVER_ID_CACHE);
  return SERVER_ID_CACHE;
}

function nextSeq() {
  const r = stmt.getMeta.get('seq');
  const n = (r ? Number(r.value) : 0) + 1;
  stmt.setMeta.run('seq', String(n));
  return n;
}
const currentSeq = () => { const r = stmt.getMeta.get('seq'); return r ? Number(r.value) : 0; };

const publicUser = u => u && ({ uid: u.uid, username: u.username, fullName: u.full_name, role: u.role, jobTitle: u.job_title || '', active: !!u.active, createdAt: u.created_at });

// الشبكات الوهمية (برامج الأجهزة الافتراضية، VPN، WSL...) لا تصل إليها الهواتف
const VIRTUAL_IF = /(vethernet|virtualbox|vbox|vmware|hyper-?v|wsl|docker|loopback|bluetooth|tap-|tun\d|npcap|zerotier|hamachi|radmin|host-only|vpn|tailscale|wireguard|openvpn|fortinet|cisco)/i;
const REAL_IF = /(wi-?fi|wlan|wireless|ethernet|local area connection|^eth|^en|^wl)/i;

function addressScore(name, ip) {
  let s = 0;
  if (ip === learnedAddress) s += 1000;          // العنوان الذي اتصلت به الهواتف فعلاً
  if (REAL_IF.test(name)) s += 100;
  if (VIRTUAL_IF.test(name)) s -= 500;
  if (/^192\.168\./.test(ip)) s += 50;
  else if (/^10\./.test(ip)) s += 30;
  else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) s += 10;
  if (/^192\.168\.(56|99)\./.test(ip)) s -= 300; // شبكات VirtualBox الافتراضية
  return s;
}

// عناوين Tailscale (الاتصال الآمن من أي شبكة) تقع في المجال 100.64.0.0/10
const isRemoteIp = ip => { const m = /^100\.(\d+)\./.exec(ip); return !!m && +m[1] >= 64 && +m[1] <= 127; };

/** عنوان الحاسوب للاتصال من أي شبكة (Tailscale) إن وُجد */
function remoteAddresses() {
  const out = [];
  if (OFFLINE_ONLY) return out;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if ((a.family === 'IPv4' || a.family === 4) && isRemoteIp(a.address)) out.push(`http://${a.address}:${PORT}`);
  }
  return out;
}

/** عناوين الحاسوب على الشبكة المحلية مرتبة: الأنسب للهواتف أولاً */
function lanAddresses() {
  const found = [];
  if (OFFLINE_ONLY) return [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.') || isRemoteIp(a.address)) continue;
      found.push({ name, ip: a.address, score: addressScore(name, a.address) });
    }
  }
  found.sort((x, y) => y.score - x.score);
  return found.map(f => `http://${f.ip}:${PORT}`);
}

// تذكّر العنوان الذي تصل منه الهواتف فعلاً (ليظهر رمز QR واحد صحيح)
let learnedAddress = '';
function loadLearnedAddress() {
  try { const r = db.prepare("SELECT value FROM meta WHERE key = 'phoneAddress'").get(); learnedAddress = r ? r.value : ''; } catch { /* */ }
}
function noteLocalAddress(req) {
  const remote = req.socket.remoteAddress || '';
  if (/^(::1|127\.|::ffff:127\.)/.test(remote)) return;
  const local = String(req.socket.localAddress || '').replace(/^::ffff:/, '');
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(local) || local === learnedAddress) return;
  learnedAddress = local;
  try { db.prepare("INSERT INTO meta(key, value) VALUES('phoneAddress', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(local); } catch { /* */ }
}

function centerName() {
  const r = stmt.getRecord.get('kv', 'settings/main');
  try { return (r && !r.deleted && JSON.parse(r.data).center) || 'مركز صحي الزوراء'; } catch { return 'مركز صحي الزوراء'; }
}

// ---------------------------------------------------------------------
//  الصلاحيات
// ---------------------------------------------------------------------
const canWrite = u => ['admin', 'supervisor', 'technician'].includes(u.role);
const isSup = u => ['admin', 'supervisor'].includes(u.role);

function checkKv(u, id) {
  if (id.startsWith('overrides/')) { if (!isSup(u)) throw httpError(403, 'تعديل الاستمارة الشهرية لمسؤول المختبر فقط'); return; }
  if (u.role !== 'admin') throw httpError(403, 'تعديل الإعدادات لمدير النظام فقط');
}

function changedProtected(cur, data) {
  return PROTECTED.some(k => k in data && JSON.stringify(data[k]) !== JSON.stringify(cur[k]));
}

const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

/** سجل النشاط يكتبه البرنامج نفسه داخل المعاملة نفسها، فلا يمكن حفظ تعديل دون أثره */
function writeAudit(user, action, coll, recId, summary, changes) {
  const id = uid(), now = Date.now(), date = dayOf(now);
  const entry = { id, date, at: now, uid: user.uid, userName: user.full_name, action, coll, recId: recId || '', summary: String(summary || '').slice(0, 600) };
  if (changes && changes.length) entry.changes = changes;
  stmt.putRecord.run('audit', id, date, JSON.stringify(entry), 0, nextSeq(), now);
}
// أنشطة تُكتب هنا فقط (ما يرسله التطبيق منها يُتجاهل لأنه مكرر)
const SERVER_ACTIONS = new Set(['create', 'update', 'delete', 'results', 'verify', 'unverify', 'login', 'logout', 'user', 'settings']);

const FIELD_NAMES = { patientName: 'الاسم', name: 'الاسم', childName: 'اسم الطفل', age: 'العمر', sex: 'الجنس', doctor: 'الطبيب', phone: 'الهاتف', familyNo: 'رقم الأسرة', date: 'التاريخ', patientType: 'نوع المراجع', tests: 'الفحوصات', result: 'النتيجة', notes: 'ملاحظات', slideNo: 'رقم الشريحة', address: 'العنوان', status: 'الحالة' };
const IGNORED = new Set(['updatedAt', 'updatedBy', 'updatedByName', 'resultMeta', 'resultsAt', 'resultsBy', 'resultsByName', 'verified', 'verifiedBy', 'verifiedByName', 'verifiedAt', 'id', 'amendedAt', 'amendedByName', 'verifierAccount']);
const show = v => v == null || v === '' ? '—' : Array.isArray(v) ? v.join('+') : typeof v === 'object' ? Object.entries(v).filter(([, x]) => x).map(([k, x]) => `${k}=${x}`).join(' ') || '—' : String(v);
function diffRecord(cur, next) {
  const out = [];
  for (const k of new Set([...Object.keys(cur), ...Object.keys(next)])) {
    if (IGNORED.has(k) || same(cur[k], next[k])) continue;
    if (cur[k] && next[k] && typeof next[k] === 'object' && !Array.isArray(next[k])) {
      for (const f of new Set([...Object.keys(cur[k]), ...Object.keys(next[k])])) if (!same(cur[k][f], next[k][f])) out.push({ f: f.toUpperCase(), from: show(cur[k][f]), to: show(next[k][f]) });
    } else out.push({ f: FIELD_NAMES[k] || k, from: show(cur[k]), to: show(next[k]) });
  }
  return out;
}
const recordName = d => (d && (d.patientName || d.name || d.childName)) || '';

/** بيانات تُلغى المصادقة إذا تغيّرت */
const CLINICAL = ['results', 'tests', 'sex', 'age', 'ageUnit', 'patientName', 'otherTestName', 'pregnant'];

/** تطبيق عملية واحدة من الهاتف/المتصفح. يعيد السجل بعد الحفظ أو يرمي خطأ */
function applyOp(user, op) {
  const { opId, type, coll } = op;
  const id = String(op.id || '');
  if (!ALL_COLLS.has(coll) || !id || id.length > 200) throw httpError(400, 'عملية غير صالحة');
  if (!['put', 'patch', 'delete'].includes(type)) throw httpError(400, 'نوع عملية غير صالح');
  if (opId && stmt.hasOp.get(opId)) return null; // نُفذت سابقاً (إعادة إرسال)
  const row = stmt.getRecord.get(coll, id);
  const cur = row && !row.deleted ? JSON.parse(row.data) : null;
  const data = op.data && typeof op.data === 'object' ? op.data : {};
  const now = Date.now();
  let next = null;
  const done = rec => { if (opId) stmt.addOp.run(String(opId), now); return rec; };

  if (coll === 'audit') {
    if (type !== 'put' || row) throw httpError(403, 'سجل النشاط لا يُعدّل');
    if (!SERVER_ACTIONS.has(data.action)) writeAudit(user, String(data.action || '').slice(0, 20), String(data.coll || '').slice(0, 20), String(data.recId || '').slice(0, 80), data.summary);
    return done(null);
  }

  if (coll === 'kv') {
    checkKv(user, id);
    if (type === 'patch') next = { ...(cur || {}), ...data };
    else if (type === 'put') next = data;
    writeAudit(user, id.startsWith('overrides/') ? 'update' : 'settings', id.startsWith('overrides/') ? 'overrides' : 'settings', id.split('/')[1], id.startsWith('overrides/') ? 'تعديل الاستمارة الشهرية ' + id.split('/')[1] : 'تعديل إعدادات النظام');
  } else if (type === 'delete') {
    if (!isSup(user)) throw httpError(403, 'الحذف لمسؤول المختبر أو مدير النظام فقط');
    if (!cur) return done(null);
    // الحذف يُخفي السجل ويحتفظ ببياناته، فيمكن لمدير النظام استعادته
    writeAudit(user, 'delete', coll, id, recordName(cur));
    stmt.putRecord.run(coll, id, cur.date ? String(cur.date) : null, JSON.stringify({ ...cur, deletedAt: now, deletedByName: user.full_name }), 1, nextSeq(), now);
    indexRecord(coll, id, null);
    return done(null);
  } else if (!cur) {
    if (type === 'patch' || row) throw httpError(404, 'السجل غير موجود (ربما حُذف)');
    if (!canWrite(user)) throw httpError(403, 'لا تملك صلاحية الإضافة');
    if (data.verified && !isSup(user)) throw httpError(403, 'المصادقة لمسؤول المختبر فقط');
    const createdAt = Number(data.createdAt) > 0 && data.createdAt <= now + 5 * 60000 ? Number(data.createdAt) : now;
    if (coll === 'visits' && !isSup(user) && Math.abs(Date.parse(String(data.date)) - Date.parse(dayOf(createdAt))) > 86400000) throw httpError(403, 'التسجيل بتاريخ سابق لمسؤول المختبر فقط');
    next = { ...data, id, createdAt, createdBy: user.uid, createdByName: user.full_name };
    // رقم متسلسل لكل يوم يُكتب على أنبوب العينة، ولا يُعاد استخدامه حتى لو حُذف السجل
    if (coll === 'visits') next.serial = (stmt.maxSerial.get(String(next.date)).n || 0) + 1;
    writeAudit(user, 'create', coll, id, recordName(next));
  } else {
    if (type === 'put') throw httpError(409, 'السجل موجود مسبقاً');
    if (!canWrite(user)) throw httpError(403, 'لا تملك صلاحية التعديل');
    if (!isSup(user)) {
      if (cur.verified) throw httpError(403, 'السجل مُصادق عليه ولا يعدّله إلا مسؤول المختبر');
      if (changedProtected(cur, data)) throw httpError(403, 'المصادقة لمسؤول المختبر فقط');
    }
    // expect: القيم التي رآها المستخدم. إذا غيّرها موظف آخر بعدها نعرض التعارض بدل الكتابة فوقها بصمت
    if (op.expect) {
      const clash = [];
      for (const [field, vals] of Object.entries(op.expect)) for (const [k, seen] of Object.entries(vals || {})) {
        const now_ = (cur[field] || {})[k];
        if (!same(now_, seen) && !same(now_, (data[field] || {})[k])) clash.push(k);
      }
      if (clash.length) throw Object.assign(httpError(409, 'عدّل موظف آخر هذه النتائج بعد فتحك للصفحة'), { conflict: clash });
    }
    next = { ...cur, ...data, id, createdAt: cur.createdAt, createdBy: cur.createdBy, createdByName: cur.createdByName };
    // merge: تعديل فحوصات محددة دون المساس بنتائج أدخلها غيرك
    for (const k of Array.isArray(op.merge) ? op.merge : []) if (data[k] && typeof data[k] === 'object') {
      next[k] = { ...(cur[k] || {}), ...data[k] };
      if (Array.isArray(next.tests)) for (const t of Object.keys(next[k])) if (!next.tests.includes(t)) delete next[k][t];
    }
    const verifying = data.verified === true && (!cur.verified || 'verifiedAt' in data);
    if (verifying) Object.assign(next, { verifiedBy: user.uid, verifierAccount: user.full_name, verifiedByName: data.verifiedByName || user.full_name, verifiedAt: now });
    else if (cur.verified && next.verified && CLINICAL.some(k => !same(cur[k], next[k]))) {
      // تغيّرت نتيجة مُصادق عليها: تسقط المصادقة ويُسجَّل التعديل
      Object.assign(next, { verified: false, verifiedBy: '', verifiedByName: '', verifiedAt: 0, amendedAt: now, amendedByName: user.full_name });
    }
    const changes = diffRecord(cur, next);
    if (!!cur.verified !== !!next.verified) writeAudit(user, next.verified ? 'verify' : 'unverify', coll, id, recordName(next) + (next.verified ? ` – المُصادِق: ${next.verifiedByName}` : next.amendedAt === now ? ' – أُلغيت المصادقة بسبب تعديل النتائج' : ''));
    if (changes.length) writeAudit(user, 'results' in data ? 'results' : 'update', coll, id, `${recordName(next)} – ${changes.map(c => c.from === '—' ? `${c.f}: ${c.to}` : `${c.f}: ${c.from} ← ${c.to}`).join('، ')}`, changes);
  }

  stmt.putRecord.run(coll, id, next && next.date ? String(next.date) : null, next ? JSON.stringify(next) : null, next ? 0 : 1, nextSeq(), now);
  indexRecord(coll, id, next);
  return done(next);
}

// ---------------------------------------------------------------------
//  البحث عن المراجعين في كل السجلات (يتجاهل اختلاف أ/ا/إ و ة/ه و ى/ي)
// ---------------------------------------------------------------------
const normalize = s => String(s ?? '').toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
let searchIndex = null;
const indexEntry = d => ({ name: normalize(d.patientName || d.name || d.childName), other: normalize([d.phone, d.mobile1, d.familyNo, d.fileNo, d.slideNo, d.motherName, d.cardSN].filter(Boolean).join(' ')), at: d.createdAt || 0, date: d.date || '' });
function buildIndex() {
  searchIndex = new Map();
  for (const coll of RECORD_COLLS) for (const r of stmt.allOf.all(coll)) { const d = JSON.parse(r.data); searchIndex.set(coll + '/' + d.id, indexEntry(d)); }
}
function indexRecord(coll, id, d) {
  if (!searchIndex || !RECORD_COLLS.has(coll)) return;
  if (d) searchIndex.set(coll + '/' + id, indexEntry(d)); else searchIndex.delete(coll + '/' + id);
}
function search(q, limit) {
  const words = normalize(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  if (!searchIndex) buildIndex();
  const hits = [];
  for (const [key, e] of searchIndex) if (words.every(w => e.name.includes(w) || e.other.includes(w))) hits.push([key, e]);
  hits.sort((a, b) => b[1].date.localeCompare(a[1].date) || b[1].at - a[1].at);
  return hits.slice(0, limit).map(([key]) => { const [coll, id] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)]; const r = stmt.getRecord.get(coll, id); return r && !r.deleted ? { coll, ...JSON.parse(r.data) } : null; }).filter(Boolean);
}

// ---------------------------------------------------------------------
//  HTTP
// ---------------------------------------------------------------------
function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  const payload = isBuf ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': isBuf ? 'application/octet-stream' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, ngrok-skip-browser-warning',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(payload);
}

function readBody(req, limit = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(httpError(413, 'البيانات كبيرة جداً')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(httpError(400, 'بيانات غير صالحة')); }
    });
    req.on('error', reject);
  });
}

function authUser(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  if (!m) throw httpError(401, 'يجب تسجيل الدخول');
  const s = stmt.session.get(m[1]);
  if (!s || !s.active) throw httpError(401, 'انتهت الجلسة أو الحساب معطّل. سجّل الدخول مجدداً');
  if (Date.now() - (s.last_seen || 0) > 60000) stmt.touchSession.run(Date.now(), s.token);
  return s;
}

// محاولات الدخول الخاطئة (حماية من التخمين)
const failures = new Map();
const MAX_FAILS = 8, LOCK_MS = 5 * 60 * 1000;
function checkRate(key) {
  const f = failures.get(key);
  if (f && f.n >= MAX_FAILS && Date.now() - f.at < LOCK_MS) throw httpError(429, 'محاولات كثيرة خاطئة لهذا الحساب. انتظر 5 دقائق');
}
function noteFailure(key) {
  const f = failures.get(key) || { n: 0, at: 0 };
  if (Date.now() - f.at > LOCK_MS) f.n = 0;
  f.n++; f.at = Date.now(); failures.set(key, f);
}

// رمز الاستعادة: يُعرض مرة واحدة عند إنشائه ويُحفظ مشفّراً، ويلزم لتغيير كلمة مرور منسية
const RESET_FILE = path.join(DATA_DIR, 'allow-reset.txt'); // للدعم الفني عند ضياع الرمز: إنشاء هذا الملف يسمح باستعادة واحدة
const recovery = () => { const r = stmt.getMeta.get('recovery'); return r ? JSON.parse(r.value) : null; };
async function newRecoveryCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from(crypto.randomBytes(12), b => abc[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
  stmt.setMeta.run('recovery', JSON.stringify(await hashPassword(code.replace(/-/g, ''))));
  return code;
}

async function createSession(user, req, device) {
  const token = crypto.randomBytes(32).toString('base64url');
  stmt.insertSession.run(token, user.uid, Date.now(), Date.now(), String(device || '').slice(0, 120), req.socket.remoteAddress || '');
  return token;
}

function validateNewUser(b) {
  const username = String(b.username || '').trim().toLowerCase();
  if (!USER_RE.test(username)) throw httpError(400, 'اسم المستخدم: أحرف إنكليزية صغيرة أو أرقام (3 – 24)');
  if (!String(b.fullName || '').trim()) throw httpError(400, 'أدخل الاسم الكامل');
  if (String(b.password || '').length < 6) throw httpError(400, 'كلمة المرور 6 أحرف على الأقل');
  if (stmt.userByName.get(username)) throw httpError(409, 'اسم المستخدم مستخدم مسبقاً');
  return username;
}

async function api(req, res, url) {
  const p = url.pathname.replace(/\/+$/, '');
  const m = req.method;
  // الطلبات القادمة عبر الاتصال من أي شبكة (النفق) لا تُعامل أبداً كطلبات من الحاسوب نفسه
  const viaTunnel = !!req.viaTunnel;
  const ip = viaTunnel ? String(req.headers['x-forwarded-for'] || 'tunnel').split(',')[0].trim() : (req.socket.remoteAddress || '');
  if (!viaTunnel) noteLocalAddress(req);

  if (m === 'GET' && p === '/api/info') {
    return send(res, 200, { app: 'zawraa-lab', id: serverId(), version: VERSION, offline: OFFLINE_ONLY, needsSetup: stmt.countUsers.get().n === 0, center: centerName(), addresses: lanAddresses(), remote: [...(publicUrl ? [publicUrl] : []), ...remoteAddresses()], time: Date.now() });
  }

  const isLoopback = isLocalRequest(req, ip);

  // ----- استعادة كلمة المرور (من حاسوب المختبر نفسه فقط) -----
  if (m === 'GET' && p === '/api/local/accounts') {
    if (!isLoopback) throw httpError(403, 'متاح من حاسوب المختبر فقط');
    return send(res, 200, { users: stmt.allUsers.all().map(u => ({ username: u.username, fullName: u.full_name, role: u.role, active: !!u.active })), needCode: !!recovery() && !fs.existsSync(RESET_FILE) });
  }
  if (m === 'POST' && p === '/api/local/reset-password') {
    if (!isLoopback) throw httpError(403, 'استعادة كلمة المرور متاحة من برنامج المختبر على الحاسوب فقط');
    const b = await readBody(req);
    const u = stmt.userByName.get(String(b.username || '').trim().toLowerCase());
    if (!u) throw httpError(404, 'اسم المستخدم غير موجود');
    if (String(b.password || '').length < 6) throw httpError(400, 'كلمة المرور 6 أحرف على الأقل');
    const rec = recovery();
    const byFile = fs.existsSync(RESET_FILE);
    if (rec && !byFile) {
      checkRate('recovery');
      const h = await hashPassword(String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), rec.salt);
      if (!safeEqual(h.hash, rec.hash)) { noteFailure('recovery'); throw httpError(403, 'رمز الاستعادة غير صحيح'); }
    }
    const pw = await hashPassword(b.password);
    tx(() => {
      db.prepare('UPDATE users SET salt = ?, hash = ?, active = 1 WHERE uid = ?').run(pw.salt, pw.hash, u.uid);
      stmt.deleteUserSessions.run(u.uid);
      writeAudit(u, 'user', 'users', u.uid, `استعادة كلمة المرور من حاسوب المختبر${byFile ? ' بملف الدعم الفني' : rec ? ' برمز الاستعادة' : ''}: ${u.username}`);
    });
    if (byFile) unlinkQuiet(RESET_FILE);
    failures.clear();
    return send(res, 200, { ok: true });
  }

  // بداية جديدة على حاسوب آخر: جلب البيانات والحسابات من ملف سابق بدل إنشاء حساب
  if (m === 'POST' && p === '/api/local/first-import') {
    if (!isLoopback) throw httpError(403, 'متاح من حاسوب المختبر فقط');
    if (stmt.countUsers.get().n > 0) throw httpError(409, 'تم إعداد النظام مسبقاً');
    const old = await readLabFile(...readPicked((await readBody(req)).path));
    if (!old.users.some(u => u.role === 'admin' && u.active)) throw httpError(400, 'الملف لا يحتوي على حساب مدير نظام');
    const stats = mergeRows(old.records, old.users);
    flushDb();
    writeMarker();
    return send(res, 200, stats);
  }

  if (m === 'POST' && p === '/api/setup') {
    // إنشاء حساب المدير الأول يتم من حاسوب المختبر نفسه فقط
    if (!isLoopback) throw httpError(403, 'إنشاء حساب مدير النظام يتم من برنامج المختبر على الحاسوب فقط');
    const b = await readBody(req);
    if (stmt.countUsers.get().n > 0) throw httpError(409, 'تم إعداد النظام مسبقاً');
    const username = validateNewUser(b);
    const pw = await hashPassword(b.password);
    const u = { uid: uid(), username, full_name: String(b.fullName).trim(), role: 'admin', job_title: '', active: 1, created_at: Date.now() };
    tx(() => {
      stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, '', 1, u.created_at, pw.salt, pw.hash);
      writeAudit(u, 'user', 'users', u.uid, 'إنشاء حساب مدير النظام');
    });
    const recoveryCode = await newRecoveryCode();
    const token = await createSession(u, req, b.device);
    writeMarker();
    return send(res, 200, { token, user: publicUser(u), recoveryCode });
  }

  if (m === 'POST' && p === '/api/login') {
    const b = await readBody(req);
    const name = String(b.username || '').trim().toLowerCase();
    const key = isLoopback ? name : ip + '|' + name;
    checkRate(key);
    const u = stmt.userByName.get(name);
    const h = u ? await hashPassword(b.password || '', u.salt) : null;
    if (!u || !safeEqual(h.hash, u.hash)) { noteFailure(key); throw httpError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة'); }
    if (!u.active) throw httpError(403, 'هذا الحساب معطّل. راجع مدير النظام');
    failures.delete(key);
    const token = await createSession(u, req, b.device);
    writeAudit(u, 'login', 'system', '', '');
    return send(res, 200, { token, user: publicUser(u) });
  }

  // اسم المركز في شاشة الدخول
  if (m === 'GET' && p === '/api/record' && isLoopback && url.searchParams.get('id') === 'settings/main') {
    const r = stmt.getRecord.get('kv', 'settings/main');
    return send(res, 200, { record: r && !r.deleted ? JSON.parse(r.data) : null });
  }

  // ----- ما يلي يتطلب تسجيل الدخول -----
  const user = authUser(req);

  if (m === 'POST' && p === '/api/logout') { stmt.deleteSession.run(user.token); writeAudit(user, 'logout', 'system', '', ''); return send(res, 200, { ok: true }); }
  if (m === 'GET' && p === '/api/me') return send(res, 200, { user: publicUser(user), seq: currentSeq() });

  // ----- القراءة المباشرة (برنامج الحاسوب) -----
  if (m === 'GET' && p === '/api/record') {
    const coll = url.searchParams.get('coll'), id = url.searchParams.get('id') || '';
    if (!RECORD_COLLS.has(coll) && coll !== 'kv') throw httpError(400, 'طلب غير صالح');
    const r = stmt.getRecord.get(coll, id);
    return send(res, 200, { record: r && !r.deleted ? JSON.parse(r.data) : null });
  }
  if (m === 'GET' && p === '/api/records') {
    const coll = url.searchParams.get('coll');
    if (!RECORD_COLLS.has(coll)) throw httpError(400, 'طلب غير صالح');
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    const rows = from || to ? stmt.range.all(coll, from || '0000-00-00', to || '9999-99-99') : stmt.allOf.all(coll);
    return send(res, 200, Buffer.from(`{"rows":[${rows.map(r => r.data).join(',')}]}`), { 'Content-Type': 'application/json; charset=utf-8' });
  }
  if (m === 'GET' && p === '/api/search') return send(res, 200, { rows: search(url.searchParams.get('q'), Math.min(300, Number(url.searchParams.get('limit')) || 60)) });
  if (m === 'GET' && p === '/api/changes') {
    const since = url.searchParams.get('since'), seq = currentSeq();
    const keys = since === '' || since == null || Number(since) === seq ? [] : stmt.changedKeys.all(Number(since)).map(r => (r.coll === 'kv' ? 'kv:' + r.id : r.coll));
    return send(res, 200, { seq, keys });
  }
  if (m === 'POST' && p === '/api/check-password') {
    checkRate(user.username);
    const h = await hashPassword((await readBody(req)).password || '', user.salt);
    if (!safeEqual(h.hash, user.hash)) { noteFailure(user.username); throw httpError(403, 'كلمة المرور غير صحيحة'); }
    failures.delete(user.username);
    return send(res, 200, { ok: true });
  }

  // ----- السجلات المحذوفة (مدير النظام) -----
  if (m === 'GET' && p === '/api/deleted') {
    if (user.role !== 'admin') throw httpError(403, 'لمدير النظام فقط');
    return send(res, 200, { rows: stmt.removed.all().map(r => { const d = JSON.parse(r.data); return { coll: r.coll, id: r.id, date: r.date, name: recordName(d), deletedAt: d.deletedAt || r.updated_at, deletedByName: d.deletedByName || '' }; }) });
  }
  if (m === 'POST' && p === '/api/undelete') {
    if (user.role !== 'admin') throw httpError(403, 'لمدير النظام فقط');
    const b = await readBody(req);
    const r = stmt.getRecord.get(String(b.coll), String(b.id));
    if (!r || !r.deleted || !r.data || !RECORD_COLLS.has(b.coll)) throw httpError(404, 'السجل غير موجود');
    const { deletedAt, deletedByName, ...d } = JSON.parse(r.data);
    tx(() => { stmt.undelete.run(JSON.stringify(d), nextSeq(), Date.now(), b.coll, b.id); writeAudit(user, 'create', b.coll, b.id, 'استعادة سجل محذوف: ' + recordName(d)); });
    indexRecord(b.coll, b.id, d);
    return send(res, 200, { ok: true });
  }

  // ----- النسخ الاحتياطي والاستعادة والدمج (مدير النظام على حاسوب المختبر فقط) -----
  if (m === 'GET' && p === '/api/local/backup-status') return send(res, 200, backupStatus());
  if (p.startsWith('/api/local/') && p !== '/api/local/tunnel') {
    if (!isLoopback || user.role !== 'admin') throw httpError(403, 'هذه العملية لمدير النظام من حاسوب المختبر فقط');
    if (m === 'GET' && p === '/api/local/backups') {
      return send(res, 200, { ...backupStatus(), dataDir: DATA_DIR, backups: backupsNewestFirst().slice(0, 100).map(b => ({ name: b.name, at: b.at, size: sizeOf(b.file) })) });
    }
    if (m === 'POST') {
      const b = await readBody(req, 400 * 1024 * 1024);
      if (p === '/api/local/backup') { makeBackup('daily'); return send(res, 200, backupStatus()); }
      if (p === '/api/local/inspect') return send(res, 200, await inspectAny(b));
      if (p === '/api/local/restore') { const r = await restore(b, user); return send(res, 200, r); }
      if (p === '/api/local/merge') {
        const [dbBuf, walBuf] = b.path ? readPicked(b.path) : [Buffer.from(String(b.db || ''), 'base64'), b.wal ? Buffer.from(String(b.wal), 'base64') : null];
        const stats = await mergeFromBuffers(dbBuf, walBuf);
        writeAudit(user, 'import', 'system', '', `دمج بيانات قديمة: أُضيف ${stats.added} وحُدّث ${stats.updated}`);
        return send(res, 200, { ok: true, ...stats });
      }
      if (p === '/api/local/recovery') { const code = await newRecoveryCode(); writeAudit(user, 'user', 'users', '', 'إنشاء رمز استعادة جديد'); return send(res, 200, { code }); }
      if (p === '/api/local/config') {
        const patch = {};
        if ('copyDir' in b) {
          const dir = String(b.copyDir || '').trim();
          if (dir) {
            if ((path.resolve(dir) + path.sep).toLowerCase().startsWith((path.resolve(DATA_DIR) + path.sep).toLowerCase())) throw httpError(400, 'اختر مكاناً آخر غير مجلد البرنامج (فلاش أو قرص ثانٍ)');
            const target = path.basename(dir) === COPY_NAME ? dir : path.join(dir, COPY_NAME);
            try { fs.mkdirSync(target, { recursive: true }); } catch { throw httpError(400, 'لا يمكن الكتابة في المكان المختار'); }
            patch.copyDir = target;
          } else patch.copyDir = '';
        }
        if ('network' in b) patch.network = !!b.network;
        saveConfig(patch);
        if (patch.copyDir) makeBackup('daily');
        return send(res, 200, { ...backupStatus(), network: !!config().network });
      }
    }
  }

  if (p === '/api/local/tunnel') {
    if (!isLoopback || user.role !== 'admin') throw httpError(403, 'هذا الإعداد لمدير النظام من حاسوب المختبر فقط');
    if (!tunnelController) return send(res, 200, { available: false });
    if (m === 'GET') return send(res, 200, { available: true, ...(await tunnelController.status()) });
    if (m === 'POST') { const b = await readBody(req); return send(res, 200, { available: true, ...(await tunnelController.configure(b)) }); }
  }

  if (m === 'POST' && p === '/api/password') {
    const b = await readBody(req);
    const h = await hashPassword(b.oldPassword || '', user.salt);
    if (!safeEqual(h.hash, user.hash)) throw httpError(400, 'كلمة المرور الحالية غير صحيحة');
    if (String(b.newPassword || '').length < 6) throw httpError(400, 'كلمة المرور الجديدة 6 أحرف على الأقل');
    const pw = await hashPassword(b.newPassword);
    tx(() => {
      db.prepare('UPDATE users SET salt = ?, hash = ? WHERE uid = ?').run(pw.salt, pw.hash, user.uid);
      db.prepare('DELETE FROM sessions WHERE uid = ? AND token != ?').run(user.uid, user.token);
      writeAudit(user, 'user', 'users', user.uid, 'تغيير كلمة المرور: ' + user.username);
    });
    return send(res, 200, { ok: true });
  }

  // ----- المزامنة -----
  if (m === 'GET' && p === '/api/sync') {
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0);
    const limit = Math.min(5000, Math.max(100, Number(url.searchParams.get('limit')) || 2000));
    const rows = stmt.changes.all(since, limit);
    const changes = rows.map(r => ({ coll: r.coll, id: r.id, deleted: !!r.deleted, seq: r.seq, data: r.deleted ? null : JSON.parse(r.data) }));
    const last = rows.length ? rows[rows.length - 1].seq : Math.max(since, currentSeq());
    return send(res, 200, { changes, seq: last, more: rows.length === limit, id: serverId() });
  }

  if (m === 'POST' && p === '/api/sync') {
    const b = await readBody(req);
    const ops = Array.isArray(b.ops) ? b.ops.slice(0, 500) : [];
    const results = [];
    for (const op of ops) {
      try {
        const record = tx(() => applyOp(user, op));
        results.push({ opId: op.opId, ok: true, record: op.merge || (op.type === 'put' && op.coll === 'visits') ? record : undefined });
      } catch (e) {
        if (!e.status) throw e; // خطأ تخزين: لا نؤكد شيئاً، ويبقى ما لم يُحفظ عند المرسل
        const row = op && ALL_COLLS.has(op.coll) ? stmt.getRecord.get(op.coll, String(op.id || '')) : null;
        results.push({ opId: op && op.opId, ok: false, error: e.message, conflict: e.conflict, current: row && !row.deleted ? JSON.parse(row.data) : null });
      }
    }
    flushDb();
    return send(res, 200, { results, seq: currentSeq() });
  }

  if (m === 'GET' && p === '/api/audit') {
    if (!isSup(user)) throw httpError(403, 'لا تملك صلاحية');
    const from = url.searchParams.get('from') || '0000-00-00', to = url.searchParams.get('to') || '9999-99-99';
    return send(res, 200, { rows: stmt.auditRange.all(from, to).map(r => JSON.parse(r.data)) });
  }

  // ----- المستخدمون (مدير النظام) -----
  if (p === '/api/users' || p.startsWith('/api/users/')) {
    if (user.role !== 'admin') throw httpError(403, 'إدارة المستخدمين لمدير النظام فقط');
    if (m === 'GET' && p === '/api/users') return send(res, 200, { users: stmt.allUsers.all().map(publicUser) });
    if (m === 'POST' && p === '/api/users') {
      const b = await readBody(req);
      const username = validateNewUser(b);
      const role = ROLES.includes(b.role) ? b.role : 'technician';
      const pw = await hashPassword(b.password);
      const u = { uid: uid(), username, full_name: String(b.fullName).trim(), role, job_title: String(b.jobTitle || '').trim(), active: 1, created_at: Date.now() };
      stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, u.job_title, 1, u.created_at, pw.salt, pw.hash);
      writeAudit(user, 'user', 'users', u.uid, `إنشاء حساب ${username} (${role})`);
      return send(res, 200, { user: publicUser(u) });
    }
    const mm = /^\/api\/users\/([a-zA-Z0-9]+)(\/password)?$/.exec(p);
    if (mm) {
      const target = stmt.userById.get(mm[1]);
      if (!target) throw httpError(404, 'المستخدم غير موجود');
      const b = await readBody(req);
      if (m === 'POST' && mm[2]) {
        if (String(b.password || '').length < 6) throw httpError(400, 'كلمة المرور 6 أحرف على الأقل');
        const pw = await hashPassword(b.password);
        db.prepare('UPDATE users SET salt = ?, hash = ? WHERE uid = ?').run(pw.salt, pw.hash, target.uid);
        if (target.uid !== user.uid) stmt.deleteUserSessions.run(target.uid);
        writeAudit(user, 'user', 'users', target.uid, 'تعيين كلمة مرور جديدة: ' + target.username);
        return send(res, 200, { ok: true });
      }
      if (m === 'PATCH' && !mm[2]) {
        const self = target.uid === user.uid;
        const fullName = b.fullName !== undefined ? String(b.fullName).trim() : target.full_name;
        const jobTitle = b.jobTitle !== undefined ? String(b.jobTitle).trim() : target.job_title;
        const role = !self && ROLES.includes(b.role) ? b.role : target.role;
        const active = !self && b.active !== undefined ? (b.active ? 1 : 0) : target.active;
        if (!fullName) throw httpError(400, 'أدخل الاسم الكامل');
        db.prepare('UPDATE users SET full_name = ?, job_title = ?, role = ?, active = ? WHERE uid = ?').run(fullName, jobTitle, role, active, target.uid);
        if (!active) stmt.deleteUserSessions.run(target.uid);
        writeAudit(user, 'user', 'users', target.uid, `تعديل حساب ${target.username}: ${role}${active ? '' : ' (معطّل)'}`);
        return send(res, 200, { user: publicUser(stmt.userById.get(target.uid)) });
      }
    }
  }

  // ----- نسخة احتياطية كاملة (JSON) -----
  if (m === 'GET' && p === '/api/backup') {
    if (user.role !== 'admin') throw httpError(403, 'لمدير النظام فقط');
    const out = { app: 'zawraa-lab', mode: 'server', exportedAt: new Date().toISOString(), collections: {}, kv: {}, users: stmt.allUsers.all().map(publicUser) };
    for (const r of stmt.allLive.all()) {
      const d = JSON.parse(r.data);
      if (r.coll === 'kv') continue;
      (out.collections[r.coll] = out.collections[r.coll] || []).push(d);
    }
    for (const r of db.prepare("SELECT id, data FROM records WHERE coll = 'kv' AND deleted = 0").all()) out.kv[r.id] = JSON.parse(r.data);
    return send(res, 200, out);
  }

  throw httpError(404, 'غير موجود');
}

// ---------- الملفات الثابتة (واجهة النظام) ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.resolve(WEB_DIR, '.' + rel);
  if (!file.startsWith(WEB_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

// ---------------------------------------------------------------------
//  النسخ الاحتياطي: نسخة لكل يوم تُحدَّث كل ساعتين وعند إغلاق البرنامج،
//  تُفحص سلامتها قبل اعتمادها، وتُنسخ إلى مكان ثانٍ (فلاش أو قرص آخر) إن حُدّد
// ---------------------------------------------------------------------
const COPY_NAME = 'ZawraaLab-Backup';
const STATUS_FILE = path.join(DATA_DIR, 'backup-status.json');
let lastBackupSeq = -1;

function backupStatus() {
  const s = readJson(STATUS_FILE), c = config();
  return { lastAt: s.at || 0, lastError: s.error || '', records: s.records || 0, copyDir: c.copyDir || '', copyAt: s.copyAt || 0, copyError: c.copyDir ? s.copyError || '' : '' };
}
const saveStatus = patch => { try { fs.writeFileSync(STATUS_FILE, JSON.stringify({ ...readJson(STATUS_FILE), ...patch })); } catch { /* */ } };

/** kind: daily أو before-restore أو before-merge – يرمي خطأ إذا فشلت النسخة أو لم تكن سليمة */
function makeBackup(kind) {
  const now = new Date();
  const name = kind === 'daily' ? `zawraa-lab-${dayOf(now)}.db` : `zawraa-lab-${kind}-${dayOf(now)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}.db`;
  const target = path.join(BACKUP_DIR, name), tmp = target + '.tmp';
  const seq = currentSeq();
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    unlinkQuiet(tmp);
    if (db.backupTo) db.backupTo(tmp);
    else db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
    const check = inspectDb(tmp);
    if (!check.ok) throw new Error('النسخة غير سليمة: ' + check.error);
    const fd = fs.openSync(tmp, 'r+');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, target);
    lastBackupSeq = seq;
    saveStatus({ at: Date.now(), error: '', records: check.records });
    prune(BACKUP_DIR);
  } catch (e) {
    unlinkQuiet(tmp);
    saveStatus({ error: String(e.message || e).slice(0, 200) });
    throw e;
  }
  copyOut(target);
  return target;
}
function copyOut(file) {
  const dir = config().copyDir;
  if (!dir) return;
  try {
    // لا ننشئ المجلد على قرص غير موصول: على Windows يفشل الإنشاء فيُسجَّل أن الفلاش غير موجود
    fs.mkdirSync(dir, { recursive: true });
    copyDurable(file, path.join(dir, path.basename(file)));
    prune(dir);
    saveStatus({ copyAt: Date.now(), copyError: '' });
  } catch (e) { saveStatus({ copyError: 'المكان غير متصل أو ممتلئ' }); }
}
/** تنظيف النسخ القديمة: 60 يوماً + نسخة من كل شهر لسنتين */
function prune(dir) {
  try {
    const all = fs.readdirSync(dir).sort().reverse();
    const daily = all.filter(f => /^zawraa-lab-\d{4}-\d{2}-\d{2}\.db$/.test(f));
    const keep = new Set(daily.slice(0, KEEP_DAILY));
    const months = new Set();
    for (const f of [...daily].reverse()) { const mth = f.slice(11, 18); if (!months.has(mth)) { months.add(mth); if (daily.length) keep.add(f); } }
    const oldest = [...months].sort().slice(0, Math.max(0, months.size - KEEP_MONTHLY));
    for (const f of daily) if (!keep.has(f) || (oldest.includes(f.slice(11, 18)) && !daily.slice(0, KEEP_DAILY).includes(f))) unlinkQuiet(path.join(dir, f));
    for (const k of ['before-restore', 'before-merge']) for (const f of all.filter(x => x.startsWith(`zawraa-lab-${k}-`)).slice(KEEP_SPECIAL)) unlinkQuiet(path.join(dir, f));
  } catch { /* */ }
}
/** نسخة تلقائية إذا تغيّر شيء منذ آخر نسخة */
function autoBackup() {
  try {
    if (stmt.countUsers.get().n === 0) return;
    const today = path.join(BACKUP_DIR, `zawraa-lab-${dayOf(Date.now())}.db`);
    if (currentSeq() === lastBackupSeq && sizeOf(today)) { if (backupStatus().copyError) copyOut(today); return; }
    makeBackup('daily');
  } catch (e) { console.error('[backup] failed:', e.message); }
}

/** ملف اختاره المستخدم من نافذة Windows (مع ملف -wal المرافق إن وُجد) */
function readPicked(file) {
  const f = String(file);
  if (!path.isAbsolute(f) || !sizeOf(f)) throw httpError(400, 'تعذر قراءة الملف المختار');
  if (path.resolve(f).toLowerCase() === DB_FILE.toLowerCase()) throw httpError(400, 'هذا هو ملف البيانات الحالي نفسه');
  return [fs.readFileSync(f), sizeOf(f + '-wal') ? fs.readFileSync(f + '-wal') : null];
}
const pickSource = b => {
  if (b.name) { if (!backupFiles().includes(b.name)) throw httpError(404, 'النسخة غير موجودة'); return readPicked(path.join(BACKUP_DIR, b.name)); }
  return readPicked(b.path);
};
async function inspectAny(b) {
  const old = await readLabFile(...pickSource(b));
  const live = old.records.filter(r => !r.deleted && RECORD_COLLS.has(r.coll));
  const dates = live.map(r => r.date).filter(Boolean).sort();
  return { records: live.length, visits: live.filter(r => r.coll === 'visits').length, users: old.users.length, from: dates[0] || '', to: dates[dates.length - 1] || '' };
}
/** استعادة نسخة: تُستبدل البيانات كلها داخل معاملة واحدة بعد حفظ نسخة أمان من الوضع الحالي */
async function restore(b, user) {
  const old = await readLabFile(...pickSource(b));
  if (!old.users.length) throw httpError(400, 'النسخة لا تحتوي على حسابات');
  const safety = makeBackup('before-restore');
  tx(() => {
    const seq0 = currentSeq();
    db.exec('DELETE FROM records; DELETE FROM users; DELETE FROM sessions; DELETE FROM ops;');
    let seq = seq0;
    for (const r of old.records) if (ALL_COLLS.has(r.coll)) stmt.putRecord.run(r.coll, r.id, r.date, r.data, r.deleted ? 1 : 0, ++seq, r.updated_at || Date.now());
    for (const u of old.users) stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, u.job_title || '', u.active ? 1 : 0, u.created_at || Date.now(), u.salt, u.hash);
    stmt.setMeta.run('seq', String(seq));
    SERVER_ID_CACHE = '';
    stmt.setMeta.run('serverId', crypto.randomBytes(12).toString('hex')); // الهواتف المرتبطة تعيد التحميل
    writeAudit(user, 'import', 'system', '', `استعادة نسخة احتياطية: ${b.name || path.basename(String(b.path))}`);
  });
  searchIndex = null;
  flushDb();
  return { ok: true, records: old.records.filter(r => !r.deleted && RECORD_COLLS.has(r.coll)).length, safety: path.basename(safety) };
}

// ---------- التشغيل ----------
/** طلب من البرنامج نفسه على هذا الحاسوب (وليس من موقع ويب مفتوح في متصفح على الحاسوب ولا من الشبكة) */
function isLocalRequest(req, ip) {
  if (req.internal) return true;
  if (req.viaTunnel || !/^(::1|127\.|::ffff:127\.)/.test(ip)) return false;
  const host = String(req.headers.host || '');
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) return false;
  return !req.headers.origin || req.headers.origin === 'http://' + host;
}

async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'OPTIONS') return send(res, 204, Buffer.alloc(0));
      return await api(req, res, url);
    }
    return serveStatic(req, res, url);
  } catch (e) {
    if (e.status) return send(res, e.status, { error: e.message });
    console.error(e);
    const storage = isCorrupt(e) || /SQLITE|ERR_SQLITE|ENOSPC|EACCES|EPERM|EROFS|EIO/.test(`${e.code} ${e.message}`);
    send(res, storage ? 507 : 500, { error: storage ? storageMessage(e) : 'خطأ في البرنامج: ' + (e.message || e) });
  }
}

/**
 * تنفيذ طلب من نافذة البرنامج مباشرة دون أي اتصال شبكي (دون منفذ ودون IP).
 * يعيد { status, headers, body }
 */
function inject({ method = 'GET', url, headers = {}, body = null }) {
  return new Promise(resolve => {
    const req = Readable.from(body && body.length ? [Buffer.from(body)] : []);
    Object.assign(req, { method, url, internal: true, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])), socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' } });
    const chunks = [];
    let status = 200, head = {};
    const res = new Writable({ write(c, enc, cb) { chunks.push(typeof c === 'string' ? Buffer.from(c, enc) : c); cb(); } });
    res.writeHead = (st, h) => { status = st; head = h || {}; return res; };
    const finish = () => resolve({ status, headers: Object.fromEntries(Object.entries(head).map(([k, v]) => [k, String(v)])), body: Buffer.concat(chunks) });
    res.on('finish', finish);
    res.on('error', finish);
    handle(req, res);
  });
}
const server = http.createServer(handle);

// ---------- الاتصال من أي شبكة (نفق آمن) ----------
// النفق يتصل بمنفذ داخلي منفصل حتى تُميَّز طلباته عن طلبات الحاسوب نفسه
const TUNNEL_PORT = PORT + 1;
let tunnelServer = null;
let publicUrl = '';
let tunnelController = null;
function startTunnelListener() {
  if (tunnelServer) return Promise.resolve(TUNNEL_PORT);
  return new Promise((resolve, reject) => {
    tunnelServer = http.createServer((req, res) => { req.viaTunnel = true; handle(req, res); });
    tunnelServer.once('error', e => { tunnelServer = null; reject(e); });
    tunnelServer.listen(TUNNEL_PORT, '127.0.0.1', () => resolve(TUNNEL_PORT));
  });
}
const setPublicUrl = url => { publicUrl = url || ''; };
const setTunnelController = c => { tunnelController = c; };

let timers = [];
function startMaintenance() {
  if (timers.length) return;
  timers = [
    setTimeout(autoBackup, 20 * 1000),                 // بعد فتح النافذة حتى لا يتأخر التشغيل
    setInterval(autoBackup, 2 * 60 * 60 * 1000),
    setInterval(() => { try { db.prepare('DELETE FROM ops WHERE at < ?').run(Date.now() - 90 * 86400000); } catch { /* */ } }, 24 * 60 * 60 * 1000)
  ];
}

/**
 * تشغيل الخادم. listen = false: برنامج مستقل على هذا الحاسوب دون فتح أي منفذ.
 * embedded: فشل فتح المنفذ لا يوقف البرنامج (يعود الخطأ في listenError)
 */
async function start({ listen = true, embedded = false } = {}) {
  if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) throw new Error(`Web app not found in ${WEB_DIR}`);
  if (!NATIVE) SQL = SQL || await initSqlJs();
  openDatabase();
  loadLearnedAddress();
  serverId();
  if (stmt.countUsers.get().n > 0) writeMarker();
  let listenError = '';
  if (listen) {
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(PORT, HOST, () => { server.off('error', reject); resolve(); });
      });
    } catch (e) {
      if (!embedded) { close({ backup: false }); throw e; }
      listenError = e.code === 'EADDRINUSE' ? `المنفذ ${PORT} يستخدمه برنامج آخر` : e.message;
    }
  }
  startMaintenance();
  return { port: PORT, addresses: listen && !listenError ? lanAddresses() : [], dbFile: DB_FILE, backupDir: BACKUP_DIR, recovered, listenError, engine: DatabaseSync ? 'node:sqlite' : BetterSqlite ? 'better-sqlite3' : 'sql.js' };
}

let closed = false;
function close({ backup = true } = {}) {
  if (closed) return;
  closed = true;
  timers.forEach(t => clearTimeout(t));
  try { server.close(); } catch { /* */ }
  try { tunnelServer && tunnelServer.close(); } catch { /* */ }
  if (!db) return;
  if (backup) autoBackup();
  try { db.close(); if (!checkOnNextStart) unlinkQuiet(RUNNING); } catch (e) { console.error(e); }
}

if (require.main === module) {
  start().then(() => {
    const line = '='.repeat(62);
    console.log(`\n${line}\n  Al-Zawraa PHC Laboratory server  v${VERSION}\n${line}`);
    console.log(`  On this computer : http://localhost:${PORT}`);
    const lan = lanAddresses();
    if (lan.length) {
      console.log('  Phones (same Wi-Fi) - enter this address in the app:');
      for (const a of lan) console.log(`      ${a}`);
    } else console.log('  (No network detected - connect this computer to the Wi-Fi/router)');
    console.log(`  Database : ${DB_FILE}`);
    console.log(`  Backups  : ${BACKUP_DIR}`);
    console.log(`${line}\n  Keep this window open. Close it to stop the server.\n${line}\n`);
  }).catch(e => {
    if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Is the server (or the desktop app) already running?`);
    else console.error(e.message || e);
    process.exit(1);
  });
  const stop = () => { close(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = { mergeWal, mergeFromBuffers, start, close, inject, config, saveConfig, lanAddresses, remoteAddresses, startTunnelListener, setPublicUrl, setTunnelController, TUNNEL_PORT, VERSION, PORT, DATA_DIR, DB_FILE, BACKUP_DIR };
