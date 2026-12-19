// Reconnaît les mots et expressions du dictionnaire personnel dans un texte anglais.
import { state } from './store.js';
import { status } from './srs.js';
import { esc } from './util.js';

const IRREGULAR = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'], have: ['has', 'had', 'having'], do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone', 'going'], get: ['gets', 'got', 'gotten', 'getting'], make: ['makes', 'made', 'making'],
  take: ['takes', 'took', 'taken', 'taking'], come: ['comes', 'came', 'coming'], catch: ['catches', 'caught', 'catching'],
  run: ['runs', 'ran', 'running'], feel: ['feels', 'felt', 'feeling'], keep: ['keeps', 'kept', 'keeping'], find: ['finds', 'found', 'finding'],
  give: ['gives', 'gave', 'given', 'giving'], tell: ['tells', 'told', 'telling'], say: ['says', 'said', 'saying'], think: ['thinks', 'thought', 'thinking'],
  bring: ['brings', 'brought', 'bringing'], buy: ['buys', 'bought', 'buying'], pay: ['pays', 'paid', 'paying'], leave: ['leaves', 'left', 'leaving'],
  meet: ['meets', 'met', 'meeting'], hang: ['hangs', 'hung', 'hanging'], sit: ['sits', 'sat', 'sitting'], stand: ['stands', 'stood', 'standing'],
  put: ['puts', 'putting'], set: ['sets', 'setting'], let: ['lets', 'letting'], cut: ['cuts', 'cutting'], grow: ['grows', 'grew', 'grown', 'growing'],
  know: ['knows', 'knew', 'known', 'knowing'], see: ['sees', 'saw', 'seen', 'seeing'], speak: ['speaks', 'spoke', 'spoken', 'speaking'],
  wake: ['wakes', 'woke', 'woken', 'waking'], break: ['breaks', 'broke', 'broken', 'breaking'], choose: ['chooses', 'chose', 'chosen', 'choosing'],
  fall: ['falls', 'fell', 'fallen', 'falling'], eat: ['eats', 'ate', 'eaten', 'eating'], drink: ['drinks', 'drank', 'drunk', 'drinking'],
  mean: ['means', 'meant', 'meaning'], spend: ['spends', 'spent', 'spending'], send: ['sends', 'sent', 'sending'], lose: ['loses', 'lost', 'losing'],
  win: ['wins', 'won', 'winning'], hold: ['holds', 'held', 'holding'], sleep: ['sleeps', 'slept', 'sleeping'], drive: ['drives', 'drove', 'driven', 'driving'],
  write: ['writes', 'wrote', 'written', 'writing'], throw: ['throws', 'threw', 'thrown', 'throwing'], begin: ['begins', 'began', 'begun', 'beginning'],
  forget: ['forgets', 'forgot', 'forgotten', 'forgetting'], show: ['shows', 'showed', 'shown', 'showing'], wear: ['wears', 'wore', 'worn', 'wearing'],
  pick: ['picks', 'picked', 'picking'], figure: ['figures', 'figured', 'figuring'], stay: ['stays', 'stayed', 'staying'], try: ['tries', 'tried', 'trying'],
  hear: ['hears', 'heard', 'hearing'], sell: ['sells', 'sold', 'selling'], feed: ['feeds', 'fed', 'feeding'], fly: ['flies', 'flew', 'flown', 'flying'],
  stick: ['sticks', 'stuck', 'sticking'], swing: ['swings', 'swung', 'swinging'], blow: ['blows', 'blew', 'blown', 'blowing'], rise: ['rises', 'rose', 'risen'],
};

function variants(tok) {
  const t = tok.toLowerCase();
  const out = new Set([t]);
  if (IRREGULAR[t]) IRREGULAR[t].forEach(x => out.add(x));
  if (t.length < 3 || t.includes("'")) return out;
  out.add(t + 's');
  if (/(s|x|z|ch|sh)$/.test(t)) out.add(t + 'es');
  if (/[^aeiou]y$/.test(t)) { out.add(t.slice(0, -1) + 'ies'); out.add(t.slice(0, -1) + 'ied'); }
  if (/e$/.test(t)) { out.add(t + 'd'); out.add(t.slice(0, -1) + 'ing'); }
  else { out.add(t + 'ed'); out.add(t + 'ing'); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(t) && t.length <= 5) { const d = t + t.slice(-1); out.add(d + 'ed'); out.add(d + 'ing'); }
  return out;
}

const SKIP = new Set(['someone', 'somebody', 'something', 'sb', 'sth', "one's", 'smth']);
const PLACEHOLDER_POSSESSIVE = new Set(["one's", 'your', 'my']);

