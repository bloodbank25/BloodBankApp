// =====================================================================
//  برنامج سطح المكتب – مختبر مركز صحي الزوراء (Windows)
//  - يفتح النظام في نافذة مستقلة (دون متصفح)
//  - يشغّل خادم المختبر داخله لتتصل به هواتف الموظفين
//  - عند إغلاق النافذة يبقى في شريط المهام (بجانب الساعة) لكي تستمر مزامنة الهواتف
// =====================================================================
const { app, BrowserWindow, Tray, Menu, dialog, shell, nativeImage, clipboard, powerSaveBlocker } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const APP_NAME = 'مختبر الزوراء';
const RES = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const ICON = path.join(__dirname, 'build', 'icon.png');
const startHidden = process.argv.includes('--hidden');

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
  app.setAppUserModelId('iq.nineveh.zawraa.lab.desktop');
  firstRunAutostart();

  let srv;
  try {
    srv = require(path.join(RES, 'server', 'server.js'));
    serverInfo = await srv.start();
  } catch (e) {
    if (e.code !== 'EADDRINUSE') {
      dialog.showErrorBox(APP_NAME, `تعذر تشغيل خادم المختبر:\n${e.message || e}`);
      app.exit(1);
      return;
    }
    // الخادم يعمل مسبقاً (مثلاً عبر START.bat) – نتصل به مباشرة
    serverInfo = { addresses: srv && srv.lanAddresses ? srv.lanAddresses() : [], external: true };
  }
  app.on('before-quit', () => { quitting = true; try { srv && srv.close(); } catch (e) { /* */ } });

  // منع دخول الحاسوب في وضع السكون أثناء عمل البرنامج (حتى لا تنقطع الهواتف)
  try { powerSaveBlocker.start('prevent-app-suspension'); } catch (e) { /* */ }

  createTray();
  createWindow(!startHidden);
}

function createWindow(show = true) {
  win = new BrowserWindow({
    width: 1366, height: 860, minWidth: 900, minHeight: 600,
    title: APP_NAME, icon: ICON, show: false, backgroundColor: '#0c3442', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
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

app.on('window-all-closed', e => e.preventDefault && e.preventDefault()); // يبقى في شريط المهام
