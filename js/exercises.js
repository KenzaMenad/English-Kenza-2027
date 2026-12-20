// Moteur d'exercices : rappel actif, du passif vers l'actif.
import { esc, h, shuffle, sample, compareAnswer, overlap, norm } from './util.js';
import { icons } from './icons.js';
import { state, recordAnswer, markProduced } from './store.js';
import { stage } from './srs.js';
import { say, speak, stop, listen, sttSupported } from './speech.js';
import { highlightHTML, foundWords } from './highlight.js';
import { answerField } from './ui.js';
import { t } from './i18n.js';
import { recSupported, startRecording, playRecording, stopRecordingPlayback } from './recorder.js';
import { updateWord } from './store.js';
import { showCorrection } from './grammar.js';
import { scoreBox, scoreToGrade, scoreSpeech, wordsHTML, scoreLabel } from './pronounce.js';

// ---------- Aides ----------
export function exParts(ex) {
  // "Let's [catch up] soon." → { text: "Let's catch up soon.", answer: "catch up", blanked: "Let's _____ soon." }
  const m = /\[(.+?)\]/.exec(ex || '');
  if (!m) return { text: ex || '', answer: null, blanked: null };
  return { text: ex.replace(/\[|\]/g, ''), answer: m[1], blanked: ex.replace(/\[.+?\]/, '_____').replace(/\[|\]/g, '') };
}
export const clean = s => String(s || '').replace(/\[|\]/g, '');

function clozeFor(word) {
  const p = exParts(word.ex);
  if (p.answer) return p;
  const text = clean(word.ex);
  const i = text.toLowerCase().indexOf(word.en.toLowerCase());
  if (!text || i < 0) return null;
  return { text, answer: text.substr(i, word.en.length), blanked: text.slice(0, i) + '_____' + text.slice(i + word.en.length) };
}

const diff = () => state.settings.difficulty;

function hintFor(answer) {
  const a = String(answer);
  return a.split(' ').map(w => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' ');
}

// Choisit un exercice adapté au niveau de maîtrise du mot.
export function itemForWord(word, { allowProduce = true } = {}) {
  let st = stage(word);
  if (diff() === 'easy') st = Math.max(0, st - 1);
  if (diff() === 'hard' && st < 3 && word.total > 1) st += 1;
  const hasCloze = !!clozeFor(word);
  const opts = [
    ['flash-en', 'mcq-en'],
    ['mcq-fr', 'flash-fr', word.def ? 'definition' : 'mcq-fr'],
    [hasCloze ? 'cloze' : 'flash-fr', word.def ? 'definition' : 'flash-fr', 'flash-fr'],
    [hasCloze ? 'cloze' : 'definition', allowProduce ? 'use' : 'flash-fr', allowProduce ? 'use' : 'flash-fr'],
  ][st];
  let kind = opts[Math.floor(Math.random() * opts.length)];
  if (kind === 'definition' && !word.def) kind = 'flash-fr';
  if (word.mine?.length && st >= 1 && Math.random() < 0.35) kind = 'mine-recall';
  return { kind, wordId: word.id };
}

function distractors(word, field, n = 3) {
  const pool = [...state.words.values()].filter(w => w.id !== word.id && w[field]);
  const same = pool.filter(w => w.theme === word.theme);
  const pick = sample(same.length >= n ? same : pool, n).map(w => w[field]);
  const fallback = field === 'fr'
    ? ['se détendre', 'à peu près', 'avoir hâte de', 'se débrouiller', 'tout à fait', 'faire une pause']
    : ['figure out', 'look forward to', 'get along', 'by the way', 'run out of', 'make sense'];
  while (pick.length < n) { const f = fallback[Math.floor(Math.random() * fallback.length)]; if (!pick.includes(f) && f !== word[field]) pick.push(f); }
  return pick;
}

// ---------- Rendu d'un exercice ----------
// Chaque renderer reçoit (el, item, done) et appelle done({ ok, grade }).
const R = {};

function feedbackHTML(ok, { answer, extra = '', close = false } = {}) {
  return `<div class="feedback ${ok ? 'ok' : 'ko'}">
    <div class="verdict">${ok ? (close ? t('Presque parfait') : t('Exact')) : t('Pas tout à fait')}</div>
    ${answer ? `<div>${close ? t('Orthographe attendue :') : t('Réponse :')} <b style="font-weight:600">${esc(answer)}</b> <button class="icon-btn small" data-say-ans aria-label="${t('Écouter')}" style="vertical-align:middle;margin-left:6px">${icons.sound}</button></div>` : ''}
    ${extra}
  </div>`;
}

function continueBtn(el, cb) {
  const b = h(`<button class="btn" data-continue>${t('Continuer')} ${icons.arrow}</button>`);
  el.appendChild(h(`<div class="row"></div>`)).appendChild(b);
  b.addEventListener('click', cb);
  setTimeout(() => b.focus(), 50);
}

function gradeButtons(el, cb, labels) {
  const L = labels || [t('Oublié'), t('Difficile'), t('Bien'), t('Facile')];
  const row = h(`<div class="grades">${L.map((l, i) => `<button class="btn ${i === 2 ? '' : 'ghost'}" data-g="${i}">${esc(l)}</button>`).join('')}</div>`);
  el.appendChild(row);
  row.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) cb(+b.dataset.g); });
}

function bindSayAnswer(el, text) { el.querySelector('[data-say-ans]')?.addEventListener('click', () => say(text)); }

// Micro : dictée en anglais si disponible.
export function bindMic(root) {
  const btn = root.querySelector('[data-mic]');
  const field = root.querySelector('.ans');
  const hint = root.querySelector('.mic-hint');
  if (!btn) return;
  if (!sttSupported) {
    btn.style.display = 'none';
    if (hint) hint.textContent = t("La dictée vocale n'est pas disponible sur ce navigateur : écris ta réponse, puis lis-la à voix haute.");
    return;
  }
  let rec = null;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    stop();
    const before = field.value ? field.value + ' ' : '';
    btn.classList.add('rec');
    if (hint) hint.textContent = t('Je t’écoute… parle en anglais, puis touche à nouveau le micro.');
    rec = listen({
      onInterim: txt => { field.value = before + txt; },
      onFinal: txt => { if (txt) field.value = before + txt; },
      onEnd: () => { btn.classList.remove('rec'); rec = null; if (hint) hint.textContent = ''; },
      onError: err => {
        btn.classList.remove('rec'); rec = null;
        if (hint) hint.textContent = err === 'not-allowed' ? t('Micro refusé : autorise-le dans les réglages du navigateur, ou écris ta réponse.') : err === 'network' ? t('La dictée nécessite une connexion Internet sur ce navigateur. Écris ta réponse.') : t('Je n’ai rien entendu. Réessaie ou écris ta réponse.');
      },
    });
  });
}

