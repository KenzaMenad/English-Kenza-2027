// Chat avec l'IA : on discute par écrit (ou au micro) avec Jake, un ami américain.
// Chaque message est corrigé et reformulé de façon naturelle, puis la conversation peut être réécoutée.
import { state, saveChat, deleteChat, addWord, wordId } from '../store.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t } from '../i18n.js';
import { speak, stop, sttSupported, listen } from '../speech.js';
import { highlightHTML } from '../highlight.js';
import { toast } from '../ui.js';
import { currentWeek } from '../content/index.js';
import { hasAI, aiChatOpen, aiChatTurn, naturalDialogue, hasNaturalDialogue } from '../grammar.js';

const TOPICS = [
  { k: 'free', fr: 'Discussion libre', en: 'a casual chat between friends about everyday life', open: ["Hey! How's your day going so far?", 'Salut ! Ta journée se passe bien pour l’instant ?'] },
  { k: 'weekend', fr: 'Mon week-end', en: 'what she did last weekend or plans for next weekend', open: ['Hey! So, how was your weekend? Did you do anything fun?', 'Salut ! Alors, ton week-end ? Tu as fait un truc sympa ?'] },
  { k: 'work', fr: 'Le travail', en: 'her job, her day at work, her colleagues', open: ['Hey! How are things at work these days? Busy week?', 'Salut ! Comment ça se passe au travail en ce moment ? Semaine chargée ?'] },
  { k: 'cafe', fr: 'Au café (je commande)', en: 'role-play: Jake is a barista in a coffee shop in New York and she orders', open: ["Hi there! What can I get started for you today?", 'Bonjour ! Qu’est-ce que je vous prépare aujourd’hui ?'] },
  { k: 'travel', fr: 'Voyages', en: 'travel: trips she took, places she wants to visit in the US', open: ["So, I heard you love traveling! What's the best trip you've ever taken?", 'Il paraît que tu adores voyager ! C’est quoi le meilleur voyage que tu aies fait ?'] },
  { k: 'food', fr: 'Cuisine et restos', en: 'food, cooking, favorite restaurants', open: ["Okay, important question: what's your go-to comfort food?", 'Bon, question importante : c’est quoi ton plat réconfortant préféré ?'] },
  { k: 'interview', fr: 'Entretien d’embauche', en: 'role-play: Jake is a friendly recruiter interviewing her for a job in an American company', open: ["Thanks for coming in today! So, tell me a little bit about yourself.", 'Merci d’être venue aujourd’hui ! Alors, parlez-moi un peu de vous.'] },
  { k: 'plans', fr: 'Organiser une sortie', en: 'making plans together for this week: where, when, what to do', open: ['Hey, are you free this week? We should hang out!', 'Hé, tu es libre cette semaine ? On devrait se voir !'] },
];

