// Synthèse vocale (anglais américain) et reconnaissance vocale, via les API gratuites du navigateur.
import { state } from './store.js';
// Voix naturelle en ligne (branchée par grammar.js quand une clé IA existe).
let naturalVoiceFn = null, naturalCachedFn = null;
export function setNaturalVoice(fn, cachedFn) { naturalVoiceFn = fn; naturalCachedFn = cachedFn; }
const naturalRate = rate => Math.min(1.1, (rate || state.settings.rate || 0.85) + 0.15);

const synth = window.speechSynthesis;
export const ttsSupported = !!synth && 'SpeechSynthesisUtterance' in window;

const FEMALE = ['samantha', 'ava', 'allison', 'susan', 'zoe', 'nicky', 'joelle', 'jenny', 'aria', 'michelle', 'ana', 'emma', 'zira', 'google us english', 'female', 'victoria', 'kathy', 'serena'];
const MALE = ['alex', 'tom', 'aaron', 'evan', 'nathan', 'fred', 'guy', 'davis', 'eric', 'christopher', 'roger', 'steffan', 'david', 'mark', 'andrew', 'brian', 'male', 'ralph', 'junior'];
const QUALITY = ['natural', 'neural', 'premium', 'enhanced', 'online'];

let voices = [];
let voicesReady = null;

export function loadVoices() {
  if (!ttsSupported) return Promise.resolve([]);
  if (voicesReady) return voicesReady;
  voicesReady = new Promise(resolve => {
    const done = () => { voices = synth.getVoices(); if (voices.length) resolve(voices); };
    done();
    if (!voices.length) {
      synth.addEventListener('voiceschanged', done);
      setTimeout(() => { voices = synth.getVoices(); resolve(voices); }, 2500);
    }
  });
  return voicesReady;
}
if (ttsSupported) synth.addEventListener?.('voiceschanged', () => { voices = synth.getVoices(); });

const isUS = v => /^en[-_]US/i.test(v.lang);
const isEN = v => /^en/i.test(v.lang);

export function usVoices() { return voices.filter(isUS); }
export function hasUSVoice() { return voices.some(isUS); }

function score(v, names) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (names.some(x => n.includes(x))) s += 10;
  if (QUALITY.some(q => n.includes(q))) s += 4;
  if (v.localService) s += 1; // fonctionne hors ligne
  return s;
}

function bestVoice(gender) {
  const pool = voices.filter(isUS);
  const list = pool.length ? pool : voices.filter(isEN).filter(v => !/GB|AU|IN|IE|ZA/i.test(v.lang)).concat(voices.filter(isEN));
  if (!list.length) return null;
  const names = gender === 'm' ? MALE : FEMALE;
  return list.slice().sort((a, b) => score(b, names) - score(a, names))[0];
}

export function voiceFor(gender = 'f') {
  gender = gender[0];
  const wanted = gender === 'm' ? state.settings.voiceB : state.settings.voiceA;
  if (wanted) {
    const v = voices.find(x => x.name === wanted);
    if (v) return v;
  }
  return bestVoice(gender);
}

// Si une seule voix existe, on différencie les personnages par la hauteur.
function pitchFor(gender) {
  const a = voiceFor('f'), b = voiceFor('m');
  // 'f2' / 'm2' : troisième personnage, même voix mais hauteur différente.
  const second = gender.length > 1 ? (gender[0] === 'm' ? 0.88 : 1.18) : 1;
  if (a && b && a.name === b.name) return (gender[0] === 'm' ? 0.8 : 1.15) * (second === 1 ? 1 : second);
  return second;
}

// ---------- Voix enregistrées (voix neuronales pré-générées, dossier audio/) ----------
// Chaque phrase du programme existe en MP3 ; la synthèse du navigateur ne sert qu'en secours
// (mots ajoutés à la main, contenus importés).
export const normKey = s => String(s || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/…/g, ' ').replace(/\[|\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
let manifest = null;
const manifestReady = fetch('./audio/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(m => (manifest = m));
const audioEl = typeof Audio !== 'undefined' ? new Audio() : null;
if (audioEl) { audioEl.preload = 'auto'; }
const blobs = new Map();
function clipFor(text, gender) {
  if (!manifest) return null;
  const k = normKey(text);
  for (const g of [gender, gender[0], 'f', 'm']) if (manifest[g + '|' + k]) return './audio/' + manifest[g + '|' + k];
  return null;
}
export const hasRecording = (text, gender = 'f') => !!clipFor(text, gender);
function blobURL(url) {
  if (!blobs.has(url)) blobs.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('audio'); return r.blob(); }).then(b => URL.createObjectURL(b)).catch(e => { blobs.delete(url); throw e; }));
  return blobs.get(url);
}
export async function preload(texts) { await manifestReady; texts.forEach(([t, g]) => { const u = clipFor(t, g || 'f'); if (u) blobURL(u).catch(() => {}); }); }
let audioToken = 0;
let endCurrent = null; // termine la lecture en cours (pause, nouvelle phrase…)
function stopAudio() {
  audioToken++;
  if (endCurrent) endCurrent(true);
  if (audioEl && !audioEl.paused) audioEl.pause();
}
async function playClip(url, rate) {
  const token = ++audioToken;
  if (endCurrent) endCurrent(true);
  const src = await blobURL(url);
  if (token !== audioToken) return true;
  return new Promise(resolve => {
    let done = false, timer = null;
    const end = ok => {
      if (done) return;
      done = true; clearTimeout(timer);
      audioEl.removeEventListener('ended', onEnded); audioEl.removeEventListener('error', onError);
      if (endCurrent === end) endCurrent = null;
      resolve(ok);
    };
    const onEnded = () => end(true);
    const onError = () => end(false);
    endCurrent = end;
    audioEl.addEventListener('ended', onEnded);
    audioEl.addEventListener('error', onError);
    audioEl.src = src;
    audioEl.defaultPlaybackRate = rate;
    audioEl.playbackRate = rate;
    if ('preservesPitch' in audioEl) audioEl.preservesPitch = true;
    audioEl.play().then(() => {
      audioEl.playbackRate = rate;
      // Sécurité si « ended » n'arrive jamais.
      const d = isFinite(audioEl.duration) ? audioEl.duration : 8;
      timer = setTimeout(() => end(true), (d / rate) * 1000 + 1500);
    }).catch(() => end(false));
  });
}

