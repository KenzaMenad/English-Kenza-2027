// Mon journal : écrire librement en anglais, corriger soi-même ses fautes, puis découvrir une version naturelle.
import { state, saveJournal, deleteJournal, addWord, wordId } from '../store.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { speak, stop } from '../speech.js';
import { hasAI, aiJournalCheck, aiJournalNatural, basicJournalCheck } from '../grammar.js';
import { toast, confirmModal } from '../ui.js';
import { bindMic } from '../exercises.js';

const IDEAS = [
  ['Ma journée', 'Today, I '],
  ['Une chose drôle', 'Something funny happened '],
  ['Mon week-end', 'This weekend, I '],
  ['Ce que j’ai mangé', 'For lunch, I had '],
  ['Un projet', 'I’m planning to '],
  ['Ce qui m’a énervée', 'Something that got on my nerves today was '],
  ['Une personne', 'I want to tell you about '],
  ['Mes envies', 'Right now, I really feel like '],
];

const newId = () => 'j' + Date.now().toString(36);
const today = () => new Date().toISOString().slice(0, 10);
const words = s => (String(s).trim().match(/\S+/g) || []).length;

export function render(el, params) {
  const id = params[0];
  if (id) return editor(el, id === 'new' ? null : id);
  list(el);
}

function list(el) {
  const entries = state.journal || [];
  el.innerHTML = `
    <div class="eyebrow">${t('Écriture libre')}</div>
    <h1>${t('Mon journal')}</h1>
    <p class="lead">${t('Raconte ta journée, ce qui t’est arrivé, ce que tu penses… en anglais. Tes fautes sont soulignées : tu les corriges toi-même avant que le texte soit validé. Ensuite, tu découvres comment un Américain l’aurait dit.')}</p>
    ${hasAI() ? '' : `<div class="notice" style="margin-top:16px">${t('Pour une vraie correction (et la version naturelle), ajoute ta clé IA gratuite dans Paramètres → Correction de mes phrases. Sans clé, seule la grammaire de base est vérifiée.')}</div>`}
    <div class="row" style="margin-top:24px"><a class="btn" href="#/journal/new">${icons.plus || '+'} ${t('Écrire un nouveau texte')}</a></div>
    <div class="section" style="margin-top:32px">
      <div class="h2">${t('Mes textes')}</div>
      ${entries.length ? `<div class="list" style="margin-top:12px">${entries.map(e => `
        <a class="list-item journal-item" href="#/journal/${e.id}">
          <div class="grow"><div class="title">${esc((e.natural ? e.text : e.text || '').slice(0, 90) || t('Texte vide'))}${(e.text || '').length > 90 ? '…' : ''}</div>
          <div class="tiny muted">${formatDate(e.date, lang())} · ${words(e.text)} ${t('mots')}${e.fixedCount ? ' · ' + t('{n} faute(s) corrigée(s)', { n: e.fixedCount }) : ''}</div></div>
          <span class="tag ${e.status === 'done' ? 'dark' : ''}">${e.status === 'done' ? t('Validé') : t('Brouillon')}</span>
        </a>`).join('')}</div>` : `<div class="small muted" style="margin-top:12px">${t('Aucun texte pour l’instant. Commence par quelques phrases sur ta journée.')}</div>`}
    </div>`;
}

