import { providers } from './config.js';
import { workerOrigin } from './storage.js';
import { TabMarketCache } from './market-cache.js';

const messages = {
  TOKEN_SETUP:'Falta configurar el token del Worker o tiene un formato inválido',
  AUTH:'Credencial incorrecta o acceso revocado', GUEST_DISABLED:'El propietario todavía no ha habilitado el acceso compartido', GUEST_LIMIT:'Máximo de 20 invitados', GUEST_QUOTA:'Límite de consultas de invitado', MISSING_KEY:'Falta la clave en Cloudflare',
  WORKER_URL:'Usa el origen HTTPS de stock-monitor-api en workers.dev, sin rutas ni parámetros',
  ORIGIN:'Origen no autorizado', PARAMETERS:'Parámetros no admitidos', ROUTE:'Ruta no disponible',
  PROVIDER_AUTH:'Clave rechazada por el proveedor', PLAN_OR_PERMISSION:'Plan o permisos insuficientes',
  RATE_LIMIT:'Límite de peticiones', DAILY_LIMIT:'Créditos diarios agotados', NO_COVERAGE:'Sin cobertura',
  NO_QUOTE:'Sin cotización', NO_SERIES:'Sin histórico', FX_UNAVAILABLE:'Sin tipo de cambio compatible',
  INSTRUMENT_MISMATCH:'El mercado o el ticker devuelto no coincide',
  INVALID_DATA:'Respuesta inválida', UPSTREAM:'Fallo del proveedor', NETWORK:'El proveedor no responde',
  OFFLINE:'No se pudo contactar con el Worker. Comprueba URL, red y CORS',
  INTERNAL:'Error interno del Worker', ABORT:'Petición cancelada'
};
export function describe(e) {
  const name = providers[e?.provider];
  return (name ? name + ' · ' : '') + (messages[e?.code || e?.message] || messages.OFFLINE)
    + (e?.retryAfter ? ` · ${e.retryAfter} s` : '');
}
const problem = x => Object.assign(Error(x.code),x);
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));