// Flashcard anglais → français (reconnaissance)
R['flash-en'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  el.innerHTML = `<div class="prompt-label">${t('Anglais → français')}</div>
    <div class="flash"><div class="row"><div class="term">${esc(w.en)}</div><button class="icon-btn" data-say aria-label="${t('Écouter')}">${icons.sound}</button></div>
    ${w.ipa ? `<div class="ipa">${esc(w.ipa)}</div>` : ''}
    <div class="muted small">${t('Que signifie ce mot ? Réponds dans ta tête avant de retourner la carte.')}</div>
    <div class="back" hidden></div></div>
    <div class="row actions"><button class="btn" data-reveal>${t('Voir la réponse')}</button></div>`;
  el.querySelector('[data-say]').addEventListener('click', () => say(w.en));
  say(w.en);
  el.querySelector('[data-reveal]').addEventListener('click', () => {
    const back = el.querySelector('.back');
    back.hidden = false;
    back.innerHTML = `<div style="font-size:20px;font-weight:500">${esc(w.fr)}</div>${w.ex ? `<div class="muted italic">${highlightHTML(clean(w.ex))}</div>` : ''}`;
    el.querySelector('.actions').remove();
    el.appendChild(h(`<div class="small muted">${t('Comment ça s’est passé ?')}</div>`));
    gradeButtons(el, g => done({ ok: g >= 1, grade: g }));
  });
};

// Flashcard français → anglais (rappel actif)
R['flash-fr'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  el.innerHTML = `<div class="prompt-label">${t('Français → anglais')}</div>
    <div class="flash"><div class="term">${esc(w.fr)}</div>
    <div class="muted small">${t('Dis le mot anglais à voix haute, ou écris-le, avant de vérifier.')}</div>
    <input type="text" class="ans" placeholder="${t('Ta réponse (facultatif)')}" style="max-width:360px;text-align:center" autocomplete="off" autocapitalize="off" spellcheck="false">
    <div class="back" hidden></div></div>
    <div class="row actions"><button class="btn" data-reveal>${t('Vérifier')}</button>${diff() !== 'hard' ? `<button class="btn quiet" data-hint>${t('Indice')}</button>` : ''}</div>`;
  const inp = el.querySelector('.ans');
  setTimeout(() => inp.focus(), 60);
  el.querySelector('[data-hint]')?.addEventListener('click', e => { inp.placeholder = hintFor(w.en); e.target.remove(); });
  const reveal = () => {
    const typed = inp.value.trim();
    const res = typed ? compareAnswer(typed, [w.en, ...(w.match || [])]) : null;
    const back = el.querySelector('.back');
    back.hidden = false;
    back.innerHTML = `<div class="row"><div class="term" style="font-size:32px">${esc(w.en)}</div><button class="icon-btn small" data-say>${icons.sound}</button></div>
      ${w.ipa ? `<div class="ipa">${esc(w.ipa)}</div>` : ''}
      ${res ? `<div class="small">${res === 'wrong' ? t('Ta réponse : ') + esc(typed) : '✓ ' + t('Bien retrouvé')}</div>` : ''}`;
    back.querySelector('[data-say]').addEventListener('click', () => say(w.en));
    say(w.en);
    inp.remove();
    el.querySelector('.actions').remove();
    if (res === 'exact' || res === 'close') { continueBtn(el, () => done({ ok: true, grade: res === 'exact' ? 2 : 1 })); return; }
    el.appendChild(h(`<div class="small muted">${t('L’avais-tu retrouvé sans aide ?')}</div>`));
    gradeButtons(el, g => done({ ok: g >= 1, grade: g }));
  };
  el.querySelector('[data-reveal]').addEventListener('click', reveal);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') reveal(); });
};

// QCM
function mcq(el, item, done, dir) {
  const w = state.words.get(item.wordId);
  const q = dir === 'en' ? w.en : w.fr;
  const right = dir === 'en' ? w.fr : w.en;
  const opts = shuffle([right, ...distractors(w, dir === 'en' ? 'fr' : 'en')]);
  el.innerHTML = `<div class="prompt-label">${dir === 'en' ? t('Choisis la bonne traduction') : t('Choisis le mot anglais')}</div>
    <div class="row"><div class="prompt">${esc(q)}</div>${dir === 'en' ? `<button class="icon-btn" data-say>${icons.sound}</button>` : ''}</div>
    <div class="choices">${opts.map(o => `<button class="choice" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  el.querySelector('[data-say]')?.addEventListener('click', () => say(w.en));
  if (dir === 'en') say(w.en);
  el.querySelector('.choices').addEventListener('click', e => {
    const b = e.target.closest('.choice');
    if (!b || el.dataset.answered) return;
    el.dataset.answered = '1';
    const ok = b.dataset.v === right;
    el.querySelectorAll('.choice').forEach(c => { if (c.dataset.v === right) c.classList.add('correct'); else if (c === b) c.classList.add('wrong'); });
    if (dir === 'fr') say(w.en);
    el.appendChild(h(feedbackHTML(ok, { answer: ok ? null : right, extra: w.ex ? `<div class="small muted italic" style="margin-top:6px">${highlightHTML(clean(w.ex))}</div>` : '' })));
    bindSayAnswer(el, w.en);
    continueBtn(el, () => done({ ok, grade: ok ? 2 : 0 }));
  });
}
R['mcq-en'] = (el, item, done) => mcq(el, item, done, 'en');
R['mcq-fr'] = (el, item, done) => mcq(el, item, done, 'fr');

