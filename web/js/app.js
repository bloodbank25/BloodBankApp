// =====================================================================
//  نظام مختبر مركز صحي الزوراء – الهيكل العام والتنقل
// =====================================================================

import { html, raw, icon, toast, esc, todayISO, weekday, fmtDate, confirmDialog } from './ui.js';
import { initStore, store, can, loadSettings, settings, ROLES, audit } from './core.js';
import { APP_VERSION } from './config.js';
import { LOGO_SVG } from './print.js';
import * as loginPage from './pages/login.js';
import { renderConnect } from './pages/connect.js';
import dashboard from './pages/dashboard.js';
import visits from './pages/visits.js';
import visit from './pages/visit.js';
import malaria from './pages/malaria.js';
import prenatal from './pages/prenatal.js';
import newborn from './pages/newborn.js';
import registers from './pages/registers.js';
import reportDaily from './pages/report-daily.js';
import reportMonthly from './pages/report-monthly.js';
import users from './pages/users.js';
import auditPage from './pages/audit.js';
import settingsPage from './pages/settings.js';
import profile from './pages/profile.js';

const ROUTES = {
  dashboard, visits, visit, malaria, prenatal, newborn, registers,
  'report-daily': reportDaily, 'report-monthly': reportMonthly,
  users, audit: auditPage, settings: settingsPage, profile
};

const NAV = [
  { group: 'العمل اليومي', items: [
    { route: 'dashboard', label: 'لوحة المتابعة', icon: 'home' },
    { route: 'visits', label: 'السجل اليومي للمراجعين', icon: 'list' },
    { route: 'malaria', label: 'فحص الملاريا', icon: 'bug' },
    { route: 'prenatal', label: 'فيروسات الحوامل', icon: 'shield' },
    { route: 'newborn', label: 'غربلة حديثي الولادة', icon: 'baby' }
  ]},
  { group: 'التقارير', items: [
    { route: 'report-daily', label: 'التقرير اليومي', icon: 'report' },
    { route: 'report-monthly', label: 'التقرير الشهري والاستمارة', icon: 'chart' },
    { route: 'registers', label: 'السجلات الورقية للطباعة', icon: 'book' }
  ]},
  { group: 'الإدارة', items: [
    { route: 'users', label: 'المستخدمون', icon: 'users', perm: 'users' },
    { route: 'audit', label: 'سجل النشاط', icon: 'history', perm: 'audit' },
    { route: 'settings', label: 'الإعدادات', icon: 'settings', perm: 'settings' },
    { route: 'profile', label: 'حسابي', icon: 'user' }
  ]}
];

const appEl = document.getElementById('app');
let cleanup = null;
let renderToken = 0;

