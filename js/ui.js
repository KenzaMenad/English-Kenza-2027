import { esc, h, formatDate } from './util.js';
import { icons } from './icons.js';
import { state, addToManualQueue, addWord, wordId } from './store.js';
import { status, STATUS_LABEL, successRate } from './srs.js';
import { say } from './speech.js';
import { t, lang } from './i18n.js';
import { examplesFor, currentWeek, weekOfWord } from './content/index.js';
import { wordInfo, hasAI } from './grammar.js';

export function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const el = h(`<div class="toast" role="status">${esc(msg)}</div>`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Fenêtre modale. Retourne une promesse résolue avec la valeur du bouton cliqué.
export function modal({ title, body = '', actions = [{ label: t('Fermer'), value: null }], onMount }) {
  return new Promise(resolve => {
    const ov = h(`<div class="overlay" role="dialog" aria-modal="true">
      <div class="modal">
        ${title ? `<h2>${esc(title)}</h2>` : ''}
        <div class="modal-body">${body}</div>
        <div class="actions">${actions.map((a, i) => `<button class="btn ${a.kind || (i === actions.length - 1 ? '' : 'ghost')}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>
      </div></div>`);
    const close = v => { ov.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    ov.addEventListener('click', e => {
      if (e.target === ov) return close(null);
      const b = e.target.closest('[data-i]');
      if (b) {
        const a = actions[+b.dataset.i];
        if (b.disabled) return;
        const finish = ok => { if (ok) close(typeof a.value === 'function' ? a.value(ov) : a.value); };
        const v = a.validate ? a.validate(ov) : true;
        if (v && typeof v.then === 'function') {
          b.disabled = true;
          v.then(finish, () => {}).finally(() => { b.disabled = false; });
        } else finish(v);
      }
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    onMount && onMount(ov);
  });
}

export function confirmModal(title, body, okLabel = t('Confirmer')) {
  return modal({ title, body: `<p class="muted">${body}</p>`, actions: [{ label: t('Annuler'), value: false }, { label: okLabel, value: true }] });
}

export function statusLabel(st) { return t(STATUS_LABEL[st]); }

// ---------- Fiche d'un mot (popover) ----------
let pop = null;
export function closePopover() { if (pop) { pop.remove(); pop = null; } }

function popoverDL(w, known) {
  const st = known && w.srs ? status(w) : null;
  const rate = known && w.total ? Math.round(successRate(w) * 100) + ' %' : null;
  const xs = examplesFor(w);
  return `${w.fr ? `<dt>${t('Sens')}</dt><dd><b style="font-weight:500">${esc(w.fr)}</b></dd>` : ''}
      ${w.def ? `<dt>${t('Définition')}</dt><dd>${esc(w.def)}</dd>` : ''}
      ${w.use && !known ? `<dt>${t('Usage')}</dt><dd>${esc(t(w.use))}</dd>` : ''}
      ${xs.length ? `<dt>${xs.length > 1 ? t('Exemples') : t('Exemple')}</dt><dd>${xs.map(x => `<div class="italic" style="margin-bottom:6px">${esc(x.en)}${x.fr ? `<div class="tiny muted" style="font-style:normal">${esc(x.fr)}</div>` : ''}</div>`).join('')}</dd>` : ''}
      ${known && w.addedAt ? `<dt>${t('Appris le')}</dt><dd>${formatDate(w.addedAt, lang())}</dd>` : ''}
      ${st ? `<dt>${t('Maîtrise')}</dt><dd><span class="status-dot st-${st}"></span>${statusLabel(st)}${rate ? ` · ${rate}` : ''}</dd>` : ''}`;
}
function placePopover(el, anchor) {
  const r = anchor.getBoundingClientRect();
  const pw = el.offsetWidth, ph = el.offsetHeight;
  const left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 12);
  let top = r.bottom + 10;
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 10);
  el.style.left = left + 'px';
  el.style.top = top + 'px';
}

export function wordPopover(anchor, wordOrEntry, { known = true } = {}) {
  closePopover();
  let w = wordOrEntry;
  const el = h(`<div class="popover" role="dialog">
    <div class="row between" style="align-items:flex-start">
      <div>
        <div class="term" data-term>${esc(w.en)}</div>
        <div class="ipa" data-ipa>${w.ipa ? esc(w.ipa) : ''}</div>
      </div>
      <button class="icon-btn small" data-say aria-label="${t('Écouter')}">${icons.sound}</button>
    </div>
    <dl data-dl>${popoverDL(w, known)}</dl>
    <div class="row wrap" data-actions style="margin-top:16px; gap:8px">
      ${known && w.id && state.words.has(w.id) ? `<a class="btn small ghost" href="#/vocab/${encodeURIComponent(w.id)}">${t('Fiche complète')}</a><button class="btn small ghost" data-queue>${t('Réviser')}</button>` : ''}
    </div>
  </div>`);
  document.body.appendChild(el);
  placePopover(el, anchor);
  el.querySelector('[data-say]').addEventListener('click', () => say(w.en));
  el.querySelector('[data-queue]')?.addEventListener('click', () => { addToManualQueue(w.id); toast(t('Ajouté aux révisions du jour')); closePopover(); });
  pop = el;
  say(w.en);
  if (known) return;

  // Mot pas encore dans le dictionnaire : traduction automatique + ajout en un geste.
  const dl = el.querySelector('[data-dl]'), actions = el.querySelector('[data-actions]');
  const sentence = (anchor.closest('.en, p, .story, li')?.textContent || '').trim().slice(0, 300);
  const fromProgram = !!w.fr;
  const addedView = word => {
    actions.innerHTML = `<span class="small" style="align-self:center">✓ ${t('Dans ton dictionnaire')}</span><a class="btn small ghost" href="#/vocab/${encodeURIComponent(word.id)}">${t('Voir la fiche')}</a>`;
  };
  const showAdd = () => {
    const ex = state.words.get(wordId(w.en));
    if (ex) return addedView(ex);
    actions.innerHTML = `<div class="add-ask"><div class="small" style="font-weight:600;margin-bottom:8px">${t('Ajouter ce mot à ton vocabulaire ?')}</div>
      <div class="row" style="gap:8px"><button class="btn small" data-add>${icons.plus} ${t('Oui, l’ajouter')}</button><button class="btn small ghost" data-no>${t('Non merci')}</button></div></div>`;
    actions.querySelector('[data-no]').addEventListener('click', () => closePopover());
    actions.querySelector('[data-add]').addEventListener('click', () => {
      const wk = currentWeek();
      const word = addWord({ ...w, ex: (w.ex || '').replace(/\[|\]/g, ''), theme: fromProgram ? w.theme : 'Mes mots', week: fromProgram ? undefined : wk }, fromProgram ? 'dialogue' : 'custom');
      toast(t('Ajouté à ton vocabulaire · Semaine {n}', { n: weekOfWord(word) || wk }));
      addedView(word);
      placePopover(el, anchor);
    });
  };
  if (fromProgram) { showAdd(); placePopover(el, anchor); return; }
  dl.innerHTML = `<dd class="muted small" data-loading>${t('Traduction en cours…')}</dd>`;
  actions.innerHTML = '';
  placePopover(el, anchor);
  wordInfo(w.en, { sentence, onQuick: fr => {
    if (pop !== el || !dl.querySelector('[data-loading]')) return;
    dl.innerHTML = `<dt>${t('Sens')}</dt><dd><b style="font-weight:500">${esc(fr)}</b></dd>${hasAI() ? `<dd class="muted small" data-loading style="grid-column:1/-1">${t('Explication et exemples en cours…')}</dd>` : ''}`;
    placePopover(el, anchor);
  } }).then(info => {
    if (pop !== el) return;
    w = { ...info };
    el.querySelector('[data-term]').textContent = w.en;
    el.querySelector('[data-ipa]').textContent = w.ipa || '';
    dl.innerHTML = popoverDL(w, false) + (!info.ai ? `<dd class="tiny muted">${t('Traduction simple. Ajoute ta clé IA gratuite (Paramètres) pour avoir aussi l’explication et 2 exemples.')}</dd>` : '');
    showAdd();
    placePopover(el, anchor);
  }).catch(e => {
    if (pop !== el) return;
    dl.innerHTML = `<dd class="small">${t('Impossible de traduire ce mot pour le moment (pas de connexion ?).')}</dd>`;
    actions.innerHTML = `<button class="btn small ghost" data-manual>${t('Ajouter quand même')}</button>`;
    actions.querySelector('[data-manual]').addEventListener('click', () => { closePopover(); import('./views/vocab.js').then(m => m.openWordForm({ en: w.en })); });
    placePopover(el, anchor);
  });
}

// Délégation globale : clic sur un mot souligné ou un mot cliquable.
export function installWordClicks(lookupExtra) {
  document.addEventListener('click', e => {
    if (pop && e.target.isConnected && !pop.contains(e.target) && !e.target.closest('.known, .w')) closePopover();
    const k = e.target.closest('.known');
    if (k) {
      const w = state.words.get(k.dataset.word);
      if (w) wordPopover(k, w);
      return;
    }
    const wEl = e.target.closest('.w');
    if (wEl) {
      const term = wEl.dataset.term;
      const mine = state.words.get(wordId(term));
      if (mine) return wordPopover(wEl, mine);
      const extra = lookupExtra(term);
      wordPopover(wEl, extra || { en: term }, { known: false });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList?.contains('known')) e.target.click();
  });
  window.addEventListener('hashchange', closePopover);
  window.addEventListener('scroll', closePopover, { passive: true });

  // Sélection de plusieurs mots (appui long puis glisser) : bouton « Ajouter cette expression ».
  let bar = null, selTimer = null;
  const hideBar = () => { if (bar) { bar.remove(); bar = null; } };
  const readSel = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const host = (node.nodeType === 1 ? node : node.parentElement)?.closest('.dialogue, .chatlog, .story, .prompt, .shadow-text, .quote, .model, .popover-safe');
    if (!host || host.closest('input, textarea, [contenteditable]')) return null;
    const text = sel.toString().replace(/[,;:"“”()]/g, ' ').replace(/\s+/g, ' ').replace(/^[^A-Za-z']+|[^A-Za-z'?!]+$/g, '').trim();
    const n = text.split(' ').filter(Boolean).length;
    if (!text || n > 8 || !/[a-z]/i.test(text)) return null;
    const startEl = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement);
    return { text, anchor: startEl.closest('.w, .known') || startEl };
  };
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      const r = readSel();
      if (!r) return hideBar();
      if (!bar) { bar = h(`<button class="sel-add btn" type="button"></button>`); document.body.appendChild(bar); }
      bar.innerHTML = `${icons.plus} ${t('Ajouter')} « ${esc(r.text.length > 40 ? r.text.slice(0, 40) + '…' : r.text)} »`;
      bar.onclick = () => {
        const cur = readSel() || r;
        hideBar();
        const term = cur.text;
        const mine = state.words.get(wordId(term));
        window.getSelection()?.removeAllRanges();
        if (mine) return wordPopover(cur.anchor, mine);
        wordPopover(cur.anchor, lookupExtra(term) || { en: term }, { known: false });
      };
    }, 250);
  });
  window.addEventListener('hashchange', hideBar);
}

// Bouton micro + zone de texte : dictée si disponible, sinon écriture.
export function answerField({ placeholder = '', multiline = true } = {}) {
  return `<div class="stack correct-wrap">
    <div class="row" style="align-items:flex-start">
      ${multiline ? `<textarea class="ans" rows="3" placeholder="${esc(placeholder)}" autocapitalize="sentences" spellcheck="false"></textarea>` : `<input type="text" class="ans" placeholder="${esc(placeholder)}" autocomplete="off" autocapitalize="off" spellcheck="false">`}
      <button class="icon-btn large mic" type="button" data-mic aria-label="${t('Répondre à voix haute')}" title="${t('Répondre à voix haute')}">${icons.mic}</button>
    </div>
    <div class="tiny muted mic-hint"></div>
    <div><button class="btn quiet small corr-btn" type="button" data-correct>${icons.check} ${t('Corriger ma phrase')}</button></div>
    <div class="correct-out"></div>
  </div>`;
}
