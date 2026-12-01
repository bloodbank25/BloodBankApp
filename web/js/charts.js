// =====================================================================
//  رسوم بيانية خفيفة (SVG/HTML) – سلسلة واحدة، لون واحد، تلميح عند المرور
// =====================================================================

import { html, raw, esc, num, fmtDate } from './ui.js';

function niceMax(v) {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** أعمدة رأسية: data = [{label, value, date?}] */
export function columnChart(data, { height = 190, unit = '', emptyText = 'لا توجد بيانات' } = {}) {
  if (!data.length || data.every(d => !d.value)) return html`<div class="chart-empty">${emptyText}</div>`;
  const W = Math.max(320, data.length * 22), H = height, padL = 30, padB = 22, padT = 14;
  const max = niceMax(Math.max(...data.map(d => d.value)));
  const iw = W - padL - 6, ih = H - padB - padT;
  const bw = iw / data.length;
  const barW = Math.max(4, Math.min(28, bw - 4));
  const ticks = [0, max / 2, max];
  const every = data.length > 20 ? Math.ceil(data.length / 12) : 1;
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="رسم بياني">`;
  for (const t of ticks) {
    const y = padT + ih - (t / max) * ih;
    svg += `<line x1="${padL}" x2="${W - 4}" y1="${y}" y2="${y}" class="grid"/><text x="${padL - 6}" y="${y + 4}" class="axis" text-anchor="end">${num(t)}</text>`;
  }
  data.forEach((d, i) => {
    const h = max ? (d.value / max) * ih : 0;
    const x = padL + i * bw + (bw - barW) / 2;
    const y = padT + ih - h;
    const tip = `${d.date ? fmtDate(d.date) : d.label}: ${num(d.value)}${unit ? ' ' + unit : ''}`;
    svg += `<g class="bar-g" data-tip="${esc(tip)}"><rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih}" class="hit"/>`;
    if (h > 0) {
      const r = Math.min(4, barW / 2, h);
      svg += `<path class="bar" d="M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z"/>`;
    }
    svg += `</g>`;
    if (i % every === 0) svg += `<text x="${x + barW / 2}" y="${H - 6}" class="axis" text-anchor="middle">${esc(d.label)}</text>`;
    if (d === peak && d.value > 0) svg += `<text x="${x + barW / 2}" y="${y - 4}" class="peak" text-anchor="middle">${num(d.value)}</text>`;
  });
  svg += `<line x1="${padL}" x2="${W - 4}" y1="${padT + ih}" y2="${padT + ih}" class="baseline"/></svg>`;
  return html`<div class="chart-wrap">${raw(svg)}</div>`;
}

/** أشرطة أفقية (للترتيب): data = [{label, value, sub?}] */
export function barList(data, { max: forcedMax, emptyText = 'لا توجد بيانات', limit = 10 } = {}) {
  const rows = data.slice(0, limit);
  if (!rows.length) return html`<div class="chart-empty">${emptyText}</div>`;
  const max = forcedMax || Math.max(...rows.map(d => d.value)) || 1;
  return html`<div class="barlist">${rows.map(d => html`
    <div class="barlist-row" data-tip="${d.label}: ${num(d.value)}${d.sub ? ' — ' + d.sub : ''}">
      <div class="barlist-label">${d.label}</div>
      <div class="barlist-track"><div class="barlist-fill" style="width:${raw(((d.value / max) * 100).toFixed(1))}%"></div></div>
      <div class="barlist-val">${num(d.value)}</div>
    </div>`)}</div>`;
}
