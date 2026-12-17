// Optional tab-scoped reuse of market data, never credentials. Freshness and
// retention are different: an old sample can remain visible during a failure.
const prefix = 'tensorthal.stock.tab-market.v1:';
const maxAge = 60 * 60 * 1000;
const maxBytes = 1500000;
const validKey = key => typeof key === 'string' && key.length < 640 && /^(series|fx|quote):/.test(key);
const validResult = (key,result) => key.startsWith('quote:') ? Number.isFinite(result?.price) && Number.isFinite(result?.time) : Array.isArray(result?.points) && result.points.every(p=>Number.isFinite(p?.time)&&Number.isFinite(p?.close));
export const tabCachePreference = 'tensorthal.stock.tab-market.enabled';
export function tabCacheEnabled(store) {
  try { return (store ?? globalThis.localStorage).getItem(tabCachePreference) === 'yes'; } catch { return false; }
}
export function setTabCachePreference(on,store) {
  try { store ??=globalThis.localStorage; if (on) store.setItem(tabCachePreference,'yes'); else store.removeItem(tabCachePreference); }
  catch { /* Browser storage is optional. */ }
}
export class TabMarketCache {
  constructor(origin,store,clock = Date.now) {
    this.store=store; this.clock=clock; this.key=prefix+origin;
    this.entries=new Map();
    try {
      this.store ??= globalThis.sessionStorage;
      const raw=this.store.getItem(this.key);
      if (raw && raw.length <= maxBytes) {
        for (const [k,v] of JSON.parse(raw)) {
          if (validKey(k) && validResult(k,v?.result) && Number.isFinite(v.storedAt) && Number.isFinite(v.until)
            && v.storedAt <= clock() && v.storedAt > clock()-maxAge) this.entries.set(k,v);
        }
      }
    } catch { this.entries.clear(); }
    this.flush();
  }
  get(key) {
    const value=this.entries.get(key);
    if (!value) return;
    if (value.storedAt <= this.clock()-maxAge) { this.entries.delete(key); this.flush(); return; }
    return value;
  }
  put(key,entry) {
    if (!validKey(key) || !entry || entry.storedAt <= this.clock()-maxAge) return;
    this.entries.delete(key); this.entries.set(key,entry);
    for (const [k,v] of this.entries) if (v.storedAt <= this.clock()-maxAge) this.entries.delete(k);
    this.flush();
  }
  flush() {
    try {
      let raw=JSON.stringify([...this.entries]);
      while (raw.length > maxBytes && this.entries.size) {
        this.entries.delete(this.entries.keys().next().value);
        raw=JSON.stringify([...this.entries]);
      }
      if (this.entries.size) this.store.setItem(this.key,raw);
      else this.store.removeItem(this.key);
    } catch { /* Private mode / quota: keep in-memory cache working. */ }
  }
  clear() {
    this.entries.clear();
    try { this.store.removeItem(this.key); } catch { /* Storage disabled. */ }
  }
}
