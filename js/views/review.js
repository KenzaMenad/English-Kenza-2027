import { state, dueWords } from '../store.js';
import { status, successRate, priority, todayKey } from '../srs.js';
import { icons } from '../icons.js';
import { esc, shuffle } from '../util.js';
import { t } from '../i18n.js';
import { runExercises, itemForWord } from '../exercises.js';
import { statusLabel } from '../ui.js';

function itemsFor(words) {
  const items = [];
  const list = words.slice();
  // Une association pour démarrer en douceur quand il y a assez de mots récents
  const fresh = list.filter(w => !w.total || w.srs.step <= 1);
  if (fresh.length >= 4) items.push({ kind: 'match', wordIds: fresh.slice(0, 5).map(w => w.id) });
  const matched = new Set(items[0]?.wordIds || []);
  list.forEach(w => { if (!matched.has(w.id)) items.push(itemForWord(w)); });
  return items;
}

export function render(el) {
  const due = dueWords().sort((a, b) => priority(b) - priority(a));
  const maxPerSession = Math.max(10, Math.round((state.settings.duration || 25) * 1.2));
  const today = todayKey();
  const upcoming = [...state.words.values()].filter(w => w.total && w.srs.due > today).sort((a, b) => a.srs.due.localeCompare(b.srs.due)).slice(0, 5);
  const weak = [...state.words.values()].filter(w => w.total).sort((a, b) => priority(b) - priority(a)).slice(0, 12);

  el.innerHTML = `
    <div class="eyebrow">${t('Répétition espacée')}</div>
    <h1>Today’s Review</h1>
    <p class="lead">${t('Les mots reviennent au bon moment : J+1, J+3, J+7, J+14, J+30… puis de plus en plus espacés si tu les connais bien, plus vite si tu les oublies.')}</p>
    <details class="card soft small" style="margin-top:20px"><summary style="cursor:pointer;font-weight:600">${t('Comment ça marche ?')}</summary>
      <ol style="margin:10px 0 0;padding-left:20px;line-height:1.6">
        <li>${t('Chaque mot que tu découvres dans un dialogue entre dans tes révisions.')}</li>
        <li>${t('L’app te le redemande le lendemain, puis 3 jours après, 7 jours, 14 jours, 30 jours…')}</li>
        <li>${t('Si tu le connais, il revient de plus en plus tard. Si tu te trompes, il revient dès le lendemain.')}</li>
        <li>${t('Ici, tu fais simplement les mots prévus aujourd’hui : quelques minutes par jour suffisent.')}</li>
      </ol>
      <div class="muted" style="margin-top:8px">${t('Les boutons en dessous : « mots les plus fragiles » = ceux que tu rates le plus ; « révision libre » = 10 mots au hasard ; « express » = 5 minutes de tout (mots, réflexes, shadowing).')}</div>
    </details>
    <div class="card section hero-review tone-coral" style="margin-top:32px;display:flex;align-items:center;gap:28px;flex-wrap:wrap">
      <div><div class="serif" style="font-size:64px;line-height:1">${due.length}</div><div class="muted small">${t('mots à réviser aujourd’hui')}</div></div>
      <div class="spacer"></div>
      ${due.length ? `<button class="btn" data-start>${t('Commencer la révision')} ${icons.arrow}</button>` : `<div class="muted small" style="max-width:320px">${state.words.size ? t('Tout est à jour. Tu peux faire une révision libre si tu en as envie.') : t('Tes premiers mots arriveront après ta première séance Discover.')}</div>`}
    </div>
    ${state.words.size ? `<div class="row wrap section" style="margin-top:16px">
      <button class="btn ghost" data-weak ${weak.length ? '' : 'disabled'}>${t('Réviser mes mots les plus fragiles')}</button>
      <button class="btn ghost" data-free>${t('Révision libre')}</button>
      <a class="btn ghost" href="#/express">${icons.bolt} ${t('Révision express · 5 min')}</a>
    </div>` : ''}
    ${due.length ? `<div class="section"><div class="section-head"><div class="h2">${t('À réviser')}</div></div><div class="list">${due.slice(0, 40).map(w => row(w)).join('')}</div></div>` : ''}
    ${upcoming.length ? `<div class="section"><div class="section-head"><div class="h2">${t('Prochainement')}</div></div><div class="list">${upcoming.map(w => row(w, true)).join('')}</div></div>` : ''}
  `;
  const start = words => {
    runExercises(el, itemsFor(words), {
      eyebrow: 'Today’s Review', title: '',
      onExit: () => render(el),
      onFinish: r => {
        el.innerHTML = `<div class="empty" style="padding-top:64px"><div class="eyebrow">${t('Révision terminée')}</div><div class="h1">${t('Nice work.')}</div>
          <p class="lead" style="margin:0 auto">${t('{c} bonnes réponses sur {n}. Les mots oubliés reviendront dès demain.', { c: r.correct, n: r.scored })}</p>
          <div class="row wrap" style="justify-content:center;margin-top:32px"><a class="btn" href="#/">${t('Retour à l’accueil')}</a><button class="btn ghost" data-again>${t('Voir les révisions')}</button></div></div>`;
        el.querySelector('[data-again]').addEventListener('click', () => render(el));
      },
    });
  };
  el.querySelector('[data-start]')?.addEventListener('click', () => start(due.slice(0, maxPerSession)));
  el.querySelector('[data-weak]')?.addEventListener('click', () => start(weak.slice(0, 10)));
  el.querySelector('[data-free]')?.addEventListener('click', () => start(shuffle([...state.words.values()]).slice(0, 10)));
}

function row(w, upcoming = false) {
  const st = status(w);
  const r = successRate(w);
  return `<a class="list-item" href="#/vocab/${encodeURIComponent(w.id)}">
    <span class="status-dot st-${st}"></span>
    <div class="grow"><div class="title">${esc(w.en)}</div><div class="sub">${esc(w.fr)}</div></div>
    <span class="tiny muted" style="text-align:right">${upcoming ? esc(w.srs.due) : statusLabel(st)}<br>${r === null ? t('nouveau') : Math.round(r * 100) + ' %'}</span>
  </a>`;
}
