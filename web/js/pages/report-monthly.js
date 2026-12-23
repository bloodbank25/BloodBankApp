import { html, icon, setLeaveGuard, todayISO, monthRange, num, downloadCSV, toast, confirmDialog, emptyState, sexLabel, fmtDate } from '../ui.js';
import { store, settings, can, audit, currentUser } from '../core.js';
import { STAT_SECTIONS, STAT_LAYOUT, MONTHS, latinDigits, GROUPS, getTest, testLabel, MALARIA_RESULTS, NB_SAMPLE_TYPES, NB_STATUS, specialStatCode } from '../catalog.js';
import { computeStatForm, testCounts, dailySeries, ageGroupCounts, visitAbnormalCount, positivity } from '../stats.js';
import { kpi } from './common.js';
import { columnChart, barList } from '../charts.js';
import { printDoc, printHeader, printFooter } from '../print.js';
import { loadDay } from './report-daily.js';

const SECTION_BY_CODE = new Map(STAT_SECTIONS.map(s => [s.code, s]));

export default {
  title: 'التقرير الشهري والاستمارة الإحصائية',
  async render(el, { params, navigate }) {
    const ym = params.get('m') || todayISO().slice(0, 7);
    const tab = params.get('tab') || 'form';
    const [y, m] = ym.split('-').map(Number);
    const { from, to } = monthRange(ym);
    const data = await loadDay(from, to);
    let overrides = (await store.getDoc(`overrides/${ym}`)) || { values: {} };
    overrides.values = overrides.values || {};
    // overrides.all: احتساب كل المطلوب حتى دون نتيجة (الافتراضي: المُنجز فقط)
    let stat = computeStatForm(data, { all: !!overrides.all });
    const s = settings();
    const editable = can('overrides');

    // التعديل اليدوي يُحفظ مع القيمة المحسوبة وقتها { v, at }، فإذا أُضيفت سجلات بعده يظهر تنبيه (القيم القديمة أرقام فقط)
    const part = (key, computed) => {
      const o = overrides.values[key];
      if (o == null || o === '') return { value: computed, computed, overridden: false, stale: false };
      const v = Number(typeof o === 'object' ? o.v : o);
      const at = typeof o === 'object' ? o.at : null;
      return { value: v, computed, at, overridden: v !== computed, stale: v !== computed && at != null && at !== computed };
    };
    const cell = code => {
      const c = stat.counts.get(code) || { opd: 0, ipd: 0 };
      const o = part(code, c.opd), i = part(code + ':ipd', c.ipd);
      return { o, i, opd: o.value, ipd: i.value };
    };
    const sectionTotal = sec => sec.items.reduce((a, [code]) => { const c = cell(code); return { opd: a.opd + c.opd, ipd: a.ipd + c.ipd }; }, { opd: 0, ipd: 0 });
    const grandTotal = () => STAT_SECTIONS.reduce((a, sec) => a + sectionTotal(sec).opd + sectionTotal(sec).ipd, 0);

    el.innerHTML = String(html`
      <div class="page-head">
        <div class="month-pick">${icon('calendar')}<input type="month" id="ym" value="${ym}" max="${todayISO().slice(0, 7)}"><span class="date-label">${MONTHS[m - 1]} ${y}</span></div>
        <div class="tabs" id="tabs">
          ${[['form', 'الاستمارة الإحصائية'], ['analysis', 'التحليل الشهري'], ['units', 'الملاريا والحوامل والغربلة']].map(([k, l]) => html`<button type="button" data-tab="${k}" class="${k === tab ? 'active' : ''}">${l}</button>`)}
        </div>
      </div>
      <div id="tab-body"></div>`);

    el.querySelector('#ym').onchange = e => e.target.value && navigate(`report-monthly?m=${e.target.value}&tab=${tab}`);
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => navigate(`report-monthly?m=${ym}&tab=${b.dataset.tab}`));
    const body = el.querySelector('#tab-body');

    // =========================== الاستمارة ===========================
    function sectionTable(sec, forPrint) {
      const tot = sectionTotal(sec);
      return html`<table class="${forPrint ? 'sf-table p' : 'sf-table'}">
        <thead>
          <tr><th rowspan="2" class="c-code">رمز</th><th rowspan="2">نوع الفحص</th><th colspan="2">عدد الفحوصات</th></tr>
          <tr><th class="c-n">مراجع</th><th class="c-n">راقد</th></tr>
          <tr class="sf-sec"><td class="c-code">${sec.code}</td><td>${sec.title}</td><td class="c-n"></td><td class="c-n shaded"></td></tr>
        </thead>
        <tbody>
          ${sec.items.map(([code, name]) => {
            const c = cell(code);
            return html`<tr class="${c.opd ? 'has' : ''}">
              <td class="c-code">${code}</td><td class="c-name" dir="auto">${name}</td>
              ${[[code, c.o, ''], [code + ':ipd', c.i, 'shaded']].map(([key, x, cls]) => html`<td class="c-n ${cls} ${x.overridden && !forPrint ? 'ov' : ''} ${x.stale && !forPrint ? 'stale' : ''}">${forPrint || !editable ? (x.value || '') : html`<input type="text" inputmode="numeric" data-code="${key}" value="${x.value || ''}" title="${x.overridden ? 'القيمة المحسوبة تلقائياً: ' + x.computed : ''}">`}</td>`)}</tr>`;
          })}
          <tr class="sf-total"><td></td><td>المجموع</td><td class="c-n">${tot.opd || ''}</td><td class="c-n shaded">${tot.ipd || ''}</td></tr>
        </tbody></table>`;
    }

    function formGrid(forPrint) {
      return html`<div class="sf-grid">${STAT_LAYOUT.map(colCodes => html`<div class="sf-col">${colCodes.map(c => sectionTable(SECTION_BY_CODE.get(c), forPrint))}</div>`)}</div>`;
    }

    function formHeader() {
      return html`<div class="sf-head">
        <div class="sf-head-r"><div>${s.ministry}</div><div>دائرة التخطيط وتنمية الموارد</div><div>قسم الإحصاء الصحي ونظم المعلومات الجغرافية</div></div>
      </div>
      <h1 class="sf-title">استمارة إحصاء الفحوص المختبرية</h1>
      <div class="sf-meta">
        <table class="sf-box"><tr><th>دائرة الصحة</th><td>${s.governorate}</td></tr><tr><th>المؤسسة الصحية</th><td>${s.centerShort}</td></tr></table>
        <table class="sf-box"><tr><th>شهر</th><td>${MONTHS[m - 1]}</td></tr><tr><th>سنة</th><td>${y}</td></tr></table>
      </div>`;
    }

    function drawForm() {
      const keys = Object.keys(overrides.values).map(k => { const [code, ipd] = k.split(':'); return { code, ...cell(code)[ipd ? 'i' : 'o'] }; });
      const overriddenCount = keys.filter(k => k.overridden).length;
      const stale = keys.filter(k => k.stale);
      body.innerHTML = String(html`
        <div class="card">
          <div class="toolbar wrap">
            <div class="muted">${icon('sparkle')} تُحسب الأعداد تلقائياً من جميع السجلات (المراجعون، الملاريا، الغربلة، فيروسات الحوامل). ${editable ? 'يمكن تعديل أي خانة يدوياً قبل الطباعة.' : ''}</div>
            <span class="spacer"></span>
            ${editable ? html`<button class="btn btn-ghost btn-sm ${overriddenCount ? '' : 'hidden'}" id="reset-ov">${icon('history')} إرجاع القيم المحسوبة (${overriddenCount})</button>
              <button class="btn btn-success hidden" id="save-ov" data-save>${icon('check')} حفظ التعديلات</button>` : ''}
            <button class="btn btn-ghost" id="csv">${icon('download')} تصدير Excel</button>
            <button class="btn btn-primary" id="print" data-print>${icon('print')} طباعة الاستمارة</button>
          </div>
          <div class="sf-summary"><span>إجمالي الفحوصات: <b id="grand">${num(grandTotal())}</b></span>
            ${STAT_SECTIONS.map(sec => html`<span>${sec.title}: <b>${num(sectionTotal(sec).opd + sectionTotal(sec).ipd)}</b></span>`)}</div>
        </div>
        ${stale.length ? html`<div class="banner danger">${icon('alert')}<div><b>أُضيفت سجلات بعد التعديل اليدوي.</b> راجع هذه الخانات قبل الطباعة:
          ${stale.map(k => html`<div>رمز ${k.code}: كتبتَ <b>${k.value}</b>، وكان المحسوب ${k.at} وأصبح الآن <b>${k.computed}</b></div>`)}</div></div>` : ''}
        ${stat.notDone ? html`<div class="banner warn">${icon('clock')}<div><b>${num(stat.notDone)}</b> فحصاً طُلب خلال الشهر ولم تُدخل نتيجته بعد، ${overrides.all ? 'وهو محتسب في الاستمارة.' : 'فلا يُحتسب في الاستمارة (تُحسب الفحوصات المُنجزة فقط).'}
          ${editable ? html`<br><button type="button" class="link" id="toggle-all">${overrides.all ? 'احتساب الفحوصات المُنجزة فقط' : 'احتساب كل الفحوصات المطلوبة في هذا الشهر'}</button>` : ''}</div></div>` : ''}
        ${stat.overlap ? html`<div class="banner">${icon('alert')}<div>${num(stat.overlap)} فحصاً (Hb / PCV / WBC / PLT) سُجّل مع CBC للمراجع نفسه، فاحتُسب مرتين (في رمزه وفي رمز CBC). راجعها إذا كانت العينة واحدة.</div></div>` : ''}
        <div class="card sf-card">${formHeader()}${formGrid(false)}</div>
        ${stat.uncoded.length ? html`<div class="card"><div class="card-head"><h3>${icon('alert')} فحوصات ليس لها رمز في الاستمارة</h3></div>
          <p class="muted">هذه الفحوصات أُجريت لكنها غير مرتبطة برمز في الاستمارة. يمكن لمدير النظام ربطها برمز من «الإعدادات ← دليل الفحوصات».</p>
          <table class="table compact"><thead><tr><th>الفحص</th><th>العدد</th></tr></thead><tbody>${stat.uncoded.map(u => html`<tr><td>${u.name}</td><td>${num(u.opd + u.ipd)}</td></tr>`)}</tbody></table></div>` : ''}`);

      const saveBtn = body.querySelector('#save-ov');
      const tog = body.querySelector('#toggle-all');
      if (tog) tog.onclick = async () => {
        const next = { ...overrides, all: !overrides.all };
        try { await store.setDoc(`overrides/${ym}`, next); } catch (e) { toast(e.message, 'error'); return; }
        overrides = next;
        stat = computeStatForm(data, { all: overrides.all });
        audit('update', 'overrides', ym, overrides.all ? 'احتساب كل الفحوصات المطلوبة' : 'احتساب الفحوصات المُنجزة فقط');
        drawForm();
      };
      const pending = {};
      body.querySelectorAll('input[data-code]').forEach(inp => inp.addEventListener('input', () => {
        pending[inp.dataset.code] = inp.value;
        saveBtn.classList.remove('hidden');
      }));
      const saveOv = async () => {
        const values = { ...overrides.values };
        for (const [key, raw] of Object.entries(pending)) {
          const v = latinDigits(raw).trim();
          if (v && !/^\d{1,6}$/.test(v)) { toast(`القيمة «${raw}» في رمز ${key.split(':')[0]} ليست رقماً صحيحاً`, 'error'); return; }
          const [code, ipd] = key.split(':');
          const comp = (stat.counts.get(code) || { opd: 0, ipd: 0 })[ipd ? 'ipd' : 'opd'];
          if (Number(v || 0) === comp) delete values[key]; else values[key] = { v: Number(v || 0), at: comp };
        }
        const u = currentUser();
        const next = { ...overrides, values, updatedAt: Date.now(), updatedByName: u.fullName };
        try { await store.setDoc(`overrides/${ym}`, next); overrides = next; audit('update', 'overrides', ym, 'تعديل يدوي للاستمارة الإحصائية'); toast('تم حفظ تعديلات الاستمارة', 'success'); drawForm(); return true; }
        catch (e) { toast(e.message, 'error'); return false; }
      };
      if (saveBtn) saveBtn.onclick = saveOv;
      setLeaveGuard({ dirty: () => Object.keys(pending).length > 0, save: saveOv });
      const reset = body.querySelector('#reset-ov');
      if (reset) reset.onclick = async () => {
        if (!(await confirmDialog('إلغاء كل التعديلات اليدوية والعودة للأعداد المحسوبة تلقائياً؟'))) return;
        const next = { ...overrides, values: {}, updatedAt: Date.now() };
        try { await store.setDoc(`overrides/${ym}`, next); } catch (e) { toast(e.message, 'error'); return; }
        overrides = next;
        audit('update', 'overrides', ym, 'إرجاع القيم المحسوبة');
        drawForm();
      };
      body.querySelector('#csv').onclick = () => {
        const rows = [['استمارة إحصاء الفحوص المختبرية'], ['دائرة الصحة', s.governorate, 'المؤسسة الصحية', s.centerShort, 'شهر', MONTHS[m - 1], 'سنة', y], [], ['رمز', 'نوع الفحص', 'مراجع', 'راقد']];
        for (const sec of STAT_SECTIONS) {
          rows.push([sec.code, sec.title, '', '']);
          for (const [code, name] of sec.items) { const c = cell(code); rows.push([`'${code}`, name, c.opd || '', c.ipd || '']); }
          const t = sectionTotal(sec); rows.push(['', 'المجموع', t.opd, t.ipd]);
        }
        if (stat.uncoded.length) rows.push([], ['ملحق', 'فحوصات أُجريت وليس لها رمز في الاستمارة'], ...stat.uncoded.map(u => ['', u.name, u.opd || '', u.ipd || '']));
        downloadCSV(`استمارة إحصاء الفحوص ${ym}`, rows);
        audit('export', 'overrides', ym, 'تصدير الاستمارة الإحصائية');
      };
      body.querySelector('#print').onclick = async () => {
        if (saveBtn && !saveBtn.classList.contains('hidden')) { toast('احفظ التعديلات أولاً ثم اطبع', 'warn'); return; }
        if (stale.length && !(await confirmDialog('أُضيفت سجلات بعد التعديل اليدوي فتغيّرت بعض القيم المحسوبة. هل راجعتها وتريد الطباعة؟', { okLabel: 'طباعة' }))) return;
        printDoc(html`<div class="p-page sf-print">${formHeader()}${formGrid(true)}
          ${stat.uncoded.length ? html`<div class="sf-annex"><b>فحوصات أُجريت وليس لها رمز في الاستمارة:</b> ${stat.uncoded.map(u => `${u.name} (${u.opd + u.ipd})`).join('، ')}</div>` : ''}
          <div class="sf-foot"><div><div>منظم الاستمارة</div><div>${s.organizerTitle ? s.organizerTitle + ' / ' : ''}${s.organizer}</div></div><div><div>مدير المؤسسة الصحية</div><div>${s.manager}</div></div></div></div>`, { orientation: 'portrait' });
        audit('print', 'overrides', ym, 'طباعة الاستمارة الإحصائية');
      };
    }

    // =========================== التحليل ===========================
    function drawAnalysis() {
      const v = data.visits;
      const counts = testCounts(v);
      const totalTests = counts.reduce((a, c) => a + c.total, 0);
      const workDays = new Set(v.map(x => x.date)).size;
      const abnVisits = v.filter(x => visitAbnormalCount(x) > 0).length;
      const verified = v.filter(x => x.verified).length;
      const lastDay = to > todayISO() ? todayISO() : to;
      const series = dailySeries(v, from, lastDay);
      const testSeries = dailySeries(v, from, lastDay, r => (r.tests || []).length);
      const ages = ageGroupCounts(v);
      const groupTotals = GROUPS.map(g => ({ label: g.label, value: counts.filter(c => (getTest(c.key) || {}).group === g.key).reduce((a, c) => a + c.total, 0) })).filter(x => x.value);
      const doctors = new Map(); v.forEach(x => { const d = x.doctor || 'غير محدد'; doctors.set(d, (doctors.get(d) || 0) + 1); });
      const male = v.filter(x => x.sex === 'M').length, female = v.filter(x => x.sex === 'F').length;

      body.innerHTML = String(html`
        <div class="toolbar wrap"><span class="spacer"></span>
          <button class="btn btn-ghost" id="csv">${icon('download')} تصدير Excel</button>
          <button class="btn btn-primary" id="print" data-print>${icon('print')} طباعة التقرير الشهري</button></div>
        <div class="kpis">
          ${kpi('مراجعو الشهر', num(v.length), { icon: 'users', sub: `ذكور ${num(male)} · إناث ${num(female)}` })}
          ${kpi('فحوصات المراجعين', num(totalTests), { icon: 'flask', sub: `${workDays ? (totalTests / workDays).toFixed(1) : 0} فحص / يوم عمل` })}
          ${kpi('إجمالي الاستمارة', num(grandTotal()), { icon: 'chart', tone: 'primary' })}
          ${kpi('مراجعون بنتائج غير طبيعية', num(abnVisits), { icon: 'alert', tone: abnVisits ? 'danger' : '', sub: v.length ? `${Math.round(abnVisits / v.length * 100)}%` : '' })}
          ${kpi('نسبة المصادقة', v.length ? `${Math.round(verified / v.length * 100)}%` : '—', { icon: 'checkCircle', sub: `${num(verified)} من ${num(v.length)}` })}
        </div>
        <div class="grid grid-2">
          <div class="card"><div class="card-head"><h3>عدد المراجعين يومياً</h3></div>${columnChart(series, { unit: 'مراجع' })}</div>
          <div class="card"><div class="card-head"><h3>عدد الفحوصات يومياً</h3></div>${columnChart(testSeries, { unit: 'فحص' })}</div>
        </div>
        <div class="grid grid-3">
          <div class="card"><div class="card-head"><h3>الفحوصات الأكثر طلباً</h3></div>${barList(counts.map(c => ({ label: testLabel(c.key), value: c.total, sub: c.abnormal ? `غير طبيعي ${c.abnormal}` : '' })), { limit: 12 })}</div>
          <div class="card"><div class="card-head"><h3>حسب الأقسام</h3></div>${barList(groupTotals, { limit: 10 })}
            <div class="card-head mt"><h3>الفئات العمرية</h3></div>${barList(ages.groups, { limit: 10 })}</div>
          <div class="card"><div class="card-head"><h3>الإحالة حسب الطبيب</h3></div>${barList([...doctors.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value), { limit: 10 })}</div>
        </div>
        <div class="card"><div class="card-head"><h3>تفاصيل الفحوصات</h3></div>
          ${counts.length ? html`<div class="table-wrap"><table class="table compact"><thead><tr><th>الفحص</th><th>القسم</th><th>الرمز</th><th>العدد</th><th>ذكور</th><th>إناث</th><th>بنتيجة</th><th>غير طبيعي</th><th>نسبة غير الطبيعي</th></tr></thead>
          <tbody>${counts.map(c => { const t = getTest(c.key) || {}; return html`<tr><td><b>${testLabel(c.key)}</b></td><td>${(GROUPS.find(g => g.key === t.group) || {}).label || ''}</td><td>${t.stat || '—'}</td><td><b>${num(c.total)}</b></td><td>${num(c.M)}</td><td>${num(c.F)}</td><td>${num(c.withResult)}</td><td>${num(c.abnormal)}</td><td>${c.withResult ? Math.round(c.abnormal / c.withResult * 100) + '%' : '—'}</td></tr>`; })}</tbody></table></div>` : emptyState('لا توجد بيانات لهذا الشهر', '', 'chart')}
        </div>`);

      body.querySelector('#csv').onclick = () => {
        downloadCSV(`التحليل الشهري ${ym}`, [['الفحص', 'الرمز', 'العدد', 'ذكور', 'إناث', 'بنتيجة', 'غير طبيعي'], ...counts.map(c => [testLabel(c.key), (getTest(c.key) || {}).stat || '', c.total, c.M, c.F, c.withResult, c.abnormal]), [], ['اليوم', 'المراجعون', 'الفحوصات'], ...series.map((d, i) => [d.date, d.value, testSeries[i].value])]);
      };
      body.querySelector('#print').onclick = () => {
        printDoc(html`<div class="p-page">${printHeader('التقرير الشهري للمختبر', `${MONTHS[m - 1]} ${y}`)}
          <table class="p-kpis"><tr><td><b>${num(v.length)}</b><span>مراجع</span></td><td><b>${num(male)}</b><span>ذكور</span></td><td><b>${num(female)}</b><span>إناث</span></td>
            <td><b>${num(totalTests)}</b><span>فحص للمراجعين</span></td><td><b>${num(data.malaria.length)}</b><span>شريحة ملاريا</span></td><td><b>${num(data.newborn.length)}</b><span>غربلة</span></td><td><b>${num(data.prenatal.length)}</b><span>حامل (فيروسات)</span></td><td><b>${num(grandTotal())}</b><span>إجمالي الفحوصات</span></td></tr></table>
          <h3 class="p-h3">الفحوصات حسب النوع</h3>
          <table class="p-table"><thead><tr><th>الفحص</th><th>الرمز</th><th>العدد</th><th>ذكور</th><th>إناث</th><th>غير طبيعي</th></tr></thead>
          <tbody>${counts.map(c => html`<tr><td>${testLabel(c.key)}</td><td>${(getTest(c.key) || {}).stat || ''}</td><td><b>${c.total}</b></td><td>${c.M}</td><td>${c.F}</td><td>${c.abnormal}</td></tr>`)}</tbody></table>
          <h3 class="p-h3">الفئات العمرية للمراجعين</h3>
          <table class="p-table"><thead><tr>${ages.groups.map(g => html`<th>${g.label}</th>`)}</tr></thead><tbody><tr>${ages.groups.map(g => html`<td>${g.value}</td>`)}</tr></tbody></table>
          <h3 class="p-h3">المراجعون والفحوصات يومياً</h3>
          <table class="p-table p-daily"><thead><tr><th>اليوم</th>${series.map(d => html`<th>${d.label}</th>`)}</tr></thead><tbody>
            <tr><th>مراجعون</th>${series.map(d => html`<td>${d.value || ''}</td>`)}</tr><tr><th>فحوصات</th>${testSeries.map(d => html`<td>${d.value || ''}</td>`)}</tr></tbody></table>
          ${printFooter({ signatures: [{ label: 'منظم التقرير', name: s.organizer }, { label: 'مسؤول المختبر', name: s.labHead }, { label: 'مدير المؤسسة الصحية', name: s.manager }] })}</div>`);
        audit('print', 'visits', ym, 'طباعة التقرير الشهري');
      };
    }

    // =========================== الوحدات ===========================
    function drawUnits() {
      const mal = data.malaria, pre = data.prenatal, nb = data.newborn;
      const malBy = MALARIA_RESULTS.map(r => ({ label: r, value: mal.filter(x => x.result === r).length }));
      const malPending = mal.filter(x => !x.result).length;
      const pos = positivity(pre);
      const nbType = NB_SAMPLE_TYPES.map(t => ({ label: t, value: nb.filter(x => x.sampleType === t).length }));
      const nbStatus = NB_STATUS.map(t => ({ label: t, value: nb.filter(x => x.status === t).length }));
      const nbSex = [{ label: 'ذكور', value: nb.filter(x => x.sex === 'M').length }, { label: 'إناث', value: nb.filter(x => x.sex === 'F').length }];
      const nbPrem = nb.filter(x => x.premature === 'yes').length;
      const ageVals = nb.map(x => x.ageDays).filter(x => x !== '' && x != null).map(Number);
      body.innerHTML = String(html`
        <div class="grid grid-3">
          <div class="card"><div class="card-head"><h3>${icon('bug')} الملاريا</h3><span class="muted">رمز ${specialStatCode('malaria')}</span></div>
            <div class="big-num">${num(mal.length)} <small>شريحة</small></div>
            ${barList([...malBy, { label: 'قيد الفحص', value: malPending }], { limit: 10 })}
            <a class="btn btn-ghost btn-sm" href="#/registers?type=malaria&from=${from}&to=${to}">${icon('print')} طباعة سجل الشهر</a></div>
          <div class="card"><div class="card-head"><h3>${icon('shield')} فيروسات الحوامل</h3></div>
            <div class="big-num">${num(pre.length)} <small>حامل</small></div>
            <table class="table compact"><thead><tr><th>الفحص</th><th>أُجري</th><th>موجب</th><th>انتظار</th></tr></thead>
              <tbody>${pos.map(p => html`<tr><td><b>${p.label}</b></td><td>${num(p.done)}</td><td>${p.pos ? html`<span class="flag flag-a">${p.pos}</span>` : '0'}</td><td>${num(p.pending)}</td></tr>`)}</tbody></table>
            <a class="btn btn-ghost btn-sm" href="#/registers?type=prenatal&from=${from}&to=${to}">${icon('print')} طباعة سجل الشهر</a></div>
          <div class="card"><div class="card-head"><h3>${icon('baby')} غربلة حديثي الولادة</h3><span class="muted">رمز ${specialStatCode('newborn')}</span></div>
            <div class="big-num">${num(nb.length)} <small>عينة</small></div>
            <div class="muted">خدّج: ${num(nbPrem)} — متوسط العمر عند السحب: ${ageVals.length ? (ageVals.reduce((a, b) => a + b, 0) / ageVals.length).toFixed(1) : '—'} يوم</div>
            ${barList(nbSex)}${barList(nbType)}${barList(nbStatus)}
            <a class="btn btn-ghost btn-sm" href="#/registers?type=newborn&from=${from}&to=${to}">${icon('print')} طباعة سجل الشهر</a></div>
        </div>
        ${mal.some(x => x.result && x.result !== 'Negative') || pre.some(r => Object.values(r.tests || {}).includes('Positive')) ? html`
        <div class="card"><div class="card-head"><h3>${icon('alert')} الحالات الموجبة (للمتابعة والتبليغ)</h3></div>
          <table class="table compact"><thead><tr><th>السجل</th><th>الاسم</th><th>العمر/الجنس</th><th>النتيجة</th><th>التاريخ</th><th>العنوان / الهاتف</th></tr></thead><tbody>
          ${mal.filter(x => x.result && x.result !== 'Negative').map(x => html`<tr><td>ملاريا</td><td>${x.name}</td><td>${x.age} ${sexLabel(x.sex)}</td><td><span class="flag flag-a">${x.result}</span></td><td>${fmtDate(x.date)}</td><td>${x.address || ''}</td></tr>`)}
          ${pre.filter(r => Object.values(r.tests || {}).includes('Positive')).map(r => html`<tr><td>فيروسات الحوامل</td><td>${r.name}</td><td>${r.age}</td><td><span class="flag flag-a">${Object.entries(r.tests).filter(([, v]) => v === 'Positive').map(([k]) => k.toUpperCase()).join('، ')}</span></td><td>${fmtDate(r.date)}</td><td dir="ltr">${r.phone || ''}</td></tr>`)}
          </tbody></table></div>` : ''}`);
    }

    if (tab === 'analysis') drawAnalysis(); else if (tab === 'units') drawUnits(); else drawForm();
    return () => setLeaveGuard(null);
  }
};

