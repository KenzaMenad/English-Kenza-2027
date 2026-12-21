import { state, addWord, wordId } from '../store.js';
import { allWeeks, allSessions, timedItems, shadowItems, currentWeek } from '../content/index.js';
import { PHRASEBOOK } from '../content/phrasebook.js';
import { icons } from '../icons.js';
import { esc, normFr, sample, shuffle } from '../util.js';
import { t } from '../i18n.js';
import { say, speak, stop, sttSupported, listen } from '../speech.js';
import { runExercises } from '../exercises.js';
import { highlightHTML } from '../highlight.js';
import { toast } from '../ui.js';
import { hasAI, aiHowToSay, freeTranslate } from '../grammar.js';
import { priority } from '../srs.js';

const STOP = new Set(['je', 'j', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'a', 'au', 'aux', 'et', 'ou', 'que', 'qu', 'qui', 'ce', 'c', 'ca', 'cela', 'est', 'suis', 'es', 'sont', 'ai', 'as', 'pas', 'ne', 'n', 'me', 'm', 'te', 't', 'se', 's', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'en', 'y', 'pour', 'dans', 'sur', 'avec', 'tres', 'vraiment', 'trop', 'bien', 'comment', 'dire', 'anglais', 'how', 'do', 'i', 'say', 'the', 'to', 'a', 'you', 'is', 'it']);
const stem = w => w.slice(0, Math.max(4, Math.min(6, w.length - 1)));

export function searchPhrases(query) {
  const qt = normFr(query).split(' ').filter(w => w.length > 1 && !STOP.has(w));
  if (!qt.length) return [];
  return PHRASEBOOK.map(p => {
    const hay = normFr([...p.fr, p.en, ...p.variants.map(v => v[0])].join(' ')).split(' ');
    const hs = new Set(hay.map(stem));
    let hit = 0;
    qt.forEach(q => { if (hs.has(stem(q)) || hay.some(h => h.length > 3 && (h.startsWith(q) || q.startsWith(h)))) hit++; });
    let score = hit / qt.length;
    if (p.fr.some(f => normFr(f) === normFr(query))) score += 1;
    return { p, score };
  }).filter(x => x.score >= 0.6).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.p);
}

function phraseCard(p, i) {
  return `<div class="card stack" data-phrase="${i}">
    ${p.ai ? `<div class="eyebrow">✨ ${t('Ta phrase en anglais naturel')}</div>` : ''}
    <div class="row between" style="align-items:flex-start"><div class="serif" style="font-size:${p.en.length > 90 ? 22 : 30}px;line-height:1.25">${esc(p.en)}</div><button class="icon-btn" data-say="${esc(p.en)}" aria-label="${t('Écouter')}">${icons.sound}</button></div>
    ${p.explain ? `<div class="small muted">${esc(p.explain)}</div>` : ''}
    ${p.variants.length ? `<div><div class="eyebrow" style="margin:6px 0 8px">${t('Variantes')}</div>
      ${p.variants.map(v => `<div class="row" style="align-items:flex-start;padding:8px 0;border-top:1px solid var(--beige)"><button class="icon-btn small" data-say="${esc(v[0])}">${icons.sound}</button><div><div>${esc(v[0])}</div><div class="tiny muted">${esc(v[1])}</div></div></div>`).join('')}
    </div>` : ''}
    ${p.convo.length ? `<div><div class="eyebrow" style="margin:6px 0 8px">${t('Dans une conversation')}</div>
      <div class="chat">${p.convo.map(([s, l]) => `<div class="bubble ${s === 'B' ? 'me' : ''}">${highlightHTML(l)}</div>`).join('')}</div>
      <button class="btn quiet small" data-convo="${i}" style="margin-top:8px;padding-left:0">${icons.play} ${t('Écouter la conversation')}</button>
    </div>` : ''}
    ${p.keys.length ? `<div><div class="eyebrow" style="margin:6px 0 8px">${t('À retenir')}</div>
      <div class="row wrap" style="gap:8px">${p.keys.map(([en, fr]) => {
        const has = state.words.has(wordId(en));
        return `<button class="chip ${has ? 'on' : ''}" data-key="${esc(en)}" data-fr="${esc(fr)}" ${has ? 'disabled' : ''}>${has ? icons.check : icons.plus} ${esc(en)} · ${esc(fr)}</button>`;
      }).join('')}</div>
    </div>` : ''}
  </div>`;
}

