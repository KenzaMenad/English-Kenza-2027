import { state, addWords, completeSession, saveSettings, dueWords } from '../store.js';
import { examplesFor, sessionById, weekVocab, KINDS, nextSession, timedItems, shadowItems, dayOf } from '../content/index.js';
import { icons } from '../icons.js';
import { esc, shuffle, sample, h } from '../util.js';
import { t } from '../i18n.js';
import { highlightHTML } from '../highlight.js';
import { DialoguePlayer, playbackProgress, say, stop, loadVoices, hasUSVoice, ttsSupported, hasRecording, preload, sttSupported } from '../speech.js';
import { scoreBox } from '../pronounce.js';
import { runExercises, itemForWord, clean, savedProgress } from '../exercises.js';
import { priority, stage } from '../srs.js';
import { wordId } from '../store.js';
import { ART, cover, sceneFor } from '../illustrations.js';
import { hasAI, naturalDialogue, hasNaturalDialogue } from '../grammar.js';
import { toast } from '../ui.js';

const SPEEDS = [0.75, 0.85, 1.0, 1.15];

export async function render(el, [id]) {
  const s = sessionById(id);
  if (!s) { el.innerHTML = `<div class="empty"><div class="serif">${t('Séance introuvable')}</div><a class="btn ghost" href="#/program">${t('Mon programme')}</a></div>`; return; }
  if (s.kind === 'discover' || s.kind === 'discover2') return discover(el, s);
  return practice(el, s);
}

// ---------- Fin de séance ----------
function finishScreen(el, s, { correct = 0, scored = 0, minutes = 0, added = 0 }) {
  completeSession(s.id, scored ? Math.round(correct / scored * 100) : null, minutes);
  const next = nextSession();
  const rate = scored ? Math.round(correct / scored * 100) : null;
  el.innerHTML = `<div class="empty" style="padding-top:64px">
    <div class="eyebrow">${t('Séance terminée')}</div>
    <div class="h1">${t('Well done.')}</div>
    <p class="lead" style="margin:0 auto">${t('Chaque séance transforme un peu plus ton vocabulaire passif en vocabulaire actif.')}</p>
    <div class="grid three" style="max-width:560px;margin:40px auto 0">
      <div class="card stat"><div class="num">${minutes}</div><div class="label">${t('minutes')}</div></div>
      <div class="card stat"><div class="num">${rate === null ? '—' : rate + '%'}</div><div class="label">${t('de réussite')}</div></div>
      <div class="card stat"><div class="num">${added || state.words.size}</div><div class="label">${added ? t('mots ajoutés') : t('mots dans ton dictionnaire')}</div></div>
    </div>
    <div class="row wrap" style="justify-content:center;margin-top:36px">
      <a class="btn" href="#/">${t('Retour à l’accueil')}</a>
      ${next ? `<a class="btn ghost" href="#/program">${t('Voir mon programme')}</a>` : ''}
    </div>
  </div>`;
}