const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDate = ts => new Date(ts).toLocaleDateString(state.settings.lang === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' });
// Pour la réécoute : sa phrase est lue dans sa version naturelle (c'est celle qu'on veut retenir).
const spoken = m => m.role === 'ai' ? m.text : (m.natural || m.corrected || m.text);
const voiceOf = m => m.role === 'ai' ? 'm' : 'f';

export function render(el, params) {
  stop();
  if (params[0]) {
    const chat = (state.chats || []).find(c => c.id === params[0]);
    if (chat) return conversation(el, chat);
  }
  return index(el);
}

function index(el) {
  const chats = state.chats || [];
  el.innerHTML = `
    <a class="small muted" href="#/oral">← ${t('Expression orale')}</a>
    <div class="eyebrow" style="margin-top:16px">${t('Parler')}</div>
    <h1>${t('Chat avec l’IA')}</h1>
    <p class="lead">${t('Discute avec Jake, un ami américain. Chaque message est corrigé et reformulé comme le dirait un natif. Ensuite, tu peux réécouter toute la conversation.')}</p>
    ${!hasAI() ? `<div class="notice" style="margin-top:20px">${t('Le chat a besoin de ta clé IA gratuite (Google Gemini).')} <a href="#/settings">${t('Ajouter ma clé dans Paramètres')}</a></div>` : ''}
    <div class="section">
      <div class="section-head"><div class="h2">${t('Nouvelle conversation')}</div></div>
      <div class="row wrap" style="gap:8px">${TOPICS.map(x => `<button class="chip" data-topic="${x.k}" ${hasAI() ? '' : 'disabled'}>${esc(t(x.fr))}</button>`).join('')}</div>
      <form class="row" data-custom style="margin-top:12px;gap:8px">
        <input type="text" name="topic" placeholder="${t('Ou ton sujet : chez le médecin…')}" style="flex:1" ${hasAI() ? '' : 'disabled'}>
        <button class="btn small" type="submit" ${hasAI() ? '' : 'disabled'}>${t('Commencer')}</button>
      </form>
    </div>
    ${chats.length ? `<div class="section"><div class="section-head"><div class="h2">${t('Mes conversations')}</div></div>
      <div class="list">${chats.map(c => `<div class="list-item"><a class="grow" href="#/chat/${c.id}" style="text-decoration:none;color:inherit"><div class="title">${esc(c.title)}</div>
        <div class="sub">${fmtDate(c.updated || c.d)} · ${c.msgs.filter(m => m.role === 'me').length} ${t('messages')}${c.msgs.some(m => m.role === 'me' && !m.ok && m.checked) ? ` · ${c.msgs.filter(m => m.role === 'me' && !m.ok && m.checked).length} ${t('corrigés')}` : ''}</div></a>
        <button class="icon-btn small" data-del="${c.id}" aria-label="${t('Supprimer')}">${icons.trash || '×'}</button></div>`).join('')}</div></div>` : ''}`;

  const start = async (topicEn, title, opener) => {
    const chat = { id: newId(), d: Date.now(), title, topic: topicEn, msgs: [] };
    if (opener) {
      chat.msgs.push({ role: 'ai', text: opener[0], fr: opener[1] });
    } else {
      el.querySelector('[data-custom] button').textContent = t('Un instant…');
      try { const r = await aiChatOpen(topicEn); chat.msgs.push({ role: 'ai', text: r.reply, fr: r.replyFr }); }
      catch (e) { toast(errText(e)); el.querySelector('[data-custom] button').textContent = t('Commencer'); return; }
    }
    saveChat(chat);
    location.hash = '#/chat/' + chat.id;
  };
  el.querySelectorAll('[data-topic]').forEach(b => b.addEventListener('click', () => {
    const x = TOPICS.find(y => y.k === b.dataset.topic);
    start(x.en, t(x.fr), [x.open[0], x.open[1]]);
  }));
  el.querySelector('[data-custom]').addEventListener('submit', e => {
    e.preventDefault();
    const v = e.target.topic.value.trim();
    if (v) start(v, v.length > 40 ? v.slice(0, 40) + '…' : v, null);
  });
  el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
    if (!confirm(t('Supprimer cette conversation ?'))) return;
    deleteChat(b.dataset.del); index(el);
  }));
}

const errText = e => e.message === 'key' ? t('La clé Gemini ne fonctionne pas (Paramètres → Correction).')
  : e.message === 'rate' ? t('Limite gratuite de l’IA atteinte pour le moment. Réessaie dans une minute.')
  : e.message === 'net' ? t('Pas de connexion : le chat a besoin d’Internet.')
  : t('L’IA ne répond pas. Réessaie dans un instant.');

function correctionHTML(m, i) {
  if (!m.checked) return '';
  if (m.ok && (!m.natural || m.natural.trim().toLowerCase() === m.text.trim().toLowerCase())) {
    return `<div class="chat-corr ok">${icons.check} ${t('Parfait, c’est naturel !')}</div>`;
  }
  return `<div class="chat-corr ${m.ok ? 'ok' : 'ko'}">
    ${m.ok ? `<div class="tiny">${icons.check} ${t('Correct !')}</div>` : ''}
    ${!m.ok && m.errors && m.errors.length ? `<ul class="corr-list">${m.errors.map(e => `<li>${e.wrong ? `<b>${esc(e.wrong)}</b> → ` : ''}<b class="corr-fix">${esc(e.right || '')}</b>${e.why ? `<div class="tiny muted">${esc(e.why)}</div>` : ''}</li>`).join('')}</ul>` : ''}
    ${!m.ok && m.corrected && m.corrected !== m.text ? `<div class="tiny muted">${t('Phrase corrigée :')}</div><div class="row" style="gap:6px;align-items:center"><div class="grow en">${highlightHTML(m.corrected, { tapAll: true })}</div><button class="icon-btn small" data-say-txt="${esc(m.corrected)}" data-g="f" aria-label="${t('Écouter')}">${icons.sound}</button></div>` : ''}
    ${m.natural && m.natural !== m.corrected ? `<div class="tiny muted" style="margin-top:6px">✨ ${t('Plus naturel :')}</div><div class="row" style="gap:6px;align-items:center"><div class="grow natural en">${highlightHTML(m.natural, { tapAll: true })}</div><button class="icon-btn small" data-say-txt="${esc(m.natural)}" data-g="f" aria-label="${t('Écouter')}">${icons.sound}</button></div>` : ''}
    ${m.expressions && m.expressions.length ? `<div class="row wrap" style="gap:6px;margin-top:8px">${m.expressions.map((x, k) => `<button class="chip small" data-addexp="${i}:${k}">＋ ${esc(x.en)}</button>`).join('')}</div>` : ''}
  </div>`;
}

