// =====================================================================
//  برنامج سطح المكتب – مختبر مركز صحي الزوراء (Windows 7 / 8 / 10 / 11)
//  - برنامج مستقل: الواجهة وقاعدة البيانات داخل البرنامج نفسه، دون شبكة ودون عنوان IP
//  - ربط الهواتف خيار إضافي (متوقف افتراضياً) يفعّله مدير النظام من الإعدادات
// =====================================================================
const { app, session, BrowserWindow, Tray, Menu, dialog, shell, nativeImage, clipboard, powerSaveBlocker, protocol, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const scheme = require('./scheme.js');
const { resolveDataDir, legacyDirs, signature, DB_NAME } = require('./paths.js');

const APP_NAME = 'مختبر الزوراء';
const RES = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const ICON = path.join(__dirname, 'build', 'icon.png');
const APP_DIR = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
const startHidden = process.argv.includes('--hidden');
const { version: APP_VERSION, zlabOffline } = require('./package.json');
const PORTABLE = !!zlabOffline; // النسخة المحمولة: البيانات في المجلد data بجانب البرنامج

// ---------- ملف تعريف نافذة البرنامج (ملفات مؤقتة فقط، لا بيانات مرضى) ----------
const OLD_WINDOWS = process.platform === 'win32' && /^6\.[0-3]\./.test(os.release());
if (process.env.ZLAB_PROFILE_DIR) app.setPath('userData', process.env.ZLAB_PROFILE_DIR);
else if (PORTABLE || OLD_WINDOWS) {
  const root = process.env.ProgramData && /^[\x20-\x7e]+$/.test(process.env.ProgramData) ? process.env.ProgramData : app.getPath('appData');
  app.setPath('userData', path.join(root, PORTABLE ? 'ZawraaLab-Offline-Profile' : 'ZawraaLab-Profile'));
}
const profileFile = name => path.join(app.getPath('userData'), name);
const exists = f => { try { return fs.existsSync(f); } catch (e) { return false; } };
const touch = f => { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, new Date().toISOString()); } catch (e) { /* */ } };
const remove = f => { try { fs.unlinkSync(f); } catch (e) { /* */ } };

// ---------- الوضع الآمن ----------
// الأنظمة القديمة وكروت الشاشة المعطوبة تُسقط النافذة عند التشغيل. إذا لم تكتمل المرة السابقة
// (أو تعطل معالج الرسوميات) يعمل البرنامج تلقائياً دون تسريع الرسوميات.
const SAFE_FLAG = profileFile('safe-mode');
const STARTING_FLAG = profileFile('starting');
const gotLock = app.requestSingleInstanceLock();
if (gotLock && exists(STARTING_FLAG)) touch(SAFE_FLAG);
const SAFE_MODE = OLD_WINDOWS || process.env.ZLAB_SAFE_MODE === '1' || exists(SAFE_FLAG);
if (SAFE_MODE) {
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('disable-gpu');
  app.disableHardwareAcceleration();
}
if (OLD_WINDOWS) app.commandLine.appendSwitch('no-sandbox');
// بعد تعطل سابق على Windows القديم نستخدم محرك قاعدة البيانات الأبسط (نفس الملف ونفس البيانات)
if (OLD_WINDOWS && exists(SAFE_FLAG)) process.env.ZLAB_DB = 'sqljs';
// خانات التاريخ بصيغة يوم/شهر/سنة مهما كانت لغة Windows
app.commandLine.appendSwitch('lang', 'en-GB');
// نافذة البرنامج لا تتصل بالإنترنت أبداً (لا تحديثات للمتصفح ولا قواميس)
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');

scheme.register(protocol);

let win = null;
let tray = null;
let quitting = false;
let serverInfo = null;
let trayHintShown = false;
let srv = null;
let network = false; // ربط الهواتف (اختياري)

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(boot).catch(fatal);
}