// Saisie avec correction automatique (définition, phrase à trous)
function typed(el, { label, promptHTML, answer, accepted, hintText, extraAfter = '', sayText }, done) {
  el.innerHTML = `<div class="prompt-label">${label}</div>${promptHTML}
    <div class="answer-box"><input type="text" class="ans" placeholder="${t('Écris ta réponse')}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-check>${t('Vérifier')}</button></div>
    <div class="row">${diff() !== 'hard' ? `<button class="btn quiet small" data-hint>${t('Indice')}</button>` : ''}<button class="btn quiet small" data-skip>${t('Je ne sais pas')}</button></div>`;
  const inp = el.querySelector('.ans');
  if (diff() === 'easy') inp.placeholder = hintFor(answer);
  setTimeout(() => inp.focus(), 60);
  el.querySelector('[data-hint]')?.addEventListener('click', e => { inp.placeholder = hintText || hintFor(answer); e.target.remove(); });
  const finish = (given) => {
    if (el.dataset.answered) return;
    el.dataset.answered = '1';
    const res = given === null ? 'wrong' : compareAnswer(given, accepted || [answer]);
    const ok = res !== 'wrong';
    el.querySelector('.answer-box').remove();
    el.querySelectorAll('[data-hint],[data-skip]').forEach(b => b.remove());
    el.appendChild(h(feedbackHTML(ok, { answer: res === 'exact' ? null : answer, close: res === 'close', extra: extraAfter })));
    bindSayAnswer(el, sayText || answer);
    say(sayText || answer);
    continueBtn(el, () => done({ ok, grade: res === 'exact' ? 2 : res === 'close' ? 1 : 0 }));
  };
  el.querySelector('[data-check]').addEventListener('click', () => finish(inp.value));
  el.querySelector('[data-skip]').addEventListener('click', () => finish(null));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && inp.value.trim()) finish(inp.value); });
}

R['definition'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  typed(el, {
    label: t('Retrouve le mot à partir de sa définition'),
    promptHTML: `<div class="prompt sentence">${esc(w.def)}</div><div class="muted small">${t('Indice de sens :')} ${esc(w.fr)}</div>`,
    answer: w.en, accepted: [w.en, ...(w.match || [])], sayText: w.en,
    extraAfter: w.ex ? `<div class="small muted italic" style="margin-top:6px">${highlightHTML(clean(w.ex))}</div>` : '',
  }, done);
};

R['cloze'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  const c = clozeFor(w);
  typed(el, {
    label: t('Complète la phrase'),
    promptHTML: `<div class="prompt sentence">${esc(c.blanked)}</div><div class="muted small">${t('Sens :')} ${esc(w.fr)}</div>`,
    answer: c.answer, sayText: c.text,
  }, done);
};

R['context'] = (el, item, done) => {
  typed(el, {
    label: t('Nouveau contexte : complète'),
    promptHTML: `<div class="prompt sentence">${highlightHTML(item.en)}</div>${item.fr ? `<div class="muted small">${esc(item.fr)}</div>` : ''}`,
    answer: item.answer, accepted: item.accept ? [item.answer, ...item.accept] : null, sayText: item.en.replace('___', item.answer),
  }, done);
};

// Associations de mots
R['match'] = (el, item, done) => {
  const words = item.wordIds.map(id => state.words.get(id)).filter(Boolean);
  const left = shuffle(words), right = shuffle(words);
  el.innerHTML = `<div class="prompt-label">${t('Associe chaque mot à sa traduction')}</div>
    <div class="match-grid"><div class="choices">${left.map(w => `<button class="choice" data-side="l" data-id="${w.id}">${esc(w.en)}</button>`).join('')}</div>
    <div class="choices">${right.map(w => `<button class="choice" data-side="r" data-id="${w.id}">${esc(w.fr)}</button>`).join('')}</div></div>`;
  let sel = null; const errors = new Set(); let left_ = words.length;
  el.querySelector('.match-grid').addEventListener('click', e => {
    const b = e.target.closest('.choice');
    if (!b || b.classList.contains('done')) return;
    if (!sel || sel.dataset.side === b.dataset.side) {
      el.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
      sel = b; b.classList.add('sel');
      if (b.dataset.side === 'l') say(state.words.get(b.dataset.id).en);
      return;
    }
    if (sel.dataset.id === b.dataset.id) {
      sel.classList.remove('sel'); sel.classList.add('done'); b.classList.add('done'); left_--;
      if (left_ === 0) {
        item.wordIds.forEach(id => recordAnswer(id, errors.has(id) ? 0 : 2, 'match'));
        el.appendChild(h(feedbackHTML(errors.size === 0, { extra: errors.size ? `<div class="small">${t('À revoir :')} ${[...errors].map(id => esc(state.words.get(id).en)).join(', ')}</div>` : '' })));
        continueBtn(el, () => done({ ok: errors.size === 0, grade: errors.size ? 1 : 2, recorded: true }));
      }
    } else {
      errors.add(sel.dataset.id); errors.add(b.dataset.id);
      b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 600);
      sel.classList.remove('sel');
    }
    sel = null;
  });
};