function conversation(el, chat) {
  let rec = null, busy = false, playing = false, showFr = false;

  const bubble = (m, i) => m.role === 'ai'
    ? `<div class="line left" data-i="${i}"><span class="avatar av-l" aria-hidden="true">J</span><div class="msg"><div class="bubble-row">
        <div class="bubble-msg"><div class="en">${highlightHTML(m.text, { tapAll: true })}</div>${m.fr ? `<div class="fr">${esc(m.fr)}</div>` : ''}</div>
        <div class="line-tools"><button class="icon-btn small" data-say-i="${i}" aria-label="${t('Écouter')}">${icons.sound}</button></div></div></div></div>`
    : `<div class="line right" data-i="${i}"><div class="msg"><div class="bubble-row">
        <div class="bubble-msg"><div class="en">${highlightHTML(m.text, { tapAll: true })}</div></div></div>${correctionHTML(m, i)}</div></div>`;

  function draw() {
    el.innerHTML = `
      <div class="row between" style="align-items:center;gap:8px">
        <a class="small muted" href="#/chat">← ${t('Mes conversations')}</a>
        <div class="row" style="gap:6px">
          <button class="chip ${showFr ? 'on' : ''}" data-fr>FR</button>
          <button class="btn small" data-play ${chat.msgs.length > 1 ? '' : 'disabled'}>${playing ? icons.pause : icons.play} ${playing ? t('Pause') : t('Écouter la conversation')}</button>
        </div>
      </div>
      <h1 style="margin-top:12px;font-size:30px">${esc(chat.title)}</h1>
      <div class="tiny muted" data-play-note></div>
      <div class="dialogue chatlog ${showFr ? '' : 'hide-fr'}" style="margin-top:16px">${chat.msgs.map(bubble).join('')}
        <div class="line left typing" ${busy ? '' : 'hidden'}><span class="avatar av-l">J</span><div class="msg"><div class="bubble-msg"><span class="dots"><i></i><i></i><i></i></span></div></div></div>
      </div>
      <form class="chat-compose" data-send>
        <textarea name="msg" rows="1" class="say-box" placeholder="${t('Ta réponse en anglais…')}" ${busy ? 'disabled' : ''}></textarea>
        ${sttSupported ? `<button class="icon-btn mic" type="button" data-mic aria-label="${t('Dicter en anglais')}">${icons.mic}</button>` : ''}
        <button class="btn" type="submit" ${busy ? 'disabled' : ''}>${t('Envoyer')}</button>
      </form>
      <div class="tiny muted" data-hint style="margin-top:6px">${t('Pas de stress : écris comme tu peux, même avec des mots en français. Jake te répond et te montre la version naturelle.')}</div>`;
    bind();
  }

  function bind() {
    const field = el.querySelector('[name=msg]');
    const hint = el.querySelector('[data-hint]');
    const grow = () => { field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight + 2, 240) + 'px'; };
    field.addEventListener('input', grow);
    field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); field.form.requestSubmit(); } });
    el.querySelector('[data-send]').addEventListener('submit', e => { e.preventDefault(); if (rec) rec.stop(); send(field.value); });
    el.querySelector('[data-fr]').addEventListener('click', () => { showFr = !showFr; el.querySelector('.chatlog').classList.toggle('hide-fr', !showFr); el.querySelector('[data-fr]').classList.toggle('on', showFr); });
    el.querySelector('[data-play]').addEventListener('click', playAll);
    el.querySelectorAll('[data-say-i]').forEach(b => b.addEventListener('click', () => { stopPlay(); speak(chat.msgs[+b.dataset.sayI].text, { gender: 'm' }); }));
    el.querySelectorAll('[data-say-txt]').forEach(b => b.addEventListener('click', () => { stopPlay(); speak(b.dataset.sayTxt, { gender: b.dataset.g || 'f' }); }));
    el.querySelectorAll('[data-addexp]').forEach(b => b.addEventListener('click', () => {
      const [i, k] = b.dataset.addexp.split(':').map(Number);
      const x = chat.msgs[i].expressions[k];
      if (state.words.has(wordId(x.en))) { toast(t('Déjà dans ton vocabulaire')); return; }
      addWord({ en: x.en, fr: x.fr || '', ex: chat.msgs[i].natural || '', week: currentWeek() }, 'chat');
      b.disabled = true; b.textContent = '✓ ' + x.en;
      toast(t('Ajouté dans Vocabulaire → Semaine {n}', { n: currentWeek() }));
    }));
    const mic = el.querySelector('[data-mic]');
    if (mic) mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      stopPlay();
      const base = field.value.trim() ? field.value.trim() + ' ' : '';
      let heard = '';
      mic.classList.add('rec');
      hint.textContent = t('Je t’écoute… parle en anglais, puis touche à nouveau le micro.');
      rec = listen({
        lang: 'en-US', continuous: true,
        onInterim: txt => { heard = txt; field.value = base + txt; grow(); },
        onFinal: txt => { if (txt) heard = txt; },
        onEnd: () => { mic.classList.remove('rec'); rec = null; field.value = (base + heard).trim(); grow(); hint.textContent = heard ? t('Vérifie le texte, puis touche « Envoyer ».') : t('Je n’ai rien entendu. Réessaie ou écris ta réponse.'); },
        onError: err => { if (err === 'no-speech' || err === 'aborted') return; mic.classList.remove('rec'); rec = null; hint.textContent = err === 'not-allowed' ? t('Micro refusé : autorise-le dans les réglages du navigateur, ou écris ta phrase.') : t('La dictée n’a pas fonctionné. Écris ta réponse.'); },
      });
    });
    const last = el.querySelector('.chatlog .line:last-of-type:not([hidden])');
    if (chat.msgs.length > 1) (el.querySelector('.typing:not([hidden])') || el.querySelectorAll('.chatlog .line')[chat.msgs.length - 1] || last)?.scrollIntoView({ block: 'center' });
  }

  async function send(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    stopPlay();
    const msg = { role: 'me', text };
    const history = chat.msgs.slice();
    chat.msgs.push(msg);
    busy = true; draw();
    try {
      const r = await aiChatTurn(history, text, chat.topic);
      Object.assign(msg, { checked: true, ok: r.ok, corrected: r.corrected, natural: r.natural, errors: r.errors, expressions: r.expressions });
      if (r.reply) chat.msgs.push({ role: 'ai', text: r.reply, fr: r.replyFr });
      saveChat(chat);
      busy = false; draw();
    } catch (e) {
      chat.msgs.pop();
      busy = false; draw();
      el.querySelector('[name=msg]').value = text;
      el.querySelector('[data-hint]').textContent = errText(e);
    }
  }

  // Réécoute : Jake (voix d'homme) et toi (voix de femme, dans ta version naturelle), réplique après réplique.
  let playToken = 0;
  function stopPlay() { if (playing) { playing = false; playToken++; stop(); el.querySelectorAll('.line.current').forEach(x => x.classList.remove('current')); const b = el.querySelector('[data-play]'); if (b) b.innerHTML = `${icons.play} ${t('Écouter la conversation')}`; } }
  async function playAll() {
    if (playing) { stopPlay(); return; }
    playing = true;
    const token = ++playToken;
    const btn = el.querySelector('[data-play]');
    btn.innerHTML = `${icons.pause} ${t('Pause')}`;
    const note = el.querySelector('[data-play-note]');
    const lines = chat.msgs.map(m => ({ text: spoken(m), gender: voiceOf(m) }));
    // Voix naturelles : UNE seule requête pour toute la conversation (quota gratuit très limité).
    if (hasAI() && state.settings.naturalVoice !== false && lines.length > 1 && !(await hasNaturalDialogue(lines).catch(() => false))) {
      note.textContent = t('Je prépare les voix naturelles de la conversation…');
      try { await naturalDialogue(lines); note.textContent = ''; }
      catch (e) { note.textContent = e.message === 'rate' ? t('Limite gratuite de Google atteinte pour la voix : lecture avec la voix du téléphone.') : ''; }
      if (token !== playToken) return;
    }
    const nat = await hasNaturalDialogue(lines).catch(() => false);
    for (let i = 0; i < lines.length; i++) {
      if (token !== playToken) return;
      el.querySelectorAll('.line.current').forEach(x => x.classList.remove('current'));
      const row = el.querySelector(`.chatlog .line[data-i="${i}"]`);
      if (row) { row.classList.add('current'); row.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      await speak(lines[i].text, { gender: lines[i].gender, device: !nat && !!state.settings.geminiKey });
      await new Promise(r => setTimeout(r, 350));
    }
    if (token === playToken) stopPlay();
  }

  draw();
  return () => { playToken++; if (rec) try { rec.stop(); } catch (e) { /* */ } stop(); };
}
