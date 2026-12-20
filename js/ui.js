import { esc, h, formatDate } from './util.js';
import { icons } from './icons.js';
import { state, addToManualQueue } from './store.js';
import { status, STATUS_LABEL, successRate } from './srs.js';
import { say } from './speech.js';
import { t, lang } from './i18n.js';
import { examplesFor } from './content/index.js';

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
        if (a.validate && !a.validate(ov)) return;
        close(typeof a.value === 'function' ? a.value(ov) : a.value);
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

export function wordPopover(anchor, wordOrEntry, { known = true } = {}) {
  closePopover();
  const w = wordOrEntry;
  const st = known && w.srs ? status(w) : null;
  const rate = known && w.total ? Math.round(successRate(w) * 100) + ' %' : null;
  const el = h(`<div class="popover" role="dialog">
    <div class="row between" style="align-items:flex-start">
      <div>
        <div class="term">${esc(w.en)}</div>
        ${w.ipa ? `<div class="ipa">${esc(w.ipa)}</div>` : ''}
      </div>
      <button class="icon-btn small" data-say aria-label="${t('Écouter')}">${icons.sound}</button>
    </div>
    <dl>
      ${w.fr ? `<dt>${t('Sens')}</dt><dd><b style="font-weight:500">${esc(w.fr)}</b></dd>` : ''}
      ${w.def ? `<dt>${t('Définition')}</dt><dd>${esc(w.def)}</dd>` : ''}
      ${(() => { const xs = examplesFor(w); return xs.length ? `<dt>${xs.length > 1 ? t('Exemples') : t('Exemple')}</dt>${xs.map(x => `<dd class="italic">${esc(x.en)}${x.fr ? `<div class="tiny muted" style="font-style:normal">${esc(x.fr)}</div>` : ''}</dd>`).join('')}` : ''; })()}
      ${known && w.addedAt ? `<dt>${t('Appris le')}</dt><dd>${formatDate(w.addedAt, lang())}</dd>` : ''}
      ${st ? `<dt>${t('Maîtrise')}</dt><dd><span class="status-dot st-${st}"></span>${statusLabel(st)}${rate ? ` · ${rate}` : ''}</dd>` : ''}
    </dl>
    <div class="row" style="margin-top:16px; gap:8px">
      ${known && w.id && state.words.has(w.id) ? `<a class="btn small ghost" href="#/vocab/${encodeURIComponent(w.id)}">${t('Fiche complète')}</a><button class="btn small ghost" data-queue>${t('Réviser')}</button>` : ''}
      ${!known ? `<button class="btn small ghost" data-add>${t('Ajouter à mon dictionnaire')}</button>` : ''}
    </div>
  </div>`);
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  const pw = el.offsetWidth, ph = el.offsetHeight;
  let left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 12);
  let top = r.bottom + 10;
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 10);
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  el.querySelector('[data-say]').addEventListener('click', () => say(w.en));
  el.querySelector('[data-queue]')?.addEventListener('click', () => { addToManualQueue(w.id); toast(t('Ajouté aux révisions du jour')); closePopover(); });
  el.querySelector('[data-add]')?.addEventListener('click', () => { closePopover(); import('./views/vocab.js').then(m => m.openWordForm({ en: w.en, fr: w.fr || '', def: w.def || '', ex: w.ex || '', ipa: w.ipa || '', use: w.use || '' })); });
  pop = el;
  say(w.en);
}

// Délégation globale : clic sur un mot souligné ou un mot cliquable.
export function installWordClicks(lookupExtra) {
  document.addEventListener('click', e => {
    if (pop && !pop.contains(e.target) && !e.target.closest('.known, .w')) closePopover();
    const k = e.target.closest('.known');
    if (k) {
      const w = state.words.get(k.dataset.word);
      if (w) wordPopover(k, w);
      return;
    }
    const wEl = e.target.closest('.w');
    if (wEl) {
      const term = wEl.dataset.term;
      const extra = lookupExtra(term);
      wordPopover(wEl, extra || { en: term }, { known: false });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList?.contains('known')) e.target.click();
  });
  window.addEventListener('hashchange', closePopover);
  window.addEventListener('scroll', closePopover, { passive: true });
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
