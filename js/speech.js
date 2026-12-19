// Synthèse vocale (anglais américain) et reconnaissance vocale, via les API gratuites du navigateur.
import { state } from './store.js';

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

let current = null; // garde une référence (bug Chrome : onend non déclenché sinon)

// iOS / Safari : la première lecture doit partir d'un geste de l'utilisateur.
// On « déverrouille » la synthèse vocale au premier toucher, avec une phrase muette.
let unlocked = false;
function unlock() {
  if (unlocked || !ttsSupported) return;
  unlocked = true;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
  } catch (e) { /* ignoré */ }
}
if (ttsSupported) {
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
  u.onend = () => end(true);
  u.onerror = () => end(false);
  current = u;
  try { synth.resume(); } catch (e) { /* */ }
  synth.speak(u);
  // Sécurité : certains navigateurs ne déclenchent pas onend.
  const max = Math.max(5000, text.length * 180 / u.rate);
  setTimeout(() => end(true), max);
}

export function speak(text, { gender = 'f', rate } = {}) {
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

export function stop() { if (ttsSupported && (synth.speaking || synth.pending)) synth.cancel(); }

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

export function listen({ onInterim, onFinal, onEnd, onError }) {
  if (!Recognition) return null;
  const r = new Recognition();
  r.lang = 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let finalText = '';
  r.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t; else interim += t;
    }
    onInterim && onInterim((finalText + ' ' + interim).trim());
  };
  r.onerror = e => onError && onError(e.error);
  r.onend = () => { onFinal && onFinal(finalText.trim()); onEnd && onEnd(); };
  try { r.start(); } catch (e) { onError && onError('start'); return null; }
  return r;
}
