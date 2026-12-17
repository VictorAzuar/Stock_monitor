import { Budget, Cache, Fault, now, requireThat } from './core.js';

const origins = {
  td: ['https://api.twelvedata.com/', ['quote', 'time_series', 'symbol_search']],
  fh: ['https://finnhub.io/api/v1/', ['quote', 'company-news', 'news', 'calendar/earnings']]
};

export function upstreamError(status, provider, retry = 0) {
  if (status === 429) return new Fault('RATE_LIMIT', 429, provider, retry || (60 - now() % 60));
  if (status === 401) return new Fault('PROVIDER_AUTH', 502, provider);
  if ([402,403,451].includes(status)) return new Fault('PLAN_OR_PERMISSION', 403, provider);
  if ([400,404,422].includes(status)) return new Fault('NO_COVERAGE', 422, provider);
  return new Fault('UPSTREAM', 502, provider);
}

export function checkBody(body, provider) {
  if (!body || typeof body !== 'object') throw new Fault('INVALID_DATA', 502, provider);
  if (body.status === 'error' || body.error || Number(body.code) >= 400)
    throw upstreamError(+body.code || 502, provider);
  return body;
}

export class Gateway {
  cache = new Cache();
  cooldowns = new Map();
  // Do not store Workers' native fetch directly: calling it as a Gateway method
  // would supply the wrong receiver and throw "Illegal invocation" in workerd.
  constructor(env, kv, network = (...args) => globalThis.fetch(...args)) {
    this.keys = { td: env.TWELVE_DATA_API_KEY, fh: env.FINNHUB_API_KEY };
    this.budget = new Budget(kv);
    this.network = network;
  }
  async get(p, endpoint, query, ttl, weight = 1) {
    const [base, allowed] = origins[p];
    requireThat(allowed.includes(endpoint));
    const key = this.keys[p];
    if (!key) {
      console.error({ event: 'provider.request.failed', provider: p, endpoint,
        phase: 'configuration', code: 'MISSING_KEY' });
      throw new Fault('MISSING_KEY', 503, p);
    }
    const url = new URL(endpoint, base);
    url.search = new URLSearchParams(query);
    const headers = p === 'td' ? { Authorization: 'apikey ' + key } : { 'X-Finnhub-Token': key };
    return this.cache.once(url.href, ttl, async () => {
      for (let attempt = 0; ; attempt++) {
        const started = Date.now();
        let phase = 'budget', httpStatus = null;
        const log = () => ({ provider: p, endpoint, attempt: attempt + 1,
          phase, httpStatus, durationMs: Date.now() - started });
        try {
          const until = this.cooldowns.get(p) || 0;
          if (until > now()) throw new Fault('RATE_LIMIT',429,p,until-now());
          this.budget.take(p, weight);
          phase = 'fetch';
          const response = await this.network(url.href, {
            headers, redirect: 'error', signal: AbortSignal.timeout(8500)
          });
          httpStatus = response.status;
          phase = 'http';
          if (!response.ok) {
            const retry = response.headers.get('Retry-After');
            const wait = Number(retry) || Math.ceil(Date.parse(retry) / 1000 - now()) || 0;
            throw upstreamError(response.status, p, Math.max(0, wait));
          }
          // No upstream error strings, raw headers, or response bodies cross the public API.
          phase = 'body';
          const text = await response.text();
          if (text.length > 4000000 || text.includes(key)) throw new Fault('INVALID_DATA', 502, p);
          phase = 'decode';
          const data = checkBody(JSON.parse(text), p);
          console.log({ event: 'provider.request.ok', ...log() });
          return { data, retrievedAt: now() };
        } catch (e) {
          // Unexpected budget/storage errors must remain internal, not become network retries.
          const error = e instanceof Fault ? e : phase === 'budget' ? new Fault('INTERNAL', 500, p) : new Fault('NETWORK', 502, p);
          if (error.code === 'RATE_LIMIT' && phase !== 'budget') {
            this.cooldowns.set(p,Math.max(this.cooldowns.get(p) || 0,now() + Math.max(1,error.retryAfter)));
          }
          // 429 retries are scheduled on the client after Retry-After, never in a tight loop.
          const retrying = attempt < 2 && ['NETWORK','UPSTREAM'].includes(error.code);
          // Log only controlled fields. Never include URLs, queries, headers, keys,
          // response bodies, stack traces or arbitrary exception messages.
          const exceptionType = e instanceof Fault ? 'Fault' : e instanceof TypeError ? 'TypeError'
            : e instanceof SyntaxError ? 'SyntaxError'
            : e instanceof DOMException && e.name === 'TimeoutError' ? 'TimeoutError'
            : e instanceof DOMException && e.name === 'AbortError' ? 'AbortError' : 'Other';
          const record = { event: retrying ? 'provider.request.retry' : 'provider.request.failed',
            ...log(), code: error.code, exceptionType, retryAfter: error.retryAfter };
          if (retrying) console.warn(record);
          else console.error(record);
          if (!retrying) throw error;
          await new Promise(resolve => setTimeout(resolve, 300 * 2 ** attempt + Math.random() * 150));
        }
      }
    });
  }
}

