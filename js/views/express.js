// Révision express : 5 minutes par jour, même les jours sans séance.
import { state, dueWords, logActivity } from '../store.js';
import { allWeeks, timedItems, shadowItems } from '../content/index.js';
import { priority, todayKey } from '../srs.js';
import { icons } from '../icons.js';
import { sample } from '../util.js';
import { t } from '../i18n.js';
import { runExercises, itemForWord } from '../exercises.js';

export const expressDoneToday = () => !!(state.log[todayKey()] || {}).express;

export function expressStreak() {
  let n = 0;
  const d = new Date();
  if (!expressDoneToday()) d.setDate(d.getDate() - 1);
  for (;;) {
    const k = todayKey(d);
    if ((state.log[k] || {}).express) { n++; d.setDate(d.getDate() - 1); } else break;
  }
  return n;
}

export function buildExpress() {
  const words = [...state.words.values()];
  const items = [];
  const due = dueWords().sort((a, b) => priority(b) - priority(a));
  const picked = due.slice(0, 5);
  if (picked.length < 5) {
    const seen = new Set(picked.map(w => w.id));
    words.filter(w => !seen.has(w.id)).sort((a, b) => priority(b) - priority(a)).slice(0, 5 - picked.length).forEach(w => picked.push(w));
  }
  picked.forEach(w => items.push(itemForWord(w)));
  const withMine = words.filter(w => (w.mine || []).length);
  const withoutMine = words.filter(w => !(w.mine || []).length && w.total);
  if (withMine.length) items.push({ kind: 'mine-recall', wordId: sample(withMine, 1)[0].id });
  else if (withoutMine.length) items.push({ kind: 'mine', wordId: sample(withoutMine, 1)[0].id });
  const done = new Set(Object.keys(state.progress.completed));
  const weeks = allWeeks();
  const pool = weeks.filter(w => done.has(w.discover.id));
  const src = pool.length ? pool : weeks.slice(0, 1);
  // Mélanger : mots, réflexes, shadowing
  timedItems(src, 2).forEach((x, i) => items.splice(2 + i * 3, 0, x));
  shadowItems(src, 1).forEach(x => items.push(x));
  return items;
}

export function render(el) {
  const streak = expressStreak();
  const doneToday = expressDoneToday();
  el.innerHTML = `
    <div class="eyebrow">${t('Chaque jour')}</div>
    <h1>${t('Révision express')}</h1>
    <p class="lead">${t('Cinq minutes, tous les jours, même sans séance : tes mots à revoir, deux réflexes chronométrés, une phrase à répéter. La mémoire retient bien mieux de petites doses régulières.')}</p>
    <div class="card section" style="margin-top:28px;display:flex;align-items:center;gap:24px;flex-wrap:wrap">
      <div><div class="serif" style="font-size:56px;line-height:1">${streak}</div><div class="muted small">${t('jour(s) d’affilée')}</div></div>
      <div class="spacer"></div>
      <button class="btn" data-go>${icons.bolt} ${doneToday ? t('Refaire une révision express') : t('Commencer · 5 min')}</button>
    </div>
    ${doneToday ? `<p class="small muted" style="margin-top:12px">${t('C’est fait pour aujourd’hui. Tu peux en refaire une si tu veux.')}</p>` : ''}`;
  el.querySelector('[data-go]').addEventListener('click', () => {
    if (!state.words.size) { el.querySelector('.lead').textContent = t('Tes premiers mots arriveront après ta première séance Discover.'); return; }
    runExercises(el, buildExpress(), {
      eyebrow: t('Révision express'), title: '',
      onExit: () => render(el),
      onFinish: r => {
        if (!doneToday) logActivity({ express: 1, minutes: r.minutes });
        el.innerHTML = `<div class="empty" style="padding-top:64px"><div class="eyebrow">${t('Révision express terminée')}</div><div class="h1">${t('See you tomorrow.')}</div>
          <p class="lead" style="margin:0 auto">${t('{c} bonnes réponses sur {n}.', { c: r.correct, n: r.scored })} ${t('{s} jour(s) d’affilée.', { s: expressStreak() })}</p>
          <div class="row wrap" style="justify-content:center;margin-top:32px"><a class="btn" href="#/">${t('Retour à l’accueil')}</a></div></div>`;
      },
    });
  });
}
