// Correction des phrases écrites par l'utilisateur, avec le service gratuit LanguageTool.
// Seule la phrase est envoyée, uniquement quand on touche « Corriger ma phrase ».
import { esc, h } from './util.js';
import { icons } from './icons.js';
import { t } from './i18n.js';
import { say, stop, setNaturalVoice } from './speech.js';
import { state, saveSettings } from './store.js';

const API = 'https://api.languagetool.org/v2/check';
const cache = new Map();
const IGNORE = new Set(['EN_QUOTES', 'DASH_RULE', 'WHITESPACE_RULE', 'PUNCTUATION_PARAGRAPH_END', 'ELLIPSIS']);
const CAT = {
  TYPOS: 'Orthographe', GRAMMAR: 'Grammaire', PUNCTUATION: 'Ponctuation', CASING: 'Majuscule', STYLE: 'Style',
  CONFUSED_WORDS: 'Mot confondu', COLLOCATIONS: 'Association de mots', REDUNDANCY: 'Répétition', TYPOGRAPHY: 'Typographie',
  SEMANTICS: 'Sens', NONSTANDARD_PHRASES: 'Tournure peu naturelle', MISC: 'Divers', AMERICAN_ENGLISH_STYLE: 'Anglais américain',
};

export async function checkGrammar(text) {
  const key = text.trim();
  if (cache.has(key)) return cache.get(key);
  const body = new URLSearchParams({ text: key, language: 'en-US', motherTongue: 'fr', level: 'picky' });
  const r = await fetch(API, { method: 'POST', body, headers: { Accept: 'application/json' } });
  if (r.status === 429) throw new Error('rate');
  if (!r.ok) throw new Error('http');
  const j = await r.json();
  const matches = (j.matches || []).filter(m => !IGNORE.has(m.rule && m.rule.id)).map(m => ({
    offset: m.offset, length: m.length, message: m.shortMessage || m.message, long: m.message,
    reps: (m.replacements || []).slice(0, 3).map(x => x.value),
    cat: CAT[m.rule?.category?.id] || CAT[(m.rule?.issueType || '').toUpperCase()] || 'Remarque',
  }));
  cache.set(key, matches);
  return matches;
}

export function applyFixes(text, matches) {
  let out = text;
  [...matches].filter(m => m.reps.length).sort((a, b) => b.offset - a.offset).forEach(m => {
    out = out.slice(0, m.offset) + m.reps[0] + out.slice(m.offset + m.length);
  });
  return out;
}

function markedHTML(text, matches) {
  let html = '', pos = 0;
  [...matches].sort((a, b) => a.offset - b.offset).forEach(m => {
    if (m.offset < pos) return;
    html += esc(text.slice(pos, m.offset)) + `<span class="gerr">${esc(text.slice(m.offset, m.offset + m.length)) || '&nbsp;'}</span>`;
    pos = m.offset + m.length;
  });
  return html + esc(text.slice(pos));
}


