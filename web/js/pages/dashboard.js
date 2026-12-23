import { html, icon, todayISO, addDays, num, ageText, sexLabel, fmtDate, fmtDateTime, fmtTime, emptyState, daysBetween } from '../ui.js';
import { store, can, currentUser, settings } from '../core.js';
import { testLabel, MONTHS, visitCriticals } from '../catalog.js';
import { visitStatus, visitAbnormalCount, testCounts, dailySeries, sortByCreated } from '../stats.js';
import { kpi, statusBadge, testChips, sampleNo } from './common.js';
import { columnChart, barList } from '../charts.js';

const COLLS = ['visits', 'malaria', 'prenatal', 'newborn'];
const LATE_DAYS = 30;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'صباح الخير' : 'مساء الخير';
}

/** تنبيهات لمدير النظام ومسؤول المختبر: النسخ الاحتياطي ورمز الاستعادة */
async function safetyNotes() {
  if (store.mode !== 'desktop' || !can('audit')) return [];
  const out = [];
  try {
    const b = await store.request('/local/backup-status');
    const week = Date.now() - 7 * 86400000;
    if (b.lastError) out.push(['danger', `آخر نسخة احتياطية فشلت: ${b.lastError}`]);
    if (!b.copyDir) out.push(['warn', 'بياناتك محفوظة على هذا الحاسوب فقط. اختر فلاشاً أو قرصاً ثانياً لحفظ نسخة احتياطية تلقائية عليه']);
    else if (b.copyError || b.copyAt < week) out.push(['warn', `لم تُنسخ البيانات إلى الفلاش ${b.copyAt ? 'منذ ' + fmtDateTime(b.copyAt) : 'بعد'}. أوصل الفلاش وستُنسخ تلقائياً`]);
    if (can('settings') && !(await store.request('/local/accounts', { auth: false })).needCode) out.push(['warn', 'أنشئ «رمز الاستعادة» واطبعه: من دونه يستطيع أي شخص على هذا الحاسوب تغيير كلمة مرور المدير']);
  } catch (e) { /* لا نعطل اللوحة */ }
  return out;
}

