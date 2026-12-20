// Shadowing guidé : réplique par réplique (dialogue) ou mot + exemple (vocabulaire).
// Écouter → répéter tout de suite en imitant → note mot à mot → recommencer ou passer.
import { state, saveSettings, logActivity } from '../store.js';
import { allWeeks, allSessions, sessionById, weekVocab } from '../content/index.js';
import { EXAMPLES } from '../content/examples.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t } from '../i18n.js';
import { speak, stop, listen, sttSupported } from '../speech.js';
import { scoreSpeech, scoreLabel, scoreToGrade, wordsHTML } from '../pronounce.js';

const RATES = [0.7, 0.85, 1.0];
const clean = s => String(s || '').replace(/\[|\]/g, '');
const best = () => state.settings.shadowBest || {};

// Liste des exercices de shadowing disponibles (pour la page d'accueil du shadowing).
function dialogueSessions() { return allSessions().filter(s => s.kind === 'discover' || s.kind === 'discover2'); }

export function render(el, params) {
  stop();
  if (params[0] === 'words') return run(el, wordItems(+params[1]), { key: 'words-' + params[1], title: t('Mots de la semaine {n}', { n: params[1] }), back: '#/shadow' });
  if (params[0]) {
    const s = sessionById(params[0]);
    if (!s || !s.data.lines) { location.hash = '#/shadow'; return; }
    const d = s.data;
    const items = d.lines.map(l => ({ en: l.en, fr: l.fr, gender: (d.speakers[l.s] || {}).gender || 'f', who: (d.speakers[l.s] || {}).name || l.s }));
    return run(el, items, { key: s.id, title: d.title, back: '#/shadow' });
  }
  index(el);
}

function wordItems(week) {
  return weekVocab(week).flatMap(v => {
    const out = [{ en: clean(v.en).replace(/\s*\(.*?\)\s*/g, ' ').replace(/…/g, '').trim(), fr: v.fr, gender: 'f', word: true }];
    if (v.ex) out.push({ en: clean(v.ex), fr: (EXAMPLES[v.en] || [])[0] || '', gender: 'f' });
    return out;
  });
}

function index(el) {
  const b = best();
  const pct = k => b[k] != null ? `<span class="tag ${b[k] >= 75 ? 'dark' : ''}">${b[k]} %</span>` : '';
  el.innerHTML = `
    <a class="btn quiet" href="#/oral" style="padding-left:0">${icons.back} ${t('Expression orale')}</a>
    <div class="eyebrow" style="margin-top:8px">Shadowing</div>
    <h1>${t('Shadowing')}</h1>
    <p class="lead">${t('La technique des interprètes : tu écoutes une phrase, tu la répètes tout de suite en imitant exactement le rythme, la mélodie et les liaisons. L’app te note mot à mot. Fais-le à voix haute, plusieurs fois.')}</p>
    ${sttSupported ? '' : `<div class="notice" style="margin-top:12px">${t('La reconnaissance vocale n’est pas disponible sur ce navigateur : tu pourras écouter et répéter, mais sans note.')}</div>`}
    ${allWeeks().map(w => {
      const ds = dialogueSessions().filter(s => s.week === w.week);
      return `<div class="section" style="margin-top:24px">
        <div class="eyebrow">${t('Semaine')} ${w.week} · ${esc(t(w.theme))}</div>
        <div class="list" style="margin-top:8px">
          ${ds.map(s => `<a class="list-item" href="#/shadow/${s.id}"><span class="tag">${s.data.lines.length}</span><div class="grow"><div class="title">${esc(s.data.title)}</div><div class="tiny muted">${t('Tout le dialogue, réplique par réplique')}</div></div>${pct(s.id)}${icons.arrow}</a>`).join('')}
          <a class="list-item" href="#/shadow/words/${w.week}"><span class="tag">${weekVocab(w.week).length}</span><div class="grow"><div class="title">${t('Les mots et leurs exemples')}</div><div class="tiny muted">${t('Chaque mot, puis sa phrase d’exemple')}</div></div>${pct('words-' + w.week)}${icons.arrow}</a>
        </div></div>`;
    }).join('')}`;
}

