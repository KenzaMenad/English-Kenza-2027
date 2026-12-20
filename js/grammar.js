// Correction des phrases écrites par l'utilisateur, avec le service gratuit LanguageTool.
// Seule la phrase est envoyée, uniquement quand on touche « Corriger ma phrase ».
import { esc, h } from './util.js';
import { icons } from './icons.js';
import { t } from './i18n.js';
import { say, stop } from './speech.js';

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

// Affiche le résultat de la correction dans `out`. setText(v) remplace le texte du champ.
export async function showCorrection(out, text, { setText } = {}) {
  text = String(text || '').trim();
  if (!text) { out.innerHTML = `<div class="tiny muted">${t('Écris d’abord une phrase en anglais.')}</div>`; return null; }
  out.innerHTML = `<div class="tiny muted">${t('Je vérifie ta phrase…')}</div>`;
  let matches;
  try { matches = await checkGrammar(text); }
  catch (e) {
    out.innerHTML = `<div class="tiny muted">${!navigator.onLine ? t('La correction a besoin d’Internet. Réessaie une fois connecté(e).') : e.message === 'rate' ? t('Trop de vérifications d’un coup : attends une minute et réessaie.') : t('Le service de correction ne répond pas. Réessaie dans un instant.')}</div>`;
    return null;
  }
  if (!matches.length) {
    out.innerHTML = `<div class="correction ok"><div class="verdict">${icons.check || ''} ${t('Aucune faute trouvée')}</div><div class="tiny muted">${t('Ta phrase est grammaticalement correcte. Compare quand même avec le modèle pour le naturel.')}</div></div>`;
    return { matches, fixed: text };
  }
  const fixed = applyFixes(text, matches);
  out.innerHTML = `<div class="correction ko">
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
  showCorrection(out, field.value, { setText: field.readOnly ? null : v => { field.value = v; field.dispatchEvent(new Event('input', { bubbles: true })); } });
});

export const correctButtonHTML = () => `<button class="btn quiet small corr-btn" type="button" data-correct>${icons.check || ''} ${t('Corriger ma phrase')}</button>`;
