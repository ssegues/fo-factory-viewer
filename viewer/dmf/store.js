// Keeps the package opened on open.html in this browser's IndexedDB, so the factory and warehouse pages can read it.
// It stays on this device until it is forgotten; it is never sent anywhere.
const DB = 'fo-factory-viewer', STORE = 'packages', KEY = 'opened';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run(mode, action) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
/** { snapshot, warehouses, items, visuals, opened: { file, at, … } } or null. */
export async function loadOpened() { try { return (await run('readonly', (s) => s.get(KEY))) ?? null; } catch { return null; } }
export const saveOpened = (data) => run('readwrite', (s) => s.put(data, KEY));
export const forgetOpened = () => run('readwrite', (s) => s.delete(KEY));
