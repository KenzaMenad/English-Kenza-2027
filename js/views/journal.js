// Mon journal : écrire librement en anglais, corriger soi-même ses fautes, puis découvrir une version naturelle.
import { state, saveJournal, deleteJournal, addWord, wordId, saveSettings } from '../store.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { speak, stop } from '../speech.js';
import { hasAI, aiJournalCheck, aiJournalNatural, basicJournalCheck } from '../grammar.js';
import { toast, confirmModal, modal } from '../ui.js';
import { bindMic } from '../exercises.js';
import { currentWeek } from '../content/index.js';

// Les catégories du carnet. desc = consigne donnée à l'IA ; list = une ligne par élément, à cocher une fois validée.
export const KINDS = {
  diary: {
    label: 'Mon journal du jour', icon: 'journal', tone: 'tone-teal',
    sub: 'Raconte ta journée, ce qui t’est arrivé, ce que tu ressens.',
    desc: 'a diary entry about her day',
    ph: 'Ex. : Today I woke up late because…',
    starters: [['Ma journée', 'Today, I '], ['Une chose drôle', 'Something funny happened '], ['Ce que j’ai mangé', 'For lunch, I had '], ['Ce qui m’a énervée', 'Something that got on my nerves today was '], ['Une personne', 'I want to tell you about '], ['Mes envies', 'Right now, I really feel like ']],
  },
  shopping: {
    label: 'Liste de courses', icon: 'cart', tone: 'tone-coral', list: true,
    sub: 'Ta liste de la semaine, un article par ligne, avec les quantités.',
    desc: 'her shopping list for the week, one item per line (e.g. "a dozen eggs", "two cans of tomatoes"). Short items are normal: do not ask for sentences. Check spelling, plurals, countable/uncountable nouns and quantity words (a bottle of, a bag of, some)',
    ph: 'a carton of milk\ntwo avocados\nsome bread',
    starters: [['Fruits et légumes', 'a bunch of bananas'], ['Produits laitiers', 'a carton of milk'], ['Boulangerie', 'a loaf of bread'], ['Maison', 'dish soap']],
  },
  plan: {
    label: 'Planning de la semaine', icon: 'calendar', tone: 'tone-apricot', list: true,
    sub: 'Ce que tu prévois chaque jour, en anglais.',
    desc: 'her plan for the week, one line per day ("Monday: …"). Note style is fine, but the English must be correct and natural (e.g. "Monday: go to the gym and call Sarah", not "Monday: going gym")',
    ph: '',
    template: 'Monday: \nTuesday: \nWednesday: \nThursday: \nFriday: \nSaturday: \nSunday: ',
    starters: [['Sport', 'go to the gym'], ['Rendez-vous', 'doctor’s appointment at 10'], ['Sortie', 'grab dinner with '], ['Repos', 'take it easy at home']],
  },
  todo: {
    label: 'Rappels et choses à faire', icon: 'checklist', tone: 'tone-sky', list: true,
    sub: 'Tes rappels et ta to-do list, une tâche par ligne.',
    desc: 'her to-do list / reminders, one task per line, written like a native would (e.g. "Call the bank", "Pick up the package", "Don’t forget Mom’s birthday")',
    ph: 'Call the bank\nPick up my package\nBook a hair appointment',
    starters: [['Appeler', 'Call '], ['Prendre rendez-vous', 'Make an appointment with '], ['Ne pas oublier', 'Don’t forget to '], ['Payer', 'Pay the ']],
  },
  learned: {
    label: 'Ce que j’ai appris cette semaine', icon: 'bulb', tone: 'tone-teal',
    sub: 'Une chose apprise, un mot, une idée, une leçon de la semaine.',
    desc: 'a short text about something she learned this week',
    ph: 'Ex. : This week I learned that…',
    starters: [['Une chose apprise', 'This week, I learned that '], ['Un nouveau mot', 'A new word I learned is '], ['Une leçon', 'One thing I realized this week is '], ['La semaine prochaine', 'Next week, I want to ']],
  },
  free: {
    label: 'Texte libre', icon: 'edit', tone: 'tone-auto',
    sub: 'Un message, une histoire, ton avis sur un film… ce que tu veux.',
    desc: 'a free text',
    ph: 'Ex. : I just watched a great movie…',
    starters: [['Un film ou une série', 'I just watched '], ['Mon avis', 'In my opinion, '], ['Un souvenir', 'I remember when '], ['Un message', 'Hey! Just wanted to let you know ']],
  },
};
// Collections créées par l’utilisatrice (Budget, Recettes…) : rangées dans les réglages, donc exportées avec le reste.
const cols = () => state.settings.journalCollections || [];
const TONES = ['tone-sky', 'tone-coral', 'tone-apricot', 'tone-teal'];
function allKinds() {
  const out = { ...KINDS };
  cols().forEach((c, i) => {
    out['c:' + c.id] = {
      label: c.title, icon: c.list ? 'checklist' : 'journal', tone: TONES[i % TONES.length], list: !!c.list, custom: c,
      sub: c.list ? 'Ta collection · une ligne par élément, à cocher.' : 'Ta collection · écris ce que tu veux.',
      desc: `a page of her personal collection titled "${c.title}"${c.list ? ', one item per line (short items are fine)' : ''}`,
      ph: c.list ? 'One item per line' : 'Write here in English…', starters: [],
    };
  });
  return out;
}
const kindOf = e => allKinds()[e && e.kind] ? e.kind : 'diary';
const newColId = () => Date.now().toString(36);

