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
// محرك قاعدة البيانات: SQLite المدمج في Node.js الحديث، أو sql.js (SQLite بتقنية WebAssembly)
// على الأنظمة القديمة مثل Windows 7 (برنامج سطح المكتب المبني على Electron 22)
let DatabaseSync = null;
try { if (process.env.ZLAB_DB !== 'sqljs') ({ DatabaseSync } = require('node:sqlite')); } catch (e) { DatabaseSync = null; }
let initSqlJs = null;
if (!DatabaseSync) {
  try { initSqlJs = global.__zlabSqlJs || require('sql.js'); }
  catch (e) {
    console.error(`\n  Node.js ${process.version} is too old. Install the LTS version (22.13 or newer) from https://nodejs.org\n`);
    process.exit(1);
  }
}

/**
 * دمج ملف السجل (-wal) في ملف قاعدة البيانات.
 * يحدث هذا عند نسخ قاعدة بيانات من البرنامج القديم وهو مفتوح: جزء من البيانات يبقى في ملف -wal.
 * يطبّق الصفحات المؤكدة (committed) فقط، ويعيد ملفاً عادياً يقرؤه sql.js.
 */
function mergeWal(dbBuf, walBuf) {
  if (!walBuf || walBuf.length < 32) return dbBuf;
  const magic = walBuf.readUInt32BE(0);
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return dbBuf;
  const pageSize = walBuf.readUInt32BE(8);
  const salt1 = walBuf.readUInt32BE(16), salt2 = walBuf.readUInt32BE(20);
  const frameSize = 24 + pageSize;
  const frames = [];
  let lastCommit = -1, dbPages = 0;
  for (let off = 32; off + frameSize <= walBuf.length; off += frameSize) {
    if (walBuf.readUInt32BE(off + 8) !== salt1 || walBuf.readUInt32BE(off + 12) !== salt2) break;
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

/** فتح ملف قاعدة بيانات مرفوع (قديم) للقراءة فقط – يعيد دالة all(sql) */
async function openUploadedDb(dbBuf, walBuf) {
  if (DatabaseSync) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zlab-merge-'));
    const file = path.join(dir, 'old.db');
    fs.writeFileSync(file, dbBuf);
    if (walBuf && walBuf.length) fs.writeFileSync(file + '-wal', walBuf);
    const odb = new DatabaseSync(file);
    return { all: sql => odb.prepare(sql).all(), close: () => { try { odb.close(); } catch { /* */ } try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ } } };
  }
  const SQL = await initSqlJs();
  let buf = walBuf && walBuf.length ? mergeWal(dbBuf, walBuf) : dbBuf;
  if (buf.length > 19 && buf[18] === 2) { buf = Buffer.from(buf); buf[18] = 1; buf[19] = 1; }
  const odb = new SQL.Database(buf);
  return {
    all: sql => { const r = odb.exec(sql)[0]; return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; },
    close: () => { try { odb.close(); } catch { /* */ } }
  };
}

/** دمج بيانات ملف قديم مع البيانات الحالية دون حذف شيء. يعيد إحصائية الدمج */
async function mergeFromBuffers(dbBuf, walBuf) {
    if (dbBuf.length < 512 || dbBuf.toString('latin1', 0, 15) !== 'SQLite format 3') throw httpError(400, 'الملف المختار ليس ملف بيانات المختبر (zawraa-lab.db)');
    let odb;
    try { odb = await openUploadedDb(dbBuf, walBuf); } catch (e) { throw httpError(400, 'تعذر فتح الملف: ' + e.message); }
    const stats = { added: 0, updated: 0, skipped: 0, users: 0, settings: 0 };
    try {
      let oldRecords, oldUsers;
      try {
        oldRecords = odb.all('SELECT coll, id, date, data, deleted FROM records');
        oldUsers = odb.all('SELECT * FROM users');
      } catch (e) { throw httpError(400, 'الملف لا يحتوي على بيانات مختبر الزوراء'); }
      tx(() => {
        for (const r of oldRecords) {
          if (r.deleted || !r.data || !ALL_COLLS.has(r.coll)) { stats.skipped++; continue; }
          const incoming = JSON.parse(r.data);
          const row = stmt.getRecord.get(r.coll, r.id);
          const cur = row && !row.deleted ? JSON.parse(row.data) : null;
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
          if (!cur) { stmt.putRecord.run(r.coll, r.id, r.date, r.data, 0, nextSeq(), Date.now()); stats.added++; continue; }
          if ((incoming.updatedAt || 0) > (cur.updatedAt || 0)) { stmt.putRecord.run(r.coll, r.id, r.date, r.data, 0, nextSeq(), Date.now()); stats.updated++; }
          else stats.skipped++;
        }
        for (const u of oldUsers) {
          if (stmt.userByName.get(u.username) || stmt.userById.get(u.uid)) continue;
          stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, u.job_title || '', u.active ? 1 : 0, u.created_at || Date.now(), u.salt, u.hash);
          stats.users++;
        }
      });
    } finally { odb.close(); }
    return stats;
}

