import { sample } from '../util.js';
import week1 from './week1.js';
import week2 from './week2.js';
import week3 from './week3.js';
import week4 from './week4.js';
import week5 from './week5.js';
import week6 from './week6.js';
import week7 from './week7.js';
import week8 from './week8.js';
import { state, wordId } from '../store.js';
import { EXAMPLES } from './examples.js';
import { DIALOGUES2 } from './dialogues2.js';

export const BUILTIN_WEEKS = [week1, week2, week3, week4, week5, week6, week7, week8].map(w => DIALOGUES2[w.week] && !w.discover2 ? { ...w, discover2: DIALOGUES2[w.week] } : w);
// Séances d'une semaine, dans l'ordre (le 2e dialogue n'existe que si la semaine en a un).
export const kindsOf = w => ['discover', 'discover2', 'remember', 'speak'].filter(k => w[k]);
// Tous les dialogues d'une semaine.
export const dialoguesOf = w => [w.discover, w.discover2].filter(Boolean);

export const KINDS = {
  discover: { label: 'Discover', fr: 'Découvrir', day: 1, desc: 'Un dialogue en situation et 10 à 15 mots utiles' },
  discover2: { label: 'Discover 2', fr: 'Découvrir 2', day: 2, desc: 'Un deuxième dialogue sur le même thème, avec de nouveaux mots' },
  remember: { label: 'Remember', fr: 'Mémoriser', day: 2, desc: 'Rappel actif : retrouver les mots sans aide' },
  speak: { label: 'Speak', fr: 'Parler', day: 3, desc: 'Construire des phrases et répondre à voix haute' },
};

export function allWeeks() {
  const map = new Map(BUILTIN_WEEKS.map(w => [w.week, w]));
  (state.packs || []).forEach(p => map.set(p.week, p));
  return [...map.values()].sort((a, b) => a.week - b.week);
}

export function allSessions() {
  const out = [];
  allWeeks().forEach(w => {
    kindsOf(w).forEach(kind => {
      const s = w[kind];
      out.push({ id: s.id, kind, week: w.week, weekObj: w, title: kind.startsWith('discover') ? s.title : `${KINDS[kind].label} · ${w.theme}`, data: s });
    });
  });
  return out;
}

// Phrases pour les réflexes chronométrés et le shadowing, tirées des semaines données.
export function linePool(weeks, maxWords = 14) {
  return weeks.flatMap(w => dialoguesOf(w).flatMap(d => d.lines.filter(l => l.en.split(' ').length <= maxWords).map(l => ({ en: l.en, fr: l.fr, gender: (d.speakers[l.s] || {}).gender || 'f' }))));
}
export function timedPool(weeks) {
  const quick = weeks.flatMap(w => [...(w.speak?.quick || []), ...(w.remember?.translate || [])].map(q => ({ en: [].concat(q.en)[0], fr: q.fr, gender: 'f' })));
  return [...quick, ...linePool(weeks, 12)];
}
export function timedItems(weeks, n) { return sample(timedPool(weeks), n).map(x => ({ kind: 'timed', ...x })); }
export function shadowItems(weeks, n) { return sample(linePool(weeks, 16), n).map(x => ({ kind: 'shadow', ...x })); }

// Numéro du jour d'une séance dans sa semaine (1, 2, 3…).
export const dayOf = s => kindsOf(s.weekObj).indexOf(s.kind) + 1;

export function sessionById(id) { return allSessions().find(s => s.id === id); }

// Prochaine séance : la première non faite APRÈS la dernière séance terminée
// (un dialogue ajouté dans une semaine déjà passée ne fait pas revenir en arrière ; il reste disponible dans Mon programme).
export function nextSession() {
  const all = allSessions();
  let last = -1;
  all.forEach((s, i) => { if (state.progress.completed[s.id]) last = i; });
  return all.find((s, i) => i > last && !state.progress.completed[s.id]) || all.find(s => !state.progress.completed[s.id]) || null;
}

// Vocabulaire d'une semaine (pour les séances Remember / Speak)
export function weekVocab(week) {
  const w = allWeeks().find(x => x.week === week);
  return w ? dialoguesOf(w).flatMap(d => d.vocab).map(v => ({ ...v, theme: w.theme })) : [];
}