async function collectionForm(col = null) {
  const v = await modal({
    title: col ? t('Modifier la collection') : t('Créer une collection'),
    body: `<form class="stack" onsubmit="return false">
      <label class="field">${t('Titre de la collection')}<input type="text" name="title" value="${esc(col?.title || '')}" placeholder="${t('Ex. : Budget, Recettes, Voyages…')}" autocomplete="off"></label>
      <div class="field">${t('Type de pages')}
        <label class="check-row"><input type="radio" name="type" value="text" ${col?.list ? '' : 'checked'}><span>${t('Texte libre')}</span></label>
        <label class="check-row"><input type="radio" name="type" value="list" ${col?.list ? 'checked' : ''}><span>${t('Liste à cocher (une ligne par élément)')}</span></label>
      </div>
    </form>`,
    actions: [{ label: t('Annuler'), value: null }, {
      label: col ? t('Enregistrer') : t('Créer'),
      validate: ov => { if (!ov.querySelector('[name=title]').value.trim()) { toast(t('Donne un titre à ta collection.')); return false; } return true; },
      value: ov => ({ title: ov.querySelector('[name=title]').value.trim(), list: ov.querySelector('[name=type]:checked').value === 'list' }),
    }],
    onMount: ov => setTimeout(() => ov.querySelector('[name=title]').focus(), 50),
  });
  if (!v) return null;
  if (col) { saveSettings({ journalCollections: cols().map(c => c.id === col.id ? { ...c, ...v } : c) }); return col.id; }
  const id = newColId();
  saveSettings({ journalCollections: [...cols(), { id, ...v }] });
  return id;
}

const newId = () => 'j' + Date.now().toString(36);
const today = () => new Date().toISOString().slice(0, 10);
const words = s => (String(s).trim().match(/\S+/g) || []).length;
// Trouve une faute dans le texte en respectant les mots entiers (« i » ne doit pas tomber dans « period »).
const isW = c => !!c && /[A-Za-z0-9À-ÿ]/.test(c);
function findWrong(text, wrong, from = 0) {
  let at = text.indexOf(wrong, from);
  while (at >= 0) {
    const okL = !isW(wrong[0]) || !isW(text[at - 1]);
    const okR = !isW(wrong[wrong.length - 1]) || !isW(text[at + wrong.length]);
    if (okL && okR) return at;
    at = text.indexOf(wrong, at + 1);
  }
  return -1;
}
const hasWrong = (text, wrong) => findWrong(text, wrong) >= 0;
const lines = s => String(s).split('\n').map(x => x.trim()).filter(Boolean);

