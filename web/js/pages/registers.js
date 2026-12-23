import { html, raw, icon, todayISO, fmtDate, sexLabel, ageText, downloadCSV, num, emptyState } from '../ui.js';
import { store, settings, audit } from '../core.js';
import { getTest, resultText, flagFor, fieldIsAbnormal, PRENATAL_TESTS, testLabel } from '../catalog.js';
import { sortByCreated } from '../stats.js';
import { printDoc, printHeader, printFooter } from '../print.js';
import { ageDays } from './newborn.js';

// ---------- أدوات الأعمدة ----------
const val = (v, k) => {
  const t = getTest(k);
  const r = (v.results || {})[k];
  if (!(v.tests || []).includes(k)) return { text: '' };
  const text = t ? resultText(t, r) : '';
  return { text: text || '…', abn: !!(t && flagFor(t, r, v)) };
};
const fieldVal = (v, k, fk) => {
  if (!(v.tests || []).includes(k)) return { text: '' };
  const t = getTest(k);
  const r = (v.results || {})[k] || {};
  const f = t && t.fields.find(x => x.key === fk);
  return { text: r[fk] || '…', abn: !!(f && fieldIsAbnormal(f, r[fk], v)) };
};
const col = (h, fn, group) => ({ h, fn, group });
const tcol = (h, k, group) => col(h, v => val(v, k), group);

const BASE_COLS = (withFamily = true) => [
  col('اسم المريض', v => ({ text: v.patientName, cls: 'name' })),
  ...(withFamily ? [col('رقم الأسرة', v => ({ text: v.familyNo || '' }))] : []),
  col('العمر', v => ({ text: ageText(v.age, v.ageUnit) })),
  col('الجنس', v => ({ text: sexLabel(v.sex) }))
];

const BLOOD_KEYS = ['bsug', 'fbs', 'burea', 'scr', 'ua', 'chol', 'tg', 'hdl', 'tsb', 'hb', 'wbc', 'esr', 'bg', 'pcv', 'crp', 'asot', 'rf', 'vdrl', 'hcg'];
const OTHERS_KEYS = ['widal', 'rose', 'zn', 'klb', 'gram', 'kalazar', 'sgot', 'sgpt', 'alp', 'na', 'k'];
const URINE_KEYS = ['gue', 'pt'];
const STOOL_KEYS = ['gse', 'fob', 'hpag'];
const isExtra = k => !STOOL_KEYS.includes(k) && !BLOOD_KEYS.includes(k) && !OTHERS_KEYS.includes(k) && !URINE_KEYS.includes(k);