function editor(el, id) {
  let entry = id ? (state.journal || []).find(e => e.id === id) : null;
  if (!entry) entry = { id: newId(), date: today(), text: '', status: 'draft', checks: 0, fixedCount: 0, hintsUsed: 0 };
  let errors = entry.errors || [];
  let checking = false;

  el.innerHTML = `
    <a class="btn quiet" href="#/journal" style="padding-left:0">${icons.back} ${t('Mon journal')}</a>
    <div class="eyebrow" style="margin-top:8px">${formatDate(entry.date, lang())}</div>
    <h1>${t('Écris en anglais')}</h1>
    <div class="chips journal-ideas" style="margin-top:8px">${IDEAS.map(([fr, en], i) => `<button class="chip" data-idea="${i}">${esc(t(fr))}</button>`).join('')}</div>
    <div class="correct-wrap stack" style="margin-top:16px">
      <div class="row" style="align-items:flex-start">
        <textarea class="ans journal-text" rows="9" placeholder="${t('Ex. : Today I woke up late because…')}" autocapitalize="sentences" spellcheck="false">${esc(entry.text)}</textarea>
        <button class="icon-btn large mic" type="button" data-mic aria-label="${t('Dicter')}">${icons.mic}</button>
      </div>
      <div class="tiny muted mic-hint"></div>
      <div class="row between"><span class="tiny muted" data-count></span><span class="tiny muted" data-saved></span></div>
    </div>
    <div class="row wrap" style="margin-top:12px;gap:10px">
      <button class="btn" data-check>${icons.check} ${t('Vérifier mon texte')}</button>
      ${id ? `<button class="btn quiet small" data-delete>${icons.trash} ${t('Supprimer')}</button>` : ''}
    </div>
    <div class="journal-result" style="margin-top:20px"></div>`;

  const ta = el.querySelector('.journal-text');
  const out = el.querySelector('.journal-result');
  const count = el.querySelector('[data-count]');
  const saved = el.querySelector('[data-saved]');
  bindMic(el);

  const save = () => { entry.text = ta.value; entry.errors = errors; saveJournal(entry); saved.textContent = entry.status === 'done' ? t('Enregistré') : t('Brouillon enregistré'); if (location.hash === '#/journal/new') history.replaceState(null, '', '#/journal/' + entry.id); };
  let timer = null;
  const updateCount = () => { count.textContent = t('{n} mots', { n: words(ta.value) }); };
  updateCount();
  ta.addEventListener('input', () => {
    updateCount();
    if (entry.status === 'done') { entry.status = 'draft'; entry.natural = null; }
    clearTimeout(timer); timer = setTimeout(save, 600);
    // Une faute disparue du texte = corrigée (on l'efface de la liste visible).
    if (errors.length) { errors.forEach(e => { e.gone = !ta.value.includes(e.wrong); }); drawErrors(false); }
  });
  el.querySelectorAll('[data-idea]').forEach(b => b.addEventListener('click', () => {
    const start = IDEAS[+b.dataset.idea][1];
    ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n' : '') + start;
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.dispatchEvent(new Event('input'));
  }));
  el.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (await confirmModal(t('Supprimer ce texte ?'), t('Il sera effacé de ton journal.'))) { deleteJournal(entry.id); location.hash = '#/journal'; }
  });

  function markedHTML(text) {
    // Repère chaque faute dans le texte (première occurrence, sans chevauchement).
    const spans = [];
    errors.forEach((e, i) => {
      if (e.gone) return;
      let from = 0, at;
      while ((at = text.indexOf(e.wrong, from)) >= 0) {
        if (!spans.some(s => at < s.end && at + e.wrong.length > s.start)) { spans.push({ start: at, end: at + e.wrong.length, i }); break; }
        from = at + 1;
      }
    });
    spans.sort((a, b) => a.start - b.start);
    let html = '', pos = 0;
    spans.forEach(s => { html += esc(text.slice(pos, s.start)) + `<span class="gerr" data-ei="${s.i}">${esc(text.slice(s.start, s.end))}<sup>${s.i + 1}</sup></span>`; pos = s.end; });
    return (html + esc(text.slice(pos))).replace(/\n/g, '<br>');
  }

  function drawErrors(scroll = true) {
    const left = errors.filter(e => !e.gone);
    if (!left.length && errors.length) {
      out.innerHTML = `<div class="correction ok"><div class="verdict">${icons.check} ${t('Tout semble corrigé !')}</div><div class="small">${t('Touche « Vérifier à nouveau » pour valider ton texte.')}</div></div>
      <div class="row" style="margin-top:12px"><button class="btn" data-recheck>${icons.check} ${t('Vérifier à nouveau')}</button></div>`;
      out.querySelector('[data-recheck]').addEventListener('click', check);
      return;
    }
    out.innerHTML = `<div class="correction ko">
      <div class="verdict">${left.length === 1 ? t('1 faute à corriger') : t('{n} fautes à corriger', { n: left.length })}</div>
      <div class="small muted">${t('Corrige-les toi-même dans ton texte, puis touche « Vérifier à nouveau ». Le texte n’est validé que lorsqu’il n’y a plus de faute.')}</div>
      <div class="corr-line journal-marked">${markedHTML(ta.value)}</div>
      <ol class="corr-list journal-errors">${errors.map((e, i) => e.gone ? '' : `<li value="${i + 1}">
        <span class="corr-cat">${esc(e.type || '')}</span> <b class="gerr">${esc(e.wrong)}</b>
        <div class="small" style="margin-top:2px">${esc(e.hint || '')}</div>
        <div class="row" style="gap:8px;margin-top:4px"><button class="btn quiet small" data-reveal="${i}" ${e.revealed ? 'hidden' : ''}>${t('Voir la correction')}</button>${e.revealed ? `<span class="small">→ <b class="corr-fix">${esc(e.right || '')}</b></span>` : ''}</div>
      </li>`).join('')}</ol>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn" data-recheck>${icons.check} ${t('Vérifier à nouveau')}</button></div>`;
    out.querySelectorAll('[data-reveal]').forEach(b => b.addEventListener('click', () => { const e = errors[+b.dataset.reveal]; e.revealed = true; entry.hintsUsed = (entry.hintsUsed || 0) + 1; save(); drawErrors(false); }));
    out.querySelectorAll('.journal-marked [data-ei]').forEach(s => s.addEventListener('click', () => out.querySelectorAll('.journal-errors li')[[...out.querySelectorAll('.journal-errors li')].findIndex(li => +li.value === +s.dataset.ei + 1)]?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
    out.querySelector('[data-recheck]').addEventListener('click', check);
    if (scroll) out.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function check() {
    const text = ta.value.trim();
    if (checking) return;
    if (words(text) < 3) { toast(t('Écris au moins une phrase.')); ta.focus(); return; }
    checking = true;
    const before = errors.length;
    out.innerHTML = `<div class="small muted">${t('Je lis ton texte…')}</div>`;
    let res;
    try { res = hasAI() ? await aiJournalCheck(text) : await basicJournalCheck(text); }
    catch (e) {
      checking = false;
      out.innerHTML = `<div class="notice">${!navigator.onLine ? t('La correction a besoin d’Internet. Ton texte est enregistré : réessaie une fois connecté(e).') : e.message === 'rate' ? t('Limite gratuite atteinte pour le moment. Ton texte est enregistré : réessaie dans une minute.') : e.message === 'key' ? t('La clé IA ne fonctionne pas : vérifie-la dans Paramètres.') : t('La correction ne répond pas. Ton texte est enregistré : réessaie dans un instant.')}${e.detail ? ` <span class="tiny">(${esc(e.detail.slice(0, 120))})</span>` : ''}</div>`;
      return;
    }
    checking = false;
    entry.checks = (entry.checks || 0) + 1;
    if (entry.checks > 1) entry.fixedCount = (entry.fixedCount || 0) + Math.max(0, before - res.errors.length);
    else entry.firstErrors = res.errors.length;
    errors = res.errors;
    entry.text = text;
    if (errors.length) { entry.status = 'draft'; save(); drawErrors(); return; }
    if (entry.checks === 1) entry.fixedCount = 0;
    entry.status = 'done'; entry.errors = [];
    save();
    await showNatural(text);
  }

  async function showNatural(text) {
    out.innerHTML = `<div class="correction ok"><div class="verdict">${icons.check} ${t('Texte validé !')}</div>
      <div class="small">${entry.checks > 1 ? t('Tu as corrigé {n} faute(s) toi-même. Bravo !', { n: entry.fixedCount || entry.firstErrors || 0 }) : t('Aucune faute dès le premier essai. Bravo !')}</div></div>
      <div class="journal-natural" style="margin-top:16px"><div class="small muted">${hasAI() ? t('Je prépare une version plus naturelle…') : ''}</div></div>`;
    out.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const box = out.querySelector('.journal-natural');
    if (!hasAI()) { box.innerHTML = `<div class="notice">${t('Ajoute ta clé IA gratuite (Paramètres → Correction de mes phrases) pour voir comment un Américain l’aurait dit.')}</div>`; return; }
    let n = entry.natural && entry.naturalFor === text ? entry.natural : null;
    if (!n) {
      try { n = await aiJournalNatural(text); entry.natural = n; entry.naturalFor = text; saveJournal(entry); }
      catch (e) { box.innerHTML = `<div class="notice">${t('Impossible de préparer la version naturelle pour le moment.')} <button class="btn quiet small" data-retry>${t('Réessayer')}</button></div>`; box.querySelector('[data-retry]').addEventListener('click', () => showNatural(text)); return; }
    }
    box.innerHTML = `<div class="card stack tone-teal">
      <div class="row between"><div class="eyebrow">${t('Comment un Américain l’aurait dit')}</div><button class="icon-btn" data-say-nat aria-label="${t('Écouter')}">${icons.sound}</button></div>
      <div class="journal-nat-text">${esc(n.natural || '').replace(/\n/g, '<br>')}</div>
      ${n.notes.length ? `<div><div class="eyebrow" style="margin-top:8px">${t('Ce qui change')}</div><ul class="corr-list" style="margin-top:6px">${n.notes.map(x => `<li><span class="muted">${esc(x.from || '')}</span> → <b class="corr-fix">${esc(x.to || '')}</b><div class="tiny muted">${esc(x.why || '')}</div></li>`).join('')}</ul></div>` : ''}
      ${n.expressions.length ? `<div><div class="eyebrow" style="margin-top:8px">${t('Expressions à retenir')}</div>${n.expressions.map((x, i) => `<div class="row between" style="margin-top:6px;align-items:center"><div><b>${esc(x.en)}</b> <span class="small muted">${esc(x.fr || '')}</span></div><button class="btn ghost small" data-addexp="${i}" ${state.words.has(wordId(x.en)) ? 'disabled' : ''}>${state.words.has(wordId(x.en)) ? t('Déjà dans mon vocabulaire') : t('Ajouter')}</button></div>`).join('')}</div>` : ''}
    </div>
    <div class="row wrap" style="margin-top:16px;gap:10px"><a class="btn" href="#/journal/new">${t('Écrire un nouveau texte')}</a><a class="btn ghost" href="#/journal">${t('Mon journal')}</a></div>`;
    box.querySelector('[data-say-nat]').addEventListener('click', () => { stop(); speak(n.natural, { gender: 'f' }); });
    box.querySelectorAll('[data-addexp]').forEach(b => b.addEventListener('click', () => {
      const x = n.expressions[+b.dataset.addexp];
      addWord({ en: x.en, fr: x.fr || '', ex: n.natural.split(/(?<=[.!?])\s+/).find(s => s.toLowerCase().includes(x.en.toLowerCase())) || '', theme: 'Mon journal' }, 'journal');
      b.disabled = true; b.textContent = t('Ajouté');
      toast(t('Ajouté à ton dictionnaire'));
    }));
  }

  if (entry.status === 'done' && entry.text) showNatural(entry.text);
  else if (errors.length) drawErrors(false);
  el.querySelector('[data-check]').addEventListener('click', check);
  return () => { clearTimeout(timer); if (ta.value !== entry.text) { entry.text = ta.value; if (ta.value.trim()) saveJournal(entry); } };
}