// ---------- Correction par IA (Google Gemini, clé gratuite de l'utilisatrice) ----------
const GEM = 'https://generativelanguage.googleapis.com/v1beta';
export const hasAI = () => !!(state.settings.geminiKey || '').trim();
// Mode « simple » (clé dans l'URL, corps en text/plain) : pas de requête de contrôle CORS.
// Safari sur iPhone fait échouer cette requête de contrôle (« Load failed ») : on l'évite,
// et on garde le mode avec en-tête en secours si Google refusait le format.
let gemMode = 'simple';
async function gemTry(path, body, timeoutMs, mode) {
  const key = state.settings.geminiKey.trim();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const url = GEM + path + (mode === 'simple' ? (path.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key) : '');
  try {
    return await fetch(url, mode === 'simple'
      ? { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, signal: ctl.signal }
      : { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
  } catch (e) {
    const err = new Error('net'); err.detail = ctl.signal.aborted ? 'délai dépassé' : String(e && e.message || e); err.aborted = ctl.signal.aborted; throw err;
  } finally { clearTimeout(timer); }
}
async function gemFetch(path, body, timeoutMs = body ? 25000 : 8000) {
  let r;
  try { r = await gemTry(path, body, timeoutMs, gemMode); }
  catch (e) {
    if (e.aborted) throw e;
    gemMode = gemMode === 'simple' ? 'header' : 'simple';
    r = await gemTry(path, body, timeoutMs, gemMode);
  }
  if (!r.ok && r.status === 400 && gemMode === 'simple' && body) {
    // Format refusé en mode simple : on réessaie avec l'en-tête JSON classique.
    const txt = await r.clone().text();
    if (/json|payload|content.?type/i.test(txt) && !/key/i.test(txt)) { gemMode = 'header'; r = await gemTry(path, body, timeoutMs, gemMode); }
  }
  if (!r.ok) {
    let msg = '';
    try { const j = await r.json(); msg = (j.error && (j.error.message || j.error.status)) || ''; } catch (e) { /* */ }
    const err = new Error(r.status === 429 ? 'rate' : (r.status === 401 || r.status === 403 || (r.status === 400 && /key/i.test(msg))) ? 'key' : 'http');
    err.status = r.status; err.detail = `${r.status} ${msg}`.trim();
    throw err;
  }
  return r.json();
}
// Choisit automatiquement le meilleur modèle « Flash » disponible pour cette clé.
let candidates = null;
let allNames = [];
export async function modelCandidates() {
  if (candidates) return candidates;
  let names = [];
  try {
    const j = await gemFetch('/models?pageSize=200');
    names = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
    allNames = names;
  } catch (e) {
    if (e.message === 'key' || e.message === 'net') throw e;
  }
  const ok = names.filter(n => /^gemini-/.test(n) && !/(image|tts|audio|live|embedding|vision|thinking-exp|learnlm|robotics|computer|native)/.test(n));
  const ver = n => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const score = n => ver(n) * 10 + (/flash/.test(n) ? 3 : 0) - (/lite/.test(n) ? 2 : 0) - (/preview|exp/.test(n) ? 1 : 0) - (/pro/.test(n) ? 4 : 0) - (/-\d{3,}$/.test(n) ? 0.5 : 0);
  ok.sort((a, b) => score(b) - score(a));
  // Modèles du quota gratuit en premier (les plus récents/« pro » ont souvent un quota gratuit nul → erreur 429).
  const FREE = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
  const rest = ok.filter(n => !FREE.includes(n) && !/pro/.test(n));
  ok.length = 0; ok.push(...(names.length ? FREE.filter(n => names.includes(n)) : FREE), ...rest);
  candidates = ok;
  return ok;
}
export async function pickModel(force = false) {
  if (force) { candidates = null; saveSettings({ geminiModel: '' }); }
  return state.settings.geminiModel || (await modelCandidates())[0];
}
// fast : sans « réflexion » du modèle (réponse en 1-3 s au lieu de 10-30 s), pour les tâches simples.
const noThinking = m => /gemini-(2\.5|flash-latest|flash-lite)/.test(m) && !/pro/.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : /gemini-[3-9]/.test(m) && /flash/.test(m) ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {};
export async function generate(prompt, { fast = true } = {}) {
  const base = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } };
  const list = state.settings.geminiModel ? [state.settings.geminiModel, ...(await modelCandidates()).filter(m => m !== state.settings.geminiModel)] : await modelCandidates();
  let last = null;
  for (const m of list.slice(0, 10)) {
    try {
      const extra = fast ? noThinking(m) : {};
      const body = { ...base, generationConfig: { ...base.generationConfig, ...extra } };
      let j;
      try { j = await gemFetch(`/models/${m}:generateContent`, body); }
      catch (e) {
        if (e.status === 400 && extra.thinkingConfig) j = await gemFetch(`/models/${m}:generateContent`, base);
        else throw e;
      }
      if (state.settings.geminiModel !== m) saveSettings({ geminiModel: m });
      return j;
    } catch (e) {
      last = e;
      if (e.message === 'key' && e.status !== 403) throw e;
      if (e.message === 'net') throw e;
      // modèle indisponible pour cette clé (404, 403, quota du modèle…) : on essaie le suivant
    }
  }
  throw last || new Error('nomodel');
}
export async function aiCorrect(text, { context = '' } = {}) {
  const key = 'ai|' + context + '|' + text.trim();
  if (cache.has(key)) return cache.get(key);
  const fr = (state.settings.lang || 'fr') !== 'en';
  const prompt = `You are a kind but precise American English teacher. Your student is a French speaker (around B1) learning natural American English.
Check the student's sentence. Look for every mistake: grammar, verb tense, word choice, prepositions, articles, word order, spelling, punctuation, and anything a native American speaker would not say.
${context ? `What the student wanted to say / the exercise: ${context}\n` : ''}Student's sentence: """${text.trim()}"""
Reply ONLY with JSON: {"ok": true|false (true only if a native speaker would find it fully correct), "corrected": "the minimally corrected sentence (same meaning, keep the student's words when possible)", "natural": "how a native American would naturally say it (can be the same)", "errors": [{"wrong": "exact wrong part", "right": "fix", "why": "short explanation ${fr ? 'in French, tutoiement' : 'in English'}"}], "tip": "one short encouraging tip ${fr ? 'in French' : 'in English'}"}. A missing final period alone is not an error.`;
  const j = await generate(prompt);
  const raw = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  let res;
  try { res = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()); }
  catch (e) { const m = raw.match(/\{[\s\S]*\}/); if (!m) { const err = new Error('http'); err.detail = 'réponse illisible'; throw err; } res = JSON.parse(m[0]); }
  res.errors = Array.isArray(res.errors) ? res.errors : [];
  cache.set(key, res);
  return res;
}
// Journal : repère les fautes d'un texte libre, sans donner directement la correction.
export async function aiJournalCheck(text, kind = '') {
  const fr = (state.settings.lang || 'fr') !== 'en';
  const types = fr ? 'Conjugaison | Grammaire | Vocabulaire | Préposition | Article | Orthographe | Ordre des mots | Tournure pas naturelle' : 'Verb tense | Grammar | Vocabulary | Preposition | Article | Spelling | Word order | Unnatural phrasing';
  const prompt = `You are a warm, expert American English teacher. Your student is a French speaker (around B1) who wrote ${kind || 'a short text about her life'}.
Step 1: understand what she MEANT to say (her intention), even if the English is clumsy.
Step 2: find the real mistakes that matter: verb tenses and conjugation, grammar, wrong words, prepositions, articles, word order, spelling, and phrasing a native American would never use (literal translations from French).
Rules:
- Each "wrong" must be a readable chunk of her text: at least one whole word, ideally the 2-5 words around the mistake (e.g. "go for walk", "stay in the bed"), copied EXACTLY character for character. Never a single letter or a punctuation mark alone.
- Do NOT report: a missing final period, spaces around punctuation, a missing comma, a lowercase letter at the start of a line, or correct style choices. Capitalize the pronoun "I" only as ONE grouped error if she wrote "i".
- Short notes or list items are fine when the format allows them, but a French word, a wrong plural or a missing article/quantity word IS an error.
- Never invent mistakes: if the text is correct, return an empty list.
Text: """${text}"""
Reply ONLY with JSON: {"understood": "${fr ? 'in French (tutoiement), one sentence: what you understood she wanted to say' : 'one sentence: what you understood she wanted to say'}", "errors": [{"wrong": "exact chunk", "type": "${types}", "hint": "${fr ? 'in French (tutoiement)' : 'in English'}: explain the rule so she can fix it herself, WITHOUT giving the answer", "right": "the corrected chunk"}], "natural": "her whole text rewritten the way a native American would naturally say it (same meaning and tone)"}`;
  const j = await generate(prompt);
  const raw = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  const m = raw.match(/\{[\s\S]*\}/);
  const res = m ? JSON.parse(m[0]) : { errors: [] };
  res.errors = (Array.isArray(res.errors) ? res.errors : []).filter(e => e && e.wrong && /[A-Za-z]/.test(e.wrong) && text.includes(e.wrong) && e.wrong.trim() !== (e.right || '').trim());
  return res;
}
export async function aiJournalNatural(text) {
  const fr = (state.settings.lang || 'fr') !== 'en';
  const prompt = `You are an American English teacher. Your student (French speaker, B1) wrote this text and already fixed her mistakes. Rewrite it the way a native American speaker would naturally say it in everyday conversation: same meaning, same personal tone, natural idioms and phrasal verbs, not too formal, not much longer.
Text: """${text}"""
Reply ONLY with JSON: {"natural": "the rewritten text", "notes": [{"from": "her phrase", "to": "the natural phrase", "why": "short explanation ${fr ? 'in French (tutoiement)' : 'in English'}"}] (3 to 6 most useful changes), "expressions": [{"en": "a useful expression used in the natural version", "fr": "French translation"}] (2 to 4)}`;
  const j = await generate(prompt);
  const raw = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  const m = raw.match(/\{[\s\S]*\}/);
  const res = m ? JSON.parse(m[0]) : {};
  res.notes = Array.isArray(res.notes) ? res.notes : [];
  res.expressions = Array.isArray(res.expressions) ? res.expressions : [];
  return res;
}
// Correcteur de base (sans clé) pour le journal : fautes LanguageTool au même format.
export async function basicJournalCheck(text) {
  const matches = await checkGrammar(text);
  return { errors: matches.map(m => ({ wrong: text.slice(m.offset, m.offset + m.length), type: m.cat, hint: m.message, right: m.reps[0] || '' })).filter(e => e.wrong) };
}