const TYPES = {
  daily: {
    title: 'السجل اليومي للمراجعين', coll: 'visits',
    cols: () => [
      col('الاسم', v => ({ text: v.patientName, cls: 'name' })),
      col('العمر', v => ({ text: ageText(v.age, v.ageUnit) })),
      col('الجنس', v => ({ text: sexLabel(v.sex) })),
      col('اسم الفحص', v => ({ text: (v.tests || []).map(k => k === 'other' ? (v.otherTestName || 'Other') : testLabel(k)).join(' + ') })),
      col('اسم الطبيب', v => ({ text: v.doctor || '' })),
      col('اسم الفاحص', v => ({ text: v.resultsByName || '' }))
    ]
  },
  blood: {
    title: 'سجلات المختبر / سجل فحص نماذج الدم', coll: 'visits', filter: v => (v.tests || []).some(k => BLOOD_KEYS.includes(k)),
    cols: () => [
      ...BASE_COLS(),
      tcol('B.Sug', 'bsug'), tcol('FBS', 'fbs'), tcol('B.Urea', 'burea'), tcol('S.Cr', 'scr'), tcol('U.A', 'ua'), tcol('Chol', 'chol'), tcol('Tri G', 'tg'),
      tcol('HDL', 'hdl'), tcol('T.S.B', 'tsb'), tcol('Hb', 'hb'), tcol('WBC count', 'wbc'), tcol('ESR', 'esr'),
      col('ABO', v => fieldVal(v, 'bg', 'abo'), 'BG'), col('RH', v => fieldVal(v, 'bg', 'rh'), 'BG'),
      tcol('PCV', 'pcv'), tcol('CRP', 'crp'), tcol('ASOT', 'asot'), tcol('RF', 'rf'), tcol('VDRL', 'vdrl'), tcol('HCG For preg', 'hcg')
    ]
  },
  blood2: {
    title: 'سجل فحص نماذج الدم (2) – Widal والفحوصات الأخرى', coll: 'visits', filter: v => (v.tests || []).some(k => OTHERS_KEYS.includes(k) || isExtra(k)),
    cols: () => [
      col('اسم المريض', v => ({ text: v.patientName, cls: 'name' })),
      ...['to', 'th', 'ao', 'ah', 'bo', 'bh'].map(f => col(f.toUpperCase(), v => fieldVal(v, 'widal', f), 'Widal test')),
      tcol('Rose Bengal', 'rose'), tcol('Z-N stain', 'zn'), tcol('KLB - Stain', 'klb'), tcol('Gram stain', 'gram'), tcol('Kalazar', 'kalazar'),
      tcol('SGOT', 'sgot', 'Optional'), tcol('SGPT', 'sgpt', 'Optional'), tcol('AL. PH', 'alp', 'Optional'), tcol('Na', 'na', 'Optional'), tcol('K', 'k', 'Optional'),
      col('Others', v => {
        const parts = (v.tests || []).filter(k => isExtra(k)).map(k => {
          const t = getTest(k); const r = (v.results || {})[k];
          const name = k === 'other' ? (v.otherTestName || 'Other') : (t ? t.name : k);
          return `${name}: ${t ? (resultText(t, r) || '…') : ''}`;
        });
        return { text: parts.join(' | '), cls: 'wide' };
      })
    ]
  },
  urine: {
    title: 'سجلات المختبر / سجل فحص الإدرار', coll: 'visits', filter: v => (v.tests || []).some(k => URINE_KEYS.includes(k)),
    cols: () => [
      ...BASE_COLS(false),
      ...[['app', 'Appearance'], ['col', 'Colour'], ['react', 'Reaction'], ['sg', 'SP. GR'], ['alb', 'Albumin'], ['sugar', 'Sugar'], ['bile', 'Bile Pigment']].map(([k, h]) => col(h, v => fieldVal(v, 'gue', k), 'GUE')),
      ...[['pus', 'Pus Cell'], ['rbc', 'RBCs'], ['muc', 'Mucous'], ['cast', 'Casts'], ['cry', 'Crystals'], ['epi', 'Epithelial Cell'], ['oth', 'Others']].map(([k, h]) => col(h, v => fieldVal(v, 'gue', k), 'Deposit')),
      col('Bilharzia Ova', v => fieldVal(v, 'gue', 'bilh')),
      tcol('PT', 'pt')
    ]
  },
  stool: {
    title: 'سجل فحص الخروج (GSE)', coll: 'visits', filter: v => (v.tests || []).some(k => STOOL_KEYS.includes(k)),
    cols: () => [
      ...BASE_COLS(),
      ...[['col', 'Colour'], ['cons', 'Consistency'], ['pus', 'Pus Cell'], ['rbc', 'RBCs'], ['ova', 'Ova / Cyst'], ['oth', 'Others']].map(([k, h]) => col(h, v => fieldVal(v, 'gse', k), 'GSE')),
      tcol('Occult blood', 'fob'), tcol('H.pylori Ag', 'hpag')
    ]
  },
  malaria: {
    title: 'سجلات المختبر / سجل فحص الملاريا', coll: 'malaria',
    cols: () => [
      col('رقم الأسرة', r => ({ text: r.familyNo || '' })),
      col('الاسم الثلاثي', r => ({ text: r.name, cls: 'name' })),
      col('العمر', r => ({ text: ageText(r.age, r.ageUnit) })),
      col('الجنس', r => ({ text: sexLabel(r.sex) })),
      col('رقم الشريحة', r => ({ text: r.slideNo || '' })),
      col('تاريخ أخذ الشريحة', r => ({ text: fmtDate(r.slideDate || r.date) })),
      col('العنوان', r => ({ text: r.address || '', cls: 'wide' })),
      col('النتيجة', r => ({ text: r.result || 'قيد الفحص', abn: !!r.result && r.result !== 'Negative' })),
      col('الملاحظات', r => ({ text: r.notes || '' }))
    ]
  },
  prenatal: {
    title: 'سجل فيروسات الحوامل', coll: 'prenatal',
    cols: () => [
      col('الاسم الثلاثي', r => ({ text: r.name, cls: 'name' })),
      col('العمر', r => ({ text: r.age || '' })),
      col('الجنس', () => ({ text: 'أنثى' })),
      col('الحالة الزوجية', r => ({ text: r.marital || '' })),
      col('هل يوجد حمل', r => ({ text: r.pregnant === 'yes' ? 'نعم' : r.pregnant === 'no' ? 'لا' : '' })),
      col('العنوان الكامل', r => ({ text: r.address || '', cls: 'wide' })),
      col('رقم الهاتف', r => ({ text: r.phone || '' })),
      ...PRENATAL_TESTS.map(t => col(t.label, r => { const x = (r.tests || {})[t.key]; return { text: x === 'pending' ? 'انتظار' : (x || ''), abn: x === 'Positive' }; })),
      col('الملاحظات', r => ({ text: [r.fileNo && 'ملف ' + r.fileNo, r.notes].filter(Boolean).join(' – ') }))
    ]
  },
  newborn: {
    title: 'سجل الغربلة – البرنامج الوطني لغربلة حديثي الولادة', coll: 'newborn',
    cols: () => [
      col('رقم ملف الرعاية أو طب الأسرة', r => ({ text: r.careFileNo || '' })),
      col('اسم الطفل الرباعي', r => ({ text: r.childName, cls: 'name' })),
      col('اسم الأم', r => ({ text: r.motherName || '' })),
      col('جنس الطفل', r => ({ text: sexLabel(r.sex) })),
      col('العمر بالأيام', r => ({ text: String(ageDays(r)) })),
      col('تاريخ الولادة', r => ({ text: fmtDate(r.birthDate) })),
      col('نوع الرضاعة', r => ({ text: r.feeding || '' })),
      col('رقم الموبايل', r => ({ text: [r.mobile1, r.mobile2].filter(Boolean).join(' / ') })),
      col('العنوان مع أقرب نقطة دالة', r => ({ text: [r.mahalla && 'محلة ' + r.mahalla, r.zuqaq && 'ز ' + r.zuqaq, r.dar && 'د ' + r.dar, r.landmark].filter(Boolean).join(' – '), cls: 'wide' })),
      col('رقم البطاقة', r => ({ text: r.cardSN || '' })),
      col('نوع العينة', r => ({ text: (r.sampleType || '').replace('عينة ', '') })),
      col('تاريخ السحب', r => ({ text: fmtDate(r.collectionDate || r.date) })),
      col('الحالة / النتيجة', r => ({ text: r.status || '', abn: /غير طبيعية|مرفوضة/.test(r.status || '') }))
    ]
  }
};