// ---------- Jour 1 : Discover ----------
function discover(el, s) {
  const d = s.data;
  const w = s.weekObj;
  let step = 0;
  let player = null;
  let mode = 'learning';
  let added = 0;
  const started = Date.now();
  const steps = [t('Situation'), t('Dialogue'), t('Vocabulaire'), t('Vérification')];

  const genderOf = line => (d.speakers[line.s] || {}).gender || 'f';
  const nameOf = line => (d.speakers[line.s] || {}).name || line.s;
  const scene = sceneFor(w.week, d);
  // Côté droit : Emma (personnage récurrent) si présente, sinon le deuxième interlocuteur.
  const keys = Object.keys(d.speakers);
  const rightKey = keys.includes('E') ? 'E' : (keys[1] || keys[0]);
  const avatar = k => {
    const sp = d.speakers[k] || { name: k };
    const variant = k === rightKey ? 'r' : (keys.indexOf(k) > 1 ? 'c' : 'l');
    return `<span class="avatar av-${variant}" aria-hidden="true">${esc((sp.name || k).charAt(0))}</span>`;
  };
  const coverCard = () => `<figure class="chat-cover">
      <div class="art">${cover(scene.cover)}</div>
      <figcaption>
        <div class="avatars">${keys.map(avatar).join('')}</div>
        <div><div class="chat-title">${esc(d.title)}</div><div class="tiny muted">${keys.map(k => esc(d.speakers[k].name)).join(' · ')}</div></div>
      </figcaption>
    </figure>`;
  const pic = key => ART[key] ? `<div class="chat-pic reveal"><div class="art">${ART[key]}</div></div>` : '';

  const header = () => `<div class="session-head">
      <a class="icon-btn" href="#/program" aria-label="${t('Quitter')}">${icons.close}</a>
      <div class="progress"><i style="width:${step / steps.length * 100}%"></i></div>
      <span class="small muted">${step + 1} / ${steps.length}</span>
    </div>
    <div class="steps-nav">${steps.map((x, i) => `<span class="${i === step ? 'on' : ''}">${x}</span>`).join('')}</div>`;

  // L'étape en cours est enregistrée : en revenant sur la séance, on retrouve la même étape.
  const stepKey = 'e27-step-' + s.id;
  try { const sv = JSON.parse(localStorage.getItem(stepKey) || 'null'); if (sv && Date.now() - sv.d < 7 * 86400000) step = sv.step || 0; } catch (e) { /* */ }
  const go = n => { if (player) { player.destroy(); player = null; } step = n; try { localStorage.setItem(stepKey, JSON.stringify({ step: n, d: Date.now() })); } catch (e) { /* */ } draw(); window.scrollTo(0, 0); };

  function draw() {
    if (step === 0) {
      el.innerHTML = `${header()}
        <div class="eyebrow">${t('Semaine')} ${w.week} · ${t('Jour')} ${dayOf(s)} · ${KINDS[s.kind].label}</div>
        <h1>${esc(d.title)}</h1>
        <p class="lead">${esc(t(d.situation))}</p>
        <div class="row wrap" style="margin-top:20px">${Object.values(d.speakers).map(sp => `<span class="tag">${esc(sp.name)}</span>`).join('')}<span class="tag">${d.lines.length} ${t('répliques')}</span><span class="tag">${d.vocab.length} ${t('mots et expressions')}</span></div>
        <div class="card section" style="margin-top:32px">
          <div class="eyebrow">${t('Comment travailler ce dialogue')}</div>
          <ol class="small" style="margin:12px 0 0;padding-left:18px;line-height:1.9;color:var(--grey)">
            <li>${t('Écoute une première fois en Listening Mode, texte masqué : que comprends-tu ?')}</li>
            <li>${t('Réécoute en Learning Mode en suivant le texte, phrase par phrase.')}</li>
            <li>${t('Touche les mots pour entendre leur prononciation, puis découvre le vocabulaire.')}</li>
          </ol>
        </div>
        <div class="row" style="margin-top:32px"><button class="btn" data-next>${t('Ouvrir le dialogue')} ${icons.arrow}</button></div>`;
      el.querySelector('[data-next]').addEventListener('click', () => go(1));
    }
    if (step === 1) drawDialogue();
    if (step === 2) drawVocab();
    if (step === 3) drawCheck();
  }

  function drawDialogue() {
    const showFr = mode === 'learning' && state.settings.showTranslations;
    el.innerHTML = `${header()}
      <div class="reader-toolbar">
        <div class="player">
          <button class="icon-btn" data-prev aria-label="${t('Phrase précédente')}">${icons.prev}</button>
          <button class="icon-btn large solid" data-play aria-label="${t('Lecture')}">${icons.play}</button>
          <button class="icon-btn" data-next-line aria-label="${t('Phrase suivante')}">${icons.next}</button>
          <button class="icon-btn" data-restart aria-label="${t('Recommencer')}">${icons.restart}</button>
          <div class="speed" role="group" aria-label="${t('Vitesse')}">${SPEEDS.map(v => `<button data-speed="${v}" class="${Math.abs(state.settings.rate - v) < 0.01 ? 'on' : ''}">${String(v).replace('.', ',')}×</button>`).join('')}</div>
          <span class="spacer"></span>
          <div class="segmented" role="group">
            <button data-mode="learning" class="${mode === 'learning' ? 'on' : ''}">Learning</button>
            <button data-mode="listening" class="${mode === 'listening' ? 'on' : ''}">Listening</button>
          </div>
        </div>
        <div class="row wrap" style="margin-top:10px;gap:8px">
          ${mode === 'learning' ? `<button class="chip" data-toggle-fr aria-pressed="${showFr}">${icons.translate} ${t('Traduction')}</button>` : `<button class="chip" data-toggle-text aria-pressed="true">${icons.eyeOff} ${t('Masquer le texte')}</button>`}
          <button class="chip" data-step aria-pressed="${!!state.settings.stepMode}">${t('Une phrase à la fois')}</button>
          <button class="chip" data-nohints aria-pressed="${state.settings.noHints}">${t('Sans indices')}</button>
          ${hasAI() ? `<button class="chip" data-natural aria-pressed="false">✨ ${t('Voix naturelle')}</button>` : ''}
          <span class="tiny muted voice-note"></span>
          <div class="tiny muted" style="width:100%">${t('Touche un mot pour sa traduction. Pour une expression entière, appuie longuement sur un mot puis étire la sélection : un bouton « Ajouter » apparaît.')}</div>
        </div>
      </div>
      <div class="dialogue chatlog ${mode === 'listening' ? 'hide-text hide-fr' : (showFr ? '' : 'hide-fr')}">
        ${coverCard()}
        ${d.lines.map((l, i) => {
          const side = l.s === rightKey ? 'right' : 'left';
          const first = i === 0 || d.lines[i - 1].s !== l.s || scene.pics[i - 1];
          const p = scene.pics[i];
          return `<div class="line ${side}${first ? ' first' : ''} reveal" data-i="${i}">
            ${side === 'left' ? (first ? avatar(l.s) : '<span class="avatar-gap"></span>') : ''}
            <div class="msg">
              ${first ? `<div class="who">${esc(nameOf(l))}</div>` : ''}
              <div class="bubble-row">
                <div class="bubble-msg"><div class="en">${highlightHTML(l.en, { tapAll: true })}</div><div class="fr">${esc(l.fr)}</div></div>
                <div class="line-tools"><button class="icon-btn small play-one" data-one="${i}" aria-label="${t('Écouter cette phrase')}">${icons.sound}</button>${sttSupported ? `<button class="icon-btn small say-one" data-sayit="${i}" aria-label="${t('Dire cette phrase et être noté(e)')}">${icons.mic}</button>` : ''}</div>
              </div>
              <div class="line-score"></div>
            </div>
            ${side === 'right' ? (first ? avatar(l.s) : '<span class="avatar-gap"></span>') : ''}
          </div>${(Array.isArray(p) ? p : p ? [p] : []).map(pic).join('')}`;
        }).join('')}
      </div>
      <p class="tiny muted" style="margin-top:20px">${t('Synchronisation phrase par phrase : chaque réplique est lue séparément et mise en évidence pendant sa lecture.')}</p>
      <a class="card tone-apricot shadow-cta" href="#/shadow/${s.id}" style="margin-top:20px;display:flex;gap:12px;align-items:center;text-decoration:none">${icons.mic}<div class="grow"><b>${t('Shadowing de ce dialogue')}</b><div class="small muted">${t('Répète chaque réplique juste après la voix : l’app te note mot à mot.')}</div></div>${icons.arrow}</a>
      <div class="row dlg-end" style="margin-top:24px;margin-bottom:96px"><button class="btn ghost" data-back>${t('Retour')}</button><button class="btn" data-next>${t('Découvrir le vocabulaire')} ${icons.arrow}</button></div>
      <div class="float-player" role="group" aria-label="${t('Lecture')}">
        <button class="icon-btn" data-fprev aria-label="${t('Phrase précédente')}">${icons.prev}</button>
        <button class="icon-btn large solid" data-fplay aria-label="${t('Lecture')}">${icons.play}</button>
        <button class="icon-btn" data-fnext aria-label="${t('Phrase suivante')}">${icons.next}</button>
      </div>`;

    // La barre de lecture flottante s'efface quand les boutons du bas sont à l'écran, pour ne jamais les cacher.
    const fp = el.querySelector('.float-player'), endRow = el.querySelector('.dlg-end');
    if (fp && endRow && 'IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => fp.classList.toggle('away', e.isIntersecting)).observe(endRow);
    }
    const lineEls = [...el.querySelectorAll('.line')];
    // Les messages et images apparaissent en douceur au fil du défilement.
    const reveals = el.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      reveals.forEach(x => io.observe(x));
    } else reveals.forEach(x => x.classList.add('in'));
    const playBtn = el.querySelector('[data-play]');
    const fPlay = el.querySelector('[data-fplay]');
    let track = null;
    player = new DialoguePlayer(d.lines, {
      genderOf,
      onLine: i => {
        lineEls.forEach((x, j) => x.classList.toggle('current', j === i));
        clearTrack();
        track = i >= 0 && player && player.playing ? prepTrack(i) : null;
        if (i >= 0 && lineEls[i]) {
          const r = lineEls[i].getBoundingClientRect();
          if (r.top < 140 || r.bottom > window.innerHeight - 90) lineEls[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      },
      onState: playing => {
        if (!playing && track) { track.words.forEach(w => { w.classList.add('said'); w.classList.remove('saying'); }); track = null; }
        [playBtn, fPlay].forEach(b => { b.innerHTML = playing ? icons.pause : icons.play; b.setAttribute('aria-label', playing ? t('Pause') : t('Lecture')); });
      },
    });
    player.stepMode = !!state.settings.stepMode;
    // Suivi mot à mot : les mots déjà prononcés se colorent au fil de la lecture.
    const syl = w => Math.max(1, (w.toLowerCase().replace(/e\b/, '').match(/[aeiouy]+/g) || []).length);
    const clearTrack = () => el.querySelectorAll('.dialogue .said, .dialogue .saying').forEach(x => x.classList.remove('said', 'saying'));
    const prepTrack = i => {
      const en = lineEls[i]?.querySelector('.en');
      if (!en) return null;
      const words = [...en.querySelectorAll('.w, .known')];
      let acc = 0;
      const ends = words.map(w => {
        acc += 0.5 + syl(w.textContent);
        const after = (w.nextSibling && w.nextSibling.nodeType === 3) ? w.nextSibling.textContent : '';
        const isLast = w === words[words.length - 1];
        const start = acc;
        if (!isLast) { if (/[.!?]/.test(after)) acc += 1.6; else if (/[,;:—–]/.test(after)) acc += 0.9; }
        return start;
      });
      return { i, words, ends: ends.map(e => e / (acc || 1)), last: -1 };
    };
    const me = player;
    const tick = () => {
      if (!el.isConnected || player !== me) return;
      requestAnimationFrame(tick);
      if (!track || !player.playing) return;
      const f = playbackProgress();
      if (f < 0) return;
      let k = track.ends.findIndex(e => f <= e);
      if (k < 0) k = track.words.length - 1;
      if (k === track.last) return;
      track.last = k;
      track.words.forEach((w, j) => { w.classList.toggle('said', j < k); w.classList.toggle('saying', j === k); });
    };
    requestAnimationFrame(tick);
    fPlay.addEventListener('click', () => player.toggle());
    el.querySelector('[data-fprev]').addEventListener('click', () => player.prev());
    el.querySelector('[data-fnext]').addEventListener('click', () => { player.next(); });
    el.querySelector('[data-step]').addEventListener('click', e => {
      const on = !state.settings.stepMode;
      saveSettings({ stepMode: on });
      player.stepMode = on;
      e.currentTarget.setAttribute('aria-pressed', on);
    });
    // Toucher une bulle : la réécouter ; toucher la bulle en cours de lecture : pause.
    lineEls.forEach((line, i) => line.querySelector('.bubble-msg')?.addEventListener('click', ev => {
      if (ev.target.closest('.known, .w')) return;
      if (player.playing && player.index === i) player.pause(); else player.playOne(i);
    }));
    playBtn.addEventListener('click', () => player.toggle());
    el.querySelector('[data-prev]').addEventListener('click', () => player.prev());
    el.querySelector('[data-next-line]').addEventListener('click', () => player.next());
    el.querySelector('[data-restart]').addEventListener('click', () => player.restart());
    // Micro sur chaque réplique : je la dis, l'application me note.
    el.querySelectorAll('[data-sayit]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.sayit, line = lineEls[i], zone = line.querySelector('.line-score');
      if (player.playing) player.pause();
      if (!zone.firstChild) scoreBox(zone, { text: d.lines[i].en, gender: genderOf(d.lines[i]), onScore: () => setTimeout(() => { const r = zone.getBoundingClientRect(); if (r.bottom > window.innerHeight - 100) window.scrollBy({ top: r.bottom - window.innerHeight + 110, behavior: 'smooth' }); }, 50) });
      zone.querySelector('[data-score]').click();
    }));
    el.querySelectorAll('[data-one]').forEach(b => b.addEventListener('click', () => player.playOne(+b.dataset.one)));
    el.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
      saveSettings({ rate: +b.dataset.speed });
      el.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b));
      if (player.playing) player.play();
    }));
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; player.destroy(); drawDialogue(); }));
    el.querySelector('[data-toggle-fr]')?.addEventListener('click', e => {
      const b = e.currentTarget; const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on); el.querySelector('.dialogue').classList.toggle('hide-fr', !on);
    });
    el.querySelector('[data-toggle-text]')?.addEventListener('click', e => {
      const b = e.currentTarget; const hidden = b.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed', !hidden); b.innerHTML = `${hidden ? icons.eye : icons.eyeOff} ${hidden ? t('Afficher le texte') : t('Masquer le texte')}`;
      el.querySelector('.dialogue').classList.toggle('hide-text', !hidden);
      // en Listening, le texte visible reste sans traduction
    });
    el.querySelector('[data-nohints]').addEventListener('click', () => { saveSettings({ noHints: !state.settings.noHints }); player.destroy(); drawDialogue(); });
    // Voix naturelle Google pour tout le dialogue : une seule requête, gardée ensuite sur le téléphone.
    const natBtn = el.querySelector('[data-natural]');
    if (natBtn) {
      const natLines = d.lines.map(l => ({ text: l.en, gender: genderOf(l) }));
      let ready = false, busy = false;
      const paint = () => { natBtn.setAttribute('aria-pressed', String(ready && state.settings.naturalVoice !== false)); natBtn.textContent = '✨ ' + t('Voix naturelle') + (ready && state.settings.naturalVoice !== false ? ' ✓' : ''); };
      hasNaturalDialogue(natLines).then(r => { ready = r; paint(); });
      natBtn.addEventListener('click', async () => {
        if (busy) return;
        if (ready) { saveSettings({ naturalVoice: state.settings.naturalVoice === false }); paint(); return; }
        busy = true;
        const note = el.querySelector('.voice-note');
        const t0 = Date.now();
        const tick = () => { if (note) note.textContent = t('Je prépare les voix naturelles de tout le dialogue…') + ' ' + Math.round((Date.now() - t0) / 1000) + ' s'; };
        tick(); const timer = setInterval(tick, 1000);
        try {
          await naturalDialogue(natLines);
          ready = true; if (state.settings.naturalVoice === false) saveSettings({ naturalVoice: true });
          if (note) note.textContent = t('Voix naturelles prêtes ! Elles restent sur ton téléphone.');
          toast(t('Voix naturelles prêtes'));
        } catch (e) {
          if (note) note.textContent = e.message === 'rate' ? t('Limite gratuite de Google atteinte pour la voix (environ 10 par jour). Réessaie demain : les voix enregistrées restent disponibles.') : e.message === 'split' ? t('Le découpage des répliques a échoué. Réessaie.') : t('Impossible de préparer les voix pour le moment.') + (e.detail ? ` (${e.detail.slice(0, 100)})` : '');
        } finally { clearInterval(timer); busy = false; paint(); }
      });
    }
    el.querySelector('[data-back]').addEventListener('click', () => go(0));
    el.querySelector('[data-next]').addEventListener('click', () => go(2));
    preload([]).then(() => loadVoices()).then(() => {
      const note = el.querySelector('.voice-note');
      if (!note) return;
      if (state.settings.voiceSource !== 'device' && d.lines.every(l => hasRecording(l.en, genderOf(l)))) return;
      if (!ttsSupported) note.textContent = t('La synthèse vocale n’est pas disponible sur ce navigateur.');
      else if (!hasUSVoice()) note.innerHTML = t('Aucune voix américaine détectée : une autre voix anglaise est utilisée. Voir Paramètres → Voix pour en installer une.');
    });
  }

  function drawVocab() {
    // Les mots sont automatiquement enregistrés dans le dictionnaire personnel.
    const entries = d.vocab.map(v => ({ ...v, theme: w.theme }));
    const newOnes = addWords(entries, s.id);
    added = Math.max(added, newOnes.length);
    el.innerHTML = `${header()}
      <div class="eyebrow">${t('Vocabulaire de la séance')}</div>
      <h2>${t('{n} mots et expressions à retenir', { n: d.vocab.length })}</h2>
      <p class="muted small">${t('Ils sont maintenant dans ton dictionnaire personnel et seront soulignés partout où ils réapparaissent. Écoute chaque mot et répète-le à voix haute.')}</p>
      <div class="grid two" style="margin-top:24px">
        ${d.vocab.map(v => {
          const word = state.words.get(wordId(v.en));
          return `<div class="card vocab-card">
            <div class="row between" style="align-items:flex-start">
              <div><div class="term">${esc(v.en)}</div>${v.ipa ? `<div class="ipa">${esc(v.ipa)}</div>` : ''}</div>
              <button class="icon-btn small" data-say="${esc(v.en.replace(/[…]/g, ''))}" aria-label="${t('Écouter')}">${icons.sound}</button>
            </div>
            <div class="fr">${esc(v.fr)}</div>
            <div class="use">${esc(t(v.use))}</div>
            ${examplesFor({ en: v.en }).map(x => `<div class="ex"><span>${esc(x.en)}</span> <button class="icon-btn small" data-say="${esc(x.en)}" style="vertical-align:middle;width:26px;height:26px" aria-label="${t('Écouter l’exemple')}">${icons.sound}</button>${x.fr ? `<div class="tiny muted">${esc(x.fr)}</div>` : ''}</div>`).join('')}
            ${v.def ? `<div class="tiny muted">${esc(v.def)}</div>` : ''}
          </div>`;
        }).join('')}
      </div>
      <div class="row" style="margin-top:32px"><button class="btn ghost" data-back>${t('Revoir le dialogue')}</button><button class="btn" data-next>${t('Petite vérification')} ${icons.arrow}</button></div>`;
    el.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => say(b.dataset.say)));
    el.querySelector('[data-back]').addEventListener('click', () => go(1));
    el.querySelector('[data-next]').addEventListener('click', () => go(3));
  }

  function drawCheck() {
    const ids = d.vocab.map(v => wordId(v.en)).filter(x => state.words.has(x));
    const items = [];
    items.push({ kind: 'match', wordIds: sample(ids, Math.min(5, ids.length)) });
    sample(ids, 4).forEach(id => items.push({ kind: 'mcq-en', wordId: id }));
    sample(ids, 2).forEach(id => items.push({ kind: 'flash-fr', wordId: id }));
    const lines = sample(d.lines.filter(l => l.en.split(' ').length <= 12), 2);
    lines.forEach(l => items.push({ kind: 'listen', en: l.en, fr: l.fr, gender: genderOf(l) }));
    // Shadowing de répliques de CE dialogue
    sample(d.lines.filter(l => l.en.split(' ').length <= 16), 3).forEach(l => items.push({ kind: 'shadow', en: l.en, fr: l.fr, gender: genderOf(l) }));
    // Deux mots à s'approprier : une phrase sur sa propre vie
    sample(ids.filter(id => !(state.words.get(id).mine || []).length), 2).forEach(id => items.push({ kind: 'mine', wordId: id }));
    el.innerHTML = '';
    runExercises(el, items, {
      eyebrow: t('Vérification'), title: t('Premiers rappels'), saveKey: s.id + '-check',
      onExit: () => go(2),
      onFinish: r => { try { localStorage.removeItem(stepKey); } catch (e) { /* */ } finishScreen(el, s, { ...r, minutes: Math.max(r.minutes, Math.round((Date.now() - started) / 60000)), added }); },
    });
  }

  draw();
  return () => { if (player) player.destroy(); stop(); };
}