function run(el, items, { key, title, back }) {
  let i = 0, rate = state.settings.shadowRate || 0.85, hideText = false, handsFree = false, rec = null, timer = null;
  const scores = new Array(items.length).fill(null);
  const started = Date.now();
  let queue = items.map((_, k) => k); // ordre de passage (permet de « retravailler » seulement les phrases ratées)

  const cleanup = () => { clearTimeout(timer); if (rec) { try { rec.abort ? rec.abort() : rec.stop(); } catch (e) { /* */ } rec = null; } stop(); };
  window.addEventListener('hashchange', cleanup, { once: true });

  function draw() {
    const idx = queue[i];
    const it = items[idx];
    const sc = scores[idx];
    el.innerHTML = `
      <div class="row between"><a class="btn quiet" href="${back}" style="padding-left:0">${icons.back} Shadowing</a><span class="tiny muted">${i + 1} / ${queue.length}</span></div>
      <div class="progress-line" style="margin:8px 0 16px"><i style="width:${Math.round((i) / queue.length * 100)}%"></i></div>
      <div class="eyebrow">${esc(title)}</div>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        ${RATES.map(r => `<button class="chip ${r === rate ? 'on' : ''}" data-rate="${r}">${r === 0.7 ? '🐢 ' : ''}${r}×</button>`).join('')}
        <button class="chip ${hideText ? 'on' : ''}" data-hide>${t('De mémoire')}</button>
        ${sttSupported ? `<button class="chip ${handsFree ? 'on' : ''}" data-free>${t('Mains libres')}</button>` : ''}
      </div>
      <div class="card stack shadow-card" style="margin-top:14px">
        ${it.who ? `<div class="tiny muted">${esc(it.who)}</div>` : ''}
        <div class="shadow-text ${it.word ? 'word' : ''} ${hideText && !sc ? 'blurred' : ''}" data-text>${sc ? wordsHTML(sc.words) : esc(it.en)}</div>
        ${it.fr ? `<div class="small muted">${esc(it.fr)}</div>` : ''}
        <div class="row wrap" style="gap:10px;margin-top:6px">
          <button class="btn" data-go>${icons.play} ${t('Écouter puis répéter')}</button>
          <button class="icon-btn" data-listen aria-label="${t('Écouter')}">${icons.sound}</button>
          ${sttSupported ? `<button class="icon-btn mic" data-mic aria-label="${t('Répéter')}">${icons.mic}</button>` : ''}
        </div>
        <div class="small muted" data-hint>${sc ? '' : t('Écoute, puis répète immédiatement à voix haute, en copiant la mélodie.')}</div>
        <div data-result>${sc ? resultHTML(sc) : ''}</div>
      </div>
      <div class="row between" style="margin-top:16px">
        <button class="btn ghost small" data-prev ${i === 0 ? 'disabled' : ''}>${icons.prev} ${t('Précédente')}</button>
        <button class="btn small" data-next>${i === queue.length - 1 ? t('Terminer') : t('Suivante')} ${icons.next}</button>
      </div>`;
    const hint = el.querySelector('[data-hint]');
    const resBox = el.querySelector('[data-result]');
    const textBox = el.querySelector('[data-text]');
    const bindWords = () => textBox.querySelectorAll('[data-pw]').forEach(s => s.addEventListener('click', () => { stop(); speak(s.dataset.pw, { gender: it.gender }); }));
    bindWords();

    const listenNow = () => new Promise(resolve => {
      if (!sttSupported) return resolve(null);
      if (rec) { rec.stop(); return resolve(null); }
      const mic = el.querySelector('[data-mic]');
      mic && mic.classList.add('rec');
      hint.textContent = t('À toi ! Répète la phrase…');
      let got = null;
      rec = listen({
        onInterim: txt => { hint.textContent = '« ' + txt + ' »'; },
        onFinal: (txt, info) => { if (txt) got = scoreSpeech(it.en, info && info.alts ? info.alts : [txt]); },
        onEnd: () => { mic && mic.classList.remove('rec'); rec = null; resolve(got); },
        onError: err => {
          mic && mic.classList.remove('rec'); rec = null;
          hint.textContent = err === 'no-speech' ? t('Je n’ai rien entendu. Touche le micro et répète.') : err === 'not-allowed' || err === 'service-not-allowed' ? t('Touche le micro pour répéter (l’iPhone demande un geste pour l’écoute).') : t('La reconnaissance vocale n’a pas fonctionné. Réessaie.');
          if (err !== 'no-speech') handsFree = false;
          resolve(null);
        },
      });
      if (!rec) { mic && mic.classList.remove('rec'); resolve(null); }
    });
    const showScore = r => {
      if (!r) return;
      const prev = scores[idx];
      if (!prev || r.score >= prev.score) scores[idx] = r;
      textBox.classList.remove('blurred');
      textBox.innerHTML = wordsHTML(r.words);
      bindWords();
      resBox.innerHTML = resultHTML(r);
      hint.textContent = r.score >= 75 ? t('Bravo ! Recommence pour fluidifier, ou passe à la suivante.') : t('Les mots soulignés n’ont pas été reconnus : touche-les pour les réécouter, puis recommence.');
      resBox.querySelector('[data-retry]')?.addEventListener('click', go);
      resBox.querySelector('[data-slow]')?.addEventListener('click', () => { rate = 0.7; go(); });
      if (handsFree && r.score >= 75) timer = setTimeout(next, 1500);
      else if (handsFree) timer = setTimeout(go, 2500);
    };
    async function go() {
      clearTimeout(timer);
      stop();
      hint.textContent = t('Écoute bien…');
      await speak(it.en, { gender: it.gender, rate });
      if (!el.isConnected || queue[i] !== idx) return;
      if (!sttSupported) { hint.textContent = t('Répète à voix haute maintenant, puis réécoute pour comparer.'); return; }
      await new Promise(r => setTimeout(r, 150));
      showScore(await listenNow());
    }
    el.querySelector('[data-go]').addEventListener('click', go);
    el.querySelector('[data-listen]').addEventListener('click', () => { stop(); speak(it.en, { gender: it.gender, rate }); });
    el.querySelector('[data-mic]')?.addEventListener('click', async () => { stop(); showScore(await listenNow()); });
    el.querySelectorAll('[data-rate]').forEach(b => b.addEventListener('click', () => { rate = +b.dataset.rate; saveSettings({ shadowRate: rate }); draw(); }));
    el.querySelector('[data-hide]').addEventListener('click', () => { hideText = !hideText; draw(); });
    el.querySelector('[data-free]')?.addEventListener('click', () => { handsFree = !handsFree; draw(); if (handsFree) go(); });
    el.querySelector('[data-prev]').addEventListener('click', () => { cleanup(); i--; draw(); });
    el.querySelector('[data-next]').addEventListener('click', next);
    if (handsFree && !scores[idx]) setTimeout(go, 400);
  }
  function next() {
    cleanup();
    if (i < queue.length - 1) { i++; draw(); } else finish();
  }
  function finish() {
    const done = scores.filter(Boolean);
    const avg = done.length ? Math.round(done.reduce((a, s) => a + s.score, 0) / done.length) : null;
    if (avg != null) saveSettings({ shadowBest: { ...best(), [key]: Math.max(avg, best()[key] || 0) } });
    logActivity({ minutes: Math.max(1, Math.round((Date.now() - started) / 60000)), shadow: done.length });
    const weak = items.map((it, k) => ({ it, k, s: scores[k] })).filter(x => x.s && x.s.score < 75);
    el.innerHTML = `<div class="empty" style="padding-top:48px">
      <div class="eyebrow">${t('Shadowing terminé')}</div>
      <div class="h1">${avg != null ? avg + ' %' : t('Bien joué !')}</div>
      <p class="lead" style="margin:0 auto">${avg != null ? t('{n} phrase(s) notée(s) sur {m}.', { n: done.length, m: items.length }) + ' ' + scoreLabel(avg) + '.' : t('Continue à répéter à voix haute : c’est ce qui ancre la prononciation.')}</p>
      ${weak.length ? `<div class="list" style="text-align:left;margin-top:20px">${weak.slice(0, 8).map(x => `<div class="list-item"><button class="icon-btn small" data-say="${x.k}">${icons.sound}</button><div class="grow small">${esc(x.it.en)}</div>${x.s ? `<span class="tag">${x.s.score}</span>` : ''}</div>`).join('')}</div>` : ''}
      <div class="row wrap" style="justify-content:center;margin-top:24px;gap:10px">
        ${weak.length ? `<button class="btn" data-weak>${t('Retravailler ces phrases ({n})', { n: weak.length })}</button>` : ''}
        <button class="btn ghost" data-again>${t('Tout recommencer')}</button>
        <a class="btn quiet" href="${back}">${t('Retour')}</a>
      </div></div>`;
    el.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => { stop(); const it = items[+b.dataset.say]; speak(it.en, { gender: it.gender, rate }); }));
    el.querySelector('[data-weak]')?.addEventListener('click', () => { queue = weak.map(x => x.k); i = 0; draw(); });
    el.querySelector('[data-again]').addEventListener('click', () => { queue = items.map((_, k) => k); i = 0; draw(); });
  }
  draw();
}

function resultHTML(r) {
  return `<div class="score-card s${scoreToGrade(r.score)}"><div class="score-ring" style="--p:${r.score}"><b>${r.score}</b></div>
    <div class="score-body"><div class="verdict">${scoreLabel(r.score)}</div><div class="tiny muted">${t('J’ai entendu :')} « ${esc(r.heard)} »</div>
    <div class="row wrap" style="gap:8px;margin-top:8px"><button class="btn small" data-retry>${icons.restart} ${t('Recommencer')}</button><button class="btn ghost small" data-slow>🐢 ${t('Plus lentement')}</button></div></div></div>`;
}