/** قاعدة بيانات sql.js بنفس واجهة DatabaseSync: تعمل في الذاكرة وتُحفظ في الملف تلقائياً */
function openSqlJs(file) {
  let inner = null, saveTimer = null, dirty = false;
  const queue = [];
  const norm = v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  const save = () => {
    if (!inner || !dirty) return;
    dirty = false;
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, Buffer.from(inner.export()));
    fs.renameSync(tmp, file);
  };
  const schedule = () => { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
  const rows = (sql, params) => {
    const st = inner.prepare(sql);
    try {
      st.bind(params.map(norm));
      const out = [];
      while (st.step()) out.push(st.getAsObject());
      return out;
    } finally { st.free(); }
  };
  const ready = initSqlJs().then(SQL => {
    let buf = fs.existsSync(file) ? fs.readFileSync(file) : null;
    const wal = file + '-wal';
    let merged = false;
    if (buf && fs.existsSync(wal) && fs.statSync(wal).size > 0) { buf = mergeWal(buf, fs.readFileSync(wal)); merged = true; }
    else if (buf && buf.length > 19 && buf[18] === 2) { buf = Buffer.from(buf); buf[18] = 1; buf[19] = 1; }
    inner = buf ? new SQL.Database(buf) : new SQL.Database();
    if (merged) {
      // حفظ نسخة من الملفات الأصلية ثم إزالة ملف السجل بعد الدمج
      for (const ext of ['-wal', '-shm']) { try { if (fs.existsSync(file + ext)) fs.renameSync(file + ext, file + ext + '.merged-' + Date.now()); } catch { /* */ } }
    }
    for (const q of queue.splice(0)) inner.exec(q);
    dirty = true; save();
  });
  return {
    kind: 'sql.js', ready,
    exec(sql) {
      if (!inner) { queue.push(sql); return; }
      inner.exec(sql);
      if (!/^\s*(BEGIN|PRAGMA)/i.test(sql)) schedule();
    },
    prepare(sql) {
      return {
        get: (...p) => rows(sql, p)[0],
        all: (...p) => rows(sql, p),
        run: (...p) => { inner.run(sql, p.map(norm)); schedule(); }
      };
    },
    backupTo(target) { fs.writeFileSync(target, Buffer.from(inner.export())); },
    close() { clearTimeout(saveTimer); dirty = true; save(); }
  };
}