export function render(el, params) {
  const id = params[0];
  if (id === 'new') return editor(el, null, allKinds()[params[1]] ? params[1] : 'diary');
  if (id === 'col') return collectionPage(el, params[1]);
  if (id === 'kind') return kindPage(el, params[1]);
  if (id === 'cycle') return import('./cycle.js').then(m => m.render(el));
  if (id) return editor(el, id);
  list(el);
}

function entryRow(e, KS) {
  const K = KS[kindOf(e)];
  const todo = K.list && e.status === 'done' ? lines(e.text).filter(x => !(e.checked || []).includes(x)).length : null;
  return `<a class="list-item journal-item" href="#/journal/${e.id}">
    <span class="journal-ic">${icons[K.icon] || ''}</span>
    <div class="grow"><div class="title">${esc((e.text || '').replace(/\n/g, ' · ').slice(0, 90) || t('Texte vide'))}${(e.text || '').length > 90 ? '…' : ''}</div>
    <div class="tiny muted">${esc(t(K.label))} · ${formatDate(e.date, lang())}${todo !== null ? ' · ' + (todo ? t('{n} à faire', { n: todo }) : t('tout est coché')) : ''}${e.fixedCount ? ' · ' + t('{n} faute(s) corrigée(s)', { n: e.fixedCount }) : ''}</div></div>
    <span class="tag ${e.status === 'done' ? 'dark' : ''}">${e.status === 'done' ? t('Validé') : t('Brouillon')}</span>
  </a>`;
}

// Page d'une catégorie : toutes ses pages, rangées ici (et plus dans une liste commune).
function kindPage(el, k) {
  const K = KINDS[k];
  if (!K) { location.hash = '#/journal'; return; }
  const KS = allKinds();
  const pages = (state.journal || []).filter(e => kindOf(e) === k);
  el.innerHTML = `
    <a class="btn quiet" href="#/journal" style="padding-left:0">${icons.back} ${t('Mon journal')}</a>
    <div class="eyebrow" style="margin-top:8px">${t('Mon carnet en anglais')}</div>
    <h1>${esc(t(K.label))}</h1>
    <p class="small muted">${t(K.sub)}</p>
    <div class="row wrap" style="margin-top:16px;gap:10px">
      <a class="btn" href="#/journal/new/${k}">${icons.plus} ${t('Nouvelle page')}</a>
    </div>
    <div class="section" style="margin-top:28px">
      ${pages.length ? `<div class="list">${pages.map(e => entryRow(e, KS)).join('')}</div>` : `<div class="small muted">${t('Aucune page pour l’instant.')}</div>`}
    </div>`;
}

function collectionPage(el, cid) {
  const col = cols().find(c => c.id === cid);
  if (!col) { location.hash = '#/journal'; return; }
  const key = 'c:' + cid, KS = allKinds(), K = KS[key];
  const pages = (state.journal || []).filter(e => e.kind === key);
  el.innerHTML = `
    <a class="btn quiet" href="#/journal" style="padding-left:0">${icons.back} ${t('Mon journal')}</a>
    <div class="eyebrow" style="margin-top:8px">${t('Ma collection')}</div>
    <h1>${esc(col.title)}</h1>
    <p class="small muted">${t(K.sub)} ${t('En anglais !')}</p>
    <div class="row wrap" style="margin-top:16px;gap:10px">
      <a class="btn" href="#/journal/new/${key}">${icons.plus} ${t('Nouvelle page')}</a>
      <button class="btn ghost small" data-edit>${icons.edit} ${t('Modifier')}</button>
      <button class="btn quiet small" data-del>${icons.trash} ${t('Supprimer la collection')}</button>
    </div>
    <div class="section" style="margin-top:28px">
      ${pages.length ? `<div class="list">${pages.map(e => entryRow(e, KS)).join('')}</div>` : `<div class="small muted">${t('Aucune page pour l’instant.')}</div>`}
    </div>`;
  el.querySelector('[data-edit]').addEventListener('click', async () => { if (await collectionForm(col)) collectionPage(el, cid); });
  el.querySelector('[data-del]').addEventListener('click', async () => {
    if (!(await confirmModal(t('Supprimer cette collection ?'), pages.length ? t('Ses {n} page(s) seront aussi effacées.', { n: pages.length }) : t('Elle est vide.')))) return;
    pages.forEach(p => deleteJournal(p.id));
    saveSettings({ journalCollections: cols().filter(c => c.id !== cid) });
    location.hash = '#/journal';
  });
}

