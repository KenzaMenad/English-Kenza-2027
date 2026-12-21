import { db } from './db.js';
import { newSrs, schedule, todayKey, addDays, status, isDue } from './srs.js';
import { slug } from './util.js';

export const DEFAULT_SETTINGS = {
  lang: 'fr',
  days: [1, 3, 5],            // lundi, mercredi, vendredi
  duration: 25,               // minutes
  newPerSession: 12,
  difficulty: 'normal',       // easy | normal | hard
  rate: 0.85,
  voiceSource: 'recorded',
  geminiKey: '',               // clé gratuite Google AI Studio (correction par IA)
  geminiModel: '',
  voiceA: '',                 // voix féminine (nom)
  voiceB: '',                 // voix masculine (nom)
  showTranslations: true,
  highlight: true,
  noHints: false,
  reminderTime: '19:00',
  placement: null,            // résultat du test de niveau
  placementSkipped: false,
  weeklyGoal: 3,              // séances par semaine
};

export const state = {
  settings: { ...DEFAULT_SETTINGS },
  words: new Map(),
  progress: { completed: {} },   // id séance → { date, score }
  log: {},                       // 'YYYY-MM-DD' → { reviews, correct, sessions, produced, minutes }
  manualQueue: [],               // mots ajoutés à la main à la file de révision
  packs: [],                     // packs de contenu importés (semaines supplémentaires)
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn()); }

export async function load() {
  const [words, meta] = await Promise.all([db.getAll('words'), db.getAllMeta()]);
  state.words = new Map(words.map(w => [w.id, w]));
  state.settings = { ...DEFAULT_SETTINGS, ...(meta.settings || {}) };
  state.progress = meta.progress || { completed: {} };
  state.log = meta.log || {};
  state.manualQueue = meta.manualQueue || [];
  state.packs = meta.packs || [];
  state.journal = meta.journal || [];
  state.cycle = meta.cycle || { periods: [] };
  state.chats = meta.chats || [];
}

export function saveSettings(patch) {
  Object.assign(state.settings, patch);
  db.put('meta', state.settings, 'settings');
  emit();
}
function saveMeta(key) { return db.put('meta', state[key], key); }

// ---------- Journal (textes libres) ----------
export function saveJournal(entry) {
  const list = state.journal || (state.journal = []);
  const i = list.findIndex(e => e.id === entry.id);
  if (i >= 0) list[i] = entry; else list.unshift(entry);
  saveMeta('journal');
  emit();
}
// ---------- Chat avec l'IA ----------
export function saveChat(chat) {
  const list = state.chats || (state.chats = []);
  const i = list.findIndex(c => c.id === chat.id);
  chat.updated = Date.now();
  if (i >= 0) list.splice(i, 1);
  list.unshift(chat);
  state.chats = list.slice(0, 50);
  saveMeta('chats');
}
export function deleteChat(id) { state.chats = (state.chats || []).filter(c => c.id !== id); saveMeta('chats'); emit(); }
// ---------- Mon cycle (journal) ----------
export function saveCycle(c) { state.cycle = c; saveMeta('cycle'); emit(); }

export function deleteJournal(id) {
  state.journal = (state.journal || []).filter(e => e.id !== id);
  saveMeta('journal');
  emit();
}

// ---------- Dictionnaire ----------
export function wordId(en) { return slug(en); }

export function addWord(entry, source = 'custom') {
  const id = entry.id || wordId(entry.en);
  if (state.words.has(id)) return state.words.get(id);
  const w = {
    id,
    en: entry.en.trim(),
    fr: (entry.fr || '').trim(),
    def: entry.def || '',
    use: entry.use || '',
    ipa: entry.ipa || '',
    ex: entry.ex || '',
    exFr: entry.exFr || '',
    ex2: entry.ex2 || '',
    ex2Fr: entry.ex2Fr || '',
    ...(entry.week ? { week: entry.week } : {}),
    theme: entry.theme || 'Mes mots',
    match: entry.match || null,
    source,
    addedAt: todayKey(),
    srs: newSrs(),
    total: 0,
    correct: 0,
    produced: 0,
    history: [],
  };
  w.srs.due = todayKey(); // prêt pour une première révision
  state.words.set(id, w);
  db.put('words', w);
  emit();
  return w;
}

export function addWords(entries, source) {
  const added = [];
  const toSave = [];
  entries.forEach(e => {
    const id = e.id || wordId(e.en);
    if (state.words.has(id)) return;
    const w = {
      id, en: e.en, fr: e.fr || '', def: e.def || '', use: e.use || '', ipa: e.ipa || '', ex: e.ex || '', exFr: e.exFr || '',
      theme: e.theme || 'Mes mots', match: e.match || null, source, addedAt: todayKey(),
      srs: { ...newSrs(), due: addDays(todayKey(), 1) }, total: 0, correct: 0, produced: 0, history: [],
    };
    state.words.set(id, w); toSave.push(w); added.push(w);
  });
  if (toSave.length) db.putMany('words', toSave);
  emit();
  return added;
}