function fatal(e) {
  remove(STARTING_FLAG);
  console.error(e);
  const dir = process.env.DATA_DIR || '';
  const known = { ENOSPC: 'القرص ممتلئ. احذف ملفات غير ضرورية ثم أعد التشغيل.', EPERM: 'لا توجد صلاحية للحفظ في مجلد البيانات.', EACCES: 'لا توجد صلاحية للحفظ في مجلد البيانات.' };
  dialog.showErrorBox(APP_NAME, e && e.friendly ? e.message : `تعذر تشغيل البرنامج.\n${known[e && e.code] || ''}\n\nبياناتك لم تُحذف وهي محفوظة في:\n${dir}\n\nتفاصيل للدعم الفني: ${(e && e.message) || e}`);
  app.exit(1);
}

const readConfig = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')) || {}; } catch (e) { return {}; } };

async function boot() {
  Menu.setApplicationMenu(null);
  session.defaultSession.setSpellCheckerEnabled(false); // لا تنزيل قواميس ولا أي اتصال بالإنترنت
  app.setAppUserModelId(PORTABLE ? 'iq.nineveh.zawraa.lab.offline' : 'iq.nineveh.zawraa.lab.desktop');

  const place = resolveDataDir({ portable: PORTABLE, appDir: APP_DIR, documents: app.getPath('documents') });
  process.env.DATA_DIR = place.dataDir;
  process.env.WEB_DIR = path.join(RES, 'web');
  network = !PORTABLE && readConfig(place.dataDir).network === true;
  if (!network) {
    // إلغاء التشغيل التلقائي المخفي الذي كانت تضيفه النسخ السابقة لخدمة الهواتف
    if (app.isPackaged && !PORTABLE) setAutostart(false);
    if (startHidden) { app.exit(0); return; }
    process.env.ZLAB_OFFLINE = '1';
  }
  process.env.PORT = process.env.PORT || '8080';

  if (!(network && startHidden)) createWindow();
  if (win) { win.loadURL(SPLASH); win.once('ready-to-show', reveal); setTimeout(reveal, 1500); }

  // محركات قاعدة بيانات بديلة للأنظمة القديمة (Windows 7): تُمرَّر للخادم لأنه خارج حزمة البرنامج
  try { global.__zlabBetterSqlite = require('better-sqlite3'); } catch (e) { /* غير مطلوب في الأنظمة الحديثة */ }
  try { global.__zlabSqlJs = require('sql.js'); } catch (e) { /* غير مطلوب في الأنظمة الحديثة */ }
  srv = require(path.join(RES, 'server', 'server.js'));
  serverInfo = await srv.start({ listen: network, embedded: true });
  scheme.attach(protocol, srv);
  bindIpc();
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { stopTunnel(); try { srv.close(); } catch (e) { console.error(e); } });

  if (serverInfo.recovered) {
    await dialog.showMessageBox({
      type: 'warning', title: APP_NAME, message: 'تم إصلاح قاعدة البيانات تلقائياً',
      detail: `كان ملف البيانات متضرراً (غالباً بسبب انقطاع الكهرباء)، فاستُعيدت آخر نسخة احتياطية سليمة:\n${serverInfo.recovered.from}\n\n${serverInfo.recovered.saved ? `وأُنقذ ${serverInfo.recovered.saved} سجلاً أحدث من الملف المتضرر.\n` : ''}راجع آخر السجلات المُدخلة وأعد إدخال الناقص منها. احتُفظ بالملف المتضرر في:\n${serverInfo.recovered.damaged}`
    });
  }
  await offerMergeOld(srv);

  if (network) {
    firstRunAutostart();
    if (srv.setTunnelController) setupTunnel(srv);
    // منع دخول الحاسوب في وضع السكون أثناء عمل البرنامج (حتى لا تنقطع الهواتف)
    try { powerSaveBlocker.start('prevent-app-suspension'); } catch (e) { /* */ }
    createTray();
    if (serverInfo.listenError) dialog.showErrorBox(APP_NAME, `تعذر تشغيل ربط الهواتف: ${serverInfo.listenError}\n\nالبرنامج يعمل على هذا الحاسوب بصورة طبيعية.`);
  }
  if (win) win.loadURL(scheme.APP_URL);
}

const SPLASH = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html dir="rtl"><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0c3442;color:#fff;font:600 24px 'Segoe UI',Tahoma,sans-serif"><div>${APP_NAME}</div><div style="font-size:15px;font-weight:400;opacity:.75;margin-top:12px">جارِ فتح البرنامج…</div></body></html>`);