function cycleNote() {
  const ps = (state.cycle && state.cycle.periods) || [];
  return ps.length ? t('{n} date(s) notée(s)', { n: ps.length }) : '';
}

function list(el) {
  const entries = state.journal || [];
  const KS = allKinds();
  el.innerHTML = `
    <div class="eyebrow">${t('Mon carnet en anglais')}</div>
    <h1>${t('Mon journal')}</h1>
    <p class="lead">${t('Tout ce que tu écris ici est en anglais et corrigé : tes fautes sont soulignées, tu les corriges toi-même, et le texte n’est validé que lorsqu’il est juste.')}</p>
    ${hasAI() ? '' : `<div class="notice" style="margin-top:16px">${t('Pour une vraie correction (et la version naturelle), ajoute ta clé IA gratuite dans Paramètres → Correction de mes phrases. Sans clé, seule la grammaire de base est vérifiée.')}</div>`}
    <div class="grid two section" style="margin-top:24px">${Object.entries(KINDS).map(([k, K]) => {
      const n = entries.filter(e => kindOf(e) === k).length;
      return `<a class="card ${K.tone} journal-kind" href="#/journal/${n ? 'kind' : 'new'}/${k}">
        <div class="row between" style="align-items:flex-start">${icons[K.icon] || ''}<span class="tiny muted">${n ? t('{n} page(s)', { n }) : ''}</span></div>
        <h3 style="margin-top:10px;font-size:17px">${t(K.label)}</h3>
        <div class="small muted" style="margin-top:4px">${t(K.sub)}</div>
        <div class="small" style="margin-top:10px;font-weight:600">${n ? `${icons.arrow} ${t('Voir mes pages')}` : `${icons.plus} ${t('Nouvelle page')}`}</div>
      </a>`;
    }).join('')}</div>
    <a class="card tone-coral journal-kind cyc-card" href="#/journal/cycle" style="margin-top:16px">
      <div class="row between" style="align-items:flex-start">${icons.calendar}<span class="tiny muted">${cycleNote()}</span></div>
      <h3 style="margin-top:10px;font-size:17px">${t('Mon cycle')} <span class="tiny muted" style="font-weight:400">· my cycle</span></h3>
      <div class="small muted" style="margin-top:4px">${t('Règles, ovulation et fenêtre fertile, calculées automatiquement.')}</div>
    </a>
    <div class="h2 section" style="margin-top:32px">${t('Mes collections')}</div>
    <div class="grid two section" style="margin-top:12px">${cols().map(c => {
      const K = KS['c:' + c.id];
      const n = entries.filter(e => e.kind === 'c:' + c.id).length;
      return `<a class="card ${K.tone} journal-kind" href="#/journal/col/${c.id}">
        <div class="row between" style="align-items:flex-start">${icons[K.icon]}<span class="tiny muted">${n ? t('{n} page(s)', { n }) : ''}</span></div>
        <h3 style="margin-top:10px;font-size:17px">${esc(c.title)}</h3>
        <div class="small muted" style="margin-top:4px">${c.list ? t('Liste à cocher') : t('Texte libre')}</div>
      </a>`;
    }).join('')}
      <button class="card journal-kind journal-newcol" data-newcol>
        <div>${icons.plus}</div>
        <h3 style="margin-top:10px;font-size:17px">${t('Créer une collection')}</h3>
        <div class="small muted" style="margin-top:4px">${t('Budget, recettes, voyages, idées… donne-lui le titre que tu veux.')}</div>
      </button>
    </div>`;
  el.querySelector('[data-newcol]').addEventListener('click', async () => { const id = await collectionForm(); if (id) location.hash = '#/journal/col/' + id; });
}