function aiHTML(text, r, setText) {
  const fixed = r.corrected || text;
  // Chaque phrase proposée a son bouton « Garder cette phrase » : elle choisit celle qu'elle préfère.
  const pick = s => setText && s.trim() !== text.trim() ? `<button class="btn small" type="button" data-corr-pick="${esc(s)}" style="margin-top:8px">${icons.check} ${t('Garder cette phrase')}</button>` : '';
  const show = (s, label) => s ? `<div class="corr-fixed"><span class="tiny muted">${label}</span><div class="row" style="align-items:center;gap:8px"><div style="flex:1;font-size:17px">${esc(s)}</div><button class="icon-btn small" type="button" data-corr-say="${esc(s)}" aria-label="${t('Écouter')}">${icons.sound}</button></div>${pick(s)}</div>` : '';
  if (r.ok && !r.errors.length) {
    return `<div class="correction ok"><div class="verdict">${icons.check} ${t('Ta phrase est correcte')}</div>
      ${r.natural && r.natural.trim() !== text.trim() ? show(r.natural, t('Un Américain dirait aussi :')) : ''}
      ${r.tip ? `<div class="tiny muted">${esc(r.tip)}</div>` : ''}</div>`;
  }
  let marked = esc(text);
  r.errors.forEach(e => { if (e.wrong && text.includes(e.wrong)) marked = marked.replace(esc(e.wrong), `<span class="gerr">${esc(e.wrong)}</span>`); });
  return `<div class="correction ko">
    <div class="verdict">${r.errors.length === 1 ? t('1 point à corriger') : t('{n} points à corriger', { n: Math.max(1, r.errors.length) })}</div>
    <div class="corr-line">${marked}</div>
    <ul class="corr-list">${r.errors.map(e => `<li>${e.wrong ? `<b>${esc(e.wrong)}</b> → ` : ''}<b class="corr-fix">${esc(e.right || '')}</b>${e.why ? `<div class="tiny muted">${esc(e.why)}</div>` : ''}</li>`).join('')}</ul>
    ${show(fixed, t('Phrase corrigée :'))}
    ${r.natural && r.natural.trim() !== fixed.trim() ? show(r.natural, t('Plus naturel :')) : ''}
    ${r.tip ? `<div class="tiny muted">${esc(r.tip)}</div>` : ''}
  </div>`;
}