let revealed = false;
function reveal() {
  if (revealed || !win || win.isDestroyed()) return;
  revealed = true;
  win.maximize();
  win.show();
}

function createWindow() {
  revealed = false;
  touch(STARTING_FLAG);
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 900, minHeight: 560,
    title: APP_NAME, icon: ICON, show: false, backgroundColor: '#0c3442', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: !OLD_WINDOWS, spellcheck: false, preload: path.join(__dirname, 'preload.js') }
  });
  win.removeMenu();
  const wc = win.webContents;
  // الروابط الخارجية تُفتح في المتصفح، ولا تغادر النافذة البرنامج أبداً
  const external = url => { if (/^https?:/i.test(url)) shell.openExternal(url); };
  wc.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(scheme.APP_URL)) { e.preventDefault(); external(url); } });
  // بعد 4 ثوانٍ من ظهور الواجهة دون انهيار يُعد التشغيل ناجحاً
  // خلفية بيضاء بعد شاشة البداية: لون النافذة يظهر في هوامش الورق عند الطباعة
  wc.on('did-finish-load', () => { if (!wc.getURL().startsWith(scheme.APP_URL)) return; win.setBackgroundColor('#ffffff'); setTimeout(() => remove(STARTING_FLAG), 4000); });
  // انهيار الواجهة: إعادة فتحها (البيانات محفوظة في قاعدة البيانات)
  let crashes = 0;
  wc.on('render-process-gone', (e, d) => {
    if (quitting || d.reason === 'clean-exit') return;
    if (++crashes > 3) { touch(SAFE_FLAG); app.relaunch(); app.exit(0); return; }
    setTimeout(() => win && !win.isDestroyed() && win.loadURL(scheme.APP_URL), 500);
  });
  win.on('unresponsive', async () => {
    const r = await dialog.showMessageBox(win, { type: 'warning', title: APP_NAME, message: 'البرنامج لا يستجيب', buttons: ['انتظار', 'إعادة تحميل الواجهة'], defaultId: 0, cancelId: 0 });
    if (r.response === 1 && !win.isDestroyed()) wc.reload();
  });
  // نتائج غير محفوظة عند الإغلاق: نسأل بدل تجاهل زر الإغلاق
  wc.on('will-prevent-unload', e => {
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning', title: APP_NAME, message: 'توجد نتائج لم تُحفظ بعد',
      detail: 'إذا خرجت الآن ستفقد ما كتبته في هذه الصفحة.', buttons: ['البقاء للحفظ', 'الخروج دون حفظ'], defaultId: 0, cancelId: 0, noLink: true
    });
    if (r === 1) e.preventDefault(); else quitting = !network;
  });
  // تكبير وتصغير الخط، وملء الشاشة
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); return; }
    if (!input.control || input.alt) return;
    const z = wc.getZoomLevel();
    if (input.key === '+' || input.key === '=') { wc.setZoomLevel(Math.min(3, z + 0.5)); e.preventDefault(); }
    else if (input.key === '-') { wc.setZoomLevel(Math.max(-3, z - 0.5)); e.preventDefault(); }
    else if (input.key === '0') { wc.setZoomLevel(0); e.preventDefault(); }
  });
  // قائمة الزر الأيمن: نسخ ولصق
  wc.on('context-menu', (e, p) => {
    const items = [];
    if (p.isEditable) items.push({ label: 'قص', role: 'cut', enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) items.push({ label: 'نسخ', role: 'copy', enabled: p.editFlags.canCopy });
    if (p.isEditable) items.push({ label: 'لصق', role: 'paste', enabled: p.editFlags.canPaste }, { label: 'تحديد الكل', role: 'selectAll' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.on('close', e => {
    if (quitting || !network) return; // دون ربط هواتف: إغلاق النافذة يُنهي البرنامج
    e.preventDefault();
    win.hide();
    if (!trayHintShown && tray) {
      trayHintShown = true;
      tray.displayBalloon && tray.displayBalloon({ iconType: 'info', title: APP_NAME, content: 'البرنامج ما زال يعمل بجانب الساعة لكي تستمر مزامنة هواتف الموظفين.' });
    }
  });
  win.on('closed', () => { win = null; remove(STARTING_FLAG); if (!network) app.quit(); });
}

// تعطل معالج الرسوميات المتكرر: إعادة التشغيل في الوضع الآمن
let gpuCrashes = 0;
app.on('child-process-gone', (e, d) => {
  if (d.type !== 'GPU' || d.reason === 'clean-exit' || quitting || SAFE_MODE) return;
  if (++gpuCrashes >= 2) touch(SAFE_FLAG); // يُطبَّق في التشغيل القادم
});

function showWindow() {
  if (!win || win.isDestroyed()) { if (!srv) return; createWindow(); win.once('ready-to-show', reveal); win.loadURL(scheme.APP_URL); return; }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// =====================================================================
//  خدمات Windows التي تحتاجها الواجهة
// =====================================================================
function bindIpc() {
  const on = (name, fn) => ipcMain.handle('zlab:' + name, (e, arg) => {
    if (!e.senderFrame || !e.senderFrame.url.startsWith(scheme.APP_URL)) throw new Error('غير مسموح');
    return fn(arg);
  });
  on('info', () => ({ version: APP_VERSION, portable: PORTABLE, network, dataDir: process.env.DATA_DIR, safeMode: SAFE_MODE, tunnel: hasTunnel() }));
  on('pick-file', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'اختر ملف البيانات', properties: ['openFile'], filters: [{ name: 'بيانات المختبر', extensions: ['db'] }, { name: 'كل الملفات', extensions: ['*'] }] });
    return r.canceled ? '' : r.filePaths[0];
  });
  on('pick-folder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'اختر الفلاش أو المجلد', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? '' : r.filePaths[0];
  });
  on('open-data', () => shell.openPath(process.env.DATA_DIR));
  on('relaunch', () => { quitting = true; app.relaunch(); app.quit(); });
  on('save-pdf', async opts => {
    const o = opts || {};
    const name = String(o.name || 'تقرير').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 100) || 'تقرير';
    const target = process.env.ZLAB_TEST_PDF ? { filePath: process.env.ZLAB_TEST_PDF } : await dialog.showSaveDialog(win, { title: 'حفظ بصيغة PDF', defaultPath: path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (target.canceled || !target.filePath) return '';
    const data = await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, landscape: !!o.landscape, pageSize: o.size === 'A5' ? 'A5' : 'A4' });
    fs.writeFileSync(target.filePath, data);
    if (!process.env.ZLAB_TEST_PDF) shell.openPath(target.filePath);
    return target.filePath;
  });
}

