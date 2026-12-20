import { state, addWord, updateWord, deleteWord, addToManualQueue, wordId } from '../store.js';
import { status, successRate } from '../srs.js';
import { icons } from '../icons.js';
import { esc, formatDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { modal, toast, confirmModal, statusLabel } from '../ui.js';
import { say } from '../speech.js';
import { highlightHTML } from '../highlight.js';
import { clean } from '../exercises.js';
import { examplesFor, allWeeks, weekVocab, currentWeek, weekOfWord } from '../content/index.js';
import { wordInfo, hasAI } from '../grammar.js';

const STATUSES = ['all', 'new', 'learning', 'review', 'mastered'];
let filters = { q: '', status: 'all', theme: 'all', sort: 'recent', view: 'weeks' };

function wordRow(w) {
  const st = status(w);
  const r = successRate(w);
  return `<a class="list-item" href="#/vocab/${encodeURIComponent(w.id)}">
        <span class="status-dot st-${st}" title="${statusLabel(st)}"></span>
        <div class="grow"><div class="title">${esc(w.en)}</div><div class="sub">${esc(w.fr)}</div></div>
        <span class="tiny muted" style="text-align:right">${esc(t(w.theme))}<br>${r === null ? t('jamais révisé') : Math.round(r * 100) + ' %'}</span>
      </a>`;
}

// Mots regroupés par semaine : ceux du programme + ceux que l’utilisatrice a ajoutés cette semaine-là.
function weekGroups() {
  const groups = new Map(allWeeks().map(w => [w.week, { week: w.week, theme: w.theme, program: weekVocab(w.week), mine: [] }]));
  const other = [];
  const progIds = new Set(allWeeks().flatMap(w => weekVocab(w.week).map(v => wordId(v.en))));
  state.words.forEach(w => {
    if (progIds.has(w.id)) return;
    const wk = weekOfWord(w);
    if (wk && groups.has(wk)) groups.get(wk).mine.push(w);
    else if (wk) { groups.set(wk, { week: wk, theme: '', program: [], mine: [w] }); }
    else other.push(w);
  });
  return { list: [...groups.values()].sort((a, b) => a.week - b.week), other };
}
function groupStats(g) {
  const inDict = g.program.map(v => state.words.get(wordId(v.en))).filter(Boolean).concat(g.mine);
  const total = g.program.length + g.mine.length;
  const mastered = inDict.filter(w => status(w) === 'mastered').length;
  return { total, inDict, mastered };
}

function weeksView(el) {
  const { list, other } = weekGroups();
  const cur = currentWeek();
  el.innerHTML = list.map(g => {
    const { total, inDict, mastered } = groupStats(g);
    const started = inDict.length > 0;
    return `<a class="card week-card ${g.week === cur ? 'tone-teal current' : 'tone-auto'} ${started || g.week <= cur ? '' : 'later'}" href="#/vocab/week/${g.week}">
      <div class="row between" style="align-items:flex-start"><div class="eyebrow">${t('Semaine {n}', { n: g.week })}${g.week === cur ? ' · ' + t('en cours') : ''}</div><span class="tiny muted">${t('{n} mots', { n: total })}</span></div>
      <div class="serif week-title">${esc(t(g.theme || 'Mes mots'))}</div>
      <div class="progress" style="margin-top:12px"><i style="width:${total ? Math.round(mastered / total * 100) : 0}%"></i></div>
      <div class="tiny muted" style="margin-top:8px">${started ? t('{a} appris · {m} maîtrisés', { a: inDict.length, m: mastered }) : (g.week <= cur ? t('À découvrir dans ta séance Discover') : t('Pas encore commencée'))}${g.mine.length ? ' · ' + t('{n} ajoutés par toi', { n: g.mine.length }) : ''}</div>
    </a>`;
  }).join('') + (other.length ? `<a class="card week-card tone-auto" href="#/vocab/week/autres">
      <div class="eyebrow">${t('Autres mots')}</div><div class="serif week-title">${t('Mes mots')}</div>
      <div class="tiny muted" style="margin-top:8px">${t('{n} mots', { n: other.length })}</div></a>` : '');
}

function weekPage(el, key) {
  el.classList.add('wide');
  const { list, other } = weekGroups();
  const g = key === 'autres' ? { week: null, theme: 'Mes mots', program: [], mine: other } : list.find(x => x.week === +key);
  if (!g) { location.hash = '#/vocab'; return; }
  const { total, inDict, mastered } = groupStats(g);
  const pending = g.program.filter(v => !state.words.has(wordId(v.en)));
  const known = g.program.map(v => state.words.get(wordId(v.en))).filter(Boolean);
  el.innerHTML = `
    <a class="btn quiet" href="#/vocab" style="padding-left:0">${icons.back} ${t('Vocabulaire')}</a>
    <div class="row between wrap" style="margin-top:12px">
      <div><div class="eyebrow">${g.week ? t('Semaine {n}', { n: g.week }) : t('Autres mots')}</div><h1>${esc(t(g.theme || 'Mes mots'))}</h1></div>
      <button class="btn" data-add>${icons.plus} ${t('Ajouter un mot')}</button>
    </div>
    <p class="lead">${t('{t} mots à apprendre cette semaine · {a} déjà dans tes révisions · {m} maîtrisés', { t: total, a: inDict.length, m: mastered })}</p>
    <div class="progress section" style="margin-top:16px"><i style="width:${total ? Math.round(mastered / total * 100) : 0}%"></i></div>
    ${inDict.length || g.week ? `<div class="row wrap section" style="margin-top:20px;gap:10px">${inDict.length ? `<button class="btn ghost" data-revise>${t('Réviser les mots de cette semaine')} ${icons.arrow}</button>` : ''}${g.week && g.program.length ? `<a class="btn ghost" href="#/shadow/words/${g.week}">${icons.mic} ${t('Shadowing des mots')}</a>` : ''}</div>` : ''}
    ${g.program.length ? `<h2 class="section" style="margin-top:32px">${t('Mots du programme')}</h2>
    <div class="list">${known.map(wordRow).join('')}${pending.map(v => `<div class="list-item pending">
        <span class="status-dot" style="background:var(--sand)"></span>
        <div class="grow"><div class="title">${esc(v.en)}</div><div class="sub">${esc(v.fr)}</div></div>
        <span class="tiny muted" style="text-align:right">${t('à découvrir')}</span>
      </div>`).join('')}</div>` : ''}
    <h2 class="section" style="margin-top:32px">${t('Mots que j’ai ajoutés')}</h2>
    <div class="list">${g.mine.length ? g.mine.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || '')).map(wordRow).join('') : `<div class="empty small">${t('Touche un mot dans un dialogue ou utilise « Ajouter un mot » : il sera rangé ici, traduit automatiquement.')}</div>`}</div>`;
  el.querySelector('[data-add]').addEventListener('click', () => openWordForm({ week: g.week || undefined }).then(v => v && weekPage(el, key)));
  el.querySelector('[data-revise]')?.addEventListener('click', () => { inDict.forEach(w => addToManualQueue(w.id)); location.hash = '#/review'; });
}

export function render(el, [id, sub]) {
  if (id === 'week') return weekPage(el, sub);
  if (id) return detail(el, id);
  el.classList.add('wide');
  const themes = [...new Set([...state.words.values()].map(w => w.theme))].sort();
  el.innerHTML = `
    <div class="row between wrap">
      <div><div class="eyebrow">${t('Mon dictionnaire personnel')}</div><h1>${t('Vocabulaire')}</h1></div>
      <button class="btn" data-add>${icons.plus} ${t('Ajouter un mot')}</button>
    </div>
    <p class="lead">${t('Tes mots sont rangés par semaine : ceux du programme et ceux que tu ajoutes toi-même.')}</p>
    <div class="filters section" style="margin-top:20px">
      <button class="chip ${filters.view === 'weeks' ? 'on' : ''}" data-view="weeks">${t('Par semaine')}</button>
      <button class="chip ${filters.view === 'all' ? 'on' : ''}" data-view="all">${icons.search} ${t('Rechercher · tous les mots')}</button>
    </div>
    <div class="grid two section" data-weeks style="margin-top:16px"></div>
    <div data-allwrap>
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
    <div class="list section" data-list style="margin-top:12px"></div>
    </div>`;
  const weeksEl = el.querySelector('[data-weeks]'), allWrap = el.querySelector('[data-allwrap]');
  const showView = () => {
    weeksEl.hidden = filters.view !== 'weeks'; allWrap.hidden = filters.view === 'weeks';
    el.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === filters.view));
    if (filters.view === 'weeks') weeksView(weeksEl);
  };
  el.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { filters.view = b.dataset.view; showView(); }));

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
    list.innerHTML = words.length ? words.map(wordRow).join('') : `<div class="empty small">${t('Aucun mot ne correspond à ces filtres.')}</div>`;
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
  showView();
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
  let extra = { exFr: prefill.exFr || '', ex2Fr: prefill.ex2Fr || '', use: prefill.use || '' };
  let filledFor = prefill.fr ? (prefill.en || '').trim().toLowerCase() : '';
  let busy = null;
  const fill = async (ov, force = false) => {
    const enEl = ov.querySelector('[name=en]'), st = ov.querySelector('[data-fillstate]');
    const en = enEl.value.trim();
    if (!en) { if (force) toast(t('Écris d’abord le mot en anglais.')); return false; }
    if (!force && filledFor === en.toLowerCase()) return true;
    if (busy) return busy;
    st.textContent = t('Traduction en cours…');
    busy = wordInfo(en, { onQuick: fr => {
      const x = ov.querySelector('[name=fr]');
      if (!x.value.trim()) x.value = fr;
      if (hasAI()) st.textContent = t('Traduction trouvée. Explication et exemples en cours…');
    } }).then(info => {
      const set = (n, v) => { const x = ov.querySelector(`[name=${n}]`); if (v && (force || !x.value.trim() || n === 'fr')) x.value = v; };
      if (info.ai && info.en && info.en.toLowerCase() !== en.toLowerCase() && !existingId) enEl.value = info.en;
      ['fr', 'def', 'ipa', 'ex', 'ex2'].forEach(n => set(n, info[n]));
      extra = { exFr: info.exFr || '', ex2Fr: info.ex2Fr || '', use: info.use || extra.use };
      filledFor = enEl.value.trim().toLowerCase();
      st.textContent = info.ai ? t('Rempli automatiquement. Tu peux tout modifier.') : t('Traduction simple. Ajoute ta clé IA gratuite (Paramètres) pour avoir aussi l’explication et 2 exemples.');
      return true;
    }).catch(() => { st.textContent = t('Impossible de traduire ce mot pour le moment (pas de connexion ?).'); return false; })
      .finally(() => { busy = null; });
    return busy;
  };
  return modal({
    title: existingId ? t('Modifier le mot') : t('Ajouter un mot ou une expression'),
    body: `<form class="stack" onsubmit="return false">
      ${f('en', t('Anglais *'), prefill.en, 'e.g. figure out')}
      <div class="row wrap" style="gap:10px;align-items:center"><button type="button" class="btn small" data-fill>${icons.bolt} ${t('Traduire et compléter')}</button><span class="tiny muted" data-fillstate>${t('La traduction, l’explication et 2 exemples se remplissent tout seuls.')}</span></div>
      ${f('fr', t('Traduction française'), prefill.fr, t('se remplit automatiquement'))}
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
        validate: async ov => {
          const en = ov.querySelector('[name=en]').value.trim();
          if (!en) { toast(t('Écris le mot en anglais.')); return false; }
          if (!ov.querySelector('[name=fr]').value.trim()) await fill(ov);
          if (!ov.querySelector('[name=fr]').value.trim()) { toast(t('Traduction impossible pour le moment : écris-la toi-même ou réessaie plus tard.')); return false; }
          const en2 = ov.querySelector('[name=en]').value.trim();
          if (!existingId && state.words.has(wordId(en2))) { toast(t('Ce mot est déjà dans ton dictionnaire.')); return false; }
          return true;
        },
        value: ov => {
          const get = n => ov.querySelector(`[name=${n}]`).value.trim();
          const data = { en: get('en'), fr: get('fr'), def: get('def'), ipa: get('ipa'), ex: get('ex'), ex2: get('ex2'), theme: get('theme') || t('Mes mots') };
          const w0 = existingId ? state.words.get(existingId) : null;
          data.exFr = w0 && w0.ex === data.ex ? w0.exFr : (extra.exFr && filledFor === data.en.toLowerCase() ? extra.exFr : (data.ex === prefill.ex ? prefill.exFr || '' : ''));
          data.ex2Fr = w0 && w0.ex2 === data.ex2 ? w0.ex2Fr : (extra.ex2Fr && filledFor === data.en.toLowerCase() ? extra.ex2Fr : (data.ex2 === prefill.ex2 ? prefill.ex2Fr || '' : ''));
          if (existingId) { if (extra.use && !w0.use) data.use = extra.use; updateWord(existingId, data); toast(t('Mot mis à jour')); }
          else {
            const wk = prefill.week || currentWeek();
            addWord({ ...data, use: extra.use || prefill.use || '', week: wk });
            toast(t('Ajouté à ton vocabulaire · Semaine {n}', { n: wk }));
          }
          return data;
        },
      },
    ],
    onMount: ov => {
      ov.querySelector('[data-fill]').addEventListener('click', () => fill(ov, true));
      ov.querySelector('[name=en]').addEventListener('change', () => { if (!ov.querySelector('[name=fr]').value.trim() || !existingId) fill(ov); });
      setTimeout(() => ov.querySelector('[name=en]')?.focus(), 50);
    },
  });
}
