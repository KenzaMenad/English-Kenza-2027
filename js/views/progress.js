import { state, wordsByStatus, dueWords } from '../store.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t } from '../i18n.js';
import { statusLabel } from '../ui.js';
import { growthSeries, activitySeries, lineChart, barChart, heatmap, streak, activeDaysLast30 } from './charts.js';
import { LEVELS, SKILLS } from '../content/placement.js';

let unit = 'week';

export function render(el) {
  el.classList.add('wide');
  const words = [...state.words.values()];
  const st = wordsByStatus();
  const total = words.length;
  const answers = words.reduce((a, w) => a + w.total, 0);
  const correct = words.reduce((a, w) => a + w.correct, 0);
  const rate = answers ? Math.round(correct / answers * 100) : null;
  const sessions = Object.keys(state.progress.completed).length;
  const active = words.filter(w => w.produced > 0).length;
  const n = unit === 'week' ? 10 : 6;
  const themes = {};
  words.forEach(w => { const x = (themes[w.theme] = themes[w.theme] || { n: 0, m: 0 }); x.n++; if (w.produced > 0 || w.srs.interval >= 14) x.m++; });
  const pl = state.settings.placement;

  el.innerHTML = `
    <div class="eyebrow">${t('Sans compétition, juste ton chemin')}</div>
    <h1>${t('Ma progression')}</h1>
    <div class="grid four section" style="margin-top:32px">
      <div class="card stat tone-auto"><div class="num">${total}</div><div class="label">${t('Mots découverts')}</div></div>
      <div class="card stat tone-auto"><div class="num">${st.mastered}</div><div class="label">${t('Mots maîtrisés')}</div></div>
      <div class="card stat tone-auto"><div class="num">${dueWords().length}</div><div class="label">${t('Mots à réviser')}</div></div>
      <div class="card stat tone-auto"><div class="num">${sessions}</div><div class="label">${t('Séances terminées')}</div></div>
      <div class="card stat tone-auto"><div class="num">${rate === null ? '—' : rate + '%'}</div><div class="label">${t('Taux de réussite')}</div></div>
      <div class="card stat tone-auto"><div class="num">${active}</div><div class="label">${t('Mots utilisés activement')}</div></div>
      <div class="card stat tone-auto"><div class="num">${activeDaysLast30()}</div><div class="label">${t('Jours actifs sur 30')}</div></div>
      <div class="card stat tone-auto"><div class="num">${streak()}</div><div class="label">${t('Jours consécutifs')}</div></div>
    </div>

    <div class="row between section" style="margin-top:40px">
      <div class="h2">${t('Évolution')}</div>
      <div class="segmented"><button data-unit="week" class="${unit === 'week' ? 'on' : ''}">${t('Semaines')}</button><button data-unit="month" class="${unit === 'month' ? 'on' : ''}">${t('Mois')}</button></div>
    </div>
    <div class="grid two" style="margin-top:16px">
      <div class="card tone-auto"><div class="eyebrow">${t('Vocabulaire passif → actif')}</div><div class="chart" style="margin-top:16px">${lineChart(growthSeries(n, unit))}</div>
        <div class="legend" style="margin-top:8px"><span><i style="background:var(--ink)"></i>${t('Mots découverts')}</span><span><i style="background:var(--taupe)"></i>${t('Vocabulaire actif (produit au moins une fois)')}</span></div></div>
      <div class="card tone-auto"><div class="eyebrow">${t('Réponses par')} ${unit === 'week' ? t('semaine') : t('mois')}</div><div class="chart" style="margin-top:16px">${barChart(activitySeries(n, unit))}</div></div>
    </div>

    <div class="grid two section" style="margin-top:16px">
      <div class="card tone-auto"><div class="eyebrow">${t('Régularité')}</div><div style="margin-top:16px">${heatmap(22)}</div>
        <div class="legend" style="margin-top:10px"><span>${t('Moins')}</span>${[0, 1, 2, 3, 4].map(l => `<span class="heat" style="display:inline-grid;grid-template-rows:1fr"><i data-l="${l}"></i></span>`).join('')}<span>${t('Plus')}</span></div></div>
      <div class="card tone-auto"><div class="eyebrow">${t('Niveau de maîtrise')}</div>
        <div class="bars-h" style="margin-top:12px">${['new', 'learning', 'review', 'mastered'].map(s => `<div class="bar"><span><span class="status-dot st-${s}"></span>${statusLabel(s)}</span><span class="track"><i style="width:${total ? st[s] / total * 100 : 0}%;${s === 'mastered' ? 'background:var(--ink)' : ''}"></i></span><span class="small" style="text-align:right">${st[s]}</span></div>`).join('')}</div>
      </div>
    </div>

    ${Object.keys(themes).length ? `<div class="card section" style="margin-top:16px"><div class="eyebrow">${t('Par thème : mots bien ancrés')}</div>
      <div class="bars-h" style="margin-top:12px">${Object.entries(themes).map(([th, x]) => `<div class="bar"><span>${esc(t(th))}</span><span class="track"><i style="width:${x.m / x.n * 100}%"></i></span><span class="small" style="text-align:right">${x.m}/${x.n}</span></div>`).join('')}</div></div>` : ''}

    <div class="card section" style="margin-top:16px">
      <div class="row between wrap"><div><div class="eyebrow">${t('Niveau estimé (CECRL)')}</div>
        ${pl ? `<div class="serif" style="font-size:56px;line-height:1;margin-top:8px">${LEVELS[pl.overall]}</div><div class="small muted">${t('Test passé le')} ${esc(pl.date)}. ${t('Estimation indicative, non officielle.')}</div>` : `<div class="muted" style="margin-top:8px">${t('Tu n’as pas encore passé le test de niveau.')}</div>`}
      </div><a class="btn ghost small" href="#/placement">${pl ? t('Repasser le test') : t('Passer le test')}</a></div>
      ${pl ? `<div class="grid five" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:20px">${Object.entries(pl.skills).map(([k, v]) => `<div style="border-top:1px solid var(--beige);padding-top:10px"><div class="tiny muted">${t(SKILLS[k])}</div><div class="serif" style="font-size:28px">${LEVELS[v]}</div></div>`).join('')}</div>` : ''}
    </div>`;
  el.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => { unit = b.dataset.unit; render(el); }));
}