function editor(el, id, newKind = 'diary') {
  let entry = id ? (state.journal || []).find(e => e.id === id) : null;
  if (!entry) entry = { id: newId(), kind: newKind, date: today(), text: allKinds()[newKind].template || '', status: 'draft', checks: 0, fixedCount: 0, hintsUsed: 0 };
  const kind = kindOf(entry), K = allKinds()[kind];
  const home = K.custom ? '#/journal/col/' + K.custom.id : KINDS[kindOf(entry)] ? '#/journal/kind/' + kindOf(entry) : '#/journal';
  let errors = entry.errors || [];
  let checking = false;

  el.innerHTML = `
    <a class="btn quiet" href="${home}" style="padding-left:0">${icons.back} ${K.custom ? esc(K.custom.title) : KINDS[kindOf(entry)] ? esc(t(K.label)) : t('Mon journal')}</a>
    <div class="eyebrow" style="margin-top:8px">${formatDate(entry.date, lang())}</div>
    <h1>${esc(t(K.label))}</h1>
    <p class="small muted">${t(K.sub)} ${t('En anglais !')}</p>
    <div class="chips journal-ideas" style="margin-top:8px">${K.starters.map(([fr, en], i) => `<button class="chip" data-idea="${i}">${esc(t(fr))}</button>`).join('')}</div>
    <div class="correct-wrap stack" style="margin-top:16px">
      <div class="row" style="align-items:flex-start">
        <textarea class="ans journal-text" rows="${K.list ? 10 : 9}" placeholder="${esc(t(K.ph))}" autocapitalize="sentences" spellcheck="false">${esc(entry.text)}</textarea>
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

  const save = () => { if (location.hash.startsWith('#/journal/new') && !ta.value.trim()) return; entry.text = ta.value; entry.errors = errors; saveJournal(entry); saved.textContent = entry.status === 'done' ? t('Enregistré') : t('Brouillon enregistré'); if (location.hash.startsWith('#/journal/new')) history.replaceState(null, '', '#/journal/' + entry.id); };
  let timer = null;
  const updateCount = () => { count.textContent = t('{n} mots', { n: words(ta.value) }); };
  updateCount();
  ta.addEventListener('input', () => {
    updateCount();
    if (entry.status === 'done') { entry.status = 'draft'; entry.natural = null; }
    clearTimeout(timer); timer = setTimeout(save, 600);
    // Une faute disparue du texte = corrigée (on l'efface de la liste visible).
    if (errors.length) { errors.forEach(e => { e.gone = !hasWrong(ta.value, e.wrong); }); drawErrors(false); }
  });
  el.querySelectorAll('[data-idea]').forEach(b => b.addEventListener('click', () => {
    const start = K.starters[+b.dataset.idea][1];
    if (kind === 'plan') {
      // Ajoute l'activité à la ligne où se trouve le curseur.
      const pos = ta.selectionStart ?? ta.value.length;
      const lineEnd = ta.value.indexOf('\n', pos) < 0 ? ta.value.length : ta.value.indexOf('\n', pos);
      const before = ta.value.slice(0, lineEnd);
      const sep = /:\s*$/.test(before) ? '' : (before.endsWith(' ') ? 'and ' : ' and ');
      ta.value = before + sep + start + ta.value.slice(lineEnd);
      const at = lineEnd + sep.length + start.length;
      ta.focus(); ta.setSelectionRange(at, at);
    } else {
      ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n' : '') + start;
      ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    ta.dispatchEvent(new Event('input'));
  }));
  el.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (await confirmModal(t('Supprimer ce texte ?'), t('Il sera effacé de ton journal.'))) { deleteJournal(entry.id); location.hash = home; }
  });

  function markedHTML(text) {
    // Repère chaque faute dans le texte (première occurrence, sans chevauchement).
    const spans = [];
    errors.forEach((e, i) => {
      if (e.gone) return;
      let from = 0, at;
      while ((at = findWrong(text, e.wrong, from)) >= 0) {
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
    const byType = {};
    left.forEach(e => { const k = e.type || t('Autre'); byType[k] = (byType[k] || 0) + 1; });
    out.innerHTML = `${entry.understood ? `<div class="notice small" style="margin-bottom:12px"><b>${t('J’ai compris :')}</b> ${esc(entry.understood)}</div>` : ''}
    <div class="correction ko">
      <div class="verdict">${left.length === 1 ? t('1 faute à corriger') : t('{n} fautes à corriger', { n: left.length })}</div>
      <div class="chips" style="margin:6px 0 8px">${Object.entries(byType).map(([k, n]) => `<span class="tag">${esc(k)} · ${n}</span>`).join(' ')}</div>
      <div class="small muted">${t('Corrige-les toi-même dans ton texte, puis touche « Vérifier à nouveau ». Le texte n’est validé que lorsqu’il n’y a plus de faute.')}</div>
      <div class="corr-line journal-marked">${markedHTML(ta.value)}</div>
      <ol class="corr-list journal-errors">${errors.map((e, i) => e.gone ? '' : `<li value="${i + 1}">
        <span class="corr-cat">${esc(e.type || '')}</span> <b class="gerr">${esc(e.wrong)}</b>
        <div class="small" style="margin-top:2px">${esc(e.hint || '')}</div>
        <div class="row" style="gap:8px;margin-top:4px"><button class="btn quiet small" data-reveal="${i}" ${e.revealed ? 'hidden' : ''}>${t('Voir la correction')}</button>${e.revealed ? `<span class="small">→ <b class="corr-fix">${esc(e.right || '')}</b></span>` : ''}</div>
      </li>`).join('')}</ol>
    </div>
    <div class="row wrap" style="margin-top:12px;gap:10px"><button class="btn" data-recheck>${icons.check} ${t('Vérifier à nouveau')}</button>${entry.draftNatural ? `<button class="btn ghost" data-shownat>${t('Voir la version naturelle')}</button>` : ''}</div>
    <div class="journal-draftnat" hidden></div>`;
    out.querySelector('[data-shownat]')?.addEventListener('click', ev => {
      const box = out.querySelector('.journal-draftnat');
      box.hidden = false; ev.currentTarget.remove();
      box.innerHTML = `<div class="card stack tone-teal" style="margin-top:12px"><div class="row between"><div class="eyebrow">${t('Comment un Américain le dirait')}</div><button class="icon-btn" data-say-dn aria-label="${t('Écouter')}">${icons.sound}</button></div><div class="journal-nat-text">${esc(entry.draftNatural).replace(/\n/g, '<br>')}</div><div class="tiny muted">${t('Corrige quand même tes fautes dans ton texte : c’est en les corrigeant toi-même que tu progresses.')}</div></div>`;
      box.querySelector('[data-say-dn]').addEventListener('click', () => { stop(); speak(entry.draftNatural, { gender: 'f' }); });
    });
    out.querySelectorAll('[data-reveal]').forEach(b => b.addEventListener('click', () => { const e = errors[+b.dataset.reveal]; e.revealed = true; entry.hintsUsed = (entry.hintsUsed || 0) + 1; save(); drawErrors(false); }));
    out.querySelectorAll('.journal-marked [data-ei]').forEach(s => s.addEventListener('click', () => out.querySelectorAll('.journal-errors li')[[...out.querySelectorAll('.journal-errors li')].findIndex(li => +li.value === +s.dataset.ei + 1)]?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
    out.querySelector('[data-recheck]').addEventListener('click', check);
    if (scroll) out.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function check() {
    const text = ta.value.trim();
    if (checking) return;
    const filled = kind === 'plan' ? text.split('\n').filter(l => !/^\w+:\s*$/.test(l.trim())).join('\n') : text;
    if (words(filled) < (K.list ? 2 : 3)) { toast(K.list ? t('Écris au moins deux éléments.') : t('Écris au moins une phrase.')); ta.focus(); return; }
    checking = true;
    const before = errors.length;
    out.innerHTML = `<div class="small muted">${t('Je lis ton texte…')}</div>`;
    let res;
    try { res = hasAI() ? await aiJournalCheck(text, K.desc) : await basicJournalCheck(text); }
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
    if (res.understood) entry.understood = res.understood;
    if (res.natural) entry.draftNatural = res.natural;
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
    if (K.list) return showChecklist(box, text);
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
      ${n.expressions.length ? `<div><div class="eyebrow" style="margin-top:8px">${t('Expressions à retenir')}</div>${n.expressions.map((x, i) => `<div class="row between" style="margin-top:6px;align-items:center"><div><b>${esc(x.en)}</b> <span class="small muted">${esc(x.fr || '')}</span></div>${state.words.has(wordId(x.en)) ? `<a class="btn quiet small" href="#/vocab/${encodeURIComponent(wordId(x.en))}">${t('Voir le mot')} ${icons.arrow}</a>` : `<button class="btn ghost small" data-addexp="${i}">${t('Ajouter')}</button>`}</div>`).join('')}</div>` : ''}
    </div>
    <div class="row wrap" style="margin-top:16px;gap:10px"><a class="btn" href="#/journal/new/${kind}">${t('Nouvelle page')}</a><a class="btn ghost" href="${home}">${K.custom ? esc(K.custom.title) : KINDS[kindOf(entry)] ? esc(t(K.label)) : t('Mon journal')}</a></div>`;
    box.querySelector('[data-say-nat]').addEventListener('click', () => { stop(); speak(n.natural, { gender: 'f' }); });
    box.querySelectorAll('[data-addexp]').forEach(b => b.addEventListener('click', () => {
      const x = n.expressions[+b.dataset.addexp];
      addWord({ en: x.en, fr: x.fr || '', ex: n.natural.split(/(?<=[.!?])\s+/).find(s => s.toLowerCase().includes(x.en.toLowerCase())) || '', theme: 'Mon journal', week: currentWeek() }, 'journal');
      const a = document.createElement('a'); a.className = 'btn quiet small'; a.href = '#/vocab/' + encodeURIComponent(wordId(x.en)); a.innerHTML = t('Voir le mot') + ' ' + icons.arrow; b.replaceWith(a);
      toast(t('Ajouté dans Vocabulaire → Semaine {n}', { n: currentWeek() }));
    }));
  }

  // Listes validées : chaque ligne se coche (courses faites, tâche terminée, journée passée).
  function showChecklist(box, text) {
    const items = lines(text).filter(l => !(kind === 'plan' && /^\w+:\s*$/.test(l)));
    entry.checked = (entry.checked || []).filter(x => items.includes(x));
    box.innerHTML = `<div class="card stack ${K.tone}">
      <div class="row between"><div class="eyebrow">${kind === 'shopping' ? t('Ma liste') : kind === 'plan' ? t('Ma semaine') : t('À faire')}</div><button class="icon-btn" data-say-list aria-label="${t('Écouter')}">${icons.sound}</button></div>
      <div class="journal-checks">${items.map((x, i) => `<label class="check-row"><input type="checkbox" data-ci="${i}" ${entry.checked.includes(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>
    </div>
    <div class="row wrap" style="margin-top:16px;gap:10px"><a class="btn ghost" href="${home}">${K.custom ? esc(K.custom.title) : KINDS[kindOf(entry)] ? esc(t(K.label)) : t('Mon journal')}</a></div>`;
    box.querySelectorAll('[data-ci]').forEach(c => c.addEventListener('change', () => {
      const x = items[+c.dataset.ci];
      entry.checked = c.checked ? [...new Set([...entry.checked, x])] : entry.checked.filter(y => y !== x);
      saveJournal(entry);
    }));
    box.querySelector('[data-say-list]').addEventListener('click', () => { stop(); speak(items.join('. '), { gender: 'f' }); });
  }

  if (entry.status === 'done' && entry.text) showNatural(entry.text);
  else if (errors.length) drawErrors(false);
  el.querySelector('[data-check]').addEventListener('click', check);
  return () => { clearTimeout(timer); if (ta.value !== entry.text) { entry.text = ta.value; if (ta.value.trim()) saveJournal(entry); } };
}