const VERSION = '1.1.0';
const PORT = Number(process.env.PORT) || 8080;
// النسخة المحمولة «دون اتصال»: تعمل على هذا الحاسوب فقط (لا هواتف ولا شبكة)
const OFFLINE_ONLY = process.env.ZLAB_OFFLINE === '1';
const HOST = process.env.HOST || (OFFLINE_ONLY ? '127.0.0.1' : '0.0.0.0');
const WEB_DIR = path.resolve(process.env.WEB_DIR || path.join(__dirname, '..', 'web'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_COPY_DIR = process.env.BACKUP_COPY_DIR || ''; // نسخة إضافية (قرص خارجي مثلاً)
const KEEP_BACKUPS = 60;
const RECORD_COLLS = new Set(['visits', 'malaria', 'prenatal', 'newborn']);
const ALL_COLLS = new Set([...RECORD_COLLS, 'audit', 'kv']);
const PROTECTED = ['verified', 'verifiedBy', 'verifiedByName', 'verifiedAt', 'createdBy', 'createdAt', 'createdByName'];
const ROLES = ['admin', 'supervisor', 'technician', 'viewer'];
const USER_RE = /^[a-z0-9._-]{3,24}$/;

fs.mkdirSync(BACKUP_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'zawraa-lab.db');
const db = DatabaseSync ? new DatabaseSync(DB_FILE) : openSqlJs(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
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
`);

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
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

const stmt = {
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
  getRecord: db.prepare('SELECT data, deleted FROM records WHERE coll = ? AND id = ?'),
  putRecord: db.prepare(`INSERT INTO records(coll, id, date, data, deleted, seq, updated_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(coll, id) DO UPDATE SET date = excluded.date, data = excluded.data, deleted = excluded.deleted, seq = excluded.seq, updated_at = excluded.updated_at`),
  changes: db.prepare("SELECT coll, id, data, deleted, seq FROM records WHERE seq > ? AND coll != 'audit' ORDER BY seq LIMIT ?"),
  hasOp: db.prepare('SELECT 1 FROM ops WHERE op_id = ?'),
  addOp: db.prepare('INSERT OR IGNORE INTO ops(op_id, at) VALUES(?, ?)'),
  auditRange: db.prepare("SELECT data FROM records WHERE coll = 'audit' AND deleted = 0 AND date >= ? AND date <= ? ORDER BY seq DESC LIMIT 5000"),
  allLive: db.prepare('SELECT coll, data FROM records WHERE deleted = 0 ORDER BY coll, seq')
};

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

/** تطبيق عملية واحدة من الهاتف/المتصفح. يعيد { ok } أو يرمي خطأ */
function applyOp(user, op) {
  const { opId, type, coll } = op;
  const id = String(op.id || '');
  if (!ALL_COLLS.has(coll) || !id || id.length > 200) throw httpError(400, 'عملية غير صالحة');
  if (!['put', 'patch', 'delete'].includes(type)) throw httpError(400, 'نوع عملية غير صالح');
  if (opId && stmt.hasOp.get(opId)) return; // نُفذت سابقاً (إعادة إرسال)
  const row = stmt.getRecord.get(coll, id);
  const cur = row && !row.deleted ? JSON.parse(row.data) : null;
  const data = op.data && typeof op.data === 'object' ? op.data : {};
  let next = null;

  if (coll === 'audit') {
    if (type !== 'put' || cur) throw httpError(403, 'سجل النشاط لا يُعدّل');
    next = { ...data, id, uid: user.uid, userName: user.full_name };
  } else if (coll === 'kv') {
    checkKv(user, id);
    if (type === 'patch') next = { ...(cur || {}), ...data };
    else if (type === 'put') next = data;
  } else if (type === 'delete') {
    if (!isSup(user)) throw httpError(403, 'الحذف لمسؤول المختبر أو مدير النظام فقط');
  } else if (!cur) {
    if (type === 'patch') throw httpError(404, 'السجل غير موجود (ربما حُذف)');
    if (!canWrite(user)) throw httpError(403, 'لا تملك صلاحية الإضافة');
    if (data.verified && !isSup(user)) throw httpError(403, 'المصادقة لمسؤول المختبر فقط');
    next = { ...data, id, createdBy: user.uid, createdByName: data.createdByName || user.full_name };
  } else {
    if (!canWrite(user)) throw httpError(403, 'لا تملك صلاحية التعديل');
    if (!isSup(user)) {
      if (cur.verified) throw httpError(403, 'السجل مُصادق عليه ولا يعدّله إلا مسؤول المختبر');
      if (changedProtected(cur, data)) throw httpError(403, 'المصادقة لمسؤول المختبر فقط');
    }
    next = type === 'patch' ? { ...cur, ...data, id } : { ...data, id };
  }

  const deleted = type === 'delete' ? 1 : 0;
  stmt.putRecord.run(coll, id, next && next.date ? String(next.date) : null, deleted ? null : JSON.stringify(next), deleted, nextSeq(), Date.now());
  if (opId) stmt.addOp.run(String(opId), Date.now());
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
function checkRate(ip) {
  const f = failures.get(ip);
  if (f && f.n >= 10 && Date.now() - f.at < 10 * 60 * 1000) throw httpError(429, 'محاولات كثيرة خاطئة. انتظر 10 دقائق');
}
function noteFailure(ip) {
  const f = failures.get(ip) || { n: 0, at: 0 };
  if (Date.now() - f.at > 10 * 60 * 1000) f.n = 0;
  f.n++; f.at = Date.now(); failures.set(ip, f);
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

  const isLoopback = !viaTunnel && /^(::1|127\.|::ffff:127\.)/.test(ip);

  // ----- استعادة كلمة المرور (من حاسوب المختبر نفسه فقط) -----
  if (m === 'GET' && p === '/api/local/accounts') {
    if (!isLoopback) throw httpError(403, 'متاح من حاسوب المختبر فقط');
    return send(res, 200, { users: stmt.allUsers.all().map(u => ({ username: u.username, fullName: u.full_name, role: u.role, active: !!u.active })) });
  }
  if (m === 'POST' && p === '/api/local/reset-password') {
    if (!isLoopback) throw httpError(403, 'استعادة كلمة المرور متاحة من برنامج المختبر على الحاسوب فقط');
    const b = await readBody(req);
    const u = stmt.userByName.get(String(b.username || '').trim().toLowerCase());
    if (!u) throw httpError(404, 'اسم المستخدم غير موجود');
    if (String(b.password || '').length < 6) throw httpError(400, 'كلمة المرور 6 أحرف على الأقل');
    const pw = await hashPassword(b.password);
    tx(() => {
      db.prepare('UPDATE users SET salt = ?, hash = ?, active = 1 WHERE uid = ?').run(pw.salt, pw.hash, u.uid);
      stmt.deleteUserSessions.run(u.uid);
      const now = Date.now();
      const day = new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const id = uid();
      stmt.putRecord.run('audit', id, day, JSON.stringify({ id, date: day, at: now, uid: u.uid, userName: u.full_name, action: 'user', coll: 'users', recId: u.uid, summary: 'استعادة كلمة المرور من حاسوب المختبر: ' + u.username }), 0, nextSeq(), now);
    });
    failures.clear();
    return send(res, 200, { ok: true });
  }

  if (m === 'POST' && p === '/api/setup') {
    // إنشاء حساب المدير الأول يتم من حاسوب المختبر نفسه فقط
    if (!isLoopback) throw httpError(403, 'إنشاء حساب مدير النظام يتم من برنامج المختبر على الحاسوب فقط');
    const b = await readBody(req);
    if (stmt.countUsers.get().n > 0) throw httpError(409, 'تم إعداد النظام مسبقاً');
    const username = validateNewUser(b);
    const pw = await hashPassword(b.password);
    const u = { uid: uid(), username, full_name: String(b.fullName).trim(), role: 'admin', job_title: '', active: 1, created_at: Date.now() };
    stmt.insertUser.run(u.uid, u.username, u.full_name, u.role, '', 1, u.created_at, pw.salt, pw.hash);
    const token = await createSession(u, req, b.device);
    return send(res, 200, { token, user: publicUser(u) });
  }

  if (m === 'POST' && p === '/api/login') {
    checkRate(ip);
    const b = await readBody(req);
    const u = stmt.userByName.get(String(b.username || '').trim().toLowerCase());
    const h = u ? await hashPassword(b.password || '', u.salt) : null;
    if (!u || !safeEqual(h.hash, u.hash)) { noteFailure(ip); throw httpError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة'); }
    if (!u.active) throw httpError(403, 'هذا الحساب معطّل. راجع مدير النظام');
    failures.delete(ip);
    const token = await createSession(u, req, b.device);
    return send(res, 200, { token, user: publicUser(u) });
  }

  // ----- ما يلي يتطلب تسجيل الدخول -----
  const user = authUser(req);

  if (m === 'POST' && p === '/api/logout') { stmt.deleteSession.run(user.token); return send(res, 200, { ok: true }); }
  if (m === 'GET' && p === '/api/me') return send(res, 200, { user: publicUser(user), seq: currentSeq() });

  // ----- إعداد الاتصال من أي شبكة (مدير النظام على حاسوب المختبر فقط) -----
  // ----- دمج بيانات من ملف قديم (مدير النظام على حاسوب المختبر فقط) -----
  if (m === 'POST' && p === '/api/local/merge') {
    if (!isLoopback || user.role !== 'admin') throw httpError(403, 'دمج البيانات لمدير النظام من حاسوب المختبر فقط');
    const b = await readBody(req, 400 * 1024 * 1024);
    const dbBuf = Buffer.from(String(b.db || ''), 'base64');
    const walBuf = b.wal ? Buffer.from(String(b.wal), 'base64') : null;
    const stats = await mergeFromBuffers(dbBuf, walBuf);
    return send(res, 200, { ok: true, ...stats });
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
    db.prepare('UPDATE users SET salt = ?, hash = ? WHERE uid = ?').run(pw.salt, pw.hash, user.uid);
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
    const results = ops.map(op => {
      try {
        tx(() => applyOp(user, op));
        return { opId: op.opId, ok: true };
      } catch (e) {
        if (!e.status) console.error('sync op error', e);
        const row = op && ALL_COLLS.has(op.coll) ? stmt.getRecord.get(op.coll, String(op.id || '')) : null;
        return { opId: op && op.opId, ok: false, error: e.status ? e.message : 'تعذر حفظ العملية', current: row && !row.deleted ? JSON.parse(row.data) : null };
      }
    });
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

// ---------- النسخ الاحتياطي التلقائي ----------
function dailyBackup() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const target = path.join(BACKUP_DIR, `zawraa-lab-${day}.db`);
    if (fs.existsSync(target)) return;
    if (db.backupTo) db.backupTo(target);
    else db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    console.log(`[backup] ${target}`);
    if (BACKUP_COPY_DIR) {
      try { fs.mkdirSync(BACKUP_COPY_DIR, { recursive: true }); fs.copyFileSync(target, path.join(BACKUP_COPY_DIR, path.basename(target))); }
      catch (e) { console.warn('[backup] copy failed:', e.message); }
    }
    const files = fs.readdirSync(BACKUP_DIR).filter(f => /^zawraa-lab-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - KEEP_BACKUPS))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  } catch (e) { console.error('[backup] failed:', e.message); }
}

// ---------- التشغيل ----------
async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'OPTIONS') return send(res, 204, Buffer.alloc(0));
      return await api(req, res, url);
    }
    return serveStatic(req, res, url);
  } catch (e) {
    if (!e.status) console.error(e);
    send(res, e.status || 500, { error: e.status ? e.message : 'خطأ في الخادم' });
  }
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

let maintenanceStarted = false;
function startMaintenance() {
  if (maintenanceStarted) return;
  maintenanceStarted = true;
  dailyBackup();
  setInterval(dailyBackup, 60 * 60 * 1000);
  setInterval(() => { // تنظيف سجلات العمليات القديمة
    db.prepare('DELETE FROM ops WHERE at < ?').run(Date.now() - 90 * 86400000);
  }, 24 * 60 * 60 * 1000);
}

/** تشغيل الخادم (يُستخدم من سطر الأوامر ومن برنامج سطح المكتب). يعيد Promise */
async function start() {
  if (db.ready) await db.ready;
  loadLearnedAddress();
  serverId();
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) return reject(new Error(`Web app not found in ${WEB_DIR}`));
    server.once('error', reject);
    server.listen(PORT, HOST, () => {
      server.off('error', reject);
      startMaintenance();
      resolve({ port: PORT, addresses: lanAddresses(), dbFile: DB_FILE, backupDir: BACKUP_DIR });
    });
  });
}

function close() {
  try { server.close(); } catch { /* */ }
  try { tunnelServer && tunnelServer.close(); } catch { /* */ }
  try { db.close(); } catch { /* */ }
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

module.exports = { mergeWal, mergeFromBuffers, start, close, lanAddresses, remoteAddresses, startTunnelListener, setPublicUrl, setTunnelController, TUNNEL_PORT, VERSION, PORT, DATA_DIR, DB_FILE, BACKUP_DIR };