// Réponse libre écrite ou orale, comparée à un modèle
function openAnswer(el, { label, promptHTML, model, models, onFeedbackExtra, grades, context }, done) {
  el.innerHTML = `<div class="prompt-label">${label}</div>${promptHTML}${answerField({ placeholder: t('Réponds en anglais…') })}
    <div class="row"><button class="btn" data-check>${t('Comparer avec le modèle')}</button><button class="btn quiet small" data-skip>${t('Voir directement')}</button></div>`;
  bindMic(el);
  const field = el.querySelector('.ans');
  setTimeout(() => field.focus(), 60);
  const all = models || [model];
  const wrapEl = el.querySelector('.correct-wrap');
  if (wrapEl) wrapEl.dataset.context = (context ? context + ' — ' : '') + 'Model answer: ' + all[0];
  const finish = () => {
    const given = field.value.trim();
    stop();
    const res = given ? compareAnswer(given, all) : 'wrong';
    const ov = given ? Math.max(...all.map(m => overlap(given, m))) : 0;
    const used = given ? foundWords(given) : [];
    el.querySelectorAll('[data-check],[data-skip]').forEach(b => b.remove());
    field.setAttribute('readonly', '');
    el.querySelector('[data-mic]')?.remove();
    const usedHTML = used.length ? `<div class="small" style="margin-top:8px">${t('Mots de ton dictionnaire utilisés :')} ${used.map(id => `<span class="tag sand">${esc(state.words.get(id).en)}</span>`).join(' ')}</div>` : '';
    const verdict = res !== 'wrong' ? t('Excellent, c’est exactement ça.') : ov >= 0.6 ? t('Très proche du modèle. Compare les détails.') : given ? t('Compare ta phrase avec le modèle : plusieurs formulations peuvent être justes.') : '';
    el.appendChild(h(`<div class="stack">
      ${verdict ? `<div class="small muted">${verdict}</div>` : ''}
      <div class="model"><div class="tiny muted" style="margin-bottom:4px">${given ? t('Une autre façon juste de le dire (ce n’est pas une correction de ta phrase)') : t('Formulation naturelle')}</div>
        <div class="row between"><div style="font-size:17px">${highlightHTML(all[0])}</div><button class="icon-btn small" data-say-model>${icons.sound}</button></div>
        ${all.length > 1 ? `<div class="small muted" style="margin-top:8px">${t('Aussi possible :')} ${all.slice(1).map(esc).join(' · ')}</div>` : ''}
      </div>${usedHTML}${onFeedbackExtra ? onFeedbackExtra(given) : ''}</div>`));
    el.querySelector('[data-say-model]').addEventListener('click', () => say(all[0]));
    say(all[0]);
    // Correction automatique de la phrase écrite (pas pour une réponse identique au modèle).
    const out = el.querySelector('.correct-out');
    el.querySelector('[data-correct]')?.remove();
    if (out && given && res === 'wrong') showCorrection(out, given, { context: wrapEl?.dataset.context || '' });
    if (res !== 'wrong') { continueBtn(el, () => done({ ok: true, grade: 2, used, given })); return; }
    el.appendChild(h(`<div class="small muted">${t('Ta réponse était-elle correcte ?')}</div>`));
    gradeButtons(el, g => done({ ok: g >= 1, grade: g, used: g >= 1 ? used : [], given }), grades || [t('Non'), t('À peu près'), t('Oui'), t('Facilement')]);
  };
  el.querySelector('[data-check]').addEventListener('click', finish);
  el.querySelector('[data-skip]').addEventListener('click', () => { field.value = ''; finish(); });
}

R['translate'] = (el, item, done) => openAnswer(el, {
  label: item.speak ? t('Traduis spontanément, à voix haute si possible') : t('Traduis en anglais'),
  promptHTML: `<div class="prompt sentence">${esc(item.fr)}</div>${item.hint ? `<div class="small muted">${t('Pense à :')} ${esc(t(item.hint))}</div>` : ''}`,
  context: 'Translate into English: ' + item.fr,
  models: item.en,
}, done);

R['reformulate'] = (el, item, done) => openAnswer(el, {
  label: t('Reformule la phrase'),
  promptHTML: `<div class="prompt sentence">${highlightHTML(item.src)}</div><div class="small muted">${esc(t(item.hint))}</div>`,
  models: Array.isArray(item.en) ? item.en : [item.en],
}, done);

R['speak'] = (el, item, done) => openAnswer(el, {
  label: item.label || t('Réponds en anglais'),
  promptHTML: `<div class="row"><div class="prompt sentence">${highlightHTML(item.q)}</div><button class="icon-btn" data-say-q>${icons.sound}</button></div>${item.hint ? `<div class="small muted">${esc(t(item.hint))}</div>` : ''}`,
  models: Array.isArray(item.model) ? item.model : [item.model],
  grades: [t('Bloqué(e)'), t('Hésitant'), t('Fluide'), t('Très naturel')],
}, done);

// Utiliser un mot dans sa propre phrase (production)
R['use'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  openAnswer(el, {
    label: t('Utilise ce mot dans ta propre phrase'),
    promptHTML: `<div class="row"><div class="prompt">${esc(w.en)}</div><button class="icon-btn" data-say-q>${icons.sound}</button></div><div class="small muted">${esc(w.fr)}${w.use ? ' · ' + esc(w.use) : ''}</div>`,
    models: [clean(w.ex) || w.en],
    grades: [t('Bloqué(e)'), t('Hésitant'), t('Fluide'), t('Très naturel')],
    onFeedbackExtra: given => given ? (foundWords(given).includes(w.id) ? `<div class="small">✓ ${t('Tu as bien utilisé « {w} ».', { w: esc(w.en) })}</div>` : `<div class="small">${t('Je ne retrouve pas « {w} » dans ta phrase : vérifie la forme.', { w: esc(w.en) })}</div>`) : '',
  }, done);
  el.querySelector('[data-say-q]')?.addEventListener('click', () => say(w.en));
};

// Construction de phrase avec des étiquettes
R['build'] = (el, item, done) => {
  const target = item.en;
  const tokens = item.tiles || target.replace(/[.?!]$/, '').split(' ');
  const end = /[.?!]$/.test(target) ? target.slice(-1) : '';
  el.innerHTML = `<div class="prompt-label">${t('Construis la phrase')}</div>
    <div class="small muted">${esc(item.fr)}</div>
    <div class="tiles target" aria-label="${t('Ta phrase')}"></div>
    <div class="tiles source">${shuffle(tokens.map((tk, i) => ({ tk, i }))).map(o => `<button class="tile" data-i="${o.i}">${esc(o.tk)}</button>`).join('')}</div>
    <div class="row"><button class="btn" data-check disabled>${t('Vérifier')}</button><button class="btn quiet small" data-reset>${t('Recommencer')}</button></div>`;
  const tgt = el.querySelector('.target'), src = el.querySelector('.source'), check = el.querySelector('[data-check]');
  el.addEventListener('click', e => {
    const tile = e.target.closest('.tile');
    if (!tile || el.dataset.answered) return;
    (tile.parentElement === src ? tgt : src).appendChild(tile);
    check.disabled = src.children.length > 0;
  });
  el.querySelector('[data-reset]').addEventListener('click', () => { [...tgt.children].forEach(c => src.appendChild(c)); check.disabled = true; });
  check.addEventListener('click', () => {
    el.dataset.answered = '1';
    const given = [...tgt.children].map(c => c.textContent).join(' ') + end;
    const accepted = [target, ...(item.alt || [])];
    const ok = accepted.some(a => norm(a) === norm(given));
    el.querySelector('[data-reset]').remove(); check.remove();
    el.appendChild(h(feedbackHTML(ok, { answer: ok ? null : target, extra: ok ? `<div style="margin-top:4px">${highlightHTML(target)}</div>` : '' })));
    bindSayAnswer(el, target);
    say(target);
    continueBtn(el, () => done({ ok, grade: ok ? 2 : 0, used: ok ? foundWords(target) : [] }));
  });
};