// ---------- Jours 2 et 3 : Remember / Speak ----------
function scaleCount(base) {
  const k = (state.settings.duration || 25) / 25;
  return Math.max(1, Math.round(base * k));
}

function ensureWeekWords(s) {
  const vocab = weekVocab(s.week);
  return addWords(vocab, `w${s.week}-discover`).length;
}

function reviewWarmup(excludeIds, n) {
  return dueWords().filter(w => !excludeIds.has(w.id)).sort((a, b) => priority(b) - priority(a)).slice(0, n);
}

function buildRemember(s) {
  const d = s.data;
  const weekIds = weekVocab(s.week).map(v => wordId(v.en)).filter(id => state.words.has(id));
  const exclude = new Set(weekIds);
  const items = [];
  // 1. Échauffement : mots anciens à réviser (ils reviennent volontairement)
  reviewWarmup(exclude, scaleCount(4)).forEach(w => items.push(itemForWord(w)));
  // 2. Mots de la semaine : du plus guidé au plus actif
  const ids = shuffle(weekIds).slice(0, Math.min(weekIds.length, state.settings.newPerSession || 12));
  items.push({ kind: 'match', wordIds: ids.slice(0, 5) });
  const rotation = ['flash-en', 'flash-fr', 'mcq-fr', 'definition', 'cloze', 'flash-fr', 'definition', 'cloze'];
  ids.forEach((id, i) => {
    const w = state.words.get(id);
    let kind = w.total ? itemForWord(w).kind : rotation[i % rotation.length];
    if (kind === 'definition' && !w.def) kind = 'flash-fr';
    if (kind === 'use') kind = 'cloze';
    items.push({ kind, wordId: id });
  });
  if (ids.length > 5) items.push({ kind: 'match', wordIds: ids.slice(5, 10) });
  // 3. Lecture : les mots réapparaissent dans un nouveau texte
  if (d.story) items.push({ kind: 'story', ...d.story });
  // 4. Compréhension orale
  const disc = s.weekObj.discover;
  sample(disc.lines.filter(l => l.en.split(' ').length <= 14), scaleCount(2)).forEach(l => items.push({ kind: 'listen', en: l.en, fr: l.fr, gender: (disc.speakers[l.s] || {}).gender || 'f' }));
  // 4 bis. Shadowing des phrases d'exemple des mots de la semaine (prononciation + mots en contexte)
  sample(weekVocab(s.week).filter(v => v.ex), scaleCount(2)).forEach(v => items.push({ kind: 'shadow', en: v.ex.replace(/\[|\]/g, ''), fr: '', gender: 'f' }));
  // 5. Nouveaux contextes, traduction, reformulation
  sample(d.context || [], scaleCount(3)).forEach(c => items.push({ kind: 'context', ...c }));
  sample(d.translate || [], scaleCount(4)).forEach(c => items.push({ kind: 'translate', ...c }));
  sample(d.reformulate || [], scaleCount(3)).forEach(c => items.push({ kind: 'reformulate', ...c }));
  // 6. Rappel final : les mots les plus fragiles de la semaine, à produire
  const fragile = weekIds.map(id => state.words.get(id)).sort((a, b) => priority(b) - priority(a)).slice(0, scaleCount(2));
  fragile.forEach(w => items.push({ kind: w.def ? 'definition' : 'flash-fr', wordId: w.id }));
  // 7. Mes phrases : relier les mots à sa propre vie
  sample(weekIds.filter(id => !(state.words.get(id).mine || []).length), scaleCount(3)).forEach(id => items.push({ kind: 'mine', wordId: id }));
  return items;
}

