import { state, addWord, updateWord, deleteWord, addToManualQueue, wordId } from '../store.js';
import { status, successRate } from '../srs.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { modal, toast, confirmModal, statusLabel } from '../ui.js';
import { say } from '../speech.js';
import { highlightHTML } from '../highlight.js';
import { clean } from '../exercises.js';
import { examplesFor } from '../content/index.js';

const STATUSES = ['all', 'new', 'learning', 'review', 'mastered'];
let filters = { q: '', status: 'all', theme: 'all', sort: 'recent' };

export function render(el, [id]) {
  if (id) return detail(el, id);
  el.classList.add('wide');
  const themes = [...new Set([...state.words.values()].map(w => w.theme))].sort();
  el.innerHTML = `
    <div class="row between wrap">
      <div><div class="eyebrow">${t('Mon dictionnaire personnel')}</div><h1>${t('Vocabulaire')}</h1></div>
      <button class="btn" data-add>${icons.plus} ${t('Ajouter un mot')}</button>
    </div>
    <p class="lead">${t('Tous les mots et expressions découverts sont enregistrés ici automatiquement, avec leur historique de révision.')}</p>
    <div class="section stack" style="margin-top:28px">
      <div class="search-row">
        <input type="search" data-q placeholder="${t('Rechercher en anglais ou en français')}" value="${esc(filters.q)}">
        <select data-theme style="max-width:240px"><option value="all">${t('Tous les thèmes')}</option>${themes.map(th => `<option ${filters.theme === th ? 'selected' : ''} value="${esc(th)}">${esc(t(th))}</option>`).join('')}</select>
        <select data-sort style="max-width:220px">
          <option value="recent" ${filters.sort === 'recent' ? 'selected' : ''}>${t('Plus récents')}</option>
          <option value="weak" ${filters.sort === 'weak' ? 'selected' : ''}>${t('Moins bien maîtrisés')}</option>
          <option value="alpha" ${filters.sort === 'alpha' ? 'selected' : ''}>${t('Ordre alphabétique')}</option>
        </select>
      </div>
      <div class="filters">${STATUSES.map(s => `<button class="chip ${filters.status === s ? 'on' : ''}" data-status="${s}">${s === 'all' ? t('Tous') : `<span class="status-dot st-${s}"></span>${statusLabel(s)}`}</button>`).join('')}</div>
    </div>
    <div class="list section" data-list style="margin-top:12px"></div>`;

  const list = el.querySelector('[data-list]');
  const draw = () => {
    const q = filters.q.toLowerCase().trim();
    let words = [...state.words.values()].filter(w => {
      if (filters.status !== 'all' && status(w) !== filters.status) return false;
      if (filters.theme !== 'all' && w.theme !== filters.theme) return false;
      if (q && !(w.en.toLowerCase().includes(q) || (w.fr || '').toLowerCase().includes(q))) return false;
      return true;
    });
    if (filters.sort === 'recent') words.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || '') || a.en.localeCompare(b.en));
    if (filters.sort === 'alpha') words.sort((a, b) => a.en.localeCompare(b.en));
    if (filters.sort === 'weak') words.sort((a, b) => ((successRate(a) ?? 0.5) - (successRate(b) ?? 0.5)) || (b.srs.lapses - a.srs.lapses));
    if (!state.words.size) {
      list.innerHTML = `<div class="empty"><div class="serif">${t('Ton dictionnaire est encore vide')}</div><p>${t('Commence ta première séance Discover : les mots s’ajouteront automatiquement.')}</p><a class="btn" href="#/program">${t('Mon programme')}</a></div>`;
      return;
    }
    list.innerHTML = words.length ? words.map(w => {
      const st = status(w);
      const r = successRate(w);
      return `<a class="list-item" href="#/vocab/${encodeURIComponent(w.id)}">
        <span class="status-dot st-${st}" title="${statusLabel(st)}"></span>
        <div class="grow"><div class="title">${esc(w.en)}</div><div class="sub">${esc(w.fr)}</div></div>
        <span class="tiny muted" style="text-align:right">${esc(t(w.theme))}<br>${r === null ? t('jamais révisé') : Math.round(r * 100) + ' %'}</span>
      </a>`;
    }).join('') : `<div class="empty small">${t('Aucun mot ne correspond à ces filtres.')}</div>`;
  };
  draw();
  el.querySelector('[data-q]').addEventListener('input', e => { filters.q = e.target.value; draw(); });
  el.querySelector('[data-theme]').addEventListener('change', e => { filters.theme = e.target.value; draw(); });
  el.querySelector('[data-sort]').addEventListener('change', e => { filters.sort = e.target.value; draw(); });
  el.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => {
    filters.status = b.dataset.status;
    el.querySelectorAll('[data-status]').forEach(x => x.classList.toggle('on', x === b));
    draw();
  }));
  el.querySelector('[data-add]').addEventListener('click', () => openWordForm({}).then(() => render(el, [])));
}

