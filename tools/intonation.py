# Corrige l'intonation des questions : montée finale pour les questions fermées (oui/non),
# pas de chute brutale pour les questions ouvertes. Analyse/resynthèse WORLD sur la fin seulement.
import re, numpy as np, pyworld as pw
WH = {'what', 'where', 'when', 'why', 'who', 'whose', 'which', 'how', "what's", "where's", "how's", "who's", "when's", "why's", "how'd"}
SKIP = {'so', 'oh', 'okay', 'ok', 'and', 'but', 'well', 'wait', 'hey', 'sure', 'great', 'hmm', 'um', 'emma', 'jake', 'sarah', 'ryan', 'maria',
        'honestly', 'excuse', 'me', 'sorry', 'right', 'yeah', 'yes', 'no', 'guys', 'then', 'now', 'also', 'anyway', 'cool', 'wow', 'ugh', 'aw', 'ooh'}
def qtype(text):
    t = text.strip().strip('"”“ ')
    if not t.endswith('?'): return None
    last = re.split(r'(?<=[.!?…])\s+', t)[-1]
    words = [w.strip(",.!?;:—…\"“”").lower() for w in last.split()]
    words = [w for w in words if w]
    i = 0
    while i < len(words) - 1 and words[i] in SKIP: i += 1
    if not words: return 'yn'
    return 'wh' if words[i] in WH else 'yn'

def fix(s, sr, kind, male):
    x = np.asarray(s, dtype=np.float64)
    f0, t = pw.harvest(x, sr, f0_floor=60 if male else 110, f0_ceil=300 if male else 450, frame_period=5)
    voiced = np.where(f0 > 0)[0]
    if len(voiced) < 40: return np.asarray(s, np.float32)
    n = len(voiced)
    ref = float(np.median(f0[voiced[int(n * .2):int(n * .7)]]))
    reg = max(50, int(n * (0.3 if kind == 'yn' else 0.22)))
    start = voiced[-reg]
    f0n = f0.copy()
    idx = voiced[voiced >= start]
    pos = (idx - start) / max(1, idx[-1] - start)
    if kind == 'yn':
        base = max(ref * 0.95, float(np.median(f0[voiced[-reg - 10:-reg]])) if reg + 10 < n else ref)
        target = base * (1 + 0.42 * pos ** 1.4)
        # garder un peu du mouvement naturel
        f0n[idx] = target * (f0[idx] / np.convolve(f0[idx], np.ones(15) / 15, mode='same')).clip(0.95, 1.05)
    else:
        floor = ref * (0.88 - 0.1 * pos)
        f0n[idx] = np.maximum(f0[idx], floor)
    sp = pw.cheaptrick(x, f0, t, sr); ap = pw.d4c(x, f0, t, sr)
    y = pw.synthesize(f0n, sp, ap, sr, frame_period=5)[:len(x)]
    if len(y) < len(x): y = np.pad(y, (0, len(x) - len(y)))
    cut = int(t[start] * sr) - int(0.03 * sr); fade = int(0.04 * sr)
    cut = max(0, cut - fade)
    out = x.copy()
    w = np.linspace(0, 1, fade)
    out[cut:cut + fade] = x[cut:cut + fade] * (1 - w) + y[cut:cut + fade] * w
    out[cut + fade:] = y[cut + fade:]
    return out.astype(np.float32)

def rise(s, sr, male):
    x = np.asarray(s, np.float64); f0, _ = pw.harvest(x, sr, f0_floor=60 if male else 110, f0_ceil=300 if male else 450, frame_period=5)
    v = f0[f0 > 0]; n = len(v)
    return round(float(np.median(v[int(n * .85):]) / np.median(v[int(n * .2):int(n * .6)])), 2) if n > 20 else None
