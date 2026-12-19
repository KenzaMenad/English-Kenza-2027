// Petit wrapper IndexedDB sans dépendance.
const DB_NAME = 'english2027';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('words')) db.createObjectStore('words', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

function reqP(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const db = {
  async getAll(store) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).getAll());
  },
  async get(store, key) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).get(key));
  },
  async getAllMeta() {
    const d = await open();
    const s = d.transaction('meta').objectStore('meta');
    const [keys, vals] = await Promise.all([reqP(s.getAllKeys()), reqP(s.getAll())]);
    const out = {};
    keys.forEach((k, i) => { out[k] = vals[i]; });
    return out;
  },
  put(store, value, key) {
    return tx(store, 'readwrite', s => { key === undefined ? s.put(value) : s.put(value, key); });
  },
  putMany(store, values) {
    return tx(store, 'readwrite', s => { values.forEach(v => s.put(v)); });
  },
  delete(store, key) {
    return tx(store, 'readwrite', s => { s.delete(key); });
  },
  clear(store) {
    return tx(store, 'readwrite', s => { s.clear(); });
  },
};

// Demande au navigateur de ne pas effacer les données (si supporté).
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      if (!already) await navigator.storage.persist();
    }
  } catch (e) { /* ignoré */ }
}
