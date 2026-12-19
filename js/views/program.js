import { state } from '../store.js';
import { allWeeks, KINDS, ROADMAP, nextSession } from '../content/index.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { dayName } from '../schedule.js';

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
    <p class="lead">${t('Trois séances par semaine : découvrir les mots en situation, les mémoriser activement, puis les utiliser à l’oral. Les mots appris reviennent ensuite dans les nouvelles séances.')}</p>

    <div class="grid three section" style="margin-top:32px">
      ${['discover', 'remember', 'speak'].map((k, i) => `<div class="card soft">
        <div class="eyebrow">${t('Jour')} ${i + 1}${dayLabel(i) ? ' · ' + esc(dayLabel(i)) : ''}</div>
        <div class="h2" style="margin-top:6px">${KINDS[k].label}</div>
        <div class="small muted">${esc(t(KINDS[k].desc))}</div>
      </div>`).join('')}
    </div>

    <div class="section stack">
      ${weeks.map(w => {
        const done = ['discover', 'remember', 'speak'].filter(k => state.progress.completed[w[k].id]).length;
        return `<div class="card week">
          <div class="week-head">
            <div><div class="eyebrow">${t('Semaine')} ${w.week} · ${esc(w.level || '')}</div><div class="h2" style="margin-top:4px">${esc(w.theme)}</div><div class="small muted">${esc(w.focus || '')}</div></div>
            <span class="tag ${done === 3 ? 'dark' : ''}">${done}/3</span>
          </div>
          <div class="sessions">
            ${['discover', 'remember', 'speak'].map((k, i) => {
              const s = w[k];
              const c = state.progress.completed[s.id];
              const isNext = next && next.id === s.id;
              return `<a class="session-tile ${c ? 'done' : ''} ${isNext ? 'next' : ''}" href="#/session/${s.id}">
                <span class="kind">${t('Jour')} ${i + 1} · ${KINDS[k].label}</span>
                <span class="name">${esc(k === 'discover' ? s.title : KINDS[k].fr ? t(KINDS[k].fr) + ' : ' + w.theme.toLowerCase() : w.theme)}</span>
                <span class="meta">${c ? `${icons.check} ${t('Terminée le')} ${formatDate(c.date, lang())}` : isNext ? `${icons.arrow} ${t('Prochaine séance')}` : `${state.settings.duration} min`}</span>
              </a>`;
            }).join('')}
          </div>
        </div>`;
      }).join('')}
    </div>

    <div class="section">
      <div class="section-head"><div><div class="eyebrow">${t('La suite de l’année')}</div><div class="h2">${t('Feuille de route 2027')}</div></div></div>
      <p class="muted small" style="max-width:62ch">${t('Les thèmes suivants sont prévus et deviennent plus riches au fil de l’année : phrases plus longues, expressions plus naturelles, conversations plus spontanées. Chaque nouvelle semaine s’ajoute avec un fichier de contenu (Paramètres → Ajouter des semaines), sans rien perdre de ta progression.')}</p>
      <div class="roadmap" style="margin-top:18px"><ul>
        ${ROADMAP.map(([n, month, theme]) => `<li><b>${t('Sem.')} ${n}</b><span style="flex:1">${esc(theme)}</span><span class="tiny">${available.has(n) ? (lang() === 'en' ? 'available' : 'disponible') : esc(month)}</span></li>`).join('')}
      </ul></div>
    </div>`;
}
