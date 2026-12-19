import json, hashlib, os, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro
items = json.load(open(sys.argv[2] if len(sys.argv) > 2 else 'phrases.json'))
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
VOICE = {'f': 'af_heart', 'm': 'am_michael', 'f2': 'af_bella', 'm2': 'am_puck'}
k = Kokoro('kokoro-v1.0.int8.onnx', 'voices-v1.0.bin')
manifest = {}
for i, (key, it) in enumerate(items):
    v = VOICE.get(it['g'], 'af_heart')
    name = hashlib.sha1((v + '|' + it['text']).encode()).hexdigest()[:12] + '.mp3'
    manifest[key] = name
    path = os.path.join(outdir, name)
    if not os.path.exists(path):
        s, sr = k.create(it['text'], voice=v, speed=1.0, lang='en-us')
        pad = np.zeros(int(sr * 0.08), dtype=np.float32)
        pcm = (np.clip(np.concatenate([pad, s, pad]), -1, 1) * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', path], input=pcm, check=True)
    if i % 50 == 0: print(i, flush=True)
json.dump(manifest, open(os.path.join(outdir, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('done', len(manifest))