// Semaine en cours du programme (celle de la prochaine séance, sinon la dernière).
export function currentWeek() {
  const n = nextSession();
  if (n) return n.week;
  const ws = allWeeks();
  return ws.length ? ws[ws.length - 1].week : 1;
}
// Semaine à laquelle appartient un mot du dictionnaire.
let weekIdx = null, weekIdxSize = -1;
export function weekOfWord(w) {
  if (w.week) return w.week;
  const ws = allWeeks();
  if (!weekIdx || weekIdxSize !== ws.length) {
    weekIdx = new Map(); weekIdxSize = ws.length;
    ws.forEach(x => dialoguesOf(x).flatMap(d => d.vocab).forEach(v => { const k = v.en.toLowerCase(); if (!weekIdx.has(k)) weekIdx.set(k, x.week); }));
  }
  const hit = weekIdx.get((w.en || '').toLowerCase());
  if (hit) return hit;
  const m = /^w(\d+)-/.exec(w.source || '');
  if (m) return +m[1];
  const s = w.source && sessionById(w.source);
  if (s) return s.week;
  // Mots ajoutés par l'utilisatrice sans semaine (journal, anciennes versions) : semaine en cours.
  return currentWeek();
}

// Recherche d'une entrée de contenu (pour un mot cliqué dans un dialogue)
export function lookupContent(term) {
  const t = term.toLowerCase().replace(/[’]/g, "'");
  for (const w of allWeeks()) {
    for (const v of dialoguesOf(w).flatMap(d => d.vocab)) {
      const base = v.en.toLowerCase().replace(/[…?!.()]/g, '').trim();
      if (base === t || base.split(' ')[0] === t) return { ...v, ex: (v.ex || '').replace(/\[|\]/g, ''), theme: w.theme };
    }
  }
  return null;
}

export const ROADMAP = [
  [1, 'Janvier', 'Faire connaissance'], [2, 'Janvier', 'Parler de son travail'], [3, 'Janvier', 'Commander au restaurant'], [4, 'Janvier', 'Organiser un week-end'],
  [5, 'Février', 'Faire des courses'], [6, 'Février', 'Parler de ses habitudes'], [7, 'Février', 'Exprimer ses émotions'], [8, 'Février', 'Donner son opinion'],
  [9, 'Mars', "Voyager : à l'aéroport"], [10, 'Mars', "À l'hôtel"], [11, 'Mars', 'Demander son chemin'], [12, 'Mars', 'Raconter une expérience'], [13, 'Mars', 'Révision et conversation libre'],
  [14, 'Avril', 'Prendre soin de sa santé'], [15, 'Avril', 'Le logement'], [16, 'Avril', 'Faire des projets'], [17, 'Avril', 'Parler de ses envies'],
  [18, 'Mai', 'Small talk et conversation informelle'], [19, 'Mai', 'Gérer une situation imprévue'], [20, 'Mai', 'Téléphone et messages'], [21, 'Mai', 'Faire une réclamation'], [22, 'Mai', 'Révision et conversation libre'],
  [23, 'Juin', 'Sport et bien-être'], [24, 'Juin', 'Séries, films et culture'], [25, 'Juin', 'Raconter une anecdote'], [26, 'Juin', 'Amitié et relations'],
  [27, 'Juillet', "Les vacances d'été"], [28, 'Juillet', 'Road trip'], [29, 'Juillet', 'Nature et météo'], [30, 'Juillet', 'Faire la fête'], [31, 'Juillet', 'Révision et conversation libre'],
  [32, 'Août', 'Argent et budget'], [33, 'Août', 'La technologie au quotidien'], [34, 'Août', 'Les réseaux sociaux'], [35, 'Août', 'Exprimer un désaccord poliment'],
  [36, 'Septembre', 'La rentrée et ses objectifs'], [37, 'Septembre', 'Réunions de travail'], [38, 'Septembre', "L'entretien d'embauche"], [39, 'Septembre', 'Convaincre et négocier'],
  [40, 'Octobre', 'Nuances : décrire une personnalité'], [41, 'Octobre', 'Exprimer des regrets'], [42, 'Octobre', 'Hypothèses et « what if »'], [43, 'Octobre', 'Débattre d’un sujet de société'], [44, 'Octobre', 'Révision et conversation libre'],
  [45, 'Novembre', 'Raconter un film ou un livre'], [46, 'Novembre', 'Humour et expressions idiomatiques'], [47, 'Novembre', 'Thanksgiving et traditions'], [48, 'Novembre', 'Souvenirs et nostalgie'],
  [49, 'Décembre', 'Conversations spontanées'], [50, 'Décembre', 'Les fêtes de fin d’année'], [51, 'Décembre', 'Défi fluidité'], [52, 'Décembre', 'Bilan de l’année et projets 2028'],
];

