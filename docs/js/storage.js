import { newDashboard, validate } from './dashboards.js';

const key = 'tensorthal.stock.v1';
export function load(store = localStorage) {
  const raw = store.getItem(key);
  return raw ? validate(JSON.parse(raw)) : newDashboard();
}
export function save(d, store = localStorage) {
  store.setItem(key,JSON.stringify(d));
}
export function workerOrigin(raw) {
  const u = new URL(raw);
  if (!/^https:\/\/stock-monitor-api\.[a-z0-9-]+\.workers\.dev$/.test(u.origin)
    || u.username || u.password || u.search || u.hash || u.pathname !== '/') throw Error('WORKER_URL');
  return u.origin;
}
export const endpointKey = key + '.origin';
export const rememberKey = key + '.remember-origin';
// Presentation hint only: never authorizes an administrative action.
export const roleKey = key + '.last-role';

// Only user-authored state is persistent. Provider results stay in session memory.
function db() {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open(key,1);
    req.onupgradeneeded = () => req.result.createObjectStore('dashboards');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export async function snapshot(d) {
  const conn = await db();
  try {
    return await new Promise((resolve,reject) => {
      const tx = conn.transaction('dashboards',d ? 'readwrite' : 'readonly');
      const table = tx.objectStore('dashboards');
      const req = d ? table.put(d,'latest') : table.get('latest');
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { conn.close(); }
}

export function download(name, body, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function csv(rows) {
  return rows.map(row => row.map(v => {
    const s = String(v ?? '');
    const guard = typeof v === 'string' && /^[\s]*[=+\-@]/.test(s) ? "'" : '';
    return '"' + guard + s.replaceAll('"','""') + '"';
  }).join(',')).join('\r\n');
}

