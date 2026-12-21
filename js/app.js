import { load, state, subscribe } from './store.js';
import { requestPersistence } from './db.js';
import { icons } from './icons.js';
import { t } from './i18n.js';
import { installWordClicks, closePopover } from './ui.js';
import { lookupContent } from './content/index.js';
import { loadVoices, stop } from './speech.js';
import { invalidate } from './highlight.js';
import './grammar.js';

const NAV = [
  ['home', '#/', 'Accueil'],
  ['program', '#/program', 'Mon programme'],
  ['vocab', '#/vocab', 'Vocabulaire'],
  ['review', '#/review', 'Révisions'],
  ['speak', '#/oral', 'Expression orale'],
  ['journal', '#/journal', 'Mon journal'],
  ['progress', '#/progress', 'Ma progression'],
  ['settings', '#/settings', 'Paramètres'],
];
const TABS = ['home', 'program', 'vocab', 'review', 'speak', 'journal'];
const SHORT = { home: 'Accueil', program: 'Programme', vocab: 'Vocabulaire', review: 'Révisions', speak: 'Oral', journal: 'Journal' };

const ROUTES = {
  '': () => import('./views/home.js'),
  program: () => import('./views/program.js'),
  session: () => import('./views/session.js'),
  vocab: () => import('./views/vocab.js'),
  review: () => import('./views/review.js'),
  oral: () => import('./views/oral.js'),
  progress: () => import('./views/progress.js'),
  settings: () => import('./views/settings.js'),
  placement: () => import('./views/placement.js'),
  welcome: () => import('./views/placement.js'),
  express: () => import('./views/express.js'),
  listen: () => import('./views/listen.js'),
  journal: () => import('./views/journal.js'),
  shadow: () => import('./views/shadow.js'),
  chat: () => import('./views/chat.js'),
};
const NAV_OF = { '': 'home', program: 'program', session: 'program', vocab: 'vocab', review: 'review', oral: 'speak', express: 'review', listen: 'speak', shadow: 'speak', chat: 'speak', journal: 'journal', progress: 'progress', settings: 'settings' };

function shell() {
  document.getElementById('app').innerHTML = `
  <div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#/">English <em>2027</em></a>
      <nav class="nav" aria-label="${t('Navigation principale')}">
        ${NAV.map(([k, href, label]) => `<a href="${href}" data-nav="${k}">${icons[k]}<span>${t(label)}</span></a>`).join('')}
      </nav>
      <div class="sidebar-foot">${t('Tes données restent sur cet appareil.')}</div>
    </aside>
    <header class="topbar">
      <a class="brand" href="#/">English <em>2027</em></a>
      <div class="row">
        <a class="icon-btn" href="#/progress" data-nav="progress" aria-label="${t('Ma progression')}">${icons.progress}</a>
        <a class="icon-btn" href="#/settings" data-nav="settings" aria-label="${t('Paramètres')}">${icons.settings}</a>
      </div>
    </header>
    <main class="main" id="main" tabindex="-1"></main>
    <nav class="tabbar" aria-label="${t('Navigation')}">
      ${TABS.map(k => { const n = NAV.find(x => x[0] === k); return `<a href="${n[1]}" data-nav="${k}">${icons[k]}<span>${t(SHORT[k])}</span></a>`; }).join('')}
    </nav>
  </div>`;
}

let cleanup = null;
let renderToken = 0;

async function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, ...rest] = hash.split('/');
  const params = rest.map(decodeURIComponent);
  // Premier lancement : test de niveau proposé une seule fois.
  if (!state.settings.placement && !state.settings.placementSkipped && name !== 'placement' && name !== 'welcome') {
    location.replace('#/welcome');
    return;
  }
  const loader = ROUTES[name] || ROUTES[''];
  const token = ++renderToken;
  stop();
  closePopover();
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  const mod = await loader();
  if (token !== renderToken) return;
  const main = document.getElementById('main');
  main.innerHTML = '';
  document.body.classList.toggle('focus-mode', ['session', 'placement', 'welcome'].includes(name));
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === NAV_OF[name || '']));
  // Partie en cours (la version couleurs donne une couleur à chaque partie).
  const kindOf = id => /remember/.test(id || '') ? 'review' : /speak/.test(id || '') ? 'speak' : 'discover';
  document.documentElement.dataset.section = name === 'session' ? kindOf(params[0]) : ({ program: 'program', vocab: 'vocab', review: 'review', express: 'review', oral: 'speak', listen: 'speak', shadow: 'speak', chat: 'speak', journal: 'journal', progress: 'progress', settings: 'settings' })[name] || 'home';
  const page = document.createElement('div');
  page.className = 'page';
  main.appendChild(page);
  window.scrollTo(0, 0);
  cleanup = (await mod.render(page, params, name)) || null;
}

async function boot() {
  await load();
  document.documentElement.lang = state.settings.lang;
  shell();
  installWordClicks(lookupContent);
  window.addEventListener('hashchange', route);
  subscribe(() => invalidate());
  loadVoices();
  requestPersistence();
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Quand une nouvelle version est installée, on recharge une fois pour l'afficher.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  }
}

export function rerenderShell() { shell(); route(); }
window.__rerenderShell = rerenderShell;

boot();
