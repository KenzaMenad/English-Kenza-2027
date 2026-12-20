# English 2027

Application personnelle (PWA) pour passer d'un anglais passif à un anglais actif.
Aucune dépendance, aucun serveur, aucun abonnement : HTML, CSS et JavaScript modernes (modules ES).
Les données restent sur l'appareil (IndexedDB) et s'exportent en JSON.

## Technologies
- **Interface** : HTML/CSS/JS sans framework ni étape de compilation (facile à maintenir : on édite un fichier, c'est en ligne).
- **Stockage** : IndexedDB (dictionnaire, révisions, progression, réglages) + export/import JSON.
- **Hors ligne** : service worker (`sw.js`) qui met toute l'application en cache.
- **Audio** : Web Speech API (`speechSynthesis`, voix en-US de l'appareil), lecture phrase par phrase.
- **Micro** : Web Speech API (`SpeechRecognition`, en-US) si le navigateur la propose, sinon réponse écrite.

## Mettre en ligne (gratuit, une seule fois)
Une PWA doit être servie en HTTPS pour être installable. Deux options gratuites :
1. **Netlify Drop** : créer un compte gratuit sur netlify.com, ouvrir https://app.netlify.com/drop et glisser le dossier `english-2027`. Netlify donne une adresse https://….netlify.app.
2. **GitHub Pages** : dépôt public contenant ces fichiers → Settings → Pages → branche `main`, dossier `/`.

Pour mettre à jour : remplacer les fichiers, puis changer `VERSION` dans `sw.js` (ex. `english2027-v2`) pour que les appareils récupèrent la nouvelle version.

## Installer sur ses appareils
- **iPhone / iPad (Safari)** : ouvrir l'adresse → Partager → « Sur l'écran d'accueil ».
- **Android (Chrome)** : menu ⋮ → « Installer l'application ».
- **Mac / PC (Chrome ou Edge)** : icône d'installation à droite de la barre d'adresse. **Safari Mac** : Fichier → « Ajouter au Dock ».

Chaque appareil a ses propres données : pour passer de l'un à l'autre, Paramètres → Exporter, puis Importer sur l'autre appareil.

## Tester en local
`python3 -m http.server 8080` dans ce dossier, puis ouvrir http://localhost:8080 (ouvrir `index.html` directement ne fonctionne pas : les modules ES exigent un serveur).

## Limites connues (honnêtes)
- **Synchronisation audio** : phrase par phrase, exacte (chaque réplique est une lecture séparée). Pas de synchronisation mot à mot.
- **Voix** : elles dépendent de l'appareil. Les meilleures : voix « améliorées » iOS/macOS (Ava, Evan, Samantha…), voix « Natural » d'Edge, « Google US English » de Chrome. Si aucune voix en-US n'est installée, une autre voix anglaise est utilisée (voir Paramètres → Audio).
- **Dictée** : Chrome et Edge envoient l'audio à leur service de reconnaissance (connexion requise) ; Safari fonctionne aussi. Firefox ne la propose pas : réponse écrite.
- **Notifications** : pas de notifications push sans serveur. Remplacement : export `.ics` des séances vers le calendrier (Paramètres → Rappels).
- **« How do I say this in English? »** : bibliothèque hors ligne de formulations du quotidien ; pour une phrase hors bibliothèque, liens vers DeepL, Reverso Context et Google Traduction (gratuits, en ligne).

## Ajouter des semaines (5 à 52)
Paramètres → « Ajouter des semaines au programme » accepte un fichier JSON contenant une semaine (ou un tableau de semaines) au format de `js/content/week1.js` :
`{ week, level, theme, focus, discover: { id, title, situation, speakers, lines[], vocab[] }, remember: { id, title, story, translate[], reformulate[], context[] }, speak: { id, title, build[], quick[], questions[], opinion[], scenario } }`.
Dans `vocab[].ex`, le mot cible est entre crochets : `"Let's [catch up] soon."` (sert aux phrases à trous).
Les ids de séance doivent suivre le modèle `w5-discover`, `w5-remember`, `w5-speak`.

## Structure
```
index.html, manifest.webmanifest, sw.js
css/app.css                 design (palette ivoire, beige, taupe, noir doux)
js/app.js                   navigation
js/store.js, js/db.js       données locales
js/srs.js                   répétition espacée (J+1, 3, 7, 14, 30, adaptatif)
js/highlight.js             reconnaissance des mots du dictionnaire dans les textes
js/speech.js                voix et micro
js/exercises.js             12 types d'exercices
js/views/*.js               écrans
js/content/*.js             semaines 1-4, phrasebook, test de niveau
```

## Voix enregistrées

Toutes les phrases du programme (dialogues, vocabulaire, exemples, exercices, phrasebook, test) sont pré-enregistrées
en MP3 dans `audio/` avec **Kokoro** (modèle de synthèse neuronale open source, licence Apache 2.0) :
voix `af_heart` (Emma), `af_bella` (Maria, Sarah, serveuse), `am_fenrir` (Jake), `am_liam` (Ryan) ; modèle complet (non quantifié) ; les questions passent par `tools/intonation.py` (montée finale des questions fermées, analyse/resynthèse WORLD, paquet `pyworld`).
`audio/index.json` associe « genre|phrase normalisée » au fichier. Si une phrase n'a pas d'enregistrement
(mot ajouté à la main, semaine importée), l'app utilise la synthèse vocale de l'appareil.
Paramètres → Audio → Voix permet de choisir la voix de l'appareil à la place.

Pour enregistrer de nouvelles semaines : `node tools/collect-phrases.mjs . > phrases.json`, puis
`python tools/make-audio.py audio phrases.json` (paquets `kokoro-onnx soundfile numpy`, ffmpeg, et les fichiers
`kokoro-v1.0.onnx` et `voices-v1.0.bin` des releases GitHub de thewh1teagle/kokoro-onnx).

## Apprendre plus vite (v3)

- **Shadowing avec enregistrement** (`js/recorder.js`) : on s'enregistre et on compare sa voix au modèle (rien ne quitte l'appareil).
- **Réflexes chronométrés** (exercice `timed`) : une phrase en français, quelques secondes pour la dire en anglais.
- **Révision express** (`#/express`) : 5 minutes par jour, série de jours d'affilée.
- **Mes phrases** (exercices `mine` et `mine-recall`) : une phrase personnelle par mot, qui revient en révision.
- **Mode écoute** (`#/listen`) : un MP3 par semaine (`audio/podcast-wN-*.mp3`, minutage dans `audio/podcasts.json`),
  généré par `tools/make-podcast.py` (voix française `ff_siwis` pour les traductions).
- **Semaines 5 à 8** : `js/content/week5.js` … `week8.js`.

Nouvelle semaine : ajouter `js/content/weekN.js` et l'importer dans `js/content/index.js`, ajouter ses images dans
`js/illustrations.js` (SCENES), puis `node tools/collect-phrases.mjs . > phrases.json`,
`python tools/make-audio.py audio phrases.json`, `node tools/podcast-weeks.mjs . N > weeks.json`,
`python tools/make-podcast.py . weeks.json <dossier du modèle>`.

## Notation et correction
- `js/pronounce.js` : note la prononciation (reconnaissance vocale du navigateur, comparaison mot à mot). Sur iPhone, il faut Siri et Dictée activés.
- `js/grammar.js` : bouton « Corriger ma phrase » via l'API gratuite LanguageTool (api.languagetool.org). Seule la phrase est envoyée, au moment du clic.

## Licence

Tous droits réservés. Voir [LICENSE](LICENSE). Aucune réutilisation sans autorisation écrite.
