// =====================================================================
//  الإحصاءات: حالة المراجع، عدّ الفحوصات، الاستمارة الشهرية الرسمية
// =====================================================================

import { getTest, hasResult, isComplete, flagFor, specialStatCode, STAT_INDEX, PRENATAL_TESTS, testLabel } from './catalog.js';
import { addDays, parseISO } from './ui.js';

export const STATUS = {
  pending:  { label: 'بانتظار النتائج', cls: 'st-pending' },
  partial:  { label: 'نتائج جزئية',     cls: 'st-partial' },
  done:     { label: 'مكتمل',           cls: 'st-done' },
  verified: { label: 'مُصادق',          cls: 'st-verified' }
};

/** فحوصات يشملها CBC أصلاً */
export const IN_CBC = ['hb', 'pcv', 'wbc', 'plt'];

export function visitStatus(v) {
  const tests = v.tests || [];
  const res = v.results || {};
  const any = tests.some(k => hasResult(res[k]));
  if (!tests.length || !any) return 'pending';
  if (!tests.every(k => isComplete(k, res[k]))) return 'partial';
  return v.verified ? 'verified' : 'done';
}

export function visitAbnormalCount(v) {
  let n = 0;
  for (const k of v.tests || []) {
    const f = flagFor(getTest(k), (v.results || {})[k], v);
    if (f) n++;
  }
  return n;
}

/** ترتيب السجلات حسب وقت الإنشاء وإضافة التسلسل اليومي */
export function sortByCreated(rows) {
  return [...rows].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
}

export function testCounts(visits) {
  const m = new Map();
  for (const v of visits) {
    for (const k of v.tests || []) {
      const e = m.get(k) || { key: k, total: 0, abnormal: 0, M: 0, F: 0, withResult: 0 };
      e.total++;
      if (v.sex === 'M') e.M++; else if (v.sex === 'F') e.F++;
      const val = (v.results || {})[k];
      if (hasResult(val)) { e.withResult++; if (flagFor(getTest(k), val, v)) e.abnormal++; }
      m.set(k, e);
    }
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

export function ageYears(v) {
  const a = parseFloat(v.age);
  if (isNaN(a)) return null;
  if (v.ageUnit === 'm') return a / 12;
  if (v.ageUnit === 'd') return a / 365;
  return a;
}

export const AGE_GROUPS = [
  { label: 'أقل من سنة', test: a => a < 1 },
  { label: '1 – 4', test: a => a >= 1 && a < 5 },
  { label: '5 – 14', test: a => a >= 5 && a < 15 },
  { label: '15 – 44', test: a => a >= 15 && a < 45 },
  { label: '45 – 64', test: a => a >= 45 && a < 65 },
  { label: '65 فأكثر', test: a => a >= 65 }
];

export function ageGroupCounts(rows) {
  const out = AGE_GROUPS.map(g => ({ label: g.label, value: 0 }));
  let unknown = 0;
  for (const r of rows) {
    const a = ageYears(r);
    if (a == null) { unknown++; continue; }
    const i = AGE_GROUPS.findIndex(g => g.test(a));
    if (i >= 0) out[i].value++;
  }
  return { groups: out, unknown };
}

export function dailySeries(rows, from, to, valueFn = () => 1) {
  const map = new Map();
  for (let d = from; d <= to; d = addDays(d, 1)) map.set(d, 0);
  for (const r of rows) if (map.has(r.date)) map.set(r.date, map.get(r.date) + valueFn(r));
  return [...map.entries()].map(([date, value]) => ({ date, label: String(parseISO(date).getDate()), value }));
}

/**
 * حساب الاستمارة الإحصائية الشهرية
 * يُحتسب الفحص المُنجز فقط (له نتيجة). all = true: يُحتسب كل فحص مطلوب حتى دون إدخال نتيجته.
 * يعيد { counts: Map(code → {opd, ipd}), uncoded: [{name, opd, ipd}], notDone: عدد المطلوب غير المنجز, overlap: فحوصات مكررة ضمن CBC }
 */
export function computeStatForm({ visits = [], malaria = [], prenatal = [], newborn = [] }, { all = false } = {}) {
  let notDone = 0, overlap = 0;
  const counted = done => { if (!done) notDone++; return done || all; };
  const counts = new Map();
  const uncoded = new Map();
  const add = (code, name, ipd) => {
    if (code && STAT_INDEX.has(code)) {
      const e = counts.get(code) || { opd: 0, ipd: 0 };
      ipd ? e.ipd++ : e.opd++;
      counts.set(code, e);
    } else {
      const e = uncoded.get(name) || { name, opd: 0, ipd: 0 };
      ipd ? e.ipd++ : e.opd++;
      uncoded.set(name, e);
    }
  };
  for (const v of visits) {
    const ipd = v.patientType === 'ipd';
    const tests = v.tests || [];
    if (tests.includes('cbc')) overlap += tests.filter(k => IN_CBC.includes(k)).length;
    for (const k of tests) {
      if (!counted(hasResult((v.results || {})[k]))) continue;
      const t = getTest(k);
      const name = k === 'other' ? `${(v.results || {}).otherName || v.otherTestName || 'فحص آخر'}` : testLabel(k);
      add(t ? t.stat : '', name, ipd);
    }
  }
  for (const r of malaria) if (counted(!!r.result)) add(specialStatCode('malaria'), 'Malaria B.film', false);
  for (const r of newborn) add(specialStatCode('newborn'), 'غربلة حديثي الولادة', false);
  for (const r of prenatal) {
    for (const t of PRENATAL_TESTS) {
      const val = (r.tests || {})[t.key];
      if (val && counted(val !== 'pending')) add(specialStatCode('prenatal_' + t.key), `${t.label} (فيروسات الحوامل)`, false);
    }
  }
  return { counts, uncoded: [...uncoded.values()].sort((a, b) => (b.opd + b.ipd) - (a.opd + a.ipd)), notDone, overlap };
}

export function positivity(prenatal) {
  return PRENATAL_TESTS.map(t => {
    let done = 0, pos = 0, pending = 0;
    for (const r of prenatal) {
      const v = (r.tests || {})[t.key];
      if (!v) continue;
      if (v === 'pending') { pending++; continue; }
      done++;
      if (v === 'Positive') pos++;
    }
    return { ...t, done, pos, pending };
  });
}
