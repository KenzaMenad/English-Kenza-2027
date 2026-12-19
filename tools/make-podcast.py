# Génère le « mode écoute » : un MP3 par semaine + minutage (audio/podcasts.json).
import json, os, re, subprocess, sys, hashlib
import numpy as np
from kokoro_onnx import Kokoro
root = sys.argv[1]; weeks_json = sys.argv[2]; model_dir = sys.argv[3]
weeks = json.load(open(weeks_json))
k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.int8.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
SR = 24000
VOICE = {'f': 'af_heart', 'm': 'am_michael', 'f2': 'af_bella', 'm2': 'am_puck'}
manifest = json.load(open(os.path.join(root, 'audio/index.json')))
def norm(s): return re.sub(r'\s+', ' ', s.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', ' ').replace('[', '').replace(']', '')).strip().lower()
def decode(path):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)
def say(text, g='f', lang='en-us'):
    if lang == 'en-us':
        f = manifest.get(g + '|' + norm(text))
        if f and os.path.exists(os.path.join(root, 'audio', f)): return decode(os.path.join(root, 'audio', f))
        s, _ = k.create(text, voice=VOICE.get(g, 'af_heart'), speed=1.0, lang='en-us')
    else:
        s, _ = k.create(text, voice='ff_siwis', speed=1.0, lang='fr-fr')
    return np.asarray(s, dtype=np.float32)
sil = lambda sec: np.zeros(int(SR * sec), dtype=np.float32)
out = {}
pods_path = os.path.join(root, 'audio/podcasts.json')
if os.path.exists(pods_path): out = json.load(open(pods_path))
for w in weeks:
    key = 'w%d' % w['week']
    pieces, segs, chapters = [], [], []
    tcur = [0.0]
    def add(arr, seg=None):
        if seg is not None: segs.append(dict(seg, t=round(tcur[0], 2)))
        pieces.append(arr); tcur[0] += len(arr) / SR
    d = w['discover']; sp = d['speakers']
    chapters.append({'t': 0, 'label': 'Dialogue'})
    add(say('Week %d. %s.' % (w['week'], d['title'])), {'k': 'Dialogue', 'en': d['title'], 'fr': w['theme']}); add(sil(1.0))
    for l in d['lines']:
        add(say(l['en'], sp.get(l['s'], {}).get('gender', 'f')), {'k': 'Dialogue', 'en': sp.get(l['s'], {}).get('name', '') + ' : ' + l['en'], 'fr': l['fr']}); add(sil(0.55))
    add(sil(1.2))
    chapters.append({'t': round(tcur[0], 2), 'label': 'Vocabulaire'})
    add(say('Vocabulary. Listen, and repeat.'), {'k': 'Vocabulaire', 'en': 'Vocabulary. Listen, and repeat.', 'fr': 'Vocabulaire. Écoute et répète.'}); add(sil(1.0))
    for v in d['vocab']:
        term = v['en'].replace('…', ' ').strip(); ex = v['ex'].replace('[', '').replace(']', '')
        add(say(term), {'k': 'Vocabulaire', 'en': term, 'fr': v['fr']}); add(sil(0.6))
        add(say(v['fr'].split('/')[0].split('(')[0].strip(), lang='fr-fr')); add(sil(0.6))
        add(say(ex), {'k': 'Vocabulaire', 'en': ex, 'fr': v['fr']}); add(sil(2.6))
    chapters.append({'t': round(tcur[0], 2), 'label': 'Deuxième écoute'})
    add(say('Now, listen to the dialogue again.'), {'k': 'Deuxième écoute', 'en': 'Now, listen to the dialogue again.', 'fr': 'Maintenant, réécoute le dialogue.'}); add(sil(1.0))
    for l in d['lines']:
        add(say(l['en'], sp.get(l['s'], {}).get('gender', 'f')), {'k': 'Deuxième écoute', 'en': sp.get(l['s'], {}).get('name', '') + ' : ' + l['en'], 'fr': l['fr']}); add(sil(0.55))
    pcm = (np.clip(np.concatenate(pieces), -1, 1) * 32767).astype('<i2').tobytes()
    fname = 'podcast-w%d-%s.mp3' % (w['week'], hashlib.sha1(pcm[:200000]).hexdigest()[:6])
    for old in os.listdir(os.path.join(root, 'audio')):
        if old.startswith('podcast-w%d-' % w['week']) and old != fname: os.remove(os.path.join(root, 'audio', old))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', os.path.join(root, 'audio', fname)], input=pcm, check=True)
    out[key] = {'file': fname, 'duration': round(tcur[0], 1), 'chapters': chapters, 'segs': segs}
    print(key, round(tcur[0]), 's', flush=True)
    json.dump(out, open(pods_path, 'w'), ensure_ascii=False, separators=(',', ':'))