export default {
  title: 'لوحة المتابعة',
  async render(el) {
    const today = todayISO();
    const monthStart = today.slice(0, 8) + '01';
    const from = [addDays(today, -LATE_DAYS), monthStart].sort()[0];
    const u = currentUser();
    const s = settings();
    const data = {};

    el.innerHTML = String(html`
      <div class="welcome">
        <div><h2>${greeting()}، ${u.fullName.split(' ')[0]}</h2><p class="muted">مختبر ${s.center} — ${s.sector} — ${s.directorate}</p></div>
        <div class="quick">
          ${can('write') ? html`<a class="qa" href="#/visit/new">${icon('plus')}<span>مراجع جديد</span></a>
          <a class="qa" href="#/malaria?new=1">${icon('bug')}<span>شريحة ملاريا</span></a>
          <a class="qa" href="#/prenatal?new=1">${icon('shield')}<span>فحص حامل</span></a>
          <a class="qa" href="#/newborn?new=1">${icon('baby')}<span>عينة غربلة</span></a>` : ''}
          <a class="qa" href="#/report-monthly">${icon('chart')}<span>الاستمارة الشهرية</span></a>
        </div>
      </div>
      <div id="notes" class="stack-sm"></div>
      <div class="kpis" id="kpis"></div>
      <div id="crit"></div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><h3>${icon('clock')} بانتظار النتائج اليوم</h3><a class="btn btn-ghost btn-sm" href="#/visits?st=open">السجل اليومي</a></div><div id="pending"></div></div>
        <div class="card"><div class="card-head"><h3>${icon('alert')} نتائج متأخرة من أيام سابقة</h3><span class="muted">آخر ${LATE_DAYS} يوماً</span></div><div id="late"></div></div>
      </div>
      <div class="grid grid-2-1">
        <div class="card"><div class="card-head"><h3>المراجعون – آخر 14 يوماً</h3><a class="btn btn-ghost btn-sm" href="#/report-monthly?tab=analysis">التحليل الشهري</a></div><div id="chart"></div></div>
        <div class="card"><div class="card-head"><h3>فحوصات ${MONTHS[new Date().getMonth()]} الأكثر طلباً</h3></div><div id="top"></div></div>
      </div>`);

    const item = (v, late) => html`<a class="pending-item" href="#/visit/${v.id}">
        <div class="pi-main"><strong><bdi class="no">${sampleNo(v)}</bdi> ${v.patientName}</strong><span class="muted">${ageText(v.age, v.ageUnit)} · ${sexLabel(v.sex)} · ${late ? `${fmtDate(v.date)} (منذ ${daysBetween(v.date, today)} يوم)` : fmtTime(v.createdAt)}</span></div>
        ${testChips(v.tests, v.results, v)}${statusBadge(visitStatus(v))}</a>`;

    const draw = () => {
      if (COLLS.some(c => !data[c])) return; // لا تُعرض أرقام قبل اكتمال التحميل
      const visits = data.visits;
      const todays = visits.filter(v => v.date === today);
      const month = visits.filter(v => v.date >= monthStart);
      const isOpen = v => ['pending', 'partial'].includes(visitStatus(v));
      const tTests = todays.reduce((a, v) => a + (v.tests || []).length, 0);
      const open = sortByCreated(todays.filter(isOpen));
      const late = sortByCreated(visits.filter(v => v.date < today && v.date >= addDays(today, -LATE_DAYS) && isOpen(v)));
      const abn = todays.reduce((a, v) => a + visitAbnormalCount(v), 0);
      const mTests = month.reduce((a, v) => a + (v.tests || []).length, 0);
      const mOther = COLLS.slice(1).reduce((a, k) => a + data[k].filter(r => r.date >= monthStart).length, 0);
      const crit = visits.filter(v => v.date >= addDays(today, -7) && !v.criticalNotice && visitCriticals(v).length);
      el.querySelector('#kpis').innerHTML = String(html`
        ${kpi('مراجعو اليوم', num(todays.length), { icon: 'users', tone: 'primary', sub: `ذكور ${num(todays.filter(v => v.sex === 'M').length)} · إناث ${num(todays.filter(v => v.sex === 'F').length)}` })}
        ${kpi('فحوصات اليوم', num(tTests), { icon: 'flask' })}
        ${kpi('بانتظار النتائج', num(open.length + late.length), { icon: 'clock', tone: open.length + late.length ? 'warn' : '', sub: late.length ? `منها ${num(late.length)} من أيام سابقة` : '' })}
        ${kpi('نتائج غير طبيعية اليوم', num(abn), { icon: 'alert', tone: abn ? 'danger' : '' })}
        ${kpi('مراجعو الشهر', num(month.length), { icon: 'calendar', sub: `${num(mTests)} فحص + ${num(mOther)} في السجلات الخاصة` })}`);
      el.querySelector('#crit').innerHTML = crit.length ? String(html`<div class="banner danger">${icon('alert')}<div><b>قيم حرجة لم يُسجَّل إبلاغ الطبيب بها:</b> ${crit.slice(0, 8).map(v => html`<a class="link" href="#/visit/${v.id}">${v.patientName} (<bdi dir="ltr">${visitCriticals(v).map(c => `${c.label} ${c.value}`).join(', ')}</bdi>)</a>  `)}</div></div>`) : '';
      el.querySelector('#chart').innerHTML = String(columnChart(dailySeries(visits, addDays(today, -13), today), { unit: 'مراجع', emptyText: 'لا يوجد مراجعون خلال آخر 14 يوماً' }));
      el.querySelector('#top').innerHTML = String(barList(testCounts(month).map(c => ({ label: testLabel(c.key), value: c.total })), { limit: 8, emptyText: 'لا توجد فحوصات هذا الشهر' }));
      el.querySelector('#pending').innerHTML = String(open.length ? html`<div class="pending-list">${open.slice(0, 12).map(v => item(v))}</div>${open.length > 12 ? html`<a class="link" href="#/visits?st=open">عرض الكل (${num(open.length)})</a>` : ''}` : emptyState('لا توجد نتائج معلّقة', todays.length ? 'جميع فحوصات اليوم مكتملة' : 'لم يُسجَّل مراجعون اليوم بعد', 'checkCircle'));
      el.querySelector('#late').innerHTML = String(late.length ? html`<div class="pending-list">${late.slice(0, 12).map(v => item(v, true))}</div>${late.length > 12 ? html`<p class="muted">و ${num(late.length - 12)} غيرها</p>` : ''}` : emptyState('لا توجد نتائج متأخرة', '', 'checkCircle'));
    };
    el.querySelector('#kpis').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    safetyNotes().then(n => {
      const box = el.querySelector('#notes');
      if (box) box.innerHTML = String(html`${n.map(([tone, text]) => html`<div class="banner ${tone}">${icon('alert')}<div>${text}.${can('settings') ? html` <a class="link" href="#/settings?tab=backup">فتح إعدادات الحماية</a>` : ''}</div></div>`)}`);
    });
    const unsubs = COLLS.map(c => store.watch(c, { from, to: today }, r => { data[c] = r; if (el.querySelector('#kpis')) draw(); }));
    return () => unsubs.forEach(f => f());
  }
};
