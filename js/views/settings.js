import { state, saveSettings, exportData, importData, resetAll, addPack } from '../store.js';
import { icons } from '../icons.js';
import { esc, download } from '../util.js';
import { todayKey } from '../srs.js';
import { t } from '../i18n.js';
import { toast, confirmModal } from '../ui.js';
import { loadVoices, usVoices, hasUSVoice, speak, stop, sttSupported, ttsSupported } from '../speech.js';
import { buildICS, DAY_SHORT_FR, DAY_SHORT_EN, dayName } from '../schedule.js';

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });

const ORDER = [1, 2, 3, 4, 5, 6, 0];

const toggle = (key, title, desc) => `<div class="setting"><div class="txt"><b>${title}</b><span>${desc}</span></div><div class="ctl"><label class="switch"><input type="checkbox" data-bool="${key}" ${state.settings[key] ? 'checked' : ''}><span></span></label></div></div>`;
const select = (key, title, desc, options) => `<div class="setting"><div class="txt"><b>${title}</b><span>${desc}</span></div><div class="ctl"><select data-sel="${key}">${options.map(([v, l]) => `<option value="${v}" ${String(state.settings[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>`;

export async function render(el) {
  await loadVoices();
  const voices = usVoices();
  const s = state.settings;
  const short = s.lang === 'en' ? DAY_SHORT_EN : DAY_SHORT_FR;
  const voiceOpts = [['', t('Automatique')], ...voices.map(v => [v.name, `${v.name}${v.localService ? '' : ' · ' + t('en ligne')}`])];
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  el.innerHTML = `
    <div class="eyebrow">${t('Préférences')}</div>
    <h1>${t('Paramètres')}</h1>

    <div class="section"><div class="h2">${t('Programme')}</div>
      <div class="card settings-group" style="margin-top:14px">
        <div class="setting"><div class="txt"><b>${t('Jours des séances')}</b><span>${t('Choisis tes trois jours (ou plus). Le premier jour choisi accueille Discover, le deuxième Remember, le troisième Speak.')}</span></div>
          <div class="ctl daypick">${ORDER.map(d => `<button data-day="${d}" class="${s.days.includes(d) ? 'on' : ''}" title="${esc(dayName(d))}" aria-pressed="${s.days.includes(d)}">${short[d]}</button>`).join('')}</div></div>
        ${select('duration', t('Durée des séances'), t('Le nombre d’exercices s’adapte à la durée choisie.'), [10, 15, 20, 25, 30, 40, 45, 60].map(m => [m, m + ' min']))}
        ${select('newPerSession', t('Nouveaux mots par séance'), t('Nombre de mots de la semaine travaillés dans une séance Remember.'), [[8, '8'], [10, '10'], [12, '12'], [15, '15']])}
        ${select('difficulty', t('Niveau de difficulté'), t('Facile : plus de choix multiples et d’indices. Exigeant : réponses écrites sans indice.'), [['easy', t('Facile')], ['normal', t('Normal')], ['hard', t('Exigeant')]])}
      </div>
    </div>

    <div class="section"><div class="h2">${t('Audio')}</div>
      <div class="card settings-group" style="margin-top:14px">
        ${select('voiceSource', t('Voix'), t('Voix naturelles : chaque phrase du programme a été enregistrée avec une voix neuronale américaine. Voix de l’appareil : synthèse vocale du téléphone ou de l’ordinateur (utilisée aussi pour les mots que tu ajoutes toi-même).'), [['recorded', t('Voix naturelles enregistrées')], ['device', t('Voix de l’appareil')]])}
        ${select('rate', t('Vitesse de lecture'), t('0,85× par défaut : un débit naturel mais accessible.'), [[0.75, '0,75×'], [0.85, '0,85×'], [1, '1,0×'], [1.15, '1,15×']])}
        <div class="setting"><div class="txt"><b>${t('Voix féminine de l’appareil')}</b><span>${t('Utilisée pour Emma et les personnages féminins.')}</span></div><div class="ctl row"><select data-sel="voiceA">${voiceOpts.map(([v, l]) => `<option value="${esc(v)}" ${s.voiceA === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="icon-btn" data-test="f" aria-label="${t('Tester')}">${icons.sound}</button></div></div>
        <div class="setting"><div class="txt"><b>${t('Voix masculine de l’appareil')}</b><span>${t('Utilisée pour Jake, Ryan et les personnages masculins.')}</span></div><div class="ctl row"><select data-sel="voiceB">${voiceOpts.map(([v, l]) => `<option value="${esc(v)}" ${s.voiceB === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="icon-btn" data-test="m" aria-label="${t('Tester')}">${icons.sound}</button></div></div>
        <div class="setting"><div class="txt"><span>
          ${!ttsSupported ? t('Ce navigateur ne propose pas de synthèse vocale.') : hasUSVoice() ? t('{n} voix américaine(s) détectée(s) sur cet appareil.', { n: voices.length }) : `<b>${t('Aucune voix américaine détectée.')}</b> `}
          ${t('Les voix viennent de ton appareil : sur iPhone, Réglages → Accessibilité → Contenu énoncé → Voix → Anglais (États-Unis), puis télécharge une voix « améliorée » (ex. Ava, Evan). Sur Windows : Paramètres → Heure et langue → Voix → ajouter Anglais (États-Unis). Sur Android : Paramètres → Synthèse vocale → Google → Installer les données vocales → English (United States). Les voix « Natural » d’Edge et les voix « Google US English » de Chrome sont les plus naturelles (connexion requise).')}
        </span></div></div>
      </div>
    </div>

    <div class="section"><div class="h2">${t('Affichage')}</div>
      <div class="card settings-group" style="margin-top:14px">
        <div class="setting"><div class="txt"><b>${t('Style de l’application')}</b><span>${t('Deux versions avec la même progression : minimaliste (beige) ou colorée. Ouvre l’autre version pour comparer ; tu peux aussi l’ajouter à ton écran d’accueil.')}</span></div>
          <div class="ctl">${document.documentElement.dataset.theme === 'color' ? `<a class="btn ghost small" href="./index.html#/settings">${t('Version minimaliste')}</a>` : `<a class="btn small" href="./couleurs.html#/settings">${t('Version colorée')}</a>`}</div></div>
        ${toggle('showTranslations', t('Afficher les traductions'), t('Traduction française sous les dialogues en Learning Mode.'))}
        ${toggle('highlight', t('Mettre en évidence les mots appris'), t('Soulignement discret des mots de ton dictionnaire dans les dialogues, textes et exercices.'))}
        ${toggle('noHints', t('Mode « Sans indices »'), t('Masque les soulignements et les aides pour tester ta mémoire.'))}
        ${select('lang', t('Langue de l’interface'), t('Les contenus d’apprentissage restent en anglais.'), [['fr', 'Français'], ['en', 'English']])}
      </div>
    </div>


    <div class="section"><div class="h2">${t('Correction de mes phrases')}</div>
      <div class="card settings-group" style="margin-top:14px">
        <div class="setting" style="flex-direction:column;align-items:stretch"><div class="txt"><b>${t('Correction par IA (gratuite)')}</b>
          <span>${t('Avec une clé gratuite Google Gemini, la correction repère toutes les fautes (mots, temps, prépositions, tournures pas naturelles) et explique en français. Sans clé, seul le correcteur de grammaire de base est utilisé.')}</span></div>
          <ol class="small muted" style="margin:10px 0 0 18px;padding:0;line-height:1.6">
            <li>${t('Ouvre')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> ${t('et connecte-toi avec ton compte Google.')}</li>
            <li>${t('Touche « Créer une clé API », ouvre la clé, puis copie-la avec l’icône des deux carrés.')}</li>
            <li>${t('Colle-la ci-dessous et touche « Enregistrer ».')}</li>
          </ol>
          <div class="row" style="margin-top:12px;gap:8px"><input type="password" data-gkey value="${esc(s.geminiKey || '')}" placeholder="AQ… ou AIza…" autocomplete="off" style="flex:1"><button class="btn small" data-gsave>${t('Enregistrer')}</button></div>
          <div class="tiny muted" data-gstate style="margin-top:8px">${s.geminiKey ? t('Clé enregistrée.') + (s.geminiModel ? ' ' + t('Modèle : {m}', { m: esc(s.geminiModel) }) : '') : t('Aucune clé pour l’instant.')}</div>
          <div class="tiny muted" style="margin-top:6px">${t('La clé reste sur cet appareil. Seule la phrase à corriger est envoyée à Google, quand tu touches « Corriger ma phrase ».')}</div>
        </div>
      </div>
    </div>
    <div class="section"><div class="h2">${t('Rappels')}</div>
      <div class="card settings-group" style="margin-top:14px">
        <div class="setting"><div class="txt"><b>${t('Heure de la séance')}</b><span>${t('Une PWA sans serveur ne peut pas envoyer de notifications fiables quand elle est fermée. Alternative gratuite et discrète : ajoute tes séances à ton calendrier (iPhone, Google, Outlook), avec un rappel aux jours choisis.')}</span></div>
          <div class="ctl row"><input type="time" data-time value="${esc(s.reminderTime)}" style="width:130px"><button class="btn ghost small" data-ics>${icons.calendar} ${t('Ajouter au calendrier')}</button></div></div>
      </div>
    </div>

    <div class="section"><div class="h2">${t('Mes données')}</div>
      <div class="card settings-group" style="margin-top:14px">
        <div class="setting"><div class="txt"><b>${t('Sauvegarder ma progression')}</b><span>${t('Télécharge un fichier JSON avec ton dictionnaire, tes révisions et tes réglages. Pense à le faire régulièrement.')}</span></div><div class="ctl"><button class="btn small" data-export>${icons.download} ${t('Exporter')}</button></div></div>
        <div class="setting"><div class="txt"><b>${t('Restaurer une sauvegarde')}</b><span>${t('Remplace les données de cet appareil par celles du fichier (utile pour passer du téléphone à l’ordinateur).')}</span></div><div class="ctl"><label class="btn ghost small">${icons.upload} ${t('Importer')}<input type="file" accept="application/json,.json" data-import hidden></label></div></div>
        <div class="setting"><div class="txt"><b>${t('Ajouter des semaines au programme')}</b><span>${t('Importe un fichier de contenu (semaine 5, 6…) au même format que les semaines existantes.')}</span></div><div class="ctl"><label class="btn ghost small">${icons.plus} ${t('Ajouter')}<input type="file" accept="application/json,.json" data-pack hidden></label></div></div>
        <div class="setting"><div class="txt"><b>${t('Tout réinitialiser')}</b><span>${t('Efface définitivement toutes les données de cet appareil.')}</span></div><div class="ctl"><button class="btn quiet small" data-reset>${icons.trash} ${t('Réinitialiser')}</button></div></div>
      </div>
    </div>

    <div class="section"><div class="h2">${t('Installer l’application')}</div>
      <div class="card stack" style="margin-top:14px">
        ${isStandalone ? `<div>${icons.check} ${t('L’application est installée sur cet appareil.')}</div>` : ''}
        ${deferredPrompt ? `<div><button class="btn" data-install>${icons.download} ${t('Installer sur cet appareil')}</button></div>` : ''}
        <div class="small muted"><b>iPhone / iPad (Safari)</b> : ${t('bouton Partager → « Sur l’écran d’accueil ».')}<br>
        <b>Android (Chrome)</b> : ${t('menu ⋮ → « Installer l’application ».')}<br>
        <b>Mac / PC (Chrome, Edge)</b> : ${t('icône d’installation dans la barre d’adresse.')}<br>
        <b>Mac (Safari)</b> : ${t('Fichier → « Ajouter au Dock ».')}</div>
        <div class="small muted">${t('Une fois ouverte une première fois, l’application fonctionne hors ligne. La dictée vocale peut nécessiter une connexion selon le navigateur.')} ${sttSupported ? '' : t('La dictée n’est pas disponible sur ce navigateur.')}</div>
      </div>
    </div>
    <div class="card soft small" style="margin-top:32px">
      <b>${t('Où sont mes données ?')}</b>
      <div class="muted" style="margin-top:4px">${(navigator.standalone || matchMedia('(display-mode: standalone)').matches) ? t('Ouverte depuis l’icône de l’écran d’accueil') : t('Ouverte dans le navigateur')} · ${esc(location.host)} · ${t('{w} mots, {j} pages de journal, {s} séances faites', { w: state.words.size, j: (state.journal || []).length, s: Object.keys(state.progress.completed || {}).length })}</div>
      <div class="tiny muted" style="margin-top:6px">${t('Sur iPhone, l’icône de l’écran d’accueil et Safari ont chacun leurs propres données, et chaque adresse aussi. Pour passer de l’un à l’autre : « Sauvegarder ma progression » ici, puis « Restaurer » de l’autre côté.')}</div>
    </div>
    <p class="tiny muted" style="margin-top:16px">English 2027 · version 55 · ${t('Données stockées localement (IndexedDB), aucune donnée envoyée à un serveur.')}</p>`;

  el.querySelector('[data-gsave]').addEventListener('click', async () => {
    const v = el.querySelector('[data-gkey]').value.trim();
    const st = el.querySelector('[data-gstate]');
    saveSettings({ geminiKey: v, geminiModel: '' });
    if (!v) { st.textContent = t('Clé supprimée : correction de base uniquement.'); return; }
    const t0 = Date.now();
    const tick = () => { st.textContent = t('Je teste la clé…') + ' ' + Math.round((Date.now() - t0) / 1000) + ' s'; };
    tick();
    const timer = setInterval(tick, 1000);
    try {
      const { pickModel, aiCorrect } = await import('../grammar.js');
      const giveUp = new Promise((_, rej) => setTimeout(() => { const e = new Error('net'); e.detail = 'Google ne répond pas après 40 s'; rej(e); }, 40000));
      await Promise.race([(async () => { await pickModel(true); await aiCorrect('She go to work yesterday.'); })(), giveUp]);
      clearInterval(timer);
      st.textContent = t('Ça marche ! Correction par IA activée.') + ' ' + t('Modèle : {m}', { m: state.settings.geminiModel });
    } catch (e) {
      clearInterval(timer);
      st.textContent = (e.message === 'key' ? t('Cette clé ne fonctionne pas. Vérifie que tu l’as copiée en entier.') : e.message === 'rate' ? t('Clé valide, mais la limite gratuite est atteinte pour l’instant. Réessaie plus tard.') : t('Impossible de joindre Google pour le moment. Vérifie ta connexion et réessaie.')) + (e.detail ? ` (${t('détail')} : ${e.detail.slice(0, 160)})` : '');
    }
  });
  el.querySelectorAll('[data-bool]').forEach(i => i.addEventListener('change', () => { saveSettings({ [i.dataset.bool]: i.checked }); toast(t('Réglage enregistré')); }));
  el.querySelectorAll('[data-sel]').forEach(sel => sel.addEventListener('change', () => {
    const k = sel.dataset.sel;
    const v = ['duration', 'newPerSession', 'rate'].includes(k) ? +sel.value : sel.value;
    saveSettings({ [k]: v });
    if (k === 'lang') { document.documentElement.lang = v; window.__rerenderShell(); return; }
    toast(t('Réglage enregistré'));
  }));
  el.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
    const d = +b.dataset.day;
    let days = state.settings.days.includes(d) ? state.settings.days.filter(x => x !== d) : [...state.settings.days, d];
    if (!days.length) { toast(t('Garde au moins un jour.')); return; }
    days = ORDER.filter(x => days.includes(x));
    saveSettings({ days, weeklyGoal: Math.max(1, Math.min(days.length, 7)) });
    b.classList.toggle('on', days.includes(d)); b.setAttribute('aria-pressed', days.includes(d));
  }));
  el.querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () => { stop(); speak(b.dataset.test === 'm' ? "Hi, I'm Jake. Nice to meet you!" : "Hi, I'm Emma. How's it going?", { gender: b.dataset.test, device: true }); }));
  el.querySelector('[data-time]').addEventListener('change', e => saveSettings({ reminderTime: e.target.value }));
  el.querySelector('[data-ics]').addEventListener('click', () => { download('english-2027-seances.ics', buildICS(), 'text/calendar'); toast(t('Ouvre le fichier téléchargé pour l’ajouter à ton calendrier.')); });
  el.querySelector('[data-export]').addEventListener('click', () => { download(`english-2027-sauvegarde-${todayKey()}.json`, exportData()); toast(t('Sauvegarde téléchargée')); });
  el.querySelector('[data-import]').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    if (!(await confirmModal(t('Restaurer cette sauvegarde ?'), t('Les données actuelles de cet appareil seront remplacées.'), t('Restaurer')))) return;
    try { await importData(await file.text()); toast(t('Sauvegarde restaurée')); window.__rerenderShell(); }
    catch (err) { toast(t('Fichier invalide : ') + err.message); }
  });
  el.querySelector('[data-pack]').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const pack = JSON.parse(await file.text());
      const list = Array.isArray(pack) ? pack : [pack];
      list.forEach(p => {
        if (!p.week || !p.discover || !p.remember || !p.speak || !Array.isArray(p.discover.vocab)) throw new Error(t('format de semaine incomplet'));
        addPack(p);
      });
      toast(t('{n} semaine(s) ajoutée(s) au programme', { n: list.length }));
    } catch (err) { toast(t('Fichier invalide : ') + err.message); }
  });
  el.querySelector('[data-reset]').addEventListener('click', async () => {
    if (!(await confirmModal(t('Tout effacer ?'), t('Ton dictionnaire, tes révisions et ta progression seront supprimés de cet appareil. Exporte une sauvegarde avant si besoin.'), t('Tout effacer')))) return;
    await resetAll(); location.hash = '#/welcome'; window.__rerenderShell();
  });
  el.querySelector('[data-install]')?.addEventListener('click', async () => { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; render(el); });
}
