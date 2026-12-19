// Enregistrement de la voix (micro) pour se comparer au modèle. Tout reste sur l'appareil.
export const recSupported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

let player = null;

// Démarre un enregistrement. Renvoie { stop() → Promise<url|null> }.
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  const mimeType = types.find(x => MediaRecorder.isTypeSupported?.(x));
  const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const finished = new Promise(resolve => {
    mr.onstop = () => {
      stream.getTracks().forEach(tr => tr.stop());
      resolve(chunks.length ? URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || mimeType || 'audio/mp4' })) : null);
    };
  });
  mr.start();
  // Sécurité : 20 secondes maximum.
  const guard = setTimeout(() => { if (mr.state === 'recording') mr.stop(); }, 20000);
  return {
    stop() { clearTimeout(guard); if (mr.state === 'recording') mr.stop(); return finished; },
    finished,
  };
}

export function playRecording(url) {
  return new Promise(resolve => {
    if (!url) return resolve(false);
    if (player) player.pause();
    player = new Audio(url);
    player.onended = () => resolve(true);
    player.onerror = () => resolve(false);
    player.play().catch(() => resolve(false));
  });
}
export function stopRecordingPlayback() { if (player) player.pause(); }
