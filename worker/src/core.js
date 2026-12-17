export class Fault extends Error {
  constructor(code, status = 400, provider = null, retryAfter = 0) {
    super(code);
    Object.assign(this, { code, status, provider, retryAfter });
  }
}

export function failure(e) {
  const { code, provider, retryAfter } = e instanceof Fault ? e : new Fault('INTERNAL', 500);
  return { code, provider, retryAfter };
}

export function requireThat(ok, code = 'PARAMETERS') {
  if (!ok) throw new Fault(code);
}

export const periods = new Map([
  ['24h', ['5min', 320]], ['session', ['5min', 320]], ['5d', ['15min', 520]],
  ['1m', ['30min', 1620]], ['3m', ['1day', 100]], ['6m', ['1day', 192]],
  ['1y', ['1day', 375]], ['5y', ['1day', 1840]]
]);
export const sym = /^[A-Z0-9][A-Z0-9.-]{0,20}$/;
export const micPattern = /^[A-Z0-9]{4}$/;
export const us = mic => ['XNAS','XNYS','XNGS','XNMS','XNCM','ARCX','BATS','XASE'].includes(mic);
export const canonical = mic => ['XNGS','XNMS','XNCM'].includes(mic) ? 'XNAS' : mic;
export function asset(id) {
  const [mic, symbol, ...extra] = (id || '').split(':');
  requireThat(!extra.length && micPattern.test(mic) && symbol && sym.test(symbol));
  return { id, mic, symbol };
}

// Turn a closed set of operations into typed values before any network call.
export function parse(url) {
  const path = url.pathname;
  const p = url.searchParams;
  const fields = new Map([
    ['/v1/diagnostics', []], ['/v1/quotes', ['assets']], ['/v1/series', ['asset','window']],
    ['/v1/fx', ['pair','window']], ['/v1/search', ['q']], ['/v1/metadata', ['asset']],
    ['/v1/news', ['asset']], ['/v1/events', ['asset']], ['/v1/headlines', []]
  ]).get(path);
  if (!fields) throw new Fault('ROUTE', 404);
  requireThat(p.size === fields.length && fields.every(k => p.get(k)));
  const args = { path, ...Object.fromEntries(p) };
  if (args.asset) args.asset = asset(args.asset);
  if (args.assets) {
    args.assets = [...new Set(args.assets.split(','))].map(asset);
    requireThat(args.assets.length <= 4 && args.assets.every(x => x.mic === args.assets[0].mic));
  }
  if (args.window) requireThat(periods.has(args.window));
  if (args.q) requireThat(/^[\p{L}\d][\p{L}\d .&'()-]{0,59}$/u.test(args.q));
  if (args.pair) requireThat(/^[A-Z]{3}\/[A-Z]{3}$/.test(args.pair));
  if (path === '/v1/events' || path === '/v1/news') requireThat(us(args.asset.mic), 'NO_COVERAGE');
  return args;
}

export const now = () => Math.floor(Date.now() / 1000);
export const date = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
export const positive = n => Number.isFinite(+n) && +n > 0 ? +n : null;
export const clean = (s, n = 120) => typeof s === 'string' ? s.slice(0, n).trim() : '';

export class Budget {
  constructor(kv) { this.kv = kv; }
  take(provider, weight, current = now()) {
    // Synchronous DO storage keeps the read-modify-write atomic across requests.
    const windows = provider === 'td' ? [[60, 8], [86400, 800]]
      : provider === 'fh' ? [[1, 25], [60, 60]] : [[60, 160]];
    const data = this.kv.get(provider) || {};
    let wait = 0;
    for (const [seconds, limit] of windows) {
      const bucket = Math.floor(current / seconds);
      if (data[seconds]?.bucket !== bucket) data[seconds] = { bucket, spent: 0 };
      data[seconds].spent += weight;
      if (data[seconds].spent > limit) wait = Math.max(wait, seconds - current % seconds);
    }
    if (wait) throw new Fault(wait > 60 ? 'DAILY_LIMIT' : 'RATE_LIMIT', 429, provider, wait);
    this.kv.put(provider, data);
  }
}

export class Cache {
  entries = new Map();
  pending = new Map();
  async once(id, ttl, load) {
    const hit = this.entries.get(id);
    if (hit && hit.expires > now()) return hit.value;
    if (this.pending.has(id)) return this.pending.get(id);
    const task = Promise.resolve().then(load).then(value => {
      this.entries.delete(id);
      this.entries.set(id, { expires: now() + ttl, value });
      if (this.entries.size > 96) this.entries.delete(this.entries.keys().next().value);
      return value;
    }).finally(() => this.pending.delete(id));
    this.pending.set(id, task);
    return task;
  }
}