// Dictée (compréhension orale)
R['listen'] = (el, item, done) => {
  el.innerHTML = `<div class="prompt-label">${t('Écoute et écris ce que tu entends')}</div>
    <div class="row"><button class="icon-btn large solid" data-play aria-label="${t('Écouter')}">${icons.sound}</button><button class="btn quiet small" data-slow>${t('Plus lentement')}</button></div>
    <div class="answer-box"><input type="text" class="ans" placeholder="${t('Écris la phrase')}" autocomplete="off" autocapitalize="sentences" spellcheck="false"><button class="btn" data-check>${t('Vérifier')}</button></div>`;
  const g = item.gender || 'f';
  el.querySelector('[data-play]').addEventListener('click', () => { stop(); speak(item.en, { gender: g }); });
  el.querySelector('[data-slow]').addEventListener('click', () => { stop(); speak(item.en, { gender: g, rate: 0.7 }); });
  setTimeout(() => { speak(item.en, { gender: g }); el.querySelector('.ans')?.focus(); }, 300);
  const inp = el.querySelector('.ans');
  const finish = () => {
    if (el.dataset.answered) return; el.dataset.answered = '1';
    const ov = overlap(inp.value, item.en);
    const ok = ov >= 0.85;
    el.querySelector('.answer-box').remove();
    el.appendChild(h(feedbackHTML(ok, { extra: `<div style="margin-top:4px;font-size:17px">${highlightHTML(item.en)}</div>${item.fr ? `<div class="small muted">${esc(item.fr)}</div>` : ''}<div class="tiny muted" style="margin-top:6px">${t('{n} % des mots retrouvés', { n: Math.round(ov * 100) })}</div>` })));
    continueBtn(el, () => done({ ok, grade: ok ? 2 : ov > 0.5 ? 1 : 0 }));
  };
  el.querySelector('[data-check]').addEventListener('click', finish);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(); });
};