// Affiche le résultat de la correction dans `out`. setText(v) remplace le texte du champ.
export async function showCorrection(out, text, { setText, context = '' } = {}) {
  text = String(text || '').trim();
  if (!text) { out.innerHTML = `<div class="tiny muted">${t('Écris d’abord une phrase en anglais.')}</div>`; return null; }
  out.innerHTML = `<div class="tiny muted">${t('Je vérifie ta phrase…')}</div>`;
  let aiNote = '';
  if (hasAI()) {
    try {
      const r = await aiCorrect(text, { context });
      out.innerHTML = aiHTML(text, r, setText);
      out.querySelectorAll('[data-corr-say]').forEach(b => b.addEventListener('click', () => { stop(); say(b.dataset.corrSay); }));
      out.querySelectorAll('[data-corr-pick]').forEach(b => b.addEventListener('click', () => { const v = b.dataset.corrPick; setText(v); out.innerHTML = `<div class="correction ok"><div class="verdict">${icons.check} ${t('Phrase gardée')}</div><div style="font-size:17px">${esc(v)}</div></div>`; }));
      return { matches: r.errors, fixed: r.corrected || text, ai: r };
    } catch (e) {
      aiNote = `<div class="tiny muted" style="margin-top:6px">${e.message === 'key' ? t('La clé Gemini ne fonctionne pas (Paramètres → Correction). Correction de base à la place :') : e.message === 'rate' ? t('Limite gratuite de l’IA atteinte pour le moment. Correction de base à la place :') : t('L’IA ne répond pas. Correction de base à la place :')}</div>`;
    }
  }
  let matches;
  try { matches = await checkGrammar(text); }
  catch (e) {
    out.innerHTML = `<div class="tiny muted">${!navigator.onLine ? t('La correction a besoin d’Internet. Réessaie une fois connecté(e).') : e.message === 'rate' ? t('Trop de vérifications d’un coup : attends une minute et réessaie.') : t('Le service de correction ne répond pas. Réessaie dans un instant.')}</div>`;
    return null;
  }
  if (!matches.length) {
    out.innerHTML = aiNote + `<div class="correction ok"><div class="verdict">${icons.check || ''} ${t('Aucune faute de grammaire trouvée')}</div><div class="tiny muted">${t('Ce correcteur de base ne voit que la grammaire. Pour une vraie correction (mots, temps, naturel), ajoute une clé IA gratuite dans Paramètres → Correction.')}</div></div>`;
    return { matches, fixed: text };
  }
  const fixed = applyFixes(text, matches);
  out.innerHTML = aiNote + `<div class="correction ko">
    <div class="verdict">${matches.length === 1 ? t('1 point à corriger') : t('{n} points à corriger', { n: matches.length })}</div>
    <div class="corr-line">${markedHTML(text, matches)}</div>
    <ul class="corr-list">${matches.map(m => `<li><span class="corr-cat">${esc(t(m.cat))}</span> ${m.reps.length ? `<b>${esc(text.slice(m.offset, m.offset + m.length))}</b> → <b class="corr-fix">${esc(m.reps.join(' / '))}</b>` : ''}<div class="tiny muted">${esc(m.long)}</div></li>`).join('')}</ul>
    ${fixed !== text ? `<div class="corr-fixed"><span class="tiny muted">${t('Phrase corrigée :')}</span><div class="row" style="align-items:center;gap:8px"><div style="flex:1;font-size:17px">${esc(fixed)}</div><button class="icon-btn small" type="button" data-corr-say aria-label="${t('Écouter')}">${icons.sound}</button></div>
      ${setText ? `<button class="btn small" type="button" data-corr-use>${t('Utiliser la correction')}</button>` : ''}</div>` : ''}
  </div>`;
  out.querySelector('[data-corr-say]')?.addEventListener('click', () => { stop(); say(fixed); });
  out.querySelector('[data-corr-use]')?.addEventListener('click', () => { setText(fixed); out.innerHTML = `<div class="tiny muted">${t('Correction appliquée.')}</div>`; });
  return { matches, fixed };
}