function detail(el, id) {
  const w = state.words.get(id);
  if (!w) { el.innerHTML = `<div class="empty"><div class="serif">${t('Mot introuvable')}</div><a class="btn ghost" href="#/vocab">${t('Vocabulaire')}</a></div>`; return; }
  const st = status(w);
  const r = successRate(w);
  const exs = examplesFor(w);
  el.innerHTML = `
    <a class="btn quiet" href="#/vocab" style="padding-left:0">${icons.back} ${t('Vocabulaire')}</a>
    <div class="word-detail section" style="margin-top:20px">
      <div class="row between wrap" style="align-items:flex-start">
        <div>
          <div class="eyebrow">${esc(t(w.theme))}</div>
          <div class="term" style="margin-top:6px">${esc(w.en)}</div>
          ${w.ipa ? `<div class="ipa" style="font-size:15px;margin-top:6px">${esc(w.ipa)}</div>` : ''}
        </div>
        <button class="icon-btn large" data-say aria-label="${t('Écouter')}">${icons.sound}</button>
      </div>
      <div style="font-size:20px;margin-top:18px">${esc(w.fr)}</div>
      ${w.use ? `<p class="muted">${esc(t(w.use))}</p>` : ''}
    </div>
    <div class="grid two section" style="margin-top:28px">
      <div class="card stack tone-auto">
        ${w.def ? `<div><div class="eyebrow">${t('Définition')}</div><div style="margin-top:6px">${esc(w.def)}</div></div>` : ''}
        ${exs.length ? `<div><div class="eyebrow">${exs.length > 1 ? t('Exemples') : t('Exemple')}</div>${exs.map((x, i) => `<div class="ex-item"><div class="row" style="align-items:flex-start"><span class="ex-num">${i + 1}</span><div style="flex:1"><div class="italic">${highlightHTML(x.en)}</div>${x.fr ? `<div class="small muted">${esc(x.fr)}</div>` : ''}</div><button class="icon-btn small" data-say-ex="${i}" aria-label="${t('Écouter l’exemple')}">${icons.sound}</button></div></div>`).join('')}</div>` : ''}
        <div><div class="eyebrow">${t('Mes phrases')}</div>
          ${(w.mine || []).map((m, i) => `<div class="row" style="margin-top:6px;align-items:flex-start"><div style="flex:1">${highlightHTML(m.text)}</div><button class="icon-btn small" data-say-mine="${i}">${icons.sound}</button><button class="icon-btn small" data-del-mine="${i}" aria-label="${t('Supprimer')}">${icons.trash}</button></div>`).join('') || `<div class="small muted" style="margin-top:6px">${t('Écris une phrase sur ta vie avec ce mot : elle reviendra dans tes révisions.')}</div>`}
          <div class="correct-wrap" data-context="${esc(`Write a sentence about your own life using \"${w.en}\" (${w.fr})`)}"><form class="row" data-mine-form style="margin-top:10px"><input type="text" name="m" placeholder="${t('Ma phrase avec « {w} »…', { w: esc(w.en) })}" autocomplete="off" style="flex:1"><button class="btn small" type="submit">${t('Ajouter')}</button></form>
          <div style="margin-top:6px"><button class="btn quiet small corr-btn" type="button" data-correct>${icons.check} ${t('Corriger ma phrase')}</button></div><div class="correct-out"></div></div>
        </div>
      </div>
      <div class="card stack tone-auto">
        <div class="row between"><span class="eyebrow">${t('Statut')}</span><span><span class="status-dot st-${st}"></span>${statusLabel(st)}</span></div>
        <div class="row between"><span class="eyebrow">${t('Découvert le')}</span><span>${formatDate(w.addedAt, lang())}</span></div>
        <div class="row between"><span class="eyebrow">${t('Taux de réussite')}</span><span>${r === null ? '—' : Math.round(r * 100) + ' %'} <span class="muted small">(${w.correct}/${w.total})</span></span></div>
        <div class="row between"><span class="eyebrow">${t('Utilisé activement')}</span><span>${w.produced} ${t('fois')}</span></div>
        <div class="row between"><span class="eyebrow">${t('Prochaine révision')}</span><span>${w.total ? formatDate(w.srs.due, lang()) : t('à la prochaine séance')}</span></div>
        <div><div class="eyebrow" style="margin-bottom:8px">${t('Historique')}</div>${w.history.length ? `<div class="history">${w.history.slice(-60).map(x => `<i class="${x.ok ? '' : 'ko'}" title="${new Date(x.d).toLocaleDateString()}"></i>`).join('')}</div>` : `<span class="small muted">${t('Pas encore révisé')}</span>`}</div>
      </div>
    </div>
    <div class="row wrap section" style="margin-top:24px">
      <button class="btn" data-queue>${icons.review} ${t('Réviser ce mot aujourd’hui')}</button>
      <button class="btn ghost" data-edit>${icons.edit} ${t('Modifier')}</button>
      <button class="btn quiet" data-del>${icons.trash} ${t('Supprimer')}</button>
    </div>`;
  el.querySelector('[data-say]').addEventListener('click', () => say(w.en.replace(/[…]/g, '')));
  el.querySelectorAll('[data-say-ex]').forEach(b => b.addEventListener('click', () => say(exs[+b.dataset.sayEx].en)));
  el.querySelectorAll('[data-say-mine]').forEach(b => b.addEventListener('click', () => say(w.mine[+b.dataset.sayMine].text)));
  el.querySelectorAll('[data-del-mine]').forEach(b => b.addEventListener('click', () => { updateWord(w.id, { mine: w.mine.filter((_, i) => i !== +b.dataset.delMine) }); detail(el, id); }));
  el.querySelector('[data-mine-form]').addEventListener('submit', e => {
    e.preventDefault();
    const v = e.target.m.value.trim();
    if (!v) return;
    updateWord(w.id, { mine: [...(w.mine || []), { text: v, d: Date.now() }].slice(-3) });
    toast(t('Phrase ajoutée : elle reviendra en révision.'));
    detail(el, id);
  });
  el.querySelector('[data-queue]').addEventListener('click', () => { addToManualQueue(w.id); toast(t('Ajouté aux révisions du jour')); });
  el.querySelector('[data-edit]').addEventListener('click', () => openWordForm(w, w.id).then(() => detail(el, id)));
  el.querySelector('[data-del]').addEventListener('click', async () => {
    if (await confirmModal(t('Supprimer ce mot ?'), t('Son historique de révision sera aussi supprimé.'), t('Supprimer'))) {
      deleteWord(w.id); location.hash = '#/vocab';
    }
  });
}

export function openWordForm(prefill = {}, existingId = null) {
  const f = (name, label, value = '', ph = '', area = false) => `<label class="field">${label}${area ? `<textarea name="${name}" rows="2" placeholder="${esc(ph)}">${esc(value)}</textarea>` : `<input type="text" name="${name}" value="${esc(value)}" placeholder="${esc(ph)}" autocomplete="off">`}</label>`;
  return modal({
    title: existingId ? t('Modifier le mot') : t('Ajouter un mot ou une expression'),
    body: `<form class="stack" onsubmit="return false">
      ${f('en', t('Anglais *'), prefill.en, 'e.g. figure out')}
      ${f('fr', t('Traduction française *'), prefill.fr, 'ex. trouver, comprendre')}
      ${f('def', t('Définition ou explication'), prefill.def, 'To find the answer after thinking.')}
      ${f('ipa', t('Prononciation (phonétique)'), prefill.ipa, '/ˌfɪɡjɚ ˈaʊt/')}
      ${f('ex', t('Exemple de phrase 1'), clean(prefill.ex), 'I can’t figure out this problem.', true)}
      ${f('ex2', t('Exemple de phrase 2'), clean(prefill.ex2), 'We’ll figure it out together.', true)}
      ${f('theme', t('Thème'), prefill.theme || t('Mes mots'))}
    </form>`,
    actions: [
      { label: t('Annuler'), value: null },
      {
        label: existingId ? t('Enregistrer') : t('Ajouter'),
        validate: ov => {
          const en = ov.querySelector('[name=en]').value.trim(), fr = ov.querySelector('[name=fr]').value.trim();
          if (!en || !fr) { toast(t('L’anglais et la traduction sont nécessaires.')); return false; }
          if (!existingId && state.words.has(wordId(en))) { toast(t('Ce mot est déjà dans ton dictionnaire.')); return false; }
          return true;
        },
        value: ov => {
          const get = n => ov.querySelector(`[name=${n}]`).value.trim();
          const data = { en: get('en'), fr: get('fr'), def: get('def'), ipa: get('ipa'), ex: get('ex'), ex2: get('ex2'), theme: get('theme') || t('Mes mots') };
          if (existingId) { updateWord(existingId, data); toast(t('Mot mis à jour')); }
          else { addWord({ ...data, use: prefill.use || '' }); toast(t('Ajouté à ton dictionnaire')); }
          return data;
        },
      },
    ],
    onMount: ov => setTimeout(() => ov.querySelector(prefill.en ? '[name=fr]' : '[name=en]')?.focus(), 50),
  });
}
