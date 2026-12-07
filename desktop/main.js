// =====================================================================
//  برنامج سطح المكتب – مختبر مركز صحي الزوراء (Windows)
//  - يفتح النظام في نافذة مستقلة (دون متصفح)
//  - يشغّل خادم المختبر داخله لتتصل به هواتف الموظفين
//  - عند إغلاق النافذة يبقى في شريط المهام (بجانب الساعة) لكي تستمر مزامنة الهواتف
// =====================================================================
const { app, BrowserWindow, Tray, Menu, dialog, shell, nativeImage, clipboard, powerSaveBlocker } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// Windows 7 / 8: بيئة الحماية (sandbox) وتسريع الرسوميات في Chromium تسبب انهياراً عند التشغيل
// على بعض الأجهزة القديمة (الخطأ 0xc0000005)، لذلك نعطّلهما فيها
const OLD_WINDOWS = process.platform === 'win32' && /^6\.[0-3]\./.test(os.release());
if (OLD_WINDOWS || process.env.ZLAB_SAFE_MODE === '1') {
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('disable-gpu');
  app.disableHardwareAcceleration();
}

const APP_NAME = 'مختبر الزوراء';
const RES = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const ICON = path.join(__dirname, 'build', 'icon.png');
const startHidden = process.argv.includes('--hidden');

// النسخة المحمولة «دون اتصال» (تعمل من الفلاش على هذا الحاسوب فقط):
// البيانات بجانب البرنامج نفسه (مثلاً E:\ZawraaLab\data) ولا هواتف ولا شبكة
const OFFLINE = (() => { try { return !!require('./package.json').zlabOffline; } catch (e) { return false; } })();
const APP_DIR = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
if (OFFLINE) {
  process.env.ZLAB_OFFLINE = '1';
  process.env.DATA_DIR = process.env.DATA_DIR || path.join(APP_DIR, 'data');
  process.env.PORT = process.env.PORT || '8090';
  // ملف تعريف المتصفح الداخلي (نسخة مؤقتة فقط) في مسار إنكليزي ثابت؛ بيانات المختبر نفسها تبقى على الفلاش
  const profileRoot = process.env.ProgramData && /^[\x20-\x7e]+$/.test(process.env.ProgramData) ? process.env.ProgramData : app.getPath('appData');
  app.setPath('userData', path.join(profileRoot, 'ZawraaLab-Offline-Profile'));
}

// مكان حفظ البيانات: المستندات\ZawraaLab-Data (واضح وسهل النسخ الاحتياطي)
process.env.WEB_DIR = path.join(RES, 'web');
process.env.DATA_DIR = process.env.DATA_DIR || path.join(app.getPath('documents'), 'ZawraaLab-Data');
process.env.PORT = process.env.PORT || '8080';
const URL = `http://localhost:${process.env.PORT}/`;

let win = null;
let tray = null;
let quitting = false;
let serverInfo = null;
let trayHintShown = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(boot);
}

async function boot() {
  Menu.setApplicationMenu(null);
  app.setAppUserModelId(OFFLINE ? 'iq.nineveh.zawraa.lab.offline' : 'iq.nineveh.zawraa.lab.desktop');
  if (!OFFLINE) firstRunAutostart();

  let srv;
  // محرك قاعدة بيانات بديل للأنظمة القديمة (Windows 7): يُمرَّر للخادم لأنه خارج حزمة البرنامج
  try { global.__zlabSqlJs = require('sql.js'); } catch (e) { /* غير مطلوب في الأنظمة الحديثة */ }
  try {
    srv = require(path.join(RES, 'server', 'server.js'));
    serverInfo = await srv.start();
  } catch (e) {
    if (e.code !== 'EADDRINUSE' || OFFLINE) {
      dialog.showErrorBox(APP_NAME, e.code === 'EADDRINUSE' ? 'البرنامج يعمل مسبقاً على هذا الحاسوب.' : `تعذر تشغيل البرنامج:\n${e.message || e}`);
      app.exit(1);
      return;
    }
    // الخادم يعمل مسبقاً (مثلاً عبر START.bat) – نتصل به مباشرة
    serverInfo = { addresses: srv && srv.lanAddresses ? srv.lanAddresses() : [], external: true };
  }
  app.on('before-quit', () => { quitting = true; stopTunnel(); try { srv && srv.close(); } catch (e) { /* */ } });
  if (srv && srv.mergeFromBuffers && !(serverInfo && serverInfo.external)) await offerMergeOld(srv);
  if (OFFLINE) {
    // دون اتصال: نافذة واحدة فقط، وإغلاقها يُنهي البرنامج
    quitting = true;
    createWindow(true);
    win.on('closed', () => app.quit());
    return;
  }
  if (srv && srv.setTunnelController) setupTunnel(srv);

  // منع دخول الحاسوب في وضع السكون أثناء عمل البرنامج (حتى لا تنقطع الهواتف)
  try { powerSaveBlocker.start('prevent-app-suspension'); } catch (e) { /* */ }

  createTray();
  createWindow(!startHidden);
}

function createWindow(show = true) {
  win = new BrowserWindow({
    width: 1366, height: 860, minWidth: 900, minHeight: 600,
    title: APP_NAME, icon: ICON, show: false, backgroundColor: '#0c3442', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: !OLD_WINDOWS, spellcheck: false }
  });
  win.removeMenu();
  win.loadURL(URL);
  win.once('ready-to-show', () => { if (show) { win.maximize(); win.show(); } });
  // الروابط الخارجية تُفتح في المتصفح
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(URL)) { e.preventDefault(); shell.openExternal(url); } });
  // إعادة المحاولة إذا لم يكن الخادم جاهزاً بعد
  win.webContents.on('did-fail-load', () => setTimeout(() => win && !win.isDestroyed() && win.loadURL(URL), 1500));
  win.on('close', e => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!trayHintShown && tray) {
      trayHintShown = true;
      tray.displayBalloon && tray.displayBalloon({ iconType: 'info', title: APP_NAME, content: 'البرنامج ما زال يعمل بجانب الساعة لكي تستمر مزامنة هواتف الموظفين.' });
    }
  });
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow(true);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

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

app.on('window-all-closed', e => { if (OFFLINE) app.quit(); else if (e.preventDefault) e.preventDefault(); }); // يبقى في شريط المهام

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
    tunnel.state.error = 'مكوّن الاتصال من أي شبكة غير موجود في هذه النسخة (Lite). ثبّت النسخة الكاملة ZawraaLab-Setup.exe';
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