const hasTunnel = () => { try { require.resolve('@ngrok/ngrok'); return true; } catch (e) { return false; } };

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip(`${APP_NAME} – يعمل`);
  tray.on('click', showWindow);
  tray.on('double-click', showWindow);
  refreshTrayMenu();
}

function refreshTrayMenu() {
  const addrs = (serverInfo && serverInfo.addresses) || [];
  const auto = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `فتح ${APP_NAME}`, click: showWindow },
    { type: 'separator' },
    { label: 'عنوان الحاسوب للهواتف:', enabled: false },
    ...(addrs.length
      ? addrs.map(a => ({ label: `   ${a.replace('http://', '')}   (نسخ)`, click: () => clipboard.writeText(a.replace('http://', '')) }))
      : [{ label: '   غير متصل بشبكة', enabled: false }]),
    { label: tunnel.state.status === 'connected' ? `الاتصال من أي شبكة: يعمل (${tunnel.state.domain})` : tunnel.state.enabled ? 'الاتصال من أي شبكة: جارِ الاتصال…' : 'الاتصال من أي شبكة: غير مفعّل', enabled: false },
    { type: 'separator' },
    { label: 'فتح مجلد البيانات والنسخ الاحتياطية', click: () => shell.openPath(process.env.DATA_DIR) },
    { label: 'التشغيل تلقائياً مع Windows', type: 'checkbox', checked: auto, click: item => { setAutostart(item.checked); refreshTrayMenu(); } },
    { type: 'separator' },
    { label: 'إنهاء البرنامج', click: confirmQuit }
  ]));
}