// Avancement de la phrase en cours (0 → 1), pour suivre les mots pendant la lecture.
let ttsStart = 0, ttsEst = 0, ttsChar = -1, ttsLen = 1, ttsActive = false;
export function playbackProgress() {
  if (audioEl && endCurrent && !audioEl.paused && isFinite(audioEl.duration) && audioEl.duration > 0) {
    // Les enregistrements ont ~0,1 s de silence au début et ~0,15 s à la fin.
    const d = audioEl.duration, a = Math.min(0.1, d * 0.06), b = Math.min(0.15, d * 0.1);
    return Math.max(0, Math.min(1, (audioEl.currentTime - a) / Math.max(0.2, d - a - b)));
  }
  if (ttsActive) {
    if (ttsChar >= 0) return Math.min(1, ttsChar / ttsLen);
    return ttsEst ? Math.min(1, (performance.now() - ttsStart) / ttsEst) : 0;
  }
  return -1;
}

let current = null; // garde une référence (bug Chrome : onend non déclenché sinon)

// iOS / Safari : la première lecture doit partir d'un geste de l'utilisateur.
// On « déverrouille » la synthèse vocale au premier toucher, avec une phrase muette.
let unlocked = false;
const SILENT = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//OEwAAAAAAAAAAAAEluZm8AAAAPAAAABwAAA2AAVVVVVVVVVVVVVVVVVVVxcXFxcXFxcXFxcXFxcY6Ojo6Ojo6Ojo6Ojo6Oqqqqqqqqqqqqqqqqqqqqx8fHx8fHx8fHx8fHx8fj4+Pj4+Pj4+Pj4+Pj4///////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEIAAAAAAAAANgmVBi7QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//NExAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExFMAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExKYAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExKwAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExKwAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
function unlock() {
  if (unlocked) return;
  unlocked = true;
  if (audioEl) { try { audioEl.muted = true; audioEl.src = SILENT; audioEl.play().then(() => { audioEl.pause(); audioEl.muted = false; }).catch(() => { audioEl.muted = false; }); } catch (e) { /* */ } }
  if (!ttsSupported) return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
  } catch (e) { /* ignoré */ }
}
{
  ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
}

function utter(text, gender, rate, resolve) {
  const u = new SpeechSynthesisUtterance(text);
  const v = voiceFor(gender);
  if (v) u.voice = v;
  u.lang = v ? v.lang : 'en-US';
  u.rate = rate || state.settings.rate || 0.85;
  u.pitch = pitchFor(gender);
  u.volume = 1;
  let finished = false;
  const end = ok => { if (!finished) { finished = true; resolve(ok); } };
  ttsStart = performance.now(); ttsChar = -1; ttsLen = Math.max(1, text.length); ttsActive = true;
  ttsEst = Math.max(800, text.length * 62 / u.rate);
  u.onboundary = e => { if (current === u && typeof e.charIndex === 'number') ttsChar = e.charIndex; };
  u.onend = () => { if (current === u) ttsActive = false; end(true); };
  u.onerror = () => { if (current === u) ttsActive = false; end(false); };
  current = u;
  try { synth.resume(); } catch (e) { /* */ }
  synth.speak(u);
  // Sécurité : certains navigateurs ne déclenchent pas onend.
  const max = Math.max(5000, text.length * 180 / u.rate);
  setTimeout(() => end(true), max);
}

