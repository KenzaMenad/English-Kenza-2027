// Service worker : met toute l'application en cache pour un usage hors ligne.
const VERSION = 'english2027-v50';
const ASSETS = [
  "./",
  "./css/app.css",
  "./fonts/cormorant-italic.woff2",
  "./fonts/cormorant.woff2",
  "./fonts/inter.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./couleurs.html",
  "./css/theme-color.css",
  "./manifest-couleurs.webmanifest",
  "./audio/index.json",
  "./audio/podcasts.json",
  "./js/recorder.js",
  "./js/pronounce.js",
  "./js/grammar.js",
  "./js/views/express.js",
  "./js/views/listen.js",
  "./js/views/journal.js",
  "./js/content/week5.js",
  "./js/content/week6.js",
  "./js/content/week7.js",
  "./js/content/week8.js",
  "./js/app.js",
  "./js/content/index.js",
  "./js/content/examples.js",
  "./js/content/en-content.js",
  "./js/content/phrasebook.js",
  "./js/content/placement.js",
  "./js/content/week1.js",
  "./js/content/week2.js",
  "./js/content/week3.js",
  "./js/content/week4.js",
  "./js/db.js",
  "./js/exercises.js",
  "./js/highlight.js",
  "./js/i18n-en.js",
  "./js/i18n.js",
  "./js/icons.js",
  "./js/illustrations.js",
  "./js/schedule.js",
  "./js/speech.js",
  "./js/srs.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/util.js",
  "./js/views/charts.js",
  "./js/views/home.js",
  "./js/views/oral.js",
  "./js/views/placement.js",
  "./js/views/program.js",
  "./js/views/progress.js",
  "./js/views/review.js",
  "./js/views/session.js",
  "./js/views/settings.js",
  "./js/views/vocab.js",
  "./manifest.webmanifest"
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== AUDIO && k !== 'english2027-tts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
  // Les enregistrements sont téléchargés en arrière-plan pour fonctionner hors ligne.
  cacheAllAudio();
});

const AUDIO = 'english2027-audio';
async function cacheAllAudio() {
  try {
    const manifest = await (await fetch('./audio/index.json', { cache: 'no-cache' })).json();
    const cache = await caches.open(AUDIO);
    const files = [...new Set(Object.values(manifest))];
    for (const f of files) {
      const url = new URL('./audio/' + f, self.registration.scope).href;
      if (!(await cache.match(url))) { const r = await fetch(url); if (r.status === 200) await cache.put(url, r); }
    }
  } catch (e) { /* hors ligne : on réessaiera plus tard */ }
}

// Réseau d'abord (toujours la dernière version), cache si hors ligne.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Enregistrements : fichiers immuables (nom = empreinte), cache d'abord.
  if (/\/audio\/[0-9a-f]+\.mp3$/.test(new URL(req.url).pathname)) {
    event.respondWith(caches.open(AUDIO).then(c => c.match(req.url).then(hit => hit || fetch(req.url).then(res => { if (res.status === 200) c.put(req.url, res.clone()); return res; }))));
    return;
  }
  event.respondWith(
    // no-cache : on redemande toujours au serveur s'il y a une nouvelle version.
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res && res.status === 200) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(c => c || caches.match('./index.html')))
  );
});