// Bouton « Corriger ma phrase » de chaque champ de réponse (délégation, marche partout).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-correct]');
  if (!b) return;
  e.preventDefault();
  const wrap = b.closest('.correct-wrap');
  const field = wrap && wrap.querySelector('.ans, input[type=text], textarea');
  const out = wrap && wrap.querySelector('.correct-out');
  if (!field || !out) return;
  showCorrection(out, field.value, { context: wrap.dataset.context || '', setText: field.readOnly ? null : v => { field.value = v; field.dispatchEvent(new Event('input', { bubbles: true })); } });
});

export const correctButtonHTML = () => `<button class="btn quiet small corr-btn" type="button" data-correct>${icons.check || ''} ${t('Corriger ma phrase')}</button>`;

// Fiche complète d'un mot ajouté par l’utilisatrice : traduction, explication, 2 exemples.
const wordCache = new Map();
export async function aiWordInfo(term, { sentence = '' } = {}) {
  const k = term.toLowerCase().trim() + '|' + sentence;
  if (wordCache.has(k)) return wordCache.get(k);
  const fr = (state.settings.lang || 'fr') !== 'en';
  const prompt = `You are an American English teacher for a French speaker (B1). She wants to learn this word or expression: """${term.trim()}"""
${sentence ? `She saw it in this sentence: """${sentence}""" (give the meaning used there).\n` : ''}If it is an inflected form (e.g. "went", "kids", "figured"), use the dictionary form, unless it is part of a common expression in the sentence (then give the expression, e.g. "figure out"). Fix obvious spelling mistakes.
Reply ONLY with JSON: {"en": "the word or expression to learn", "fr": "short French translation (1 to 3 options, comma-separated)", "def": "a simple English definition (max 15 words)", "ipa": "American IPA between slashes", "use": "one short usage note ${fr ? 'in French (tutoiement)' : 'in English'}: when natives use it, register, common trap for French speakers", "ex": "a natural everyday American example sentence", "exFr": "its French translation", "ex2": "a second, different example sentence", "ex2Fr": "its French translation"}`;
  const j = await generate(prompt, { fast: true });
  const raw = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) { const err = new Error('http'); err.detail = 'réponse illisible'; throw err; }
  const res = JSON.parse(m[0]);
  const out = {};
  ['en', 'fr', 'def', 'ipa', 'use', 'ex', 'exFr', 'ex2', 'ex2Fr'].forEach(f => { out[f] = typeof res[f] === 'string' ? res[f].trim() : ''; });
  if (!out.en) out.en = term.trim();
  wordCache.set(k, out);
  return out;
}
// Sans clé : traduction seule via un service gratuit (MyMemory). Rapide (≈1 s).
export async function freeTranslate(term, pair = 'en|fr') {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch('https://api.mymemory.translated.net/get?langpair=' + pair + '&q=' + encodeURIComponent(term.trim()), { signal: ctl.signal });
    if (!r.ok) throw new Error('net');
    const j = await r.json();
    const fr = (j.responseData?.translatedText || '').trim();
    if (!fr || fr.toLowerCase() === term.trim().toLowerCase()) throw new Error('none');
    return fr;
  } finally { clearTimeout(timer); }
}
// « How do I say this in English? » : n'importe quelle phrase en français → formulation américaine naturelle.
const sayCache = new Map();
export async function aiHowToSay(q) {
  const key = q.trim().toLowerCase();
  if (sayCache.has(key)) return sayCache.get(key);
  const fr = (state.settings.lang || 'fr') !== 'en';
  const prompt = `You are an American English coach for a French speaker (B1) who wants to SPEAK naturally. She asks: "How do I say this in English?" about: """${q.trim()}"""
It may be French (possibly with spelling mistakes, or dictated by voice without punctuation) or clumsy English. It may be one sentence or several. Give what an American would naturally SAY in everyday life (not a literal translation). If there are several sentences, "en" is the whole text in natural spoken American English, with punctuation, and the variants are alternative ways to say its trickiest sentences.
Reply ONLY with JSON: {"en": "the most natural American way to say it", "variants": [["another natural way", "nuance ${fr ? 'in French (tutoiement), short' : 'in English, short'}"], ["a second way (more casual or more polite)", "nuance"]], "explain": "${fr ? 'in French (tutoiement)' : 'in English'}, max 30 words: why it is said this way, the key structure, a trap for French speakers", "convo": [["A", "short line"], ["B", "reply using the phrase"], ["A", "short natural answer"]], "keys": [["key word or chunk", "French translation"], ["…", "…"]]}
keys: 2 to 3 useful chunks from the phrase.`;
  const j = await generate(prompt, { fast: true });
  const raw = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) { const err = new Error('http'); err.detail = 'réponse illisible'; throw err; }
  const r = JSON.parse(m[0]);
  const pairs = a => (Array.isArray(a) ? a : []).filter(x => Array.isArray(x) && x.length >= 2 && typeof x[0] === 'string' && typeof x[1] === 'string').map(x => [x[0].trim(), x[1].trim()]);
  const out = { en: String(r.en || '').trim(), variants: pairs(r.variants), explain: String(r.explain || '').trim(), convo: pairs(r.convo).map(([s, l]) => [s === 'B' ? 'B' : 'A', l]), keys: pairs(r.keys), ai: true };
  if (!out.en) { const err = new Error('http'); err.detail = 'réponse vide'; throw err; }
  sayCache.set(key, out);
  return out;
}