export function navigate(path) { location.hash = '#/' + path.replace(/^#?\/?/, ''); }

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [pathPart, qs = ''] = h.split('?');
  const segs = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  return { route: segs[0] || 'dashboard', segs: segs.slice(1), params: new URLSearchParams(qs) };
}

// ---------- الهيكل ----------
function shellHTML() {
  const u = store.user, s = settings();
  const navItems = NAV.map(g => {
    const items = g.items.filter(i => !i.perm || can(i.perm));
    if (!items.length) return '';
    return html`<div class="nav-group"><div class="nav-group-title">${g.group}</div>
      ${items.map(i => html`<a class="nav-link" href="#/${i.route}" data-route="${i.route}">${icon(i.icon)}<span>${i.label}</span></a>`)}</div>`;
  });
  const modeBadge = store.mode === 'local'
    ? html`<span class="mode-badge local" data-tip="البيانات محفوظة على هذا الجهاز فقط">${icon('device')}<span>وضع محلي</span></span>`
    : html`<span class="mode-badge cloud" id="net-badge">${icon('cloud')}<span>متصل</span></span>`;
  return html`
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand">
        <div class="brand-logo">${raw(LOGO_SVG)}</div>
        <div class="brand-text"><strong>مختبر ${s.center}</strong><span>${s.sector} – ${s.directorate}</span></div>
        <button class="icon-btn only-mobile" id="close-nav" aria-label="إغلاق القائمة">${icon('x')}</button>
      </div>
      ${can('write') ? html`<a class="btn btn-primary btn-block new-visit-btn" href="#/visit/new">${icon('plus')} تسجيل مراجع جديد</a>` : ''}
      <nav class="nav">${navItems}</nav>
      <div class="sidebar-foot">
        <div class="user-card">
          <div class="avatar">${(u.fullName || '?').trim().charAt(0)}</div>
          <div class="user-meta"><strong>${u.fullName}</strong><span>${ROLES[u.role] ? ROLES[u.role].label : u.role}</span></div>
          <button class="icon-btn" id="logout-btn" data-tip="تسجيل الخروج" aria-label="تسجيل الخروج">${icon('logout')}</button>
        </div>
        <div class="sidebar-meta">${modeBadge}<span class="ver">v${APP_VERSION}</span></div>
      </div>
    </aside>
    <div class="nav-scrim" id="nav-scrim"></div>
    <div class="main-col">
      <header class="topbar">
        <button class="icon-btn only-mobile" id="open-nav" aria-label="القائمة">${icon('menu')}</button>
        <div class="topbar-title"><h2 id="page-title"></h2><span class="topbar-date">${weekday(todayISO())} ${fmtDate(todayISO())}</span></div>
        <div class="topbar-actions">
          ${store.mode === 'local' ? html`<span class="mode-pill" data-tip="البيانات على هذا الجهاز فقط. لربط الهواتف شغّل خادم المختبر على الحاسوب – راجع README">${icon('device')} محلي</span>`
            : html`<button type="button" class="mode-pill" id="net-pill">${icon('cloud')} متصل</button>`}
          ${can('write') ? html`<a class="btn btn-primary only-desktop" href="#/visit/new">${icon('plus')} مراجع جديد</a>` : ''}
        </div>
      </header>
      <main class="content" id="content"></main>
    </div>
    <nav class="bottom-nav">
      <a href="#/dashboard" data-route="dashboard">${icon('home')}<span>الرئيسية</span></a>
      <a href="#/visits" data-route="visits">${icon('list')}<span>السجل</span></a>
      ${can('write') ? html`<a href="#/visit/new" class="bn-new" aria-label="مراجع جديد">${icon('plus')}</a>` : ''}
      <a href="#/report-daily" data-route="report-daily">${icon('report')}<span>التقارير</span></a>
      <a href="#" id="bn-more">${icon('more')}<span>المزيد</span></a>
    </nav>
  </div>`;
}

function setNavOpen(open) { document.body.classList.toggle('nav-open', open); }

function renderShell() {
  appEl.innerHTML = String(shellHTML());
  document.getElementById('open-nav').onclick = () => setNavOpen(true);
  document.getElementById('close-nav').onclick = () => setNavOpen(false);
  document.getElementById('nav-scrim').onclick = () => setNavOpen(false);
  document.getElementById('bn-more').onclick = e => { e.preventDefault(); setNavOpen(true); };
  document.getElementById('logout-btn').onclick = async () => {
    let msg = 'هل تريد تسجيل الخروج من النظام؟';
    if (store.pendingCount) {
      const n = await store.pendingCount().catch(() => 0);
      if (n) msg = `توجد ${n} عملية لم تُرفع بعد إلى حاسوب المختبر وسترفع عند الاتصال القادم. هل تريد تسجيل الخروج؟`;
    }
    if (!(await confirmDialog(msg, { okLabel: 'تسجيل الخروج' }))) return;
    audit('logout', 'system', '', '');
    await store.logout();
  };
  const pill = document.getElementById('net-pill');
  if (pill && store.syncNow) pill.onclick = () => { store.syncNow(); toast('جارِ المزامنة مع حاسوب المختبر…', 'info', 2000); };
  updateNetwork();
}

function syncText(st) {
  if (st.state === 'syncing') return { ic: 'cloud', t: 'جارِ المزامنة…', off: false };
  if (st.state === 'offline' || st.state === 'error' || !navigator.onLine) {
    return { ic: 'cloudOff', t: st.pending ? `غير متصل · ${st.pending} بانتظار الرفع` : 'غير متصل بحاسوب المختبر', off: true };
  }
  return { ic: 'cloud', t: st.pending ? `${st.pending} بانتظار الرفع` : 'متزامن مع حاسوب المختبر', off: false };
}

function updateNetwork() {
  let ic, t, off;
  if (store && store.mode === 'server') ({ ic, t, off } = syncText(store.status));
  else { off = !navigator.onLine; ic = off ? 'cloudOff' : 'cloud'; t = off ? 'غير متصل – يُحفظ محلياً' : 'متصل'; }
  for (const id of ['net-badge', 'net-pill']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.classList.toggle('offline', off);
    el.innerHTML = `${icon(ic)}<span>${esc(t)}</span>`;
    if (store && store.status && store.status.lastSync) el.setAttribute('data-tip', `آخر مزامنة: ${new Date(store.status.lastSync).toLocaleString('en-GB')}`);
  }
}

async function renderRoute() {
  const token = ++renderToken;
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  setNavOpen(false);
  const { route, segs, params } = parseHash();
  const page = ROUTES[route] || dashboard;
  const content = document.getElementById('content');
  if (!content) return;
  document.querySelectorAll('[data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === route || (route === 'visit' && a.dataset.route === 'visits')));
  if (page.perm && !can(page.perm)) {
    content.innerHTML = `<div class="card"><div class="empty">${icon('lock')}<h4>لا تملك صلاحية الوصول لهذه الصفحة</h4></div></div>`;
    return;
  }
  const setTitle = t => { const el = document.getElementById('page-title'); if (el) el.textContent = t; document.title = `${t} – مختبر ${settings().centerShort}`; };
  setTitle(typeof page.title === 'function' ? page.title({ segs, params }) : page.title);
  content.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  content.scrollTop = 0; window.scrollTo(0, 0);
  try {
    const c = await page.render(content, { segs, params, navigate, setTitle, isCurrent: () => token === renderToken });
    if (token !== renderToken) { if (typeof c === 'function') c(); return; }
    cleanup = typeof c === 'function' ? c : null;
  } catch (e) {
    console.error(e);
    content.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<h4>تعذر تحميل الصفحة</h4><p>${esc(e.message || e)}</p></div></div>`;
  }
}

// ---------- تلميحات عائمة ----------
function setupTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  document.body.appendChild(tip);
  let cur = null;
  document.addEventListener('pointerover', e => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.classList.remove('show'); cur = null; return; }
    if (t === cur) return;
    cur = t;
    tip.textContent = t.getAttribute('data-tip');
    tip.classList.add('show');
  });
  document.addEventListener('pointermove', e => {
    if (!cur) return;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX - w / 2, y = e.clientY - h - 14;
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    if (y < 8) y = e.clientY + 18;
    tip.style.transform = `translate(${x}px, ${y}px)`;
  });
  document.addEventListener('pointerleave', () => { tip.classList.remove('show'); cur = null; });
  window.addEventListener('scroll', () => { tip.classList.remove('show'); cur = null; }, true);
}

// ---------- الإقلاع ----------
async function enterApp({ fresh = false } = {}) {
  await loadSettings();
  renderShell();
  if (fresh || !location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/dashboard');
  await renderRoute();
}

async function showLogin() {
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  await loadSettings().catch(() => {});
  await loginPage.render(appEl, { onDone: () => enterApp({ fresh: true }) });
}

async function boot() {
  window.__labBooted = true;
  setupTooltips();
  let ready;
  try {
    ready = await initStore();
  } catch (e) {
    console.error(e);
    appEl.innerHTML = `<div class="boot"><div class="boot-card">${icon('alert')}<h3>تعذر تشغيل قاعدة البيانات</h3><p>${esc(e.message || e)}</p><p class="muted">تأكد من الاتصال بالإنترنت (للوضع السحابي) أو من أن المتصفح يسمح بالتخزين.</p><button class="btn btn-primary" onclick="location.reload()">إعادة المحاولة</button></div></div>`;
    return;
  }
  if (!ready) { await renderConnect(appEl); return; } // تطبيق الهاتف: يحتاج عنوان حاسوب المختبر
  if (store.onStatus) store.onStatus(() => updateNetwork());
  window.addEventListener('hashchange', () => { if (store.user) renderRoute(); });
  window.addEventListener('online', () => { updateNetwork(); toast('عاد الاتصال – تتم مزامنة البيانات', 'success'); });
  window.addEventListener('offline', () => { updateNetwork(); toast('انقطع الاتصال – سيتم الحفظ محلياً والمزامنة لاحقاً', 'warn'); });
  window.addEventListener('lab:error', e => toast(e.detail, 'error', 6000));
  window.addEventListener('lab:info', e => { toast(e.detail, 'success', 6000); updateNetwork(); });
  let lastQueued = 0;
  window.addEventListener('lab:queued', () => { if (Date.now() - lastQueued > 8000) { lastQueued = Date.now(); toast('حُفظ على الجهاز وسيُرفع للخادم عند توفر الاتصال', 'warn'); } });

  store.onAuth(u => {
    if (!u) showLogin();
  });

  const u = await store.restoreSession();
  if (u) await enterApp(); else await showLogin();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/localhost|127\.0\.0\.1/.test(location.hostname)) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }
}

boot();