const TYPE_ORDER = [
  ['daily', 'السجل اليومي'], ['blood', 'نماذج الدم (1)'], ['blood2', 'نماذج الدم (2) Widal والأخرى'], ['urine', 'الإدرار'],
  ['stool', 'الخروج'], ['malaria', 'الملاريا'], ['prenatal', 'فيروسات الحوامل'], ['newborn', 'غربلة حديثي الولادة']
];

function buildTable(type, rows, multiDay) {
  const cols = TYPES[type].cols();
  const allCols = [col('ت', (r, i) => ({ text: String(i + 1) })), ...(multiDay ? [col('التاريخ', r => ({ text: fmtDate(r.date) }))] : []), ...cols];
  const hasGroups = allCols.some(c => c.group);
  // صف العناوين المجمّعة
  let head1 = '', head2 = '';
  if (hasGroups) {
    for (let i = 0; i < allCols.length;) {
      const c = allCols[i];
      if (!c.group) { head1 += `<th rowspan="2">${html`${c.h}`}</th>`; i++; continue; }
      let span = 0; while (allCols[i + span] && allCols[i + span].group === c.group) span++;
      head1 += `<th colspan="${span}">${html`${c.group}`}</th>`;
      for (let j = 0; j < span; j++) head2 += `<th>${html`${allCols[i + j].h}`}</th>`;
      i += span;
    }
  } else head1 = allCols.map(c => `<th>${html`${c.h}`}</th>`).join('');
  const body = rows.map((r, i) => '<tr>' + allCols.map(c => {
    const x = c.fn(r, i) || { text: '' };
    return `<td class="${x.cls || ''} ${x.abn ? 'abn' : ''}">${html`${x.text}`}</td>`;
  }).join('') + '</tr>').join('');
  const csv = [allCols.map(c => c.group ? `${c.group} ${c.h}` : c.h), ...rows.map((r, i) => allCols.map(c => (c.fn(r, i) || {}).text || ''))];
  return { html: `<table class="reg-table"><thead><tr>${head1}</tr>${head2 ? `<tr>${head2}</tr>` : ''}</thead><tbody>${body}</tbody></table>`, csv };
}