async function confirmQuit() {
  const r = await dialog.showMessageBox({
    type: 'warning', buttons: ['إنهاء', 'إلغاء'], defaultId: 1, cancelId: 1, title: APP_NAME,
    message: 'إنهاء برنامج المختبر؟',
    detail: 'عند الإنهاء لن تتمكن هواتف الموظفين من رفع البيانات إلى هذا الحاسوب حتى يُشغَّل البرنامج مرة أخرى.'
  });
  if (r.response === 0) { quitting = true; app.quit(); }
}

function setAutostart(on) {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
}

// تفعيل التشغيل التلقائي مع Windows عند أول تشغيل
function firstRunAutostart() {
  try {
    const flag = path.join(app.getPath('userData'), 'first-run-done');
    if (fs.existsSync(flag)) return;
    if (app.isPackaged) setAutostart(true);
    fs.mkdirSync(path.dirname(flag), { recursive: true });
    fs.writeFileSync(flag, new Date().toISOString());
  } catch (e) { /* */ }
}

app.on('window-all-closed', e => { if (!network) app.quit(); else if (e && e.preventDefault) e.preventDefault(); }); // يبقى في شريط المهام

// =====================================================================
//  الاتصال من أي شبكة (بدون VPN) – نفق ngrok آمن (HTTPS)
//  الإعداد محفوظ في مجلد البيانات: tunnel.json
// =====================================================================
let tunnel = { listener: null, state: { enabled: false, status: 'off', url: '', domain: '', error: '' }, retry: null };

