// Notation de la prononciation : on compare ce que la reconnaissance vocale a compris
// avec la phrase attendue, mot par mot.
import { esc, h } from './util.js';
import { icons } from './icons.js';
import { t } from './i18n.js';
import { listen, sttSupported, stop, speak, say } from './speech.js';

const CONTRACTIONS = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "he's": 'he is', "she's": 'she is',
  "it's": 'it is', "that's": 'that is', "there's": 'there is', "what's": 'what is', "where's": 'where is', "who's": 'who is',
  "how's": 'how is', "let's": 'let us', "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "we'll": 'we will', "it'll": 'it will', "i'd": 'i would', "you'd": 'you would',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not', "cannot": 'can not', "won't": 'will not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not',
  "wouldn't": 'would not', "couldn't": 'could not', "shouldn't": 'should not', "gonna": 'going to', "wanna": 'want to',
  "ok": 'okay', "o.k.": 'okay', "alright": 'all right',
};
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty'];
NUM[30] = 'thirty'; NUM.length = 31;

const normTok = w => {
  w = w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
  if (/^\d+$/.test(w) && NUM[+w]) w = NUM[+w];
  return w;
};
const expand = w => (CONTRACTIONS[w] || w).split(' ');

// Mots de la phrase attendue, avec leur forme affichée.
function targetWords(text) {
  const out = [];
  String(text).split(/\s+/).filter(Boolean).forEach((raw, i) => {
    const n = normTok(raw);
    if (!n) return;
    expand(n).forEach(p => out.push({ raw, i, n: p.replace(/'/g, '') }));
  });
  return out;
}
const heardWords = text => String(text).split(/\s+/).map(normTok).filter(Boolean).flatMap(expand).map(w => w.replace(/'/g, ''));

// Plus longue sous-séquence commune : quels mots attendus ont été entendus, dans l'ordre.
function lcsMatch(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const ok = new Array(m).fill(false);
  let i = 0, j = 0;
  while (i < m && j < n) { if (a[i] === b[j]) { ok[i] = true; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return ok;
}

export function scoreSpeech(target, heardAlts) {
  const tw = targetWords(target);
  let best = null;
  (Array.isArray(heardAlts) ? heardAlts : [heardAlts]).filter(Boolean).forEach(alt => {
    const hw = heardWords(alt);
    const ok = lcsMatch(tw.map(x => x.n), hw);
    const hits = ok.filter(Boolean).length;
    const extra = Math.max(0, hw.length - hits);
    const score = tw.length ? Math.max(0, Math.round(100 * (hits - extra * 0.25) / tw.length)) : 0;
    if (!best || score > best.score) best = { score, ok, heard: alt };
  });
  if (!best) best = { score: 0, ok: tw.map(() => false), heard: '' };
  // Par mot affiché : réussi seulement si toutes ses parties ont été entendues.
  const words = String(target).split(/\s+/).filter(Boolean).map((raw, i) => {
    const parts = tw.map((x, k) => [x, k]).filter(([x]) => x.i === i);
    return { raw, ok: parts.length === 0 || parts.every(([, k]) => best.ok[k]) };
  });
  return { score: Math.min(100, best.score), words, heard: best.heard };
}

export const scoreLabel = s => s >= 90 ? t('Excellent') : s >= 75 ? t('Très bien') : s >= 55 ? t('Presque') : t('À retravailler');
export const scoreToGrade = s => s >= 90 ? 3 : s >= 75 ? 2 : s >= 55 ? 1 : 0;

export function wordsHTML(words) {
  return words.map(w => `<span class="pw ${w.ok ? 'ok' : 'miss'}"${w.ok ? '' : ` data-pw="${esc(w.raw.replace(/[^\w'’-]/g, ''))}" role="button"`}>${esc(w.raw)}</span>`).join(' ');
}

function errorText(err) {
  if (err === 'not-allowed') return t('Micro refusé : autorise le micro pour cette app dans les réglages.');
  if (err === 'service-not-allowed') return t('Sur iPhone, active « Siri » et « Dictée » (Réglages › Général › Clavier). Si ça ne marche toujours pas depuis l’icône, ouvre l’app dans Safari.');
  if (err === 'network') return t('La reconnaissance vocale a besoin d’Internet. Réessaie connecté(e).');
  if (err === 'no-speech') return t('Je n’ai rien entendu. Parle juste après avoir touché le bouton.');
  return t('La reconnaissance vocale n’a pas fonctionné. Réessaie.');
}

// Bloc « Dis la phrase, je te note ». onScore({score, words, heard}) à chaque essai.
export function scoreBox(container, { text, gender = 'f', onScore, onFail, label } = {}) {
  if (!sttSupported) return null;
  const box = h(`<div class="score-box">
    <button class="btn score-mic" data-score>${icons.mic} <span>${esc(label || t('Dis la phrase, je te note'))}</span></button>
    <div class="score-live small muted"></div>
    <div class="score-result"></div>
  </div>`);
  container.appendChild(box);
  const btn = box.querySelector('[data-score]');
  const live = box.querySelector('.score-live');
  const out = box.querySelector('.score-result');
  let rec = null, best = -1;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    stop();
    btn.classList.add('rec');
    btn.querySelector('span').textContent = t('Je t’écoute… touche pour arrêter');
    live.textContent = '';
    rec = listen({
      onInterim: txt => { live.textContent = txt; },
      onFinal: (txt, info) => {
        if (!txt) return;
        const r = scoreSpeech(text, info && info.alts ? info.alts : [txt]);
        best = Math.max(best, r.score);
        live.textContent = '';
        out.innerHTML = `<div class="score-card s${scoreToGrade(r.score)}">
          <div class="score-ring" style="--p:${r.score}"><b>${r.score}</b></div>
          <div class="score-body">
            <div class="verdict">${scoreLabel(r.score)}</div>
            <div class="score-words">${wordsHTML(r.words)}</div>
            <div class="tiny muted">${t('J’ai entendu :')} « ${esc(r.heard)} »</div>
            ${r.words.some(w => !w.ok) ? `<div class="tiny muted">${t('Touche un mot en rouge pour l’écouter.')}</div>` : ''}
          </div></div>`;
        out.querySelectorAll('[data-pw]').forEach(s => s.addEventListener('click', () => say(s.dataset.pw, gender)));
        onScore && onScore(r);
      },
      onEnd: () => { btn.classList.remove('rec'); rec = null; btn.querySelector('span').textContent = best >= 0 ? t('Réessayer') : (label || t('Dis la phrase, je te note')); },
      onError: err => {
        btn.classList.remove('rec'); rec = null;
        btn.querySelector('span').textContent = label || t('Dis la phrase, je te note');
        live.textContent = errorText(err);
        onFail && onFail(err);
      },
    });
  });
  return { best: () => best };
}
