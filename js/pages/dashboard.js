import { html, icon, todayISO, addDays, num, ageText, sexLabel, fmtTime, emptyState } from '../ui.js';
import { store, can, currentUser, settings } from '../core.js';
import { testLabel, MONTHS } from '../catalog.js';
import { visitStatus, visitAbnormalCount, testCounts, dailySeries, sortByCreated } from '../stats.js';
import { kpi, statusBadge, testChips } from './common.js';
import { columnChart, barList } from '../charts.js';

// ذاكرة مؤقتة للبيانات السابقة (تقليل القراءات من الخادم)
let historyCache = null;
async function loadHistory(from, to) {
  const key = from + '|' + to;
  if (historyCache && historyCache.key === key && Date.now() - historyCache.at < 10 * 60 * 1000) return historyCache.data;
  const [visits, malaria, prenatal, newborn] = await Promise.all(['visits', 'malaria', 'prenatal', 'newborn'].map(c => store.query(c, { from, to })));
  const data = { visits, malaria, prenatal, newborn };
  historyCache = { key, at: Date.now(), data };
  return data;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'صباح الخير' : 'مساء الخير';
}

export default {
  title: 'لوحة المتابعة',
  async render(el) {
    const today = todayISO();
    const monthStart = today.slice(0, 8) + '01';
    const from = addDays(today, -13) < monthStart ? addDays(today, -13) : monthStart;
    const u = currentUser();
    const s = settings();
    let visits = [], others = { malaria: [], prenatal: [], newborn: [] };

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
      <div class="kpis" id="kpis"></div>
      <div class="grid grid-2-1">
        <div class="card"><div class="card-head"><h3>المراجعون – آخر 14 يوماً</h3><a class="btn btn-ghost btn-sm" href="#/report-monthly?tab=analysis">التحليل الشهري</a></div><div id="chart"></div></div>
        <div class="card"><div class="card-head"><h3>فحوصات ${MONTHS[new Date().getMonth()]} الأكثر طلباً</h3></div><div id="top"></div></div>
      </div>
      <div class="card"><div class="card-head"><h3>${icon('clock')} بانتظار النتائج اليوم</h3><a class="btn btn-ghost btn-sm" href="#/visits">السجل اليومي</a></div><div id="pending"></div></div>`);

    const draw = () => {
      const todays = visits.filter(v => v.date === today);
      const month = visits.filter(v => v.date >= monthStart);
      const tTests = todays.reduce((a, v) => a + (v.tests || []).length, 0);
      const open = sortByCreated(todays.filter(v => ['pending', 'partial'].includes(visitStatus(v))));
      const abn = todays.reduce((a, v) => a + visitAbnormalCount(v), 0);
      const mTests = month.reduce((a, v) => a + (v.tests || []).length, 0);
      const mOther = ['malaria', 'prenatal', 'newborn'].reduce((a, k) => a + others[k].filter(r => r.date >= monthStart).length, 0);
      el.querySelector('#kpis').innerHTML = String(html`
        ${kpi('مراجعو اليوم', num(todays.length), { icon: 'users', tone: 'primary', sub: `ذكور ${num(todays.filter(v => v.sex === 'M').length)} · إناث ${num(todays.filter(v => v.sex === 'F').length)}` })}
        ${kpi('فحوصات اليوم', num(tTests), { icon: 'flask' })}
        ${kpi('بانتظار النتائج', num(open.length), { icon: 'clock', tone: open.length ? 'warn' : '' })}
        ${kpi('نتائج غير طبيعية اليوم', num(abn), { icon: 'alert', tone: abn ? 'danger' : '' })}
        ${kpi('مراجعو الشهر', num(month.length), { icon: 'calendar', sub: `${num(mTests)} فحص + ${num(mOther)} في السجلات الخاصة` })}`);
      el.querySelector('#chart').innerHTML = String(columnChart(dailySeries(visits, addDays(today, -13), today), { unit: 'مراجع', emptyText: 'لا يوجد مراجعون خلال آخر 14 يوماً' }));
      el.querySelector('#top').innerHTML = String(barList(testCounts(month).map(c => ({ label: testLabel(c.key), value: c.total })), { limit: 8, emptyText: 'لا توجد فحوصات هذا الشهر' }));
      el.querySelector('#pending').innerHTML = String(open.length ? html`<div class="pending-list">${open.slice(0, 12).map(v => html`
        <a class="pending-item" href="#/visit/${v.id}">
          <div class="pi-main"><strong>${v.patientName}</strong><span class="muted">${ageText(v.age, v.ageUnit)} · ${sexLabel(v.sex)} · ${fmtTime(v.createdAt)}</span></div>
          ${testChips(v.tests, v.results, v.sex)}
          ${statusBadge(visitStatus(v))}
        </a>`)}</div>` : emptyState('لا توجد نتائج معلّقة', 'جميع فحوصات اليوم مكتملة 👌', 'checkCircle'));
    };

    // السابق (حتى الأمس) يُقرأ مرة ويُخزن مؤقتاً، واليوم يُتابع لحظياً
    const yesterday = addDays(today, -1);
    let hist = { visits: [], malaria: [], prenatal: [], newborn: [] };
    let live = { visits: [], malaria: [], prenatal: [], newborn: [] };
    const merge = () => {
      visits = [...hist.visits, ...live.visits];
      for (const c of ['malaria', 'prenatal', 'newborn']) others[c] = [...hist[c].filter(r => r.date >= monthStart), ...live[c]];
      draw();
    };
    loadHistory(from, yesterday).then(h => { hist = h; merge(); }).catch(e => console.warn(e));
    const unsubs = ['visits', 'malaria', 'prenatal', 'newborn'].map(c => store.watch(c, { from: today, to: today }, r => { live[c] = r; merge(); }));
    return () => unsubs.forEach(f => f());
  }
};