export async function speak(text, { gender = 'f', rate, device = false } = {}) {
  if (!text) return false;
  if (!device && state.settings.voiceSource !== 'device' && audioEl) {
    // Sur iPhone, la voix de l'appareil doit démarrer pendant le geste : pas d'attente si la liste des sons est déjà chargée.
    // Voix naturelle déjà préparée (dialogue ou texte) : prioritaire sur l'enregistrement.
    if (naturalCachedFn && state.settings.naturalVoice !== false) {
      const token = audioToken;
      const nurl = await naturalCachedFn(text, gender).catch(() => null);
      if (token !== audioToken) return true;
      if (nurl) { const ok = await playClip(nurl, naturalRate(rate)).catch(() => false); if (ok) return true; }
    }
    if (!manifest) await manifestReady;
    const url = clipFor(text, gender);
    if (url) {
      if (ttsSupported && (synth.speaking || synth.pending)) synth.cancel();
      const ok = await playClip(url, rate || state.settings.rate || 0.85).catch(() => false);
      if (ok) return true;
    }
    if (naturalVoiceFn && state.settings.geminiKey && state.settings.naturalVoice !== false && navigator.onLine !== false) {
      const token = audioToken;
      const nurl = await naturalVoiceFn(text, gender).catch(() => null);
      if (token !== audioToken) return true; // une autre lecture a commencé entre-temps
      if (nurl) {
        const ok = await playClip(nurl, naturalRate(rate)).catch(() => false);
        if (ok) return true;
      }
    }
  }
  return speakTTS(text, { gender, rate });
}

function speakTTS(text, { gender = 'f', rate } = {}) {
  return new Promise(resolve => {
    if (!ttsSupported || !text) return resolve(false);
    unlock();
    // Safari ignore parfois une lecture lancée juste après une annulation : on laisse un court délai.
    if (synth.speaking || synth.pending) {
      synth.cancel();
      setTimeout(() => utter(text, gender, rate, resolve), 120);
    } else {
      utter(text, gender, rate, resolve);
    }
  });
}

export function stop() { ttsActive = false; stopAudio(); if (ttsSupported && (synth.speaking || synth.pending)) synth.cancel(); }

export function say(text, gender = 'f') { stop(); return speak(text, { gender }); }

// Lecteur de dialogue synchronisé phrase par phrase.
// Chaque réplique est prononcée séparément : la mise en évidence change
// exactement au début de chaque phrase (synchronisation au niveau de la phrase).
export class DialoguePlayer {
  constructor(lines, { genderOf, onLine, onState }) {
    this.lines = lines;
    this.genderOf = genderOf;
    this.onLine = onLine || (() => {});
    this.onState = onState || (() => {});
    this.index = 0;
    this.playing = false;
    this.token = 0;
    preload(lines.map(l => [l.en, genderOf(l)]));
  }
  async _run(single = false) {
    const token = ++this.token;
    this.playing = true;
    this.onState(true);
    while (this.index < this.lines.length && token === this.token) {
      const line = this.lines[this.index];
      this.onLine(this.index);
      await speak(line.en, { gender: this.genderOf(line) });
      if (token !== this.token) return;
      if (single) break;
      this.index += 1;
      // Mode « une phrase à la fois » : on s'arrête après chaque réplique.
      if (this.stepMode && this.index < this.lines.length) break;
      await new Promise(r => setTimeout(r, 350));
    }
    if (token === this.token) {
      this.playing = false;
      this.onState(false);
      if (this.index >= this.lines.length) { this.index = 0; this.onLine(-1); }
    }
  }
  play() { stop(); this._run(); }
  pause() { this.token++; stop(); this.playing = false; this.onState(false); this.onLine(this.index); }
  toggle() { this.playing ? this.pause() : this.play(); }
  restart() { this.token++; stop(); this.index = 0; this.play(); }
  next() { this.index = Math.min(this.lines.length - 1, this.index + 1); if (this.playing) this.play(); else this.onLine(this.index); }
  prev() { this.index = Math.max(0, this.index - 1); if (this.playing) this.play(); else this.onLine(this.index); }
  playOne(i) { this.token++; stop(); this.index = i; this._run(true); }
  destroy() { this.token++; stop(); }
}

// ---------- Reconnaissance vocale ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const sttSupported = !!Recognition;

export function listen({ onInterim, onFinal, onEnd, onError, lang = 'en-US', continuous = false }) {
  if (!Recognition) return null;
  const r = new Recognition();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = continuous;
  r.maxAlternatives = 3;
  let finalText = '', alts = [], conf = 0;
  r.onresult = e => {
    if (continuous) {
      // Plusieurs phrases : on reconstruit tout le texte entendu à chaque résultat.
      let fin = '', interim = '';
      for (let i = 0; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) fin += res[0].transcript + ' '; else interim += res[0].transcript + ' '; }
      finalText = fin.replace(/\s+/g, ' ').trim();
      onInterim && onInterim((finalText + ' ' + interim).replace(/\s+/g, ' ').trim());
      return;
    }
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const t = res[0].transcript;
      if (res.isFinal) {
        finalText += t;
        conf = res[0].confidence || 0;
        alts = [...res].map(a => a.transcript);
      } else interim += t;
    }
    onInterim && onInterim((finalText + ' ' + interim).trim());
  };
  r.onerror = e => onError && onError(e.error);
  r.onend = () => { onFinal && onFinal(finalText.trim(), { alts: alts.length ? alts : [finalText.trim()], confidence: conf }); onEnd && onEnd(); };
  try { r.start(); } catch (e) { onError && onError('start'); return null; }
  return r;
}