function buildSpeak(s) {
  const d = s.data;
  const items = [];
  sample(d.build || [], scaleCount(4)).forEach(b => items.push({ kind: 'build', ...b }));
  sample(d.quick || [], scaleCount(3)).forEach(q => items.push({ kind: 'translate', speak: true, ...q }));
  // Réflexes : quelques secondes pour dire la phrase
  timedItems([s.weekObj], scaleCount(4)).forEach(x => items.push(x));
  shadowItems([s.weekObj], scaleCount(4)).forEach(x => items.push(x));
  // Réutiliser des mots anciens dans un nouveau contexte
  const older = [...state.words.values()].filter(w => !w.source || w.source !== `w${s.week}-discover`).filter(w => w.total > 0);
  const weak = older.sort((a, b) => priority(b) - priority(a)).slice(0, scaleCount(2));
  weak.forEach(w => items.push({ kind: 'use', wordId: w.id }));
  (d.questions || []).slice(0, scaleCount(3)).forEach(q => items.push({ kind: 'speak', label: t('Réponds à voix haute'), ...q }));
  if (d.scenario) items.push({ kind: 'scenario', ...d.scenario });
  (d.opinion || []).slice(0, scaleCount(1)).forEach(q => items.push({ kind: 'speak', label: t('Donne ton opinion'), ...q }));
  // Quelques mots de la semaine à produire
  const weekIds = weekVocab(s.week).map(v => wordId(v.en)).filter(id => state.words.has(id));
  sample(weekIds, scaleCount(2)).forEach(id => items.push({ kind: 'use', wordId: id }));
  return items;
}

