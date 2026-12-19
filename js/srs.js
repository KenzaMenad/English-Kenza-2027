// Répétition espacée : calendrier de base J+1, J+3, J+7, J+14, J+30,
// ajusté selon la facilité de chaque mot (ease) et les réponses.
export const BASE_STEPS = [1, 3, 7, 14, 30];
const DAY = 86400000;

export function todayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d + n));
}
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / DAY);
}

export function newSrs() {
  return { step: 0, interval: 0, ease: 2.5, due: todayKey(), reps: 0, lapses: 0, last: null, lastOk: null };
}

// grade : 0 = oublié, 1 = difficile, 2 = bien, 3 = facile
export function schedule(srs, grade) {
  const s = { ...srs };
  const today = todayKey();
  s.reps += 1;
  s.last = today;
  if (grade === 0) {
    s.lapses += 1;
    s.step = 0;
    s.interval = 1;
    s.ease = Math.max(1.3, s.ease - 0.2);
    s.lastOk = false;
  } else if (grade === 1) {
    s.ease = Math.max(1.3, s.ease - 0.15);
    s.interval = Math.max(1, Math.round((s.interval || 1) * 1.2));
    s.lastOk = true;
  } else {
    const jump = grade === 3 ? 2 : 1;
    if (grade === 3) s.ease = Math.min(3.0, s.ease + 0.15);
    const prev = s.interval || 1;
    s.step += jump;
    if (s.step <= BASE_STEPS.length) {
      // On adapte le calendrier de base à la facilité du mot.
      s.interval = Math.max(1, Math.round(BASE_STEPS[s.step - 1] * (s.ease / 2.5)));
    } else {
      s.interval = Math.round(prev * s.ease);
    }
    if (grade === 3) s.interval = Math.round(s.interval * 1.15);
    s.interval = Math.min(s.interval, 365);
    s.lastOk = true;
  }
  s.due = addDays(today, s.interval);
  return s;
}

export function isDue(word, today = todayKey()) {
  return !!word.srs && word.srs.due <= today;
}

export function successRate(word) {
  return word.total ? word.correct / word.total : null;
}

// Statut affiché : Nouveau, En cours d'apprentissage, À revoir, Maîtrisé.
export function status(word, today = todayKey()) {
  if (!word.total) return 'new';
  const rate = successRate(word);
  if (word.srs.lastOk === false || word.srs.due <= today) return 'review';
  if (word.srs.interval >= 30 && rate >= 0.7) return 'mastered';
  return 'learning';
}

export const STATUS_LABEL = {
  new: 'Nouveau',
  learning: "En cours d'apprentissage",
  review: 'À revoir',
  mastered: 'Maîtrisé',
};

// Priorité : mots oubliés, faible taux de réussite, peu utilisés activement.
export function priority(word) {
  const rate = successRate(word) ?? 0.5;
  return (word.srs.lapses * 2) + (1 - rate) * 3 + (word.produced ? 0 : 1.5) + (word.srs.lastOk === false ? 2 : 0);
}

// Niveau d'exercice selon la maîtrise : du passif vers l'actif.
// 0 reconnaissance → 1 rappel guidé → 2 rappel actif → 3 production
export function stage(word) {
  const st = word.srs ? word.srs.step : 0;
  if (!word.total || st === 0) return word.srs && word.srs.lapses ? 1 : 0;
  if (st === 1) return 1;
  if (st === 2) return 2;
  return 3;
}
