import { state, dueWords, wordsByStatus } from '../store.js';
import { nextSession, KINDS, QUOTES, dayOf } from '../content/index.js';
import { nextSessionDate, relativeDay, sessionsThisWeek } from '../schedule.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t, lang } from '../i18n.js';
import { say } from '../speech.js';
import { growthSeries, lineChart } from './charts.js';
import { expressDoneToday, expressStreak } from './express.js';

export function render(el) {
  const now = new Date();
  const hour = now.getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateStr = now.toLocaleDateString(lang() === 'en' ? 'en-US' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const next = nextSession();
  const when = nextSessionDate();
  const due = dueWords().length;
  const st = wordsByStatus();
  const total = state.words.size;
  const doneCount = Object.keys(state.progress.completed).length;
  const weekDone = sessionsThisWeek();
  const goal = state.settings.weeklyGoal || 3;
  const dayIdx = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  const quote = QUOTES[dayIdx % QUOTES.length];
  const kind = next ? KINDS[next.kind] : null;

  el.innerHTML = `
    <div class="eyebrow">${esc(dateStr)}</div>
    <h1>${hello}${state.settings.name ? ', ' + esc(state.settings.name) : ''}.</h1>
    <p class="lead">${next ? t('Ta prochaine séance est prête. Une vingtaine de minutes suffisent.') : t('Tu as terminé toutes les séances disponibles. Continue avec tes révisions et l’expression orale.')}</p>

    <div class="hero section" style="margin-top:36px">
      <div class="card main-card ${next ? ({ discover: 'tone-teal', discover2: 'tone-teal', remember: 'tone-coral', speak: 'tone-apricot' })[next.kind] || '' : 'tone-coral'}">
        <div class="row between">
          <span class="eyebrow">${t('Prochaine séance')} · ${esc(relativeDay(when))}</span>
          ${next ? `<span class="tag">${t('Semaine')} ${next.week}</span>` : ''}
        </div>
        ${next ? `
          <div>
            <div class="serif italic muted" style="font-size:20px">${t('Jour')} ${dayOf(next)} · ${kind.label}</div>
            <div class="h1" style="margin:4px 0 8px">${esc(next.kind.startsWith('discover') ? next.data.title : t(next.weekObj.theme))}</div>
            <div class="muted">${esc(t(kind.desc))} · ${state.settings.duration} min</div>
          </div>
          <div class="row wrap">
            <a class="btn" href="#/session/${next.id}">${t('Commencer la séance')} ${icons.arrow}</a>
            ${due ? `<a class="btn ghost" href="#/review">${t('{n} mots à réviser', { n: due })}</a>` : ''}
          </div>` : `<div class="row wrap"><a class="btn" href="#/review">${t('Today’s Review')}</a><a class="btn ghost" href="#/oral">${t('Expression orale')}</a></div>`}
      </div>
      <div class="card stack tone-sky" style="justify-content:space-between">
        <div>
          <div class="eyebrow">${t('Objectif de la semaine')}</div>
          <div class="row" style="align-items:baseline;margin-top:10px"><span class="serif" style="font-size:48px;line-height:1">${weekDone}</span><span class="muted">/ ${goal} ${t('séances')}</span></div>
          <div class="progress" style="margin-top:14px"><i style="width:${Math.min(100, weekDone / goal * 100)}%"></i></div>
        </div>
        <div class="small muted">${weekDone >= goal ? t('Objectif atteint. Bravo, prends le temps de réviser à ton rythme.') : t('Encore {n} séance(s) pour atteindre ton objectif.', { n: goal - weekDone })}</div>
      </div>
    </div>

    <div class="grid two section" style="margin-top:16px">
      <a class="card daily tone-coral ${expressDoneToday() ? 'done' : ''}" href="#/express" style="text-decoration:none">
        <div class="row between"><span class="eyebrow">${t('Chaque jour · 5 min')}</span>${expressStreak() ? `<span class="tag">${t('{n} jour(s) d’affilée', { n: expressStreak() })}</span>` : ''}</div>
        <div class="h2" style="margin-top:6px">${icons.bolt} ${t('Révision express')}</div>
        <div class="small muted">${expressDoneToday() ? t('Faite aujourd’hui. Bravo !') : t('Tes mots à revoir, deux réflexes chronométrés et une phrase à répéter.')}</div>
      </a>
      <a class="card daily tone-teal" href="#/journal" style="text-decoration:none">
        <span class="eyebrow">${t('Écriture libre')}</span>
        <div class="h2" style="margin-top:6px">${icons.edit || icons.chat} ${t('Mon journal')}</div>
        <div class="small muted">${t('Raconte ta journée en anglais, corrige tes fautes, puis découvre la version naturelle.')}</div>
      </a>
      <a class="card daily tone-apricot" href="#/listen" style="text-decoration:none">
        <span class="eyebrow">${t('Écran verrouillé')}</span>
        <div class="h2" style="margin-top:6px">${icons.headphones} ${t('Mode écoute')}</div>
        <div class="small muted">${t('Le dialogue et le vocabulaire de la semaine, comme un podcast, pour les trajets.')}</div>
      </a>
    </div>

    <div class="grid four section" style="margin-top:16px">
      <a class="card stat tone-sky" href="#/vocab" style="text-decoration:none"><div class="num">${total}</div><div class="label">${t('Mots appris')}</div></a>
      <a class="card stat tone-coral" href="#/review" style="text-decoration:none"><div class="num">${due}</div><div class="label">${t('Mots à réviser')}</div></a>
      <div class="card stat tone-teal"><div class="num">${st.mastered}</div><div class="label">${t('Mots maîtrisés')}</div></div>
      <div class="card stat tone-apricot"><div class="num">${doneCount}</div><div class="label">${t('Séances terminées')}</div></div>
    </div>

    <div class="grid two section" style="margin-top:16px">
      <div class="card tone-sky">
        <div class="row between"><div class="eyebrow">${t('Mon évolution')}</div><a class="small muted" href="#/progress">${t('Voir tout')}</a></div>
        <div class="chart" style="margin-top:16px">${total ? lineChart(growthSeries(8), { height: 130 }) : `<div class="empty small" style="padding:24px 0">${t('Ton évolution apparaîtra ici après ta première séance.')}</div>`}</div>
        ${total ? `<div class="legend" style="margin-top:8px"><span><i style="background:var(--ink)"></i>${t('Mots découverts')}</span><span><i style="background:var(--taupe)"></i>${t('Vocabulaire actif')}</span></div>` : ''}
      </div>
      <div class="card stack tone-teal" style="justify-content:space-between">
        <div class="eyebrow">${t('Phrase du jour')}</div>
        <div>
          <p class="quote">“${esc(quote[0])}”</p>
          <div class="quote-fr">${esc(quote[1])}</div>
        </div>
        <div><button class="btn ghost small" data-say-quote>${icons.sound} ${t('Écouter')}</button></div>
      </div>
    </div>

    <form class="card section tone-apricot" data-hdis style="margin-top:16px">
      <div class="eyebrow">How do I say this in English?</div>
      <div class="search-row" style="margin-top:12px">
        <input type="text" name="q" placeholder="${t('Ex. : Je n’ai pas vraiment envie de sortir ce soir')}" autocomplete="off">
        <button class="btn" type="submit">${icons.search} ${t('Trouver')}</button>
      </div>
    </form>
  `;
  el.querySelector('[data-say-quote]').addEventListener('click', () => say(quote[0]));
  el.querySelector('[data-hdis]').addEventListener('submit', e => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    location.hash = '#/oral/say/' + encodeURIComponent(q);
  });
}
