// Mode écoute « dans le métro » : chaque semaine en un seul fichier audio,
// lisible écran verrouillé (dialogue, vocabulaire anglais → français → exemple, dialogue à nouveau).
import { state, saveSettings } from '../store.js';
import { allWeeks } from '../content/index.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t } from '../i18n.js';
import { stop } from '../speech.js';

let audio = null;
let podcasts = null;
const SPEEDS = [0.75, 0.85, 1, 1.15];

async function loadPodcasts() {
  if (podcasts) return podcasts;
  podcasts = await fetch('./audio/podcasts.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  return podcasts;
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function render(el, params) {
  const pods = await loadPodcasts();
  const weeks = allWeeks().filter(w => pods['w' + w.week]);
  const done = new Set(Object.keys(state.progress.completed));
  const current = +(params[0] || 0) || (weeks.find(w => !done.has(w.speak.id)) || weeks[0] || {}).week;
  const w = weeks.find(x => x.week === current);
  const pod = w && pods['w' + w.week];
  el.innerHTML = `
    <div class="eyebrow">${t('Dans le métro, en marchant, en cuisinant')}</div>
    <h1>${t('Mode écoute')}</h1>
    <p class="lead">${t('La semaine en un seul audio : le dialogue, puis chaque mot en anglais, sa traduction et un exemple (avec un blanc pour répéter), puis le dialogue à nouveau. Ça continue écran verrouillé.')}</p>
    <div class="row wrap" style="gap:8px;margin-top:24px">${weeks.map(x => `<a class="chip ${x.week === current ? 'on' : ''}" href="#/listen/${x.week}">${t('Semaine')} ${x.week}</a>`).join('')}</div>
    ${pod ? `<div class="card section listen-card" style="margin-top:20px">
      <div class="eyebrow">${t('Semaine')} ${w.week} · ${esc(t(w.theme))}</div>
      <div class="h2" style="margin-top:4px">${esc(w.discover.title)}</div>
      <div class="now"><div class="now-kind tiny muted"></div><div class="now-en"></div><div class="now-fr small muted"></div></div>
      <input type="range" class="seek" min="0" max="${Math.round(pod.duration)}" value="0" step="1" aria-label="${t('Position')}">
      <div class="row between tiny muted"><span class="pos">0:00</span><span>${fmt(pod.duration)}</span></div>
      <div class="player" style="margin-top:14px">
        <button class="icon-btn" data-back10 aria-label="-10 s">${icons.prev}</button>
        <button class="icon-btn large solid" data-play aria-label="${t('Lecture')}">${icons.play}</button>
        <button class="icon-btn" data-fwd10 aria-label="+10 s">${icons.next}</button>
        <div class="speed" role="group">${SPEEDS.map(v => `<button data-speed="${v}" class="${Math.abs((state.settings.listenRate || 1) - v) < 0.01 ? 'on' : ''}">${String(v).replace('.', ',')}×</button>`).join('')}</div>
      </div>
      <div class="chapters">${pod.chapters.map(c => `<button class="chip" data-at="${c.t}">${esc(t(c.label))} · ${fmt(c.t)}</button>`).join('')}</div>
    </div>` : `<p class="muted" style="margin-top:24px">${t('Aucun audio disponible pour le moment.')}</p>`}`;
  if (!pod) return;
  stop();
  if (!audio) { audio = new Audio(); audio.preload = 'auto'; }
  const src = './audio/' + pod.file;
  if (!audio.src.endsWith(pod.file)) { audio.pause(); audio.src = src; }
  const rate = state.settings.listenRate || 1;
  audio.playbackRate = audio.defaultPlaybackRate = rate;
  const playBtn = el.querySelector('[data-play]');
  const seek = el.querySelector('.seek');
  const pos = el.querySelector('.pos');
  const nowKind = el.querySelector('.now-kind'), nowEn = el.querySelector('.now-en'), nowFr = el.querySelector('.now-fr');
  let lastSeg = -1;
  const sync = () => {
    const tm = audio.currentTime || 0;
    if (document.activeElement !== seek) seek.value = Math.round(tm);
    pos.textContent = fmt(tm);
    let i = pod.segs.length - 1;
    while (i > 0 && pod.segs[i].t > tm) i--;
    if (i !== lastSeg) {
      lastSeg = i;
      const sg = pod.segs[i] || {};
      nowKind.textContent = sg.k ? t(sg.k) : '';
      nowEn.textContent = sg.en || '';
      nowFr.textContent = sg.fr || '';
    }
    playBtn.innerHTML = audio.paused ? icons.play : icons.pause;
  };
  const evs = ['timeupdate', 'play', 'pause', 'seeked', 'loadedmetadata'];
  evs.forEach(e => audio.addEventListener(e, sync));
  sync();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: `${w.discover.title}`, artist: `English 2027 · ${t('Semaine')} ${w.week}`, album: w.theme, artwork: [{ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => { audio.currentTime = Math.max(0, audio.currentTime - 10); });
    navigator.mediaSession.setActionHandler('seekforward', () => { audio.currentTime = Math.min(pod.duration, audio.currentTime + 10); });
  }
  playBtn.addEventListener('click', () => { audio.paused ? audio.play().catch(() => {}) : audio.pause(); });
  el.querySelector('[data-back10]').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 10); });
  el.querySelector('[data-fwd10]').addEventListener('click', () => { audio.currentTime = Math.min(pod.duration, audio.currentTime + 10); });
  seek.addEventListener('input', () => { audio.currentTime = +seek.value; });
  el.querySelectorAll('[data-at]').forEach(b => b.addEventListener('click', () => { audio.currentTime = +b.dataset.at; if (audio.paused) audio.play().catch(() => {}); }));
  el.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
    const v = +b.dataset.speed;
    saveSettings({ listenRate: v });
    audio.playbackRate = audio.defaultPlaybackRate = v;
    el.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b));
  }));
  // On laisse la lecture continuer si on change de page ; on détache seulement l'affichage.
  return () => evs.forEach(e => audio.removeEventListener(e, sync));
}