// Lecture d'un texte (mots connus mis en évidence)
R['story'] = (el, item, done) => {
  el.innerHTML = `<div class="prompt-label">${t('Lecture')}</div><h2>${esc(item.title)}</h2>
    <div class="row"><button class="btn ghost small" data-listen>${icons.sound} ${t('Écouter le texte')}</button>${item.fr ? `<button class="btn quiet small" data-fr>${t('Afficher la traduction')}</button>` : ''}</div>
    <div class="story">${item.en.map(p => `<p>${highlightHTML(p, { tapAll: true })}</p>`).join('')}</div>
    <div class="story-fr muted small" hidden>${(item.fr || []).map(p => `<p>${esc(p)}</p>`).join('')}</div>
    <div class="small muted">${t('Touche un mot souligné pour revoir sa fiche.')}</div>`;
  let playing = false;
  el.querySelector('[data-listen]').addEventListener('click', async e => {
    if (playing) { stop(); playing = false; return; }
    playing = true;
    const ps = [...el.querySelectorAll('.story p')];
    for (let i = 0; i < item.en.length && playing; i++) {
      ps.forEach((p, j) => { p.style.color = j === i ? '' : 'var(--grey)'; });
      const sentences = item.en[i].match(/[^.!?]+[.!?]+["”]?\s*/g) || [item.en[i]];
      for (const s of sentences) { if (!playing) break; await speak(s.trim()); }
    }
    ps.forEach(p => { p.style.color = ''; });
    playing = false;
  });
  el.querySelector('[data-fr]')?.addEventListener('click', e => { const f = el.querySelector('.story-fr'); f.hidden = !f.hidden; e.target.textContent = f.hidden ? t('Afficher la traduction') : t('Masquer la traduction'); });
  continueBtn(el, () => { stop(); done({ ok: true, grade: 2, skipScore: true }); });
};

// Mise en situation : dialogue interactif
R['scenario'] = (el, item, done) => {
  el.innerHTML = `<div class="prompt-label">${t('Dialogue interactif')}</div><h2>${esc(item.title)}</h2><p class="muted">${esc(t(item.situation))}</p><div class="chat"></div><div class="turn"></div>`;
  const chat = el.querySelector('.chat'), turnEl = el.querySelector('.turn');
  let i = 0; const usedAll = new Set(); let fluent = 0;
  const next = () => {
    if (i >= item.turns.length) {
      turnEl.innerHTML = '';
      markProduced([...usedAll]);
      chat.appendChild(h(`<div class="feedback ok"><div class="verdict">${t('Conversation terminée')}</div><div class="small">${usedAll.size ? t('Tu as réutilisé {n} mot(s) de ton dictionnaire.', { n: usedAll.size }) : t('Essaie de réutiliser les mots soulignés la prochaine fois.')}</div></div>`));
      continueBtn(turnEl, () => done({ ok: true, grade: 2, skipScore: true, used: [...usedAll] }));
      return;
    }
    const me = state.settings.name || 'Alex';
    const tr = { ...item.turns[i], model: item.turns[i].model.replace('{name}', me) };
    chat.appendChild(h(`<div class="bubble"><div class="tiny muted">${esc(item.partner || 'Alex')}</div><div class="row between" style="gap:10px"><div>${highlightHTML(tr.bot)}</div><button class="icon-btn small" data-rs>${icons.sound}</button></div></div>`));
    const last = chat.lastElementChild;
    last.querySelector('[data-rs]').addEventListener('click', () => say(tr.bot, item.gender || 'm'));
    stop(); speak(tr.bot, { gender: item.gender || 'm' });
    turnEl.innerHTML = `<div class="stack" style="margin-top:12px"><div class="small muted">${t('À toi :')} ${esc(t(tr.hint))}</div>${answerField({ placeholder: t('Réponds en anglais…'), multiline: false })}
      <div class="row"><button class="btn" data-send>${t('Répondre')}</button><button class="btn quiet small" data-model>${t('Voir une réponse possible')}</button></div></div>`;
    bindMic(turnEl);
    const f = turnEl.querySelector('.ans');
    setTimeout(() => f.focus(), 60);
    const send = (showModelOnly) => {
      const given = showModelOnly ? '' : f.value.trim();
      stop();
      if (given) {
        foundWords(given).forEach(id => usedAll.add(id));
        chat.appendChild(h(`<div class="bubble me">${highlightHTML(given)}</div>`));
      }
      chat.appendChild(h(`<div class="model small"><span class="tiny muted">${t('Réponse naturelle :')}</span> ${highlightHTML(tr.model)} <button class="icon-btn small" data-sm style="vertical-align:middle">${icons.sound}</button></div>`));
      chat.lastElementChild.querySelector('[data-sm]').addEventListener('click', () => say(tr.model));
      i++;
      turnEl.innerHTML = '';
      continueBtn(turnEl, next);
    };
    turnEl.querySelector('[data-send]').addEventListener('click', () => send(false));
    turnEl.querySelector('[data-model]').addEventListener('click', () => send(true));
    f.addEventListener('keydown', e => { if (e.key === 'Enter' && f.value.trim()) send(false); });
  };
  next();
};

// Bloc « Je m'enregistre et je compare » : écouter le modèle, sa voix, puis les deux à la suite.
function recordCompare(container, { text, gender, onRecorded }) {
  if (!recSupported) return false;
  const box = h(`<div class="rec-box">
    <div class="row wrap" style="gap:10px;align-items:center">
      <button class="btn ghost small" data-rec-start>${icons.mic} ${t('M’enregistrer')}</button>
      <span class="tiny muted rec-state">${t('Répète la phrase, puis compare ta voix avec le modèle.')}</span>
    </div>
    <div class="row wrap rec-play" hidden style="gap:8px;margin-top:10px">
      <button class="btn quiet small" data-p-model>${icons.sound} ${t('Modèle')}</button>
      <button class="btn quiet small" data-p-me>${icons.play} ${t('Ma voix')}</button>
      <button class="btn small" data-p-both>${t('Comparer')}</button>
    </div>
  </div>`);
  container.appendChild(box);
  let rec = null, url = null;
  const startBtn = box.querySelector('[data-rec-start]');
  const state_ = box.querySelector('.rec-state');
  startBtn.addEventListener('click', async () => {
    if (rec) {
      const r = rec; rec = null;
      startBtn.classList.remove('recording');
      startBtn.innerHTML = `${icons.mic} ${t('Recommencer')}`;
      url = await r.stop();
      state_.textContent = url ? t('Écoute le modèle puis ta voix : rythme, liaisons, intonation.') : t('Rien n’a été enregistré.');
      if (url) { box.querySelector('.rec-play').hidden = false; onRecorded && onRecorded(); compare(); }
      return;
    }
    stop(); stopRecordingPlayback();
    try {
      rec = await startRecording();
      startBtn.classList.add('recording');
      startBtn.innerHTML = `<span class="rec-dot"></span> ${t('Arrêter')}`;
      state_.textContent = t('Je t’enregistre… parle, puis touche « Arrêter ».');
    } catch (e) {
      rec = null;
      state_.textContent = t('Micro refusé : autorise-le dans les réglages du navigateur.');
    }
  });
  const compare = async () => { stopRecordingPlayback(); await speak(text, { gender }); await new Promise(r => setTimeout(r, 300)); await playRecording(url); };
  box.querySelector('[data-p-model]').addEventListener('click', () => { stopRecordingPlayback(); stop(); speak(text, { gender }); });
  box.querySelector('[data-p-me]').addEventListener('click', () => { stop(); playRecording(url); });
  box.querySelector('[data-p-both]').addEventListener('click', compare);
  return true;
}

// Shadowing : écouter, répéter à voix haute, s'enregistrer, comparer
R['shadow'] = (el, item, done) => {
  const g = item.gender || 'f';
  el.innerHTML = `<div class="prompt-label">${t('Écoute, répète, puis compare ta voix')}</div>
    <div class="row"><button class="icon-btn large solid" data-play aria-label="${t('Écouter')}">${icons.sound}</button><button class="btn quiet small" data-slow>${t('Plus lentement')}</button></div>
    <div class="prompt sentence">${highlightHTML(item.en)}</div>
    ${item.fr ? `<div class="small muted">${esc(item.fr)}</div>` : ''}
    <div class="stack shadow-zone"></div>`;
  const zone = el.querySelector('.shadow-zone');
  const play = rate => { stop(); speak(item.en, { gender: g, rate }); };
  el.querySelector('[data-play]').addEventListener('click', () => play());
  el.querySelector('[data-slow]').addEventListener('click', () => play(0.7));
  setTimeout(() => play(), 300);
  const showGrades = rec => {
    const mark = () => { if (rec != null) el.querySelectorAll('.grades [data-g]').forEach(b => b.classList.toggle('ghost', +b.dataset.g !== rec)); };
    if (el.querySelector('.grades')) return mark();
    el.appendChild(h(`<div class="small muted">${rec != null ? t('Note proposée selon ta prononciation (tu peux en choisir une autre) :') : t('Comment était ta prononciation ?')}</div>`));
    gradeButtons(el, gr => { stopRecordingPlayback(); done({ ok: gr >= 1, grade: gr, used: gr >= 1 ? foundWords(item.en) : [] }); }, [t('À retravailler'), t('Correcte'), t('Fluide'), t('Très naturelle')]);
    mark();
  };
  const hasRec = recordCompare(zone, { text: item.en, gender: g, onRecorded: showGrades });
  // Notation automatique : la phrase dite est comparée mot à mot au modèle.
  scoreBox(zone, { text: item.en, gender: g, onScore: r => showGrades(scoreToGrade(r.score)), onFail: () => showGrades() });
  if (!hasRec) zone.appendChild(h(`<div class="small muted">${t('Répète la phrase à voix haute en imitant le rythme et l’intonation, puis évalue-toi.')}</div>`));
  zone.appendChild(h(`<div><button class="btn quiet small" data-self>${t('Je me suis entraîné(e), m’évaluer')}</button></div>`)).querySelector('[data-self]').addEventListener('click', e => { e.target.remove(); showGrades(); });
};

// Réflexes chronométrés : dire la phrase en anglais avant la fin du temps.
R['timed'] = (el, item, done) => {
  const g = item.gender || 'f';
  const secs = item.secs || Math.min(14, Math.max(7, Math.round(item.en.split(' ').length * 0.75) + 3));
  el.innerHTML = `<div class="prompt-label">${t('Dis-le en anglais, à voix haute, avant la fin du temps')}</div>
    <div class="prompt sentence">${esc(item.fr)}</div>
    <div class="timer"><i style="animation-duration:${secs}s"></i></div>
    <div class="row wrap" style="gap:10px;align-items:center"><span class="serif timer-num">${secs}</span>
      <button class="btn" data-reveal>${t('C’est dit !')}</button>
      ${sttSupported ? `<button class="btn ghost small" data-stt>${icons.mic} ${t('Répondre au micro')}</button>` : ''}
    </div>
    <div class="said small muted"></div>`;
  const num = el.querySelector('.timer-num');
  let left = secs, finished = false, rec = null;
  const iv = setInterval(() => { left -= 1; num.textContent = Math.max(0, left); if (left <= 0) reveal(true); }, 1000);
  function reveal(timeout = false, heard = '') {
    if (finished) return;
    finished = true; clearInterval(iv);
    if (rec) { try { rec.stop(); } catch (e) { /* */ } }
    el.querySelector('.timer')?.classList.add('stopped');
    el.querySelectorAll('[data-reveal],[data-stt]').forEach(b => b.remove());
    const sc = heard ? scoreSpeech(item.en, heard) : null;
    el.appendChild(h(`<div class="stack">
      ${timeout ? `<div class="small muted">${t('Temps écoulé. Voici la phrase :')}</div>` : ''}
      ${sc ? `<div class="score-card s${scoreToGrade(sc.score)}"><div class="score-ring" style="--p:${sc.score}"><b>${sc.score}</b></div><div class="score-body"><div class="verdict">${scoreLabel(sc.score)}</div><div class="score-words">${wordsHTML(sc.words)}</div><div class="tiny muted">${t('J’ai entendu :')} « ${esc(heard)} »</div></div></div>` : ''}
      <div class="model"><div class="row between"><div style="font-size:18px">${highlightHTML(item.en)}</div><button class="icon-btn small" data-say-model>${icons.sound}</button></div></div>
    </div>`));
    el.querySelector('[data-say-model]').addEventListener('click', () => { stop(); speak(item.en, { gender: g }); });
    stop(); speak(item.en, { gender: g });
    el.appendChild(h(`<div class="small muted">${t('Tu l’as dit ?')}</div>`));
    gradeButtons(el, gr => done({ ok: gr >= 1, grade: gr, used: gr >= 2 ? foundWords(item.en) : [] }), [t('Pas trouvé'), t('Avec hésitation'), t('Oui'), t('Du tac au tac')]);
  }
  el.querySelector('[data-reveal]').addEventListener('click', () => reveal(false));
  el.querySelector('[data-stt]')?.addEventListener('click', e => {
    const b = e.currentTarget;
    if (rec) { rec.stop(); return; }
    b.classList.add('rec');
    const said = el.querySelector('.said');
    rec = listen({
      onInterim: txt => { said.textContent = txt; },
      onFinal: txt => { if (txt) reveal(false, txt); },
      onEnd: () => { b.classList.remove('rec'); rec = null; },
      onError: () => { b.classList.remove('rec'); rec = null; said.textContent = t('La reconnaissance vocale n’a pas fonctionné. Dis-le à voix haute puis touche « C’est dit ! ».'); },
    });
  });
};

// Ma propre phrase : écrire une phrase sur sa vie avec un nouveau mot (elle reviendra en révision).
R['mine'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  el.innerHTML = `<div class="prompt-label">${t('Écris une phrase sur TA vie avec ce mot')}</div>
    <div class="row"><div class="prompt">${esc(w.en)}</div><button class="icon-btn" data-say-q>${icons.sound}</button></div>
    <div class="small muted">${esc(w.fr)}${w.ex ? ` · ${t('Exemple :')} ${esc(clean(w.ex))}` : ''}</div>
    ${answerField({ placeholder: t('Ex. : I’m really into…') })}
    <div class="row"><button class="btn" data-save>${t('Garder ma phrase')}</button><button class="btn quiet small" data-skip>${t('Passer')}</button></div>`;
  bindMic(el);
  el.querySelector('[data-say-q]').addEventListener('click', () => say(w.en));
  const field = el.querySelector('.ans');
  setTimeout(() => field.focus(), 60);
  el.querySelector('[data-skip]').addEventListener('click', () => done({ ok: true, grade: 1, skipScore: true, recorded: true }));
  el.querySelector('[data-save]').addEventListener('click', () => {
    const txt = field.value.trim();
    if (!txt) { field.focus(); return; }
    const found = foundWords(txt).includes(w.id);
    const mine = [...(w.mine || []).filter(x => x.text !== txt), { text: txt, d: Date.now() }].slice(-3);
    updateWord(w.id, { mine });
    el.querySelectorAll('[data-save],[data-skip],[data-mic],[data-correct]').forEach(b => b.remove());
    field.setAttribute('readonly', '');
    // Vérification automatique de la grammaire ; la correction remplace aussi la phrase gardée.
    const out = el.querySelector('.correct-out');
    if (out) showCorrection(out, txt, { context: `Write a sentence about your own life using "${w.en}" (${w.fr})`, setText: v => { field.value = v; updateWord(w.id, { mine: [...(state.words.get(w.id).mine || []).filter(x => x.text !== txt && x.text !== v), { text: v, d: Date.now() }].slice(-3) }); } });
    el.appendChild(h(`<div class="feedback ${found ? 'ok' : 'ko'}"><div class="verdict">${found ? t('Phrase enregistrée') : t('Phrase enregistrée, vérifie la forme')}</div>
      <div class="small">${found ? t('Elle reviendra dans tes révisions : tu devras la retrouver de mémoire.') : t('Je ne retrouve pas « {w} » tel quel. Compare avec l’exemple ; ta phrase reviendra quand même en révision.', { w: esc(w.en) })}</div></div>`));
    continueBtn(el, () => done({ ok: true, grade: found ? 2 : 1, used: found ? [w.id] : [] }));
  });
};

// Retrouver sa propre phrase de mémoire (rappel personnel, très efficace).
R['mine-recall'] = (el, item, done) => {
  const w = state.words.get(item.wordId);
  const list = w.mine || [];
  if (!list.length) { done({ ok: true, grade: 2, skipScore: true, recorded: true }); return; }
  const m = list[Math.floor(Math.random() * list.length)].text;
  const words = m.split(/\s+/);
  const start = words.slice(0, Math.min(2, Math.max(1, words.length - 3))).join(' ');
  el.innerHTML = `<div class="prompt-label">${t('Retrouve ta phrase, à voix haute')}</div>
    <div class="small muted">${t('Ta phrase avec')} « ${esc(w.fr)} »</div>
    <div class="prompt sentence">${esc(start)} …</div>
    <div class="row"><button class="btn" data-reveal>${t('Voir ma phrase')}</button></div>`;
  el.querySelector('[data-reveal]').addEventListener('click', e => {
    e.target.remove();
    el.appendChild(h(`<div class="model"><div class="row between"><div style="font-size:18px">${highlightHTML(m)}</div><button class="icon-btn small" data-say-model>${icons.sound}</button></div><div class="tiny muted" style="margin-top:6px">${esc(w.en)} · ${esc(w.fr)}</div></div>`));
    el.querySelector('[data-say-model]').addEventListener('click', () => say(m));
    say(m);
    gradeButtons(el, gr => done({ ok: gr >= 1, grade: gr }));
  });
};

// ---------- Exécution d'une série ----------
// Progression enregistrée : on reprend une série d'exercices là où on l'a laissée (7 jours max).
const SAVE_PREFIX = 'e27-progress-';
const SAVE_MAX_AGE = 7 * 86400000;
export function savedProgress(key) {
  if (!key) return null;
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_PREFIX + key) || 'null');
    if (!p || !Array.isArray(p.queue) || Date.now() - p.d > SAVE_MAX_AGE || p.index >= p.queue.length) return null;
    return p;
  } catch (e) { return null; }
}
export function clearProgress(key) { try { localStorage.removeItem(SAVE_PREFIX + key); } catch (e) { /* */ } }
function writeProgress(key, p) { try { localStorage.setItem(SAVE_PREFIX + key, JSON.stringify({ ...p, d: Date.now() })); } catch (e) { /* */ } }