export const QUOTES = [
  ['Small steps every day lead to big changes.', 'Des petits pas chaque jour mènent à de grands changements.'],
  ['You don’t have to be perfect to be understood.', 'Pas besoin d’être parfaite pour être comprise.'],
  ['Every word you use is a word you own.', 'Chaque mot que tu utilises devient vraiment le tien.'],
  ['Mistakes are proof that you are trying.', 'Les erreurs prouvent que tu essaies.'],
  ['Speak first. Perfect later.', 'Parle d’abord. Perfectionne ensuite.'],
  ['Progress, not perfection.', 'Le progrès, pas la perfection.'],
  ['A little every day goes a long way.', 'Un peu chaque jour, ça mène loin.'],
  ['Confidence comes from practice, not from waiting.', 'La confiance vient de la pratique, pas de l’attente.'],
  ['The best time to start was yesterday. The next best time is now.', 'Le meilleur moment pour commencer, c’était hier. Le suivant, c’est maintenant.'],
  ['Your future self will thank you for today.', 'Ton « toi » du futur te remerciera pour aujourd’hui.'],
  ['Fluency is built one conversation at a time.', 'La fluidité se construit une conversation à la fois.'],
  ['Be patient. You are learning a whole new voice.', 'Sois patiente : tu apprends une toute nouvelle voix.'],
  ['Don’t translate. Just say it.', 'Ne traduis pas. Dis-le.'],
  ['Slow progress is still progress.', 'Un progrès lent reste un progrès.'],
  ['Show up, even on the quiet days.', 'Sois présente, même les jours calmes.'],
  ['Words you repeat become words you remember.', 'Les mots que tu répètes deviennent des mots que tu retiens.'],
  ['You know more than you think.', 'Tu en sais plus que tu ne le penses.'],
  ['Keep going. It’s working.', 'Continue. Ça fonctionne.'],
  ['Today’s effort is tomorrow’s ease.', 'L’effort d’aujourd’hui fait l’aisance de demain.'],
  ['Curiosity is the best teacher.', 'La curiosité est le meilleur des professeurs.'],
  ['One more word, one more step.', 'Un mot de plus, un pas de plus.'],
  ['Learning a language is a journey, not a race.', 'Apprendre une langue est un voyage, pas une course.'],
  ['Say it out loud. Your voice deserves practice too.', 'Dis-le à voix haute : ta voix mérite aussi de s’entraîner.'],
  ['Consistency beats intensity.', 'La régularité l’emporte sur l’intensité.'],
];

// Deux exemples par mot : [{ en, fr }]. Mots du programme : exemples intégrés ;
// mots ajoutés à la main : ceux saisis par l'utilisateur.
const stripBr = s => String(s || '').replace(/\[|\]/g, '');
let exIndex = null;
function buildExIndex() {
  exIndex = new Map();
  for (const w of allWeeks()) for (const v of dialoguesOf(w).flatMap(d => d.vocab)) {
    const e = EXAMPLES[v.en];
    const list = [];
    if (v.ex) list.push({ en: stripBr(v.ex), fr: (e && e[0]) || v.exFr || '' });
    if (e && e[1]) list.push({ en: stripBr(e[1][0]), fr: e[1][1] || '' });
    if (v.ex2) list.push({ en: stripBr(v.ex2), fr: v.ex2Fr || '' });
    exIndex.set(wordId(v.en), list.slice(0, 2));
  }
}
export function examplesFor(word) {
  if (!word) return [];
  if (!exIndex) buildExIndex();
  const built = exIndex.get(word.id || wordId(word.en));
  if (built && built.length) return built;
  const list = [];
  if (word.ex) list.push({ en: stripBr(word.ex), fr: word.exFr || '' });
  if (word.ex2) list.push({ en: stripBr(word.ex2), fr: word.ex2Fr || '' });
  return list;
}
