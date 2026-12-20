// Graphiques SVG sobres, dans la palette (noir doux, taupe, beige).
import { state } from '../store.js';
import { todayKey, addDays } from '../srs.js';
import { weekStart } from '../schedule.js';
import { lang } from '../i18n.js';

const PRODUCTIVE = new Set(['flash-fr', 'mcq-fr', 'definition', 'cloze', 'use']);

function firstActiveDate(w) {
  const h = (w.history || []).find(x => x.ok && PRODUCTIVE.has(x.t));
  if (h) return todayKey(new Date(h.d));
  return w.produced ? (w.srs.last || w.addedAt) : null;
}

function shortDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang() === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' });
}
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang() === 'en' ? 'en-US' : 'fr-FR', { month: 'short' });
}

// Cumul des mots découverts et du vocabulaire actif, par semaine ou par mois.
export function growthSeries(n = 8, unit = 'week') {
  const words = [...state.words.values()];
  const active = words.map(firstActiveDate);
  const points = [];
  if (unit === 'week') {
    let start = addDays(weekStart(), -7 * (n - 1));
    for (let i = 0; i < n; i++) {
      const end = addDays(start, 6);
      points.push({ label: shortDate(start), a: words.filter(w => w.addedAt <= end).length, b: active.filter(d => d && d <= end).length });
      start = addDays(start, 7);
    }
  } else {
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const end = todayKey(d);
      points.push({ label: monthLabel(end), a: words.filter(w => w.addedAt <= end).length, b: active.filter(x => x && x <= end).length });
    }
  }
  return points;
}

export function activitySeries(n = 8, unit = 'week', field = 'reviews') {
  const out = [];
  if (unit === 'week') {
    let start = addDays(weekStart(), -7 * (n - 1));
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let d = 0; d < 7; d++) sum += (state.log[addDays(start, d)] || {})[field] || 0;
      out.push({ label: shortDate(start), v: sum });
      start = addDays(start, 7);
    }
  } else {
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const prefix = todayKey(m).slice(0, 7);
      let sum = 0;
      Object.entries(state.log).forEach(([k, v]) => { if (k.startsWith(prefix)) sum += v[field] || 0; });
      out.push({ label: monthLabel(todayKey(m)), v: sum });
    }
  }
  return out;
}

export function lineChart(points, { height = 160 } = {}) {
  const W = 560, H = height, pl = 28, pr = 8, pt = 10, pb = 22;
  const max = Math.max(4, ...points.map(p => Math.max(p.a, p.b)));
  const x = i => pl + (points.length === 1 ? 0 : i * (W - pl - pr) / (points.length - 1));
  const y = v => pt + (H - pt - pb) * (1 - v / max);
  const path = key => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const area = `${path('a')} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const ticks = [0, Math.round(max / 2), max];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphique d'évolution">
    ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--chart-grid,#E8DFD2)" stroke-width="1"/><text x="${pl - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')}
    <path d="${area}" style="fill:var(--chart-area,#E8DFD2)" opacity=".55"/>
    <path d="${path('a')}" fill="none" style="stroke:var(--chart-a,#292722)" stroke-width="1.5"/>
    <path d="${path('b')}" fill="none" style="stroke:var(--chart-b,#A69A8A)" stroke-width="1.5" stroke-dasharray="4 3"/>
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.a)}" r="2.4" style="fill:var(--chart-a,#292722)"/>`).join('')}
    ${points.map((p, i) => (points.length <= 8 || i % 2 === 0) ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${p.label}</text>` : '').join('')}
  </svg>`;
}

export function barChart(points, { height = 150 } = {}) {
  const W = 560, H = height, pl = 28, pr = 8, pt = 10, pb = 22;
  const max = Math.max(4, ...points.map(p => p.v));
  const bw = (W - pl - pr) / points.length;
  const y = v => pt + (H - pt - pb) * (1 - v / max);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphique d'activité">
    ${[0, Math.round(max / 2), max].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--chart-grid,#E8DFD2)"/><text x="${pl - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')}
    ${points.map((p, i) => {
      const h = H - pb - y(p.v);
      return `<rect x="${pl + i * bw + bw * 0.28}" y="${y(p.v)}" width="${bw * 0.44}" height="${Math.max(0, h)}" rx="2" style="fill:${i === points.length - 1 ? 'var(--chart-a,#292722)' : 'var(--chart-b,#A69A8A)'}"/>
      ${(points.length <= 12 || i % 2 === 0) ? `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${p.label}</text>` : ''}`;
    }).join('')}
  </svg>`;
}

// Régularité : calendrier des 20 dernières semaines
export function heatmap(weeks = 20) {
  const start = addDays(weekStart(), -7 * (weeks - 1));
  const today = todayKey();
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const k = addDays(start, i);
    const e = state.log[k];
    const v = e ? (e.reviews || 0) + (e.sessions || 0) * 10 : 0;
    const l = k > today ? 'out' : v === 0 ? 0 : v < 10 ? 1 : v < 25 ? 2 : v < 50 ? 3 : 4;
    cells.push(l === 'out' ? `<i class="out"></i>` : `<i data-l="${l}" title="${k}"></i>`);
  }
  return `<div class="heat">${cells.join('')}</div>`;
}

export function streak() {
  let n = 0;
  let k = todayKey();
  if (!state.log[k]) k = addDays(k, -1);
  while (state.log[k] && (state.log[k].reviews || state.log[k].sessions)) { n++; k = addDays(k, -1); }
  return n;
}

export function activeDaysLast30() {
  let n = 0;
  for (let i = 0; i < 30; i++) { const e = state.log[addDays(todayKey(), -i)]; if (e && (e.reviews || e.sessions)) n++; }
  return n;
}
