import { state, dueWords, wordsByStatus } from '../store.js';
import { nextSession, KINDS, QUOTES, dayOf } from '../content/index.js';
import { nextSessionDate, relativeDay, sessionsThisWeek } from '../schedule.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t, lang } from '../i18n.js';
import { say } from '../speech.js';
import { expressStreak } from './express.js';
import { todayKey } from '../srs.js';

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

  const today = todayKey();
  const log = state.log[today] || {};
  const curWeek = next ? next.weekObj : null;
  const shadowTarget = curWeek ? (curWeek.discover2 && state.progress.completed[curWeek.discover2.id] ? curWeek.discover2.id : curWeek.discover.id) : '';
  // Ma journée : 4 gestes simples, dans l'ordre.
  const steps = [
    next ? { done: (log.sessions || 0) > 0, href: `#/session/${next.id}`, icon: icons.play, title: t('Ma séance du jour'), sub: `${(log.sessions || 0) > 0 ? t('Faite aujourd’hui ✓ · prochaine :') + ' ' : ''}${t('Semaine')} ${next.week} · ${kind.label} · ${esc(next.kind.startsWith('discover') ? next.data.title : t(next.weekObj.theme))}` } : null,
    total ? { done: due === 0, href: due ? '#/review' : '#/express', icon: icons.review, title: due ? t('Réviser {n} mots', { n: due }) : t('Révisions'), sub: total ? (due ? t('Les mots prévus aujourd’hui, quelques minutes') : t('Tout est à jour. Révision express si tu veux.')) : t('Tes mots arrivent après ta première séance') } : null,
    { done: (log.shadow || 0) > 0, href: shadowTarget ? `#/shadow/${shadowTarget}` : '#/shadow', icon: icons.mic, title: t('5 minutes de shadowing'), sub: t('Répète le dialogue de la semaine juste après la voix') },
    { done: (state.journal || []).some(e => e.date === today), href: '#/journal/new/diary', icon: icons.journal, title: t('Une page de journal'), sub: t('Quelques phrases sur ta journée, en anglais') },
  ].filter(Boolean);
  const nDone = steps.filter(x => x.done).length;
  const first = steps.find(x => !x.done);

  el.innerHTML = `
    <div class="eyebrow">${esc(dateStr)}</div>
    <h1>${hello}${state.settings.name ? ', ' + esc(state.settings.name) : ''}.</h1>

    <div class="card day-card section" style="margin-top:24px">
      <div class="row between" style="align-items:baseline">
        <div><div class="eyebrow">${t('Ma journée')}</div><div class="h2" style="margin-top:4px">${nDone === steps.length ? t('Tout est fait. Bravo !') : t('{n} sur {m} fait(s)', { n: nDone, m: steps.length })}</div></div>
        ${expressStreak() ? `<span class="tag">${t('{n} jour(s) d’affilée', { n: expressStreak() })}</span>` : ''}
      </div>
      <div class="progress" style="margin:12px 0 6px"><i style="width:${Math.round(nDone / steps.length * 100)}%"></i></div>
      <div class="day-steps">${steps.map(x => `<a class="day-step ${x.done ? 'done' : ''} ${x === first ? 'next' : ''}" href="${x.href}">
        <span class="day-check">${x.done ? icons.check : x.icon}</span>
        <div class="grow"><div class="title">${x.title}</div><div class="tiny muted">${x.sub}</div></div>${icons.arrow}</a>`).join('')}</div>
      ${first ? `<a class="btn" href="${first.href}" style="margin-top:14px">${t('Continuer')} · ${first.title} ${icons.arrow}</a>` : ''}
    </div>

    <div class="grid two section" style="margin-top:16px">
      <a class="card stack tone-sky" href="#/progress" style="text-decoration:none">
        <div class="eyebrow">${t('Objectif de la semaine')}</div>
        <div class="row" style="align-items:baseline"><span class="serif" style="font-size:40px;line-height:1">${weekDone}</span><span class="muted">/ ${goal} ${t('séances')}</span></div>
        <div class="small muted">${t('{w} mots appris · {m} maîtrisés', { w: total, m: st.mastered })} · ${t('Voir ma progression')}</div>
      </a>
      <div class="card stack tone-teal">
        <div class="eyebrow">${t('Phrase du jour')}</div>
        <p class="quote" style="margin:0">“${esc(quote[0])}”</p>
        <div class="quote-fr">${esc(quote[1])}</div>
        <div><button class="btn ghost small" data-say-quote>${icons.sound} ${t('Écouter')}</button></div>
      </div>
    </div>
  `;
  el.querySelector('[data-say-quote]').addEventListener('click', () => say(quote[0]));
}