function tunnelFile() { return path.join(process.env.DATA_DIR, 'tunnel.json'); }
function readTunnelConfig() { try { return JSON.parse(fs.readFileSync(tunnelFile(), 'utf8')); } catch (e) { return {}; } }
const cleanDomain = d => String(d || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();

async function stopTunnel() {
  clearTimeout(tunnel.retry);
  if (tunnel.listener) { try { await tunnel.listener.close(); } catch (e) { /* */ } tunnel.listener = null; }
}

async function startTunnel(srv) {
  await stopTunnel();
  const cfg = readTunnelConfig();
  const domain = cleanDomain(cfg.domain);
  tunnel.state = { enabled: !!cfg.enabled, status: 'off', url: '', domain, error: '' };
  srv.setPublicUrl('');
  if (!cfg.enabled || !cfg.authtoken || !domain) { refreshTrayMenu && tray && refreshTrayMenu(); return; }
  let ngrok;
  try { ngrok = require('@ngrok/ngrok'); }
  catch (e) {
    tunnel.state.status = 'error';
    tunnel.state.error = 'مكوّن الاتصال من أي شبكة غير موجود في هذه النسخة. ثبّت النسخة ZawraaLab-Setup-Online.exe';
    if (tray) refreshTrayMenu();
    return;
  }
  tunnel.state.status = 'connecting';
  try {
    const port = await srv.startTunnelListener();
    tunnel.listener = await ngrok.forward({
      addr: port, authtoken: cfg.authtoken, domain,
      onStatusChange: st => { tunnel.state.status = st === 'connected' ? 'connected' : 'connecting'; }
    });
    tunnel.state.url = tunnel.listener.url();
    tunnel.state.status = 'connected';
    srv.setPublicUrl(tunnel.state.url);
  } catch (e) {
    tunnel.state.status = 'error';
    tunnel.state.error = String((e && e.message) || e).slice(0, 300);
    srv.setPublicUrl('');
    tunnel.retry = setTimeout(() => startTunnel(srv), 60000); // إعادة المحاولة كل دقيقة
  }
  if (tray) refreshTrayMenu();
}

function setupTunnel(srv) {
  srv.setTunnelController({
    status: async () => ({ ...tunnel.state, hasToken: !!readTunnelConfig().authtoken }),
    configure: async body => {
      const cur = readTunnelConfig();
      const next = {
        enabled: !!body.enabled,
        domain: cleanDomain(body.domain !== undefined ? body.domain : cur.domain),
        authtoken: body.authtoken ? String(body.authtoken).trim() : cur.authtoken || ''
      };
      fs.mkdirSync(path.dirname(tunnelFile()), { recursive: true });
      fs.writeFileSync(tunnelFile(), JSON.stringify(next, null, 2));
      await startTunnel(srv);
      return { ...tunnel.state, hasToken: !!next.authtoken };
    }
  });
  startTunnel(srv);
}

// =====================================================================
//  دمج بيانات قديمة: يبحث عند التشغيل عن ملفات بيانات قديمة ويعرض دمجها
//  (جذر الفلاش مثل E:\zawraa-lab.db، ومجلد البرنامج المثبّت سابقاً)
// =====================================================================
async function offerMergeOld(srv) {
  try {
    const own = path.resolve(process.env.DATA_DIR, 'zawraa-lab.db').toLowerCase();
    const roots = new Set([path.parse(APP_DIR).root, path.parse(process.env.DATA_DIR).root]);
    const candidates = [
      ...[...roots].map(r => path.join(r, 'zawraa-lab.db')),
      path.join(path.dirname(APP_DIR), 'zawraa-lab.db'),
      PORTABLE && process.env.ProgramData && path.join(process.env.ProgramData, 'ZawraaLab', 'data', 'zawraa-lab.db'),
      path.join(app.getPath('documents'), 'ZawraaLab-Data', 'zawraa-lab.db'),
      process.env.USERPROFILE && path.join(process.env.USERPROFILE, 'Documents', 'ZawraaLab-Data', 'zawraa-lab.db'),
      process.env.OneDrive && path.join(process.env.OneDrive, 'Documents', 'ZawraaLab-Data', 'zawraa-lab.db')
    ].filter(Boolean);
    const seen = new Set();
    const doneFile = path.join(process.env.DATA_DIR, 'merged-sources.json');
    let done = {};
    try { done = JSON.parse(fs.readFileSync(doneFile, 'utf8')); } catch (e) { done = {}; }
    for (const file of candidates) {
      const key = path.resolve(file).toLowerCase();
      if (seen.has(key) || key === own || !fs.existsSync(file)) continue;
      seen.add(key);
      const st = fs.statSync(file);
      const wal = file + '-wal';
      const walSize = fs.existsSync(wal) ? fs.statSync(wal).size : 0;
      const sig = `${st.size}:${walSize}:${Math.round(st.mtimeMs)}`;
      if (done[key] === sig || done[key] === 'never') continue;
      const r = await dialog.showMessageBox({
        type: 'question', title: APP_NAME, defaultId: 0, cancelId: 1,
        buttons: ['دمج البيانات', 'لاحقاً', 'لا تسأل عن هذا الملف مرة أخرى'],
        message: 'وُجد ملف بيانات قديم لمختبر الزوراء',
        detail: `الملف: ${file}\nالحجم: ${Math.round((st.size + walSize) / 1024)} كيلوبايت – آخر تعديل: ${new Date(st.mtimeMs).toLocaleString('en-GB')}\n\nهل تريد دمج بياناته (المراجعون، النتائج، السجلات، الحسابات) مع البيانات الحالية؟\nلا يُحذف أي شيء من البيانات الحالية، ولا تتكرر السجلات الموجودة.`
      });
      if (r.response === 2) { done[key] = 'never'; fs.writeFileSync(doneFile, JSON.stringify(done, null, 2)); continue; }
      if (r.response !== 0) continue;
      try {
        const stats = await srv.mergeFromBuffers(fs.readFileSync(file), walSize ? fs.readFileSync(wal) : null);
        done[key] = sig;
        fs.writeFileSync(doneFile, JSON.stringify(done, null, 2));
        await dialog.showMessageBox({
          type: 'info', title: APP_NAME, message: 'تم دمج البيانات القديمة بنجاح',
          detail: `أُضيف: ${stats.added} سجل\nحُدّث: ${stats.updated} سجل\nموجود مسبقاً (لم يتكرر): ${stats.skipped}\nحسابات مستخدمين جديدة: ${stats.users}\n\nيمكن الدخول بالحسابات القديمة أو الحالية.`
        });
      } catch (e) {
        dialog.showErrorBox(APP_NAME, 'تعذر دمج الملف ' + file + ':\n' + (e.message || e));
      }
    }
  } catch (e) { console.error('merge offer failed', e); }
}