export function updateWord(id, patch) {
  const w = state.words.get(id);
  if (!w) return;
  Object.assign(w, patch);
  db.put('words', w);
  emit();
}

export function deleteWord(id) {
  state.words.delete(id);
  db.delete('words', id);
  state.manualQueue = state.manualQueue.filter(x => x !== id);
  saveMeta('manualQueue');
  emit();
}

// Enregistre une réponse : met à jour la répétition espacée et l'historique.
// grade : 0..3 ; type : nom de l'exercice ; productive : l'exercice demandait de produire le mot.
export function recordAnswer(id, grade, type, productive = false) {
  const w = state.words.get(id);
  if (!w) return;
  const ok = grade >= 1;
  // Une seule mise à jour du calendrier par mot et par jour, sauf en cas d'erreur.
  const today = todayKey();
  if (w.srs.last !== today || !ok) w.srs = schedule(w.srs, grade);
  else if (ok && w.srs.lastOk === false) w.srs.lastOk = true;
  w.total += 1;
  if (ok) w.correct += 1;
  if (ok && productive) w.produced += 1;
  w.history.push({ d: Date.now(), ok, g: grade, t: type });
  if (w.history.length > 200) w.history = w.history.slice(-200);
  db.put('words', w);
  logActivity({ reviews: 1, correct: ok ? 1 : 0, produced: ok && productive ? 1 : 0 });
  state.manualQueue = state.manualQueue.filter(x => x !== id);
  saveMeta('manualQueue');
}

export function markProduced(ids) {
  ids.forEach(id => {
    const w = state.words.get(id);
    if (!w) return;
    w.produced += 1;
    db.put('words', w);
  });
  if (ids.length) logActivity({ produced: ids.length });
}

export function addToManualQueue(id) {
  if (!state.manualQueue.includes(id)) {
    state.manualQueue.push(id);
    saveMeta('manualQueue');
    emit();
  }
}

export function dueWords() {
  const today = todayKey();
  const list = [...state.words.values()].filter(w => isDue(w, today) || state.manualQueue.includes(w.id));
  return list;
}

export function wordsByStatus() {
  const out = { new: 0, learning: 0, review: 0, mastered: 0 };
  const today = todayKey();
  state.words.forEach(w => { out[status(w, today)] += 1; });
  return out;
}

// ---------- Activité ----------
export function logActivity(delta) {
  const k = todayKey();
  const e = state.log[k] || { reviews: 0, correct: 0, sessions: 0, produced: 0, minutes: 0 };
  Object.entries(delta).forEach(([key, v]) => { e[key] = (e[key] || 0) + v; });
  state.log[k] = e;
  saveMeta('log');
}

export function completeSession(id, score = null, minutes = 0) {
  const first = !state.progress.completed[id];
  state.progress.completed[id] = { date: todayKey(), score };
  saveMeta('progress');
  if (first) logActivity({ sessions: 1, minutes });
  else logActivity({ minutes });
  emit();
}

export function isCompleted(id) { return !!state.progress.completed[id]; }

// ---------- Packs de contenu ----------
export function addPack(pack) {
  state.packs = state.packs.filter(p => p.week !== pack.week);
  state.packs.push(pack);
  state.packs.sort((a, b) => a.week - b.week);
  saveMeta('packs');
  emit();
}

// ---------- Sauvegarde ----------
export function exportData() {
  return JSON.stringify({
    app: 'english-2027',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    progress: state.progress,
    log: state.log,
    manualQueue: state.manualQueue,
    packs: state.packs,
    journal: state.journal || [],
    cycle: state.cycle || { periods: [] },
    chats: state.chats || [],
    words: [...state.words.values()],
  }, null, 2);
}

export async function importData(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (data.app !== 'english-2027' || !Array.isArray(data.words)) throw new Error('Fichier non reconnu');
  await db.clear('words');
  await db.clear('meta');
  await db.putMany('words', data.words);
  await db.put('meta', { ...DEFAULT_SETTINGS, ...(data.settings || {}) }, 'settings');
  await db.put('meta', data.progress || { completed: {} }, 'progress');
  await db.put('meta', data.log || {}, 'log');
  await db.put('meta', data.manualQueue || [], 'manualQueue');
  await db.put('meta', data.packs || [], 'packs');
  await db.put('meta', data.journal || [], 'journal');
  await db.put('meta', data.cycle || { periods: [] }, 'cycle');
  await db.put('meta', data.chats || [], 'chats');
  await load();
  emit();
}

export async function resetAll() {
  await db.clear('words');
  await db.clear('meta');
  await load();
  emit();
}