// Fiche d'un mot. onQuick(fr) reçoit tout de suite la traduction simple, pendant que l'IA prépare le reste.
export async function wordInfo(term, { onQuick, ...opts } = {}) {
  const quick = freeTranslate(term).then(fr => { onQuick && onQuick(fr); return fr; });
  quick.catch(() => {});
  if (hasAI()) {
    try { return { ...(await aiWordInfo(term, opts)), ai: true }; }
    catch (e) { try { return { en: term.trim(), fr: await quick, ai: false, aiError: e }; } catch { throw e; } }
  }
  return { en: term.trim(), fr: await quick, ai: false };
}

// ---------- Voix naturelle (Gemini TTS) pour les textes sans enregistrement ----------
const TTS_FALLBACK = ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-tts'];
const ttsMem = new Map();
let ttsBlockedUntil = 0, ttsModel = null;
function pcmToWav(bytes, rate) {
  const h = new ArrayBuffer(44), v = new DataView(h);
  const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, bytes.length, true);
  return new Blob([h, bytes], { type: 'audio/wav' });
}
async function ttsModels() {
  if (!candidates) { try { await modelCandidates(); } catch (e) { /* */ } }
  const listed = allNames.filter(n => /tts/.test(n) && !/pro/.test(n)).sort((a, b) => (/lite/.test(a) ? 1 : 0) - (/lite/.test(b) ? 1 : 0) || b.localeCompare(a));
  return ttsModel ? [ttsModel] : (listed.length ? listed : TTS_FALLBACK);
}
const ttsKey = (text, gender) => 'v3|' + (gender || 'f')[0] + '|' + text.trim();
const ttsCacheKey = key => './tts/' + encodeURIComponent(key).slice(0, 900);
// Voix naturelle déjà fabriquée (mémoire ou cache du téléphone) : aucune requête réseau.
async function naturalCached(text, gender = 'f') {
  const key = ttsKey(text, gender);
  if (ttsMem.has(key)) return ttsMem.get(key);
  try {
    const c = await caches.open('english2027-tts');
    const hit = await c.match(ttsCacheKey(key));
    if (hit) { const u = URL.createObjectURL(await hit.blob()); ttsMem.set(key, u); return u; }
  } catch (e) { /* pas de cache */ }
  return null;
}
async function storeTTS(text, gender, blob) {
  const key = ttsKey(text, gender);
  try { const c = await caches.open('english2027-tts'); await c.put(ttsCacheKey(key), new Response(blob)); } catch (e) { /* */ }
  const u = URL.createObjectURL(blob); ttsMem.set(key, u); return u;
}
async function naturalVoice(text, gender = 'f') {
  const hitU = await naturalCached(text, gender);
  if (hitU) return hitU;
  // Quota gratuit de la voix Google très petit (~10 par jour) : on le garde pour les phrases, pas les mots seuls.
  if (!hasAI() || Date.now() < ttsBlockedUntil || (text.trim().match(/\S+/g) || []).length < 3) return null;
  const key = ttsKey(text, gender);
  const voice = gender[0] === 'm' ? 'Puck' : 'Aoede';
  const body = { contents: [{ parts: [{ text: `Read it aloud like a real person speaking, full of genuine emotion and expression: follow every comma (short pause), period (full stop), question mark (real rising question intonation) and exclamation mark (excitement, surprise). Warm, natural, conversational American English, relaxed everyday pace, never flat or robotic.\n\n${text.trim()}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } };
  for (const m of await ttsModels()) {
    try {
      const j = await gemFetch(`/models/${m}:generateContent`, body, 20000);
      const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
      if (!part) continue;
      const bin = atob(part.inlineData.data); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const mime = part.inlineData.mimeType || '';
      const blob = /wav/.test(mime) ? new Blob([bytes], { type: 'audio/wav' }) : pcmToWav(bytes, +((mime.match(/rate=(\d+)/) || [])[1] || 24000));
      ttsModel = m;
      return storeTTS(text, gender, blob);
    } catch (e) {
      if (e.message === 'rate') { ttsBlockedUntil = Date.now() + 10 * 60000; return null; }
      if (e.message === 'net' || e.message === 'key') return null;
    }
  }
  return null;
}
setNaturalVoice(naturalVoice, naturalCached);

// ---------- Dialogue entier en voix naturelle : UNE seule requête (2 voix), découpée ensuite phrase par phrase ----------
export async function hasNaturalDialogue(lines) {
  if (!lines.length) return false;
  return !!(await naturalCached(lines[0].text, lines[0].gender)) && !!(await naturalCached(lines[lines.length - 1].text, lines[lines.length - 1].gender));
}
// Coupe l'audio aux silences qui collent le mieux aux changements de réplique attendus.
export function splitBySilence(pcm, rate, weights) {
  const n = weights.length;
  if (n === 1) return [[0, pcm.length]];
  const F = Math.round(rate / 100); // 10 ms
  const frames = Math.floor(pcm.length / F);
  let peak = 0;
  const amp = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let m = 0; for (let i = f * F; i < (f + 1) * F; i++) { const a = Math.abs(pcm[i]); if (a > m) m = a; } amp[f] = m; if (m > peak) peak = m; }
  const thr = Math.max(200, peak * 0.04);
  const runs = [];
  let st = -1;
  for (let f = 0; f <= frames; f++) {
    const silent = f < frames && amp[f] < thr;
    if (silent && st < 0) st = f;
    if (!silent && st >= 0) { if (f - st >= 8 && st > 0 && f < frames) runs.push({ s: st, e: f, mid: (st + f) / 2, len: f - st }); st = -1; }
  }
  let first = 0; while (first < frames && amp[first] < thr) first++;
  let last = frames - 1; while (last > 0 && amp[last] < thr) last--;
  if (runs.length < n - 1) return null;
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(1, last - first);
  const exp = []; let acc = 0;
  for (let i = 0; i < n - 1; i++) { acc += weights[i]; exp.push(first + span * acc / total); }
  // Programmation dynamique : choisir n-1 silences ordonnés, proches des positions attendues et plutôt longs.
  const R = runs.length, INF = 1e18;
  const cost = (i, j) => Math.abs(runs[j].mid - exp[i]) / span * 12 - Math.min(runs[j].len, 80) / 80 * 1.5;
  let prev = new Float64Array(R).fill(INF);
  const back = [];
  for (let j = 0; j < R; j++) prev[j] = cost(0, j);
  back.push(new Int32Array(R).fill(-1));
  for (let i = 1; i < n - 1; i++) {
    const cur = new Float64Array(R).fill(INF), bk = new Int32Array(R).fill(-1);
    let best = INF, bj = -1;
    for (let j = 0; j < R; j++) {
      if (j > 0 && prev[j - 1] < best) { best = prev[j - 1]; bj = j - 1; }
      if (bj >= 0) { cur[j] = best + cost(i, j); bk[j] = bj; }
    }
    prev = cur; back.push(bk);
  }
  let j = 0; for (let k = 1; k < R; k++) if (prev[k] < prev[j]) j = k;
  if (prev[j] >= INF) return null;
  const picks = [];
  for (let i = n - 2; i >= 0; i--) { picks.unshift(runs[j]); j = back[i][j]; }
  const pad = 6; // 60 ms gardés autour de la voix
  const segs = [];
  let start = first;
  picks.forEach(r => { segs.push([Math.max(0, start - pad) * F, Math.min(frames, r.s + pad) * F]); start = r.e; });
  segs.push([Math.max(0, start - pad) * F, Math.min(frames, last + 1 + pad) * F]);
  return segs;
}
export async function naturalDialogue(lines, { names = {} } = {}) {
  if (!hasAI()) throw new Error('key');
  const genders = [...new Set(lines.map(l => l.gender[0]))];
  const label = g => g === 'm' ? 'Man' : 'Woman';
  const script = lines.map(l => `${label(l.gender[0])}: ${l.text}`).join('\n');
  const speechConfig = genders.length > 1
    ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [{ speaker: 'Woman', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } }, { speaker: 'Man', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } }] } }
    : { voiceConfig: { prebuiltVoiceConfig: { voiceName: genders[0] === 'm' ? 'Puck' : 'Aoede' } } };
  // 1) Notes de mise en scène : l'émotion de chaque réplique (modèle texte, quota large).
  let notes = '', scene = '';
  try {
    const plan = await generate(`You are a voice director for an English-learning podcast. For this conversation, give the scene in one sentence and, for EVERY line, the precise emotion and delivery an expressive American actor would use (e.g. "delighted surprise, like 'wow, no way!'", "curious, rising question", "laughing a little", "warm and relieved"). Exclamations must sound genuinely excited or surprised, never flat.
${lines.map((l, i) => `${i + 1}. ${l.gender[0] === 'm' ? 'Man' : 'Woman'}: ${l.text}`).join('\n')}
Reply ONLY with JSON: {"scene": "...", "notes": ["delivery for line 1", "delivery for line 2", ...]}`);
    const raw = (plan.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    const pj = JSON.parse((raw.match(/\{[\s\S]*\}/) || ['{}'])[0]);
    scene = pj.scene || '';
    if (Array.isArray(pj.notes)) notes = pj.notes.map((n, i) => `Line ${i + 1}: ${n}`).join('\n');
  } catch (e) { /* sans notes, on garde la consigne générale */ }
  const body = { contents: [{ parts: [{ text: `${scene ? '# THE SCENE\n' + scene + '\n\n' : ''}${notes ? "# DIRECTOR'S NOTES (how to say each line, do NOT read these aloud)\n" + notes + '\n\n' : ''}# STYLE\nA conversation between two American friends. Read it like real people speaking, full of genuine emotion and expression: follow every comma (short pause), period (full stop), question mark (real rising question intonation) and exclamation mark (real excitement or surprise). Warm, natural, conversational American English, relaxed everyday pace, never flat or robotic. Each speaker reacts emotionally to what the other says. Leave a clear short pause between turns.\n\n# TRANSCRIPT (read only the lines below, nothing else)\n${script}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig } };
  let lastErr = null;
  for (const m of await ttsModels()) {
    try {
      const j = await gemFetch(`/models/${m}:generateContent`, body, 150000);
      const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
      if (!part) continue;
      const bin = atob(part.inlineData.data); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const mime = part.inlineData.mimeType || '';
      let rate = +((mime.match(/rate=(\d+)/) || [])[1] || 24000), off = 0;
      if (/wav/.test(mime)) { rate = new DataView(bytes.buffer).getUint32(24, true); off = 44; }
      const pcm = new Int16Array(bytes.buffer, off, Math.floor((bytes.length - off) / 2));
      const segs = splitBySilence(pcm, rate, lines.map(l => Math.max(4, l.text.replace(/[^A-Za-z]/g, '').length)));
      if (!segs) { const e = new Error('split'); e.detail = 'découpage impossible'; throw e; }
      ttsModel = m;
      for (let i = 0; i < lines.length; i++) {
        const part16 = pcm.slice(segs[i][0], segs[i][1]);
        await storeTTS(lines[i].text, lines[i].gender, pcmToWav(new Uint8Array(part16.buffer), rate));
      }
      return true;
    } catch (e) {
      lastErr = e;
      if (e.message === 'rate' || e.message === 'net' || e.message === 'key' || e.message === 'split') throw e;
    }
  }
  throw lastErr || new Error('http');
}

// ---------- Chat : une seule requête corrige le message ET répond ----------
const jsonOf = j => {
  const raw = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  try { return JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()); }
  catch (e) { const m = raw.match(/\{[\s\S]*\}/); if (!m) { const err = new Error('http'); err.detail = 'réponse illisible'; throw err; } return JSON.parse(m[0]); }
};
export async function aiChatOpen(topic) {
  const j = await generate(`You are Jake, a friendly American guy in his late twenties, chatting by text with a French friend who is learning American English (around B1). Topic or situation: """${topic}""".
Start the conversation naturally with ONE short, warm message (1 or 2 sentences) that ends with an easy question. Use everyday spoken American English, natural expressions, no emojis overload.
Reply ONLY with JSON: {"reply": "your message", "replyFr": "its French translation"}`);
  const r = jsonOf(j);
  return { reply: String(r.reply || '').trim(), replyFr: String(r.replyFr || '').trim() };
}
export async function aiChatTurn(history, text, topic = '') {
  const fr = (state.settings.lang || 'fr') !== 'en';
  const convo = history.slice(-16).map(m => `${m.role === 'ai' ? 'Jake' : 'Student'}: ${m.role === 'me' ? (m.natural || m.corrected || m.text) : m.text}`).join('\n');
  const j = await generate(`You are Jake, a friendly American guy in his late twenties, chatting by text with a French friend (a woman, around B1) who is learning natural American English. You are also her discreet English coach.
${topic ? `Topic or situation: """${topic}"""\n` : ''}Conversation so far:
${convo || '(start)'}
Her new message: """${text.trim()}"""
1) CHECK her message: every mistake (grammar, tense, word choice, prepositions, articles, word order, spelling) and anything a native American would not say. If she wrote in French or mixed French, give the English version as "corrected".
2) Give how a native American would naturally say the same thing (same meaning, relaxed spoken style).
3) REPLY as Jake: 1 to 3 short sentences, natural spoken American English with useful everyday expressions, react to what she said and keep the conversation going (often with a question). Stay in character, never mention corrections in the reply.
Reply ONLY with JSON: {"ok": true|false (true only if fully correct and natural enough), "corrected": "minimally corrected message (keep her words)", "natural": "the native way to say it", "errors": [{"wrong": "exact wrong part", "right": "fix", "why": "short explanation ${fr ? 'in French, tutoiement' : 'in English'}"}], "expressions": [{"en": "a useful expression from natural/reply", "fr": "French"}] (0 to 2), "reply": "Jake's message", "replyFr": "French translation of Jake's message"}. A missing final period or capital letter alone is not an error.`);
  const r = jsonOf(j);
  return {
    ok: !!r.ok, corrected: String(r.corrected || text).trim(), natural: String(r.natural || '').trim(),
    errors: Array.isArray(r.errors) ? r.errors.filter(e => e && (e.wrong || e.right)) : [],
    expressions: Array.isArray(r.expressions) ? r.expressions.filter(e => e && e.en).slice(0, 2) : [],
    reply: String(r.reply || '').trim(), replyFr: String(r.replyFr || '').trim(),
  };
}