export function render(el, params) {
  const [sub, rawQ] = params;
  const initialQ = sub === 'say' ? (rawQ || '') : '';
  const weeks = allWeeks();
  const done = new Set(Object.keys(state.progress.completed));
  const doneWeeks = weeks.filter(w => done.has(w.discover.id));
  const pool = doneWeeks.length ? doneWeeks : weeks.slice(0, 1);

  el.innerHTML = `
    <div class="eyebrow">${t('Parler sans traduire')}</div>
    <h1>${t('Expression orale')}</h1>
    <p class="lead">${t('Exprime tes propres idées, entraîne ta prononciation et réutilise tes mots dans des situations nouvelles.')}</p>

    <form class="card section tone-apricot" data-search style="margin-top:32px">
      <div class="eyebrow">1 · ${t('Traduire')} · How do I say this in English?</div>
      <div class="search-row" style="margin-top:12px">
        <textarea name="q" class="say-box" rows="2" placeholder="${t('Écris ou dis une idée en français… (une ou plusieurs phrases)')}" autocomplete="off">${esc(initialQ)}</textarea>
        ${sttSupported ? `<button class="icon-btn mic" type="button" data-fr-mic aria-label="${t('Dicter en français')}">${icons.mic}</button>` : ''}
        <button class="btn" type="submit">${icons.search} ${t('Trouver')}</button>
      </div>
      <div class="tiny muted" style="margin-top:10px">${hasAI() ? t('Écris n’importe quelle phrase en français : l’IA te donne la façon naturelle de la dire en américain, avec variantes et mini-conversation.') : t('Fonctionne hors ligne avec une bibliothèque de {n} formulations du quotidien. Pour une phrase très spécifique, des traducteurs gratuits sont proposés.', { n: PHRASEBOOK.length })}</div>
      <div class="tiny" data-fr-mic-hint style="margin-top:8px" hidden></div>
    </form>
    <div class="results stack" style="margin-top:16px"></div>

    <div class="section">
      <div class="section-head"><div><div class="eyebrow">2 · ${t('Répéter et écouter')}</div><div class="h2">${t('Travailler la prononciation')}</div></div></div>
      <div class="grid two compact">
        <a class="card stack tone-auto" href="#/shadow" style="text-align:left;text-decoration:none">${icons.mic}<div class="h2" style="font-size:22px">${t('Shadowing')}</div><div class="small muted">${t('Dialogues entiers et mots de chaque semaine : écoute, répète juste après la voix, l’app te note mot à mot.')}</div></a>
        <a class="card stack tone-auto" href="#/listen" style="text-decoration:none">${icons.headphones}<div class="h2" style="font-size:22px">${t('Mode écoute')}</div><div class="small muted">${t('La semaine en audio, écran verrouillé, pour les trajets.')}</div></a>
      </div>
    </div>

    <div class="section">
      <div class="section-head"><div><div class="eyebrow">3 · ${t('Parler')}</div><div class="h2">${t('S’entraîner à parler')}</div></div></div>
      ${!sttSupported ? `<div class="notice" style="margin-bottom:16px">${t('La dictée vocale n’est pas disponible sur ce navigateur (elle fonctionne dans Chrome, Edge et Safari). Tu peux écrire tes réponses, puis les lire à voix haute.')}</div>` : ''}
      <a class="card tone-apricot chat-cta" href="#/chat" style="display:flex;gap:12px;align-items:center;text-decoration:none;margin-bottom:16px">${icons.chat}<div class="grow"><b>${t('Chat avec l’IA')}</b><div class="small muted">${t('Discute avec Jake, un ami américain : chaque message est corrigé et rendu plus naturel. Tu peux ensuite réécouter la conversation.')}</div></div>${icons.arrow}</a>
      <div class="grid two compact">
        <button class="card stack tone-auto" data-practice="timed" style="text-align:left;cursor:pointer">${icons.clock}<div class="h2" style="font-size:22px">${t('Réflexes chronométrés')}</div><div class="small muted">${t('Une phrase en français, quelques secondes pour la dire en anglais.')}</div></button>
        <button class="card stack tone-auto" data-practice="quick" style="text-align:left;cursor:pointer">${icons.translate}<div class="h2" style="font-size:22px">${t('Traduction spontanée')}</div><div class="small muted">${t('Dis la phrase en anglais sans réfléchir trop longtemps.')}</div></button>
        <button class="card stack tone-auto" data-practice="questions" style="text-align:left;cursor:pointer">${icons.chat}<div class="h2" style="font-size:22px">${t('Questions du jour')}</div><div class="small muted">${t('Réponds à voix haute à des questions sur ta vie.')}</div></button>
        <button class="card stack tone-auto" data-practice="use" style="text-align:left;cursor:pointer" ${state.words.size ? '' : 'disabled'}>${icons.sparkle}<div class="h2" style="font-size:22px">${t('Mes mots en action')}</div><div class="small muted">${t('Fais des phrases avec tes mots les plus fragiles.')}</div></button>
      </div>
      <details class="card soft" style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">${t('Mises en situation')} <span class="tiny muted">· ${t('un vrai échange, tu réponds au personnage')}</span></summary>
      <div class="list" style="margin-top:8px">${weeks.filter(w => w.speak && w.speak.scenario).map(w => `<button class="list-item" data-scenario="${w.week}" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left">
        <span class="tag">${t('Sem.')} ${w.week}</span><div class="grow"><div class="title">${esc(w.speak.scenario.title)}</div><div class="sub">${esc(t(w.speak.scenario.situation))}</div></div>${icons.arrow}</button>`).join('')}</div>
      </details>
    </div>`;

  const results = el.querySelector('.results');
  let searchId = 0;
  const doSearch = async q => {
    stop();
    const my = ++searchId;
    if (!q.trim()) { results.innerHTML = ''; return; }
    let found = searchPhrases(q);
    const enc = encodeURIComponent(q);
    let quick = '';
    if (hasAI()) {
      // L'IA traduit exactement ta phrase ; la bibliothèque hors ligne sert de secours.
      const t0 = Date.now();
      results.innerHTML = `<div class="card stack"><div class="small muted" data-wait>${t('Je cherche la façon la plus naturelle de le dire…')}</div></div>`;
      const timer = setInterval(() => { const w = results.querySelector('[data-wait]'); if (w) w.textContent = t('Je cherche la façon la plus naturelle de le dire…') + ' ' + Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
      try { const r = await aiHowToSay(q); found = [r]; }
      catch (e) { if (!found.length) try { quick = await freeTranslate(q, 'fr|en'); } catch {} }
      finally { clearInterval(timer); }
      if (my !== searchId) return;
    } else if (!found.length) {
      results.innerHTML = `<div class="card stack"><div class="small muted">${t('Traduction en cours…')}</div></div>`;
      try { quick = await freeTranslate(q, 'fr|en'); } catch {}
      if (my !== searchId) return;
    }
    if (!found.length) {
      results.innerHTML = `<div class="card stack">
        ${quick ? `<div class="eyebrow">${t('Traduction automatique')}</div>
        <div class="row between" style="align-items:flex-start"><div class="serif" style="font-size:28px;line-height:1.15">${esc(quick)}</div><button class="icon-btn" data-say="${esc(quick)}" aria-label="${t('Écouter')}">${icons.sound}</button></div>
        <div class="small muted">${t('Traduction simple, pas toujours la plus naturelle. Avec ta clé Gemini (Paramètres → Correction de mes phrases), tu obtiens la vraie façon de le dire, des variantes et une mini-conversation.')}</div>
        <div class="small muted">${t('Vérifier ou comparer :')}</div>` : `<div class="serif" style="font-size:24px">${t('Je n’ai pas cette formulation hors ligne')}</div>
        <div class="small muted">${t('Essaie avec des mots plus simples (ex. « envie », « fatiguée », « d’accord »), ou ouvre un traducteur gratuit (connexion nécessaire) :')}</div>`}
        <div class="row wrap">
          <a class="btn ghost small" target="_blank" rel="noopener" href="https://www.deepl.com/translator#fr/en-us/${enc}">DeepL</a>
          <a class="btn ghost small" target="_blank" rel="noopener" href="https://context.reverso.net/traduction/francais-anglais/${enc}">Reverso Context</a>
          <a class="btn ghost small" target="_blank" rel="noopener" href="https://translate.google.com/?sl=fr&tl=en&text=${enc}">Google Traduction</a>
        </div>
        <div class="small muted">${t('Ensuite, ajoute la formulation trouvée à ton dictionnaire pour la réviser :')}</div>
        <div><button class="btn small" data-add-own>${icons.plus} ${t('Ajouter à mon dictionnaire')}</button></div>
      </div>`;
      results.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => say(b.dataset.say)));
      results.querySelector('[data-add-own]').addEventListener('click', () => import('./vocab.js').then(m => m.openWordForm(quick ? { en: quick, fr: q, theme: 'How do I say' } : { fr: q, theme: 'How do I say' })));
      return;
    }
    results.innerHTML = found.map((p, i) => phraseCard(p, i)).join('');
    results.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => say(b.dataset.say)));
    results.querySelectorAll('[data-convo]').forEach(b => b.addEventListener('click', async () => {
      const p = found[+b.dataset.convo];
      stop();
      for (const [s, l] of p.convo) await speak(l, { gender: s === 'A' ? 'm' : 'f' });
    }));
    results.querySelectorAll('[data-key]').forEach(b => b.addEventListener('click', () => {
      const p = found[+b.closest('[data-phrase]').dataset.phrase];
      addWord({ en: b.dataset.key, fr: b.dataset.fr, ex: p.en, def: p.explain, theme: 'How do I say', week: currentWeek() });
      b.classList.add('on'); b.disabled = true; b.innerHTML = `${icons.check} ${esc(b.dataset.key)} · ${esc(b.dataset.fr)}`;
      toast(t('Ajouté à ton dictionnaire'));
    }));
  };
  el.querySelector('[data-search]').addEventListener('submit', e => { e.preventDefault(); doSearch(e.target.q.value); });
  // Micro : tu dis ta phrase en français, elle s'écrit puis se traduit toute seule.
  const frMic = el.querySelector('[data-fr-mic]');
  if (frMic) {
    const field = el.querySelector('[data-search] [name=q]');
    const hint = el.querySelector('[data-fr-mic-hint]');
    const setHint = txt => { hint.textContent = txt; hint.hidden = !txt; };
    let rec = null, userStop = false, committed = '';
    const grow = () => { field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight + 2, 320) + 'px'; };
    field.addEventListener('input', grow);
    field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); field.form.requestSubmit(); } });
    const finish = () => { frMic.classList.remove('rec'); rec = null; setHint(''); const q = field.value.trim(); if (q) doSearch(q); };
    // iPhone coupe parfois l'écoute après un silence : on relance tant que tu n'as pas touché le micro.
    const startRec = () => {
      let heard = '', errored = false;
      const base = committed ? committed + ' ' : '';
      rec = listen({
        lang: 'fr-FR', continuous: true,
        onInterim: txt => { heard = txt; field.value = base + txt; grow(); },
        onFinal: txt => { if (txt) heard = txt; },
        onEnd: () => {
          if (heard.trim()) committed = (base + heard).trim();
          field.value = committed; grow();
          if (errored) return;
          if (!userStop && heard.trim()) { startRec(); if (rec) return; }
          finish();
        },
        onError: err => {
          if (err === 'no-speech' || err === 'aborted') return; // onEnd s'en occupe
          errored = true; userStop = true; frMic.classList.remove('rec'); rec = null;
          setHint(err === 'not-allowed' ? t('Micro refusé : autorise-le dans les réglages du navigateur, ou écris ta phrase.') : err === 'network' ? t('La dictée nécessite une connexion Internet. Écris ta phrase.') : t('Je n’ai rien entendu. Réessaie ou écris ta phrase.'));
        },
      });
    };
    frMic.addEventListener('click', () => {
      if (rec) { userStop = true; setHint(t('Je traduis…')); rec.stop(); return; }
      stop();
      userStop = false; committed = field.value.trim();
      frMic.classList.add('rec');
      setHint(t('Je t’écoute… parle en français, autant de phrases que tu veux. Touche à nouveau le micro quand tu as fini.'));
      startRec();
    });
  }
  if (initialQ) doSearch(initialQ);

  const run = (items, title) => {
    if (!items.length) { toast(t('Termine d’abord une séance pour débloquer cet exercice.')); return; }
    runExercises(el, items, {
      eyebrow: t('Expression orale'), title,
      onExit: () => render(el, []),
      onFinish: r => {
        el.innerHTML = `<div class="empty" style="padding-top:64px"><div class="eyebrow">${t('Pratique terminée')}</div><div class="h1">${t('Keep talking.')}</div><p class="lead" style="margin:0 auto">${t('Chaque phrase dite à voix haute rend la suivante plus facile.')}</p><div class="row" style="justify-content:center;margin-top:28px"><button class="btn" data-back>${t('Retour')}</button></div></div>`;
        el.querySelector('[data-back]').addEventListener('click', () => render(el, []));
      },
    });
  };
  el.querySelectorAll('[data-practice]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.practice;
    if (k === 'questions') run(sample(pool.flatMap(w => [...(w.speak.questions || []), ...(w.speak.opinion || [])]), 5).map(q => ({ kind: 'speak', ...q })), t('Questions du jour'));
    if (k === 'quick') run(sample(pool.flatMap(w => w.speak.quick || []), 6).map(q => ({ kind: 'translate', speak: true, ...q })), t('Traduction spontanée'));
    if (k === 'shadow') run(shadowItems(pool, 6), t('Shadowing'));
    if (k === 'timed') run(timedItems(pool, 8), t('Réflexes chronométrés'));
    if (k === 'use') run([...state.words.values()].sort((a, b) => priority(b) - priority(a)).slice(0, 6).map(w => ({ kind: 'use', wordId: w.id })), t('Mes mots en action'));
  }));
  el.querySelectorAll('[data-scenario]').forEach(b => b.addEventListener('click', () => {
    const w = weeks.find(x => x.week === +b.dataset.scenario);
    run([{ kind: 'scenario', ...w.speak.scenario }], '');
  }));
  return () => stop();
}