export class Session {
  #token;
  role = 'unknown';
  #cookie = false;
  #pending = new Map();
  #queue = [];
  #cache = new Map();
  #active = 0;
  #controller = new AbortController();
  #batches = new Map();
  #quotes = new Map();
  #tab;
  constructor(origin, token) {
    this.origin = workerOrigin(origin);
    this.#token = token || '';
    if(this.#token.startsWith('guest_'))this.role='guest';
  }
  useTabCache(enabled,store) {
    if (enabled) {
      this.#tab = new TabMarketCache(this.origin,store);
      for (const [id,entry] of this.#quotes) this.#tab.put('quote:'+id,entry);
      for (const [url,entry] of this.#cache) {
        const key=this.#cacheKey(url);
        if (key) this.#tab.put(key,entry);
      }
    } else {
      (this.#tab || new TabMarketCache(this.origin,store)).clear();
      this.#tab=undefined;
    }
  }
  clearTabCache() { (this.#tab || new TabMarketCache(this.origin)).clear(); }
  #cacheKey(url) {
    const parsed=new URL(url);
    const path=parsed.pathname.slice(4);
    return ['series','fx'].includes(path) ? path+':'+parsed.searchParams.toString() : null;
  }
  #entry(url) { return this.#cache.get(url) || this.#tab?.get(this.#cacheKey(url)); }
  #quoteEntry(id) { return this.#quotes.get(id) || this.#tab?.get('quote:'+id); }
  #seriesUrl(asset,window) {
    return this.origin+'/v1/series?'+new URLSearchParams({asset,window:window==='session'?'24h':window});
  }
  #peek(entry) {
    if (!entry || entry.storedAt < Date.now()-3600000) return null;
    return { result:entry.result, stale:entry.until <= Date.now() };
  }
  peekSeries(asset,window) { return this.#peek(this.#entry(this.#seriesUrl(asset,window))); }
  peekQuote(asset) { return this.#peek(this.#quoteEntry(asset.id)); }
  close() {
    this.#token = '';
    this.#cookie = false;
    this.#controller.abort();
    this.#cache.clear();
    this.#quotes.clear();
    this.dropQueue();
  }
  // The browser stores only an HttpOnly credential issued by the Worker.
  async access(path='access',input) {
    const response=await fetch(this.origin+'/v1/'+path,{
      method:input?'POST':'GET',headers:{...(this.#cookie?{}:{Authorization:'Bearer '+this.#token}),...(input?{'Content-Type':'application/json'}:{})},
      body:input?JSON.stringify(input):undefined,credentials:this.#cookie?'include':'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)
    });
    const data=await response.json();
    if(!response.ok||data.schemaVersion!==1||data.data==null)throw problem(data.error||{code:'OFFLINE'});
    return data.data;
  }
  async identify() {
    try {const result=await this.access();if(['owner','guest'].includes(result.role))this.role=result.role;}catch{/* Older backend or network issue. */}
  }
  async #sessionCall(path,method='GET',bearer=false) {
    const response = await fetch(this.origin+'/v1/'+path,{
      method, headers:bearer ? { Authorization:'Bearer '+this.#token } : {},
      credentials:'include',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(10000)
    });
    const data = await response.json();
    if (!response.ok || data.schemaVersion !== 1 || data.data !== true)
      throw problem(data.error || {code:'OFFLINE'});
    return true;
  }
  async remember() {
    await this.#sessionCall('session','POST',true);
    await this.#sessionCall('session'); // Verify that this browser accepted the cookie.
    this.#cookie = true;
    this.#token = '';
  }
  async restore() {
    await this.#sessionCall('session');
    this.#cookie = true;
  }
  async forget() { await this.#sessionCall('logout','POST'); }
  dropQueue() {
    for (const q of this.#queue.splice(0)) {
      this.#pending.delete(q.url);
      q.reject(problem({ code:'ABORT' }));
    }
  }
  resume() {
    if (document.hidden || this.#controller.signal.aborted) return;
    this.#queue.sort((a,b) => a.priority-b.priority);
    while (this.#active < 4 && this.#queue.length) {
      const job = this.#queue.shift();
      this.#active++;
      this.#fetch(job.url).then(result => {
        if (job.ttl && !(Array.isArray(result) && result.some(x => x.error))) {
          const entry={ result, storedAt:Date.now(), until:Date.now() + job.ttl * 1000 };
          this.#cache.set(job.url,entry);
          const key=this.#cacheKey(job.url);
          if (key) this.#tab?.put(key,entry);
          if (this.#cache.size > 128) this.#cache.delete(this.#cache.keys().next().value);
        }
        job.resolve(result);
      },job.reject).finally(() => { this.#active--; this.resume(); });
    }
  }
  async #fetch(url) {
    for (let attempt=0; ; attempt++) {
      if (this.#controller.signal.aborted || document.hidden) throw problem({ code:'ABORT' });
      try {
        const response = await fetch(url, {
          headers:this.#cookie ? {} : { Authorization:'Bearer ' + this.#token }, credentials:this.#cookie ? 'include' : 'omit', cache:'no-store',
          referrerPolicy:'no-referrer', redirect:'error',
          signal:AbortSignal.any([this.#controller.signal,AbortSignal.timeout(32000)])
        });
        const body = await response.json();
        if (!response.ok || body.error) throw problem(body.error || { code:'OFFLINE' });
        if (body.schemaVersion !== 1 || body.data == null) throw problem({ code:'INVALID_DATA' });
        return body.data;
      } catch (e) {
        if (this.#controller.signal.aborted) throw problem({ code:'ABORT' });
        if (typeof e.code === 'string') throw e;
        if (attempt === 1) throw problem({ code:'OFFLINE' });
        await sleep(600 * 2 ** attempt);
      }
    }
  }
  request(path,params = {},priority = 1,ttl = 0) {
    const url = this.origin + '/v1/' + path + '?' + new URLSearchParams(params);
    const cached = this.#entry(url);
    if (cached?.until > Date.now()) return Promise.resolve(cached.result);
    if (this.#pending.has(url)) {
      const queued=this.#queue.find(job=>job.url===url);
      if (queued) queued.priority=Math.min(queued.priority,priority);
      return this.#pending.get(url);
    }
    const work = new Promise((resolve,reject) => {
      this.#queue.push({ url, priority, ttl, resolve, reject });
      queueMicrotask(() => this.resume());
    }).finally(() => { if (this.#pending.get(url) === work) this.#pending.delete(url); });
    this.#pending.set(url,work);
    return work;
  }
  quote(asset) {
    const cached = this.#quoteEntry(asset.id);
    if (cached?.until > Date.now()) return Promise.resolve(cached.result);
    if (!this.#batches.has(asset.mic)) {
      this.#batches.set(asset.mic, []);
      queueMicrotask(() => {
        const batch = this.#batches.get(asset.mic);
        this.#batches.delete(asset.mic);
        while (batch.length) {
          const group = batch.splice(0,4);
          const assets = [...new Set(group.map(x => x.id))].sort().join(',');
          this.request('quotes',{ assets },1,45).then(rows => {
            for (const job of group) {
              const row = rows.find(x => x.asset === job.id);
              if (!row || row.error) job.reject(problem({ ...(row?.error || { code:'NO_QUOTE' }), fallbackError:row?.fallbackError }));
              else {
                // A confirmed closed quote changes less frequently. Keep its
                // timestamp visible and recheck within 15 minutes; do not infer
                // market closure from time alone or a Finnhub quote.
                const entry={ result:row, storedAt:Date.now(), until:Date.now()+(row.open===false?900000:45000) };
                this.#quotes.set(job.id,entry);
                this.#tab?.put('quote:'+job.id,entry);
                if (this.#quotes.size > 128) this.#quotes.delete(this.#quotes.keys().next().value);
                job.resolve(row);
              }
            }
          }).catch(e => group.forEach(job => job.reject(e)));
        }
      });
    }
    return new Promise((resolve,reject) => this.#batches.get(asset.mic).push({ id:asset.id,resolve,reject }));
  }
  series(asset,window,priority=0) {
    // Both 5-minute views request the same underlying history.
    const canonical = window === 'session' ? '24h' : window;
    return this.request('series',{ asset,window:canonical },priority,['3m','6m','1y','5y'].includes(window) ? 900 : 240);
  }
  fx(pair,window) { return this.request('fx',{ pair,window:window === 'session' ? '24h' : window },1,['3m','6m','1y','5y'].includes(window) ? 900 : 240); }
  search(q) { return this.request('search',{ q },0,3600); }
  metadata(asset) { return this.request('metadata',{ asset },0,3600); }
  diagnostics() { return this.request('diagnostics',{},-1); }
}