export default {
  title: 'السجلات الورقية للطباعة',
  async render(el, { params, navigate }) {
    const type = TYPES[params.get('type')] ? params.get('type') : 'daily';
    const from = params.get('from') || todayISO();
    const to = params.get('to') || from;
    const def = TYPES[type];
    let rows = sortByCreated(await store.query(def.coll, { from, to }));
    if (def.filter) rows = rows.filter(def.filter);
    const multiDay = from !== to;
    const table = buildTable(type, rows, multiDay);
    const s = settings();
    const period = multiDay ? `للفترة من ${fmtDate(from)} إلى ${fmtDate(to)}` : `التاريخ: ${fmtDate(from)}`;

    el.innerHTML = String(html`
      <div class="card">
        <div class="reg-tabs">${TYPE_ORDER.map(([k, l]) => html`<button type="button" class="reg-tab ${k === type ? 'active' : ''}" data-type="${k}">${l}</button>`)}</div>
        <div class="toolbar wrap">
          <label class="field field-inline"><span>من</span><input type="date" id="from" value="${from}" max="${todayISO()}"></label>
          <label class="field field-inline"><span>إلى</span><input type="date" id="to" value="${to}" max="${todayISO()}"></label>
          <button class="btn btn-ghost btn-sm" id="this-month">هذا الشهر</button>
          <span class="spacer"></span>
          <button class="btn btn-ghost" id="csv">${icon('download')} تصدير Excel</button>
          <button class="btn btn-primary" id="print" data-print>${icon('print')} طباعة</button>
        </div>
      </div>
      <div class="card reg-preview">
        <div class="reg-title"><h3>${def.title}</h3><span class="muted">${s.center} — ${period} — ${num(rows.length)} سجل</span></div>
        ${rows.length ? html`<div class="table-wrap">${raw(table.html)}</div>` : emptyState('لا توجد سجلات في هذه الفترة', '', 'book')}
      </div>`);

    const go = p => navigate(`registers?type=${p.type || type}&from=${p.from || from}&to=${p.to || to}`);
    el.querySelectorAll('[data-type]').forEach(b => b.onclick = () => go({ type: b.dataset.type }));
    el.querySelector('#from').onchange = e => { const f = e.target.value; if (f) go({ from: f, to: to < f ? f : to }); };
    el.querySelector('#to').onchange = e => { const t = e.target.value; if (t) go({ to: t, from: from > t ? t : from }); };
    el.querySelector('#this-month').onclick = () => { const m = todayISO().slice(0, 7); go({ from: m + '-01', to: todayISO() }); };
    el.querySelector('#csv').onclick = () => { downloadCSV(`${def.title.split('/').pop().trim()} ${from}${multiDay ? '_' + to : ''}`, table.csv); audit('export', def.coll, '', def.title); };
    el.querySelector('#print').onclick = () => {
      if (!rows.length) return;
      printDoc(html`<div class="p-page p-landscape">${printHeader(def.title, period)}${raw(table.html)}
        ${printFooter({ signatures: [{ label: 'منظم السجل', name: '' }, { label: 'مسؤول المختبر', name: s.labHead }] })}</div>`, { orientation: 'landscape' });
      audit('print', def.coll, '', def.title);
    };
  }
};
