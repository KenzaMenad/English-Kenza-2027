import { state, saveSettings } from '../store.js';
import { PLACEMENT, estimate, LEVELS, SKILLS } from '../content/placement.js';
import { icons } from '../icons.js';
import { esc, shuffle, norm } from '../util.js';
import { t } from '../i18n.js';
import { speak, stop } from '../speech.js';
import { todayKey } from '../srs.js';

export function render(el, params, name) {
  const first = name === 'welcome';
  el.innerHTML = `
    <div style="padding-top:32px">
      <div class="eyebrow">${first ? t('Bienvenue') : t('Test de positionnement')}</div>
      <h1>${first ? 'Welcome to <em class="serif italic">English 2027</em>.' : t('Évaluer mon niveau')}</h1>
      <p class="lead">${t('Avant de commencer, un test de positionnement d’environ 10 minutes estime ton niveau selon le CECRL (A1 à C2), compétence par compétence : vocabulaire, grammaire, compréhension écrite, construction de phrases et compréhension orale.')}</p>
      <div class="notice" style="margin-top:24px">${t('Ce n’est pas une certification officielle : c’est un repère pour adapter la difficulté. Tu ne le passes qu’une fois ; tu pourras le refaire plus tard depuis « Ma progression ».')}</div>
      <label class="field" style="margin-top:28px;max-width:360px">${t('Ton prénom (facultatif)')}<input type="text" data-name value="${esc(state.settings.name || '')}" autocomplete="given-name"></label>
      <div class="row wrap" style="margin-top:28px">
        <button class="btn" data-start>${t('Commencer le test')} ${icons.arrow}</button>
        ${first ? `<button class="btn ghost" data-skip>${t('Passer pour l’instant')}</button>` : `<a class="btn ghost" href="#/progress">${t('Annuler')}</a>`}
      </div>
    </div>`;
  const saveName = () => { const v = el.querySelector('[data-name]').value.trim(); saveSettings({ name: v }); };
  el.querySelector('[data-skip]')?.addEventListener('click', () => { saveName(); saveSettings({ placementSkipped: true }); location.hash = '#/'; });
  el.querySelector('[data-start]').addEventListener('click', () => { saveName(); runTest(el); });
  return () => stop();
}