export function runExercises(container, items, { title, eyebrow, onFinish, onExit, saveKey, fresh = false }) {
  if (fresh) clearProgress(saveKey);
  const saved = savedProgress(saveKey);
  const queue = saved ? saved.queue : items.slice();
  const requeued = new Set();
  let index = saved ? saved.index : 0, correct = saved ? saved.correct : 0, scored = saved ? saved.scored : 0;
  const started = Date.now() - (saved ? (saved.ms || 0) : 0);
  container.innerHTML = `<div class="session-head">
      <button class="icon-btn" data-exit aria-label="${t('Quitter')}">${icons.close}</button>
      <div class="progress"><i style="width:0%"></i></div>
      <span class="small muted count"></span>
    </div>
    ${title ? `<div class="eyebrow">${esc(eyebrow || '')}</div><div class="h2" style="margin-bottom:28px">${esc(title)}</div>` : ''}
    ${saved ? `<div class="notice resume-note row between" style="margin-bottom:16px;align-items:center;gap:12px"><span class="small">${t('Tu reprends là où tu t’étais arrêtée.')}</span><button class="btn quiet small" type="button" data-restart>${icons.restart || ''} ${t('Recommencer')}</button></div>` : ''}
    <div class="ex-host"></div>`;
  container.querySelector('[data-restart]')?.addEventListener('click', () => { stop(); runExercises(container, items, { title, eyebrow, onFinish, onExit, saveKey, fresh: true }); });
  const host = container.querySelector('.ex-host');
  const bar = container.querySelector('.progress i');
  const count = container.querySelector('.count');
  container.querySelector('[data-exit]').addEventListener('click', () => { stop(); onExit && onExit(); });

  const step = () => {
    bar.style.width = Math.round(index / queue.length * 100) + '%';
    count.textContent = `${Math.min(index + 1, queue.length)} / ${queue.length}`;
    if (index >= queue.length) {
      stop();
      clearProgress(saveKey);
      onFinish && onFinish({ correct, scored, minutes: Math.max(1, Math.round((Date.now() - started) / 60000)) });
      return;
    }
    const item = queue[index];
    const el = h(`<div class="exercise"></div>`);
    host.innerHTML = '';
    host.appendChild(el);
    const renderer = R[item.kind];
    if (!renderer || (item.wordId && !state.words.has(item.wordId))) { index++; step(); return; }
    window.scrollTo({ top: 0 });
    renderer(el, item, res => {
      if (!res.skipScore) { scored++; if (res.ok) correct++; }
      if (item.wordId && !res.recorded) {
        const productive = ['flash-fr', 'mcq-fr', 'definition', 'cloze', 'use', 'mine', 'mine-recall'].includes(item.kind);
        recordAnswer(item.wordId, res.grade, item.kind, productive && res.ok);
      }
      if (res.used && res.used.length && res.grade >= 1) markProduced(res.used.filter(id => id !== item.wordId));
      // S'adapter aux erreurs : l'exercice raté revient plus loin dans la séance, sous une forme plus guidée.
      if (!res.ok && !requeued.has(item) && (item.wordId || item.kind === 'build' || item.kind === 'context')) {
        requeued.add(item);
        const again = item.wordId ? { kind: Math.random() < 0.5 ? 'mcq-fr' : 'flash-fr', wordId: item.wordId, retry: true } : { ...item, retry: true };
        requeued.add(again);
        queue.splice(Math.min(queue.length, index + 4), 0, again);
      }
      index++;
      if (saveKey) writeProgress(saveKey, { queue, index, correct, scored, ms: Date.now() - started });
      if (index > 1) container.querySelector('.resume-note')?.remove();
      step();
    });
  };
  // Touche Entrée = Continuer
  container.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.target.matches('input, textarea, button, a')) {
      const c = container.querySelector('[data-continue]');
      if (c) { e.preventDefault(); c.click(); }
    }
  });
  step();
}