function practice(el, s) {
  const kind = KINDS[s.kind];
  const added = ensureWeekWords(s);
  const saveKey = s.id + '-practice';
  const saved = savedProgress(saveKey);
  const intro = s.kind === 'remember'
    ? t('Objectif : retrouver les mots sans les relire. Réponds d’abord de mémoire, l’aide ne vient qu’ensuite. Les exercices ratés reviennent plus loin dans la séance.')
    : t('Objectif : utiliser les mots spontanément. Réponds à voix haute avec le micro si ton navigateur le permet, sinon écris ta réponse, puis compare avec une formulation naturelle.');
  el.innerHTML = `<div class="session-head"><a class="icon-btn" href="#/program" aria-label="${t('Quitter')}">${icons.close}</a><div class="progress"><i style="width:0%"></i></div></div>
    <div class="eyebrow">${t('Semaine')} ${s.week} · ${t('Jour')} ${dayOf(s)} · ${kind.label}</div>
    <h1>${esc(t(s.weekObj.theme))}</h1>
    <p class="lead">${intro}</p>
    ${added ? `<div class="notice" style="margin-top:20px">${t('Les {n} mots de la séance Discover ont été ajoutés à ton dictionnaire pour cette séance.', { n: added })}</div>` : ''}
    <div class="row wrap" style="margin-top:24px"><span class="tag">≈ ${state.settings.duration} min</span>${s.kind === 'remember' ? `<span class="tag">${t('Rappel actif')}</span><span class="tag">${t('Révisions intégrées')}</span>` : `<span class="tag">${t('Micro ou écrit')}</span><span class="tag">${t('Dialogue interactif')}</span>`}</div>
    <div class="row" style="margin-top:32px">${saved
      ? `<button class="btn" data-start>${t('Reprendre où j’en étais')} (${saved.index + 1}/${saved.queue.length}) ${icons.arrow}</button><button class="btn ghost" data-fresh>${t('Recommencer')}</button>`
      : `<button class="btn" data-start>${t('Commencer')} ${icons.arrow}</button>`}</div>`;
  const start = fresh => {
    const items = s.kind === 'remember' ? buildRemember(s) : buildSpeak(s);
    runExercises(el, items, {
      saveKey, fresh,
      eyebrow: `${kind.label} · ${t(s.weekObj.theme)}`,
      onExit: () => { location.hash = '#/program'; },
      onFinish: r => finishScreen(el, s, r),
    });
  };
  el.querySelector('[data-start]').addEventListener('click', () => start(false));
  el.querySelector('[data-fresh]')?.addEventListener('click', () => start(true));
  return () => stop();
}
