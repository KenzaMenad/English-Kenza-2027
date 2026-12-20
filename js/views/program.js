import { state, saveSettings } from '../store.js';
import { allWeeks, KINDS, ROADMAP, nextSession, kindsOf } from '../content/index.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { dayName, DAY_SHORT_FR, DAY_SHORT_EN } from '../schedule.js';
import { toast } from '../ui.js';

const ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DURATIONS = [10, 15, 20, 25, 30, 40, 45, 60];

export function render(el) {
  const weeks = allWeeks();
  const next = nextSession();
  const available = new Set(weeks.map(w => w.week));
  const days = state.settings.days;
  const dayLabel = i => days[i] !== undefined ? dayName(days[i]) : '';
  el.classList.add('wide');
  el.innerHTML = `
    <div class="eyebrow">${t('Programme 2027')}</div>
    <h1>${t('Mon programme')}</h1>
    <p class="lead">${t('Chaque semaine, quatre séances : deux dialogues pour découvrir les mots en situation, puis les mémoriser activement et les utiliser à l’oral. Les mots appris reviennent ensuite dans les nouvelles séances.')}</p>

    <details class="card rhythm section" style="margin-top:24px">
      <summary class="row between wrap" style="gap:12px;align-items:baseline;cursor:pointer;list-style:none">
        <div><div class="eyebrow">${t('Mon rythme')}</div><div class="h2" style="margin-top:4px;font-size:18px" data-rhythm-sum></div></div>
        <span class="small" style="font-weight:600">${icons.edit} ${t('Modifier')}</span>
      </summary>
      <div class="rhythm-row"><div class="small muted">${t('Jours de pratique')}</div>
        <div class="daypick">${ORDER.map(d => `<button data-pday="${d}" class="${days.includes(d) ? 'on' : ''}" title="${esc(dayName(d))}" aria-pressed="${days.includes(d)}">${(lang() === 'en' ? DAY_SHORT_EN : DAY_SHORT_FR)[d]}</button>`).join('')}</div></div>
      <div class="rhythm-row"><div class="small muted">${t('Durée d’une séance')}</div>
        <div class="row wrap" style="gap:6px">${DURATIONS.map(m => `<button class="chip ${state.settings.duration === m ? 'on' : ''}" data-pdur="${m}" aria-pressed="${state.settings.duration === m}">${m} min</button>`).join('')}</div></div>
      <div class="tiny muted" style="margin-top:12px">${t('Chaque jour de pratique, l’app te propose la séance suivante du programme. Le nombre d’exercices s’adapte à la durée choisie.')}</div>
    </details>

    <details class="card soft section" style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">${t('Comment se passe une semaine ?')}</summary>
    <div class="grid two" style="margin-top:12px">
      ${['discover', 'discover2', 'remember', 'speak'].map((k, i) => `<div class="card soft">
        <div class="eyebrow">${t('Jour')} ${i + 1}${dayLabel(i) ? ' · ' + esc(dayLabel(i)) : ''}</div>
        <div class="h2" style="margin-top:6px">${KINDS[k].label}</div>
        <div class="small muted">${esc(t(KINDS[k].desc))}</div>
      </div>`).join('')}
    </div></details>

    <div class="section stack">
      ${weeks.map(w => {
        const ks = kindsOf(w);
        const done = ks.filter(k => state.progress.completed[w[k].id]).length;
        const cur = (next ? next.week : weeks[weeks.length - 1].week) === w.week;
        return `<details class="card week ${cur ? 'current' : ''}" ${cur ? 'open' : ''}>
          <summary class="week-head" style="cursor:pointer;list-style:none">
            <div><div class="eyebrow">${t('Semaine')} ${w.week} · ${esc(w.level || '')}</div><div class="h2" style="margin-top:4px">${esc(t(w.theme))}</div><div class="small muted">${esc(t(w.focus || ''))}</div></div>
            <span class="tag ${done === ks.length ? 'dark' : ''}">${done === ks.length ? icons.check + ' ' : ''}${done}/${ks.length}</span>
          </summary>
          <div class="sessions">
            ${ks.map((k, i) => {
              const s = w[k];
              const c = state.progress.completed[s.id];
              const isNext = next && next.id === s.id;
              return `<a class="session-tile kind-${k} ${c ? 'done' : ''} ${isNext ? 'next' : ''}" href="#/session/${s.id}">
                <span class="kind">${t('Jour')} ${i + 1} · ${KINDS[k].label}</span>
                <span class="name">${esc(k.startsWith('discover') ? s.title : KINDS[k].fr ? t(KINDS[k].fr) + (lang() === 'en' ? ': ' : ' : ') + t(w.theme).toLowerCase() : t(w.theme))}</span>
                <span class="meta">${c ? `${icons.check} ${t('Terminée le')} ${formatDate(c.date, lang())}` : isNext ? `${icons.arrow} ${t('Prochaine séance')}` : `${state.settings.duration} min`}</span>
              </a>`;
            }).join('')}
          </div>
        </details>`;
      }).join('')}
    </div>

    <details class="section card soft">
      <summary style="cursor:pointer;list-style:none"><div class="eyebrow">${t('La suite de l’année')}</div><div class="h2">${t('Feuille de route 2027')} <span class="tiny muted">· ${t('voir')}</span></div></summary>
      <p class="muted small" style="max-width:62ch">${t('Les thèmes suivants sont prévus et deviennent plus riches au fil de l’année : phrases plus longues, expressions plus naturelles, conversations plus spontanées. Chaque nouvelle semaine s’ajoute avec un fichier de contenu (Paramètres → Ajouter des semaines), sans rien perdre de ta progression.')}</p>
      <div class="roadmap" style="margin-top:18px"><ul>
        ${ROADMAP.map(([n, month, theme]) => `<li><b>${t('Sem.')} ${n}</b><span style="flex:1">${esc(t(theme))}</span><span class="tiny">${available.has(n) ? (lang() === 'en' ? 'available' : 'disponible') : esc(t(month))}</span></li>`).join('')}
      </ul></div>
    </details>`;
  const sum = () => {
    const n = state.settings.days.length, m = state.settings.duration;
    el.querySelector('[data-rhythm-sum]').textContent = t('{n} jours par semaine · {m} min', { n, m }) + ' · ' + t('≈ {h} par semaine', { h: fmtH(n * m) });
  };
  const fmtH = min => min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;
  sum();
  el.querySelectorAll('[data-pday]').forEach(b => b.addEventListener('click', () => {
    const d = +b.dataset.pday;
    let ds = state.settings.days.includes(d) ? state.settings.days.filter(x => x !== d) : [...state.settings.days, d];
    if (!ds.length) { toast(t('Garde au moins un jour.')); return; }
    ds = ORDER.filter(x => ds.includes(x));
    saveSettings({ days: ds, weeklyGoal: Math.max(1, Math.min(ds.length, 7)) });
    render(el);
  }));
  el.querySelectorAll('[data-pdur]').forEach(b => b.addEventListener('click', () => {
    saveSettings({ duration: +b.dataset.pdur });
    render(el);
  }));

}
