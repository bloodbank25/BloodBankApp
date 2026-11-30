import { html, icon, todayISO, fmtDate, weekday, sexLabel, ageText, num, downloadCSV, emptyState } from '../ui.js';
import { store, settings, audit } from '../core.js';
import { getTest, GROUPS, testLabel, specialStatCode } from '../catalog.js';
import { sortByCreated, testCounts, visitStatus, visitAbnormalCount, STATUS, positivity } from '../stats.js';
import { dateNav, bindDateNav, kpi } from './common.js';
import { printDoc, printHeader, printFooter } from '../print.js';
import { barList } from '../charts.js';

export async function loadDay(from, to) {
  const [visits, malaria, prenatal, newborn] = await Promise.all(['visits', 'malaria', 'prenatal', 'newborn'].map(c => store.query(c, { from, to })));
  return { visits: sortByCreated(visits), malaria, prenatal, newborn };
}

function staffActivity(visits) {
  const m = new Map();
  const get = name => { if (!m.has(name)) m.set(name, { name, reg: 0, res: 0, ver: 0 }); return m.get(name); };
  for (const v of visits) {
    if (v.createdByName) get(v.createdByName).reg++;
    if (v.resultsByName) get(v.resultsByName).res++;
    if (v.verifiedByName) get(v.verifiedByName).ver++;
  }
  return [...m.values()].sort((a, b) => (b.reg + b.res) - (a.reg + a.res));
}

function testsTable(counts) {
  const byGroup = GROUPS.map(g => ({ g, list: counts.filter(c => (getTest(c.key) || {}).group === g.key) })).filter(x => x.list.length);
  return html`<table class="table compact">
    <thead><tr><th>الفحص</th><th>الرمز</th><th>العدد</th><th>ذكور</th><th>إناث</th><th>غير طبيعي</th></tr></thead>
    <tbody>${byGroup.map(({ g, list }) => html`
      <tr class="group-row"><td colspan="6">${g.label} <span class="muted">(${num(list.reduce((a, c) => a + c.total, 0))})</span></td></tr>
      ${list.map(c => html`<tr><td><b>${testLabel(c.key)}</b> <span class="muted">${(getTest(c.key) || {}).ar || ''}</span></td><td>${(getTest(c.key) || {}).stat || '—'}</td><td><b>${num(c.total)}</b></td><td>${num(c.M)}</td><td>${num(c.F)}</td><td>${c.abnormal ? html`<span class="flag flag-a">${num(c.abnormal)}</span>` : '0'}</td></tr>`)}`)}
    </tbody></table>`;
}