// Convertit "pick someone up" en motif ["pick", *, "up"].
function patternsFor(word) {
  const sources = word.match && word.match.length ? word.match : [word.en];
  const out = [];
  sources.forEach(src => {
    let s = src.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[’]/g, "'").replace(/[.!?,;:"]/g, ' ');
    s = s.replace(/^to\s+/, '').split('/')[0];
    const toks = s.split(/\s+/).filter(Boolean);
    const pat = [];
    toks.forEach((tk, i) => {
      if (SKIP.has(tk)) { if (i > 0 && i < toks.length - 1) pat.push('*'); return; }
      if (tk === "one's") { pat.push('*1'); return; }
      pat.push(tk);
    });
    while (pat[pat.length - 1] === '*') pat.pop();
    if (pat.length) out.push(pat.map(p => (p === '*' || p === '*1') ? p : variants(p)));
  });
  return out;
}

let cache = { key: '', index: null };

function buildIndex() {
  const key = state.words.size + ':' + [...state.words.keys()].slice(-3).join(',');
  if (cache.key === key && cache.index) return cache.index;
  const index = new Map(); // premier token → [{pat, len, id}]
  state.words.forEach(w => {
    patternsFor(w).forEach(pat => {
      const first = pat[0];
      if (typeof first === 'string') return;
      first.forEach(f => {
        if (!index.has(f)) index.set(f, []);
        index.get(f).push({ pat, id: w.id, len: pat.length });
      });
    });
  });
  index.forEach(list => list.sort((a, b) => b.len - a.len));
  cache = { key, index };
  return index;
}
export function invalidate() { cache.key = ''; }

const TOKEN_RE = /([A-Za-z][A-Za-z'’-]*)|([^A-Za-z]+)/g;

function tokenize(text) {
  const toks = [];
  let m;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(text))) toks.push({ s: m[0], w: !!m[1] });
  return toks;
}

// Essaie de faire correspondre un motif à partir du token i (indices de mots).
function tryMatch(pat, words, i) {
  let wi = i;
  for (let p = 0; p < pat.length; p++) {
    const part = pat[p];
    if (part === '*' || part === '*1') {
      // 1 à 3 mots quelconques (ex. "pick her up", "pick the kids up")
      const next = pat[p + 1];
      if (!next) return -1;
      let found = -1;
      for (let k = 0; k <= 3 && wi + k < words.length; k++) {
        if (next.has(words[wi + k].norm)) { found = wi + k; break; }
      }
      if (found < 0) return -1;
      wi = found;
      continue;
    }
    if (wi >= words.length || !part.has(words[wi].norm)) return -1;
    wi++;
  }
  return wi; // index (exclusif) du dernier mot couvert
}

// Retourne une liste de segments {text, id|null, word:boolean}
export function segment(text) {
  const toks = tokenize(text);
  const words = [];
  toks.forEach((t, i) => { if (t.w) words.push({ norm: t.s.toLowerCase().replace(/’/g, "'").replace(/'s$/, ''), ti: i }); });
  const index = buildIndex();
  const spans = []; // {from, to (token indices), id}
  for (let i = 0; i < words.length; i++) {
    const cands = index.get(words[i].norm) || index.get(words[i].norm.replace(/-.*/, ''));
    if (!cands) continue;
    let matched = null;
    for (const c of cands) {
      const end = tryMatch(c.pat, words, i);
      if (end > 0) { matched = { from: words[i].ti, to: words[end - 1].ti, id: c.id, endWord: end }; break; }
    }
    if (matched) { spans.push(matched); i = matched.endWord - 1; }
  }
  const segs = [];
  let ti = 0;
  spans.forEach(sp => {
    for (; ti < sp.from; ti++) segs.push({ text: toks[ti].s, id: null, word: toks[ti].w });
    segs.push({ text: toks.slice(sp.from, sp.to + 1).map(t => t.s).join(''), id: sp.id, word: true });
    ti = sp.to + 1;
  });
  for (; ti < toks.length; ti++) segs.push({ text: toks[ti].s, id: null, word: toks[ti].w });
  return segs;
}

const LEVEL = { new: 'k-new', review: 'k-learning', learning: 'k-learning', mastered: 'k-mastered' };

// HTML avec les mots connus soulignés. tapAll : rend aussi les autres mots cliquables.
export function highlightHTML(text, { tapAll = false } = {}) {
  const on = state.settings.highlight && !state.settings.noHints;
  if (!on && !tapAll) return esc(text);
  return segment(text).map(s => {
    if (s.id && on) {
      const w = state.words.get(s.id);
      const cls = LEVEL[status(w)] || 'k-learning';
      return `<span class="known ${cls}" data-word="${esc(s.id)}" role="button" tabindex="0">${esc(s.text)}</span>`;
    }
    if (s.word && tapAll) return `<span class="w" data-term="${esc(s.text)}">${esc(s.text)}</span>`;
    return esc(s.text);
  }).join('');
}

// Identifiants des mots du dictionnaire présents dans un texte (pour évaluer une réponse).
export function foundWords(text) {
  return [...new Set(segment(text).filter(s => s.id).map(s => s.id))];
}