function runTest(el) {
  const order = PLACEMENT.map((q, i) => i);
  const answers = {};
  let pos = 0;
  const next = () => {
    if (pos >= order.length) return finish();
    const i = order[pos];
    const q = PLACEMENT[i];
    const pct = Math.round(pos / order.length * 100);
    el.innerHTML = `<div class="session-head"><a class="icon-btn" href="#/" aria-label="${t('Quitter')}">${icons.close}</a><div class="progress"><i style="width:${pct}%"></i></div><span class="small muted">${pos + 1} / ${order.length}</span></div>
      <div class="eyebrow">${t(SKILLS[q.skill])}</div>
      <div class="exercise" style="margin-top:16px"></div>`;
    const ex = el.querySelector('.exercise');
    const answer = ok => { answers[i] = ok; pos++; next(); };
    if (q.build) {
      const toks = q.tiles || q.build.replace(/[.?!]$/, '').split(' ');
      const end = /[.?!]$/.test(q.build) ? q.build.slice(-1) : '';
      ex.innerHTML = `<div class="prompt-label">${t('Construis la phrase')}</div><div class="small muted">${esc(q.fr)}</div>
        <div class="tiles target"></div><div class="tiles source">${shuffle(toks).map(tk => `<button class="tile">${esc(tk)}</button>`).join('')}</div>
        <div class="row"><button class="btn" data-ok disabled>${t('Valider')}</button><button class="btn quiet small" data-skip>${t('Je ne sais pas')}</button></div>`;
      const tgt = ex.querySelector('.target'), src = ex.querySelector('.source'), ok = ex.querySelector('[data-ok]');
      ex.addEventListener('click', e => { const tile = e.target.closest('.tile'); if (!tile) return; (tile.parentElement === src ? tgt : src).appendChild(tile); ok.disabled = src.children.length > 0; });
      ok.addEventListener('click', () => answer(norm([...tgt.children].map(c => c.textContent).join(' ') + end) === norm(q.build)));
      ex.querySelector('[data-skip]').addEventListener('click', () => answer(false));
      return;
    }
    const opts = shuffle(q.options.map((o, k) => ({ o, k })));
    ex.innerHTML = `
      ${q.text ? `<div class="card" style="font-size:16px;line-height:1.7">${esc(q.text)}</div>` : ''}
      ${q.audio ? `<div class="row"><button class="icon-btn large solid" data-play aria-label="${t('Écouter')}">${icons.sound}</button><span class="small muted">${t('Écoute l’enregistrement (tu peux le réécouter).')}</span></div>` : ''}
      <div class="prompt sentence">${esc(q.q)}</div>
      <div class="choices">${opts.map(x => `<button class="choice" data-k="${x.k}">${esc(x.o)}</button>`).join('')}</div>
      <div><button class="btn quiet small" data-skip>${t('Je ne sais pas')}</button></div>`;
    if (q.audio) {
      const play = () => { stop(); speak(q.audio, { gender: q.level % 2 ? 'f' : 'm', rate: 0.9 }); };
      ex.querySelector('[data-play]').addEventListener('click', play);
      setTimeout(play, 300);
    }
    ex.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => answer(+b.dataset.k === q.a)));
    ex.querySelector('[data-skip]').addEventListener('click', () => answer(false));
  };
  const finish = () => {
    stop();
    const res = estimate(answers);
    const result = { ...res, date: todayKey() };
    const difficulty = res.overall <= 2 ? 'easy' : res.overall >= 5 ? 'hard' : 'normal';
    saveSettings({ placement: result, difficulty });
    el.innerHTML = `<div style="padding-top:32px">
      <div class="eyebrow">${t('Résultat du test')}</div>
      <div class="row" style="align-items:baseline;gap:20px"><div class="serif" style="font-size:96px;line-height:1">${LEVELS[res.overall]}</div><div class="muted">${t('niveau global estimé')}</div></div>
      <p class="lead">${levelText(res.overall)}</p>
      <div class="card section" style="margin-top:28px">${Object.entries(res.skills).map(([k, v]) => `<div class="setting"><div class="txt"><b>${t(SKILLS[k])}</b></div><div class="serif" style="font-size:28px">${LEVELS[v]}</div></div>`).join('')}</div>
      <p class="small muted" style="margin-top:16px">${t('L’expression orale n’est pas évaluée par ce test : c’est justement ce que l’application va t’aider à développer. La difficulté des exercices a été réglée sur « {d} » (modifiable dans les Paramètres).', { d: t({ easy: 'Facile', normal: 'Normal', hard: 'Exigeant' }[difficulty]) })}</p>
      <div class="row" style="margin-top:28px"><a class="btn" href="#/">${t('Découvrir mon programme')} ${icons.arrow}</a></div>
    </div>`;
  };
  next();
}

function levelText(l) {
  return t([
    '', 'Tu poses les bases. Le programme t’aidera à acquérir rapidement les expressions essentielles du quotidien.',
    'Tu poses les bases. Le programme t’aidera à acquérir rapidement les expressions essentielles du quotidien.',
    'Tu te débrouilles dans les situations simples. Objectif : enrichir ton vocabulaire et oser parler davantage.',
    'Tu comprends l’essentiel. Objectif : transformer ce que tu comprends en mots que tu utilises spontanément.',
    'Tu as un bon niveau de compréhension. Objectif : gagner en naturel, en nuances et en fluidité à l’oral.',
    'Tu as un niveau avancé. Objectif : affiner les nuances et parler avec aisance dans toutes les situations.',
    'Niveau très avancé. Objectif : entretenir et affiner ton anglais au quotidien.',
  ][l]);
}