export default {
  title: 'التقرير اليومي',
  async render(el, { params, navigate }) {
    const date = params.get('date') || todayISO();
    const d = await loadDay(date, date);
    const s = settings();
    const v = d.visits;
    const counts = testCounts(v);
    const totalTests = counts.reduce((a, c) => a + c.total, 0);
    const abn = v.reduce((a, x) => a + visitAbnormalCount(x), 0);
    const open = v.filter(x => ['pending', 'partial'].includes(visitStatus(x))).length;
    const verified = v.filter(x => x.verified).length;
    const mPos = d.malaria.filter(r => r.result && r.result !== 'Negative').length;
    const pPos = positivity(d.prenatal).reduce((a, x) => a + x.pos, 0);
    const prenatalTests = d.prenatal.reduce((a, r) => a + Object.values(r.tests || {}).filter(Boolean).length, 0);
    const grand = totalTests + d.malaria.length + d.newborn.length + prenatalTests;
    const staff = staffActivity(v);

    el.innerHTML = String(html`
      <div class="page-head">
        ${dateNav(date)}
        <div class="page-actions">
          <button class="btn btn-ghost" id="csv">${icon('download')} تصدير Excel</button>
          <button class="btn btn-primary" id="print">${icon('print')} طباعة التقرير</button>
        </div>
      </div>
      <div class="kpis">
        ${kpi('عدد المراجعين', num(v.length), { icon: 'users', sub: `ذكور ${num(v.filter(x => x.sex === 'M').length)} · إناث ${num(v.filter(x => x.sex === 'F').length)}` })}
        ${kpi('فحوصات المراجعين', num(totalTests), { icon: 'flask' })}
        ${kpi('إجمالي الفحوصات (كل السجلات)', num(grand), { icon: 'activity', tone: 'primary' })}
        ${kpi('نتائج غير طبيعية', num(abn), { icon: 'alert', tone: abn ? 'danger' : '' })}
        ${kpi('بانتظار النتائج', num(open), { icon: 'clock', tone: open ? 'warn' : '', sub: `مُصادق: ${num(verified)}` })}
      </div>
      <div class="grid grid-3 cards-row">
        <div class="card mini"><div class="mini-head">${icon('bug')} الملاريا</div><div class="mini-val">${num(d.malaria.length)} <small>شريحة</small></div><div class="muted">موجب: ${num(mPos)}</div></div>
        <div class="card mini"><div class="mini-head">${icon('shield')} فيروسات الحوامل</div><div class="mini-val">${num(d.prenatal.length)} <small>حامل</small></div><div class="muted">${num(prenatalTests)} فحص — موجب: ${num(pPos)}</div></div>
        <div class="card mini"><div class="mini-head">${icon('baby')} غربلة حديثي الولادة</div><div class="mini-val">${num(d.newborn.length)} <small>عينة</small></div><div class="muted">رمز الإحصاء ${specialStatCode('newborn')}</div></div>
      </div>
      <div class="grid grid-2-1">
        <div class="card"><div class="card-head"><h3>الفحوصات حسب النوع</h3></div>
          ${counts.length ? testsTable(counts) : emptyState('لا توجد فحوصات', '', 'flask')}</div>
        <div class="stack">
          <div class="card"><div class="card-head"><h3>الأكثر طلباً</h3></div>${barList(counts.map(c => ({ label: testLabel(c.key), value: c.total })), { limit: 8 })}</div>
          <div class="card"><div class="card-head"><h3>نشاط العاملين</h3></div>
            ${staff.length ? html`<table class="table compact"><thead><tr><th>الاسم</th><th>تسجيل</th><th>نتائج</th><th>مصادقة</th></tr></thead>
              <tbody>${staff.map(x => html`<tr><td>${x.name}</td><td>${num(x.reg)}</td><td>${num(x.res)}</td><td>${num(x.ver)}</td></tr>`)}</tbody></table>` : emptyState('لا يوجد نشاط', '', 'users')}
          </div>
        </div>
      </div>
      <div class="card"><div class="card-head"><h3>قائمة المراجعين</h3><a class="btn btn-ghost btn-sm" href="#/visits?date=${date}">فتح السجل اليومي</a></div>
        ${v.length ? html`<div class="table-wrap"><table class="table compact">
          <thead><tr><th>ت</th><th>الاسم</th><th>العمر</th><th>الجنس</th><th>الفحوصات</th><th>الطبيب</th><th>الحالة</th></tr></thead>
          <tbody>${v.map((x, i) => html`<tr><td>${i + 1}</td><td><a href="#/visit/${x.id}">${x.patientName}</a></td><td>${ageText(x.age, x.ageUnit)}</td><td>${sexLabel(x.sex)}</td><td>${(x.tests || []).map(testLabel).join(' + ')}</td><td>${x.doctor || ''}</td><td>${STATUS[visitStatus(x)].label}</td></tr>`)}</tbody>
        </table></div>` : emptyState('لا يوجد مراجعون', '', 'list')}
      </div>`);

    bindDateNav(el, nd => navigate(`report-daily?date=${nd}`));

    el.querySelector('#csv').onclick = () => {
      const rows = [['التقرير اليومي', s.center, fmtDate(date)], [], ['الفحص', 'رمز الإحصاء', 'العدد', 'ذكور', 'إناث', 'غير طبيعي'],
        ...counts.map(c => [testLabel(c.key), (getTest(c.key) || {}).stat || '', c.total, c.M, c.F, c.abnormal]),
        ['شرائح الملاريا', specialStatCode('malaria'), d.malaria.length], ['غربلة حديثي الولادة', specialStatCode('newborn'), d.newborn.length], ['فحوصات فيروسات الحوامل', '', prenatalTests],
        [], ['ت', 'الاسم', 'العمر', 'الجنس', 'الفحوصات', 'الطبيب', 'الحالة'],
        ...v.map((x, i) => [i + 1, x.patientName, ageText(x.age, x.ageUnit), sexLabel(x.sex), (x.tests || []).map(testLabel).join(' + '), x.doctor || '', STATUS[visitStatus(x)].label])];
      downloadCSV(`التقرير اليومي ${date}`, rows);
      audit('export', 'visits', '', 'التقرير اليومي ' + date);
    };

    el.querySelector('#print').onclick = () => {
      printDoc(html`<div class="p-page">
        ${printHeader('التقرير اليومي للمختبر', `${weekday(date)} ${fmtDate(date)}`)}
        <table class="p-kpis"><tr>
          <td><b>${num(v.length)}</b><span>مراجع</span></td><td><b>${num(totalTests)}</b><span>فحص للمراجعين</span></td>
          <td><b>${num(d.malaria.length)}</b><span>شريحة ملاريا (موجب ${num(mPos)})</span></td><td><b>${num(d.prenatal.length)}</b><span>حامل (فيروسات)</span></td>
          <td><b>${num(d.newborn.length)}</b><span>غربلة</span></td><td><b>${num(grand)}</b><span>إجمالي الفحوصات</span></td>
        </tr></table>
        <h3 class="p-h3">الفحوصات حسب النوع</h3>
        <table class="p-table"><thead><tr><th>الفحص</th><th>الرمز</th><th>العدد</th><th>ذكور</th><th>إناث</th><th>غير طبيعي</th></tr></thead>
          <tbody>${counts.map(c => html`<tr><td>${testLabel(c.key)}</td><td>${(getTest(c.key) || {}).stat || ''}</td><td><b>${c.total}</b></td><td>${c.M}</td><td>${c.F}</td><td>${c.abnormal}</td></tr>`)}
          <tr class="p-total"><td>المجموع</td><td></td><td>${totalTests}</td><td>${counts.reduce((a, c) => a + c.M, 0)}</td><td>${counts.reduce((a, c) => a + c.F, 0)}</td><td>${counts.reduce((a, c) => a + c.abnormal, 0)}</td></tr></tbody></table>
        <h3 class="p-h3">قائمة المراجعين</h3>
        <table class="p-table"><thead><tr><th>ت</th><th>الاسم</th><th>العمر</th><th>الجنس</th><th>الفحوصات</th><th>الطبيب</th><th>الفاحص</th></tr></thead>
          <tbody>${v.map((x, i) => html`<tr><td>${i + 1}</td><td>${x.patientName}</td><td>${ageText(x.age, x.ageUnit)}</td><td>${sexLabel(x.sex)}</td><td>${(x.tests || []).map(testLabel).join(' + ')}</td><td>${x.doctor || ''}</td><td>${x.resultsByName || x.createdByName || ''}</td></tr>`)}</tbody></table>
        ${printFooter({ signatures: [{ label: 'منظم التقرير', name: '' }, { label: 'مسؤول المختبر', name: s.labHead }, { label: 'مدير المركز', name: s.manager }] })}
      </div>`, { orientation: 'portrait' });
      audit('print', 'visits', '', 'التقرير اليومي ' + date);
    };
  }
};

