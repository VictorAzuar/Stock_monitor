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
  constructor(env, kv, network = fetch) {
    this.keys = { td: env.TWELVE_DATA_API_KEY, fh: env.FINNHUB_API_KEY };
    this.budget = new Budget(kv);
    this.network = network;
  }
  async get(p, endpoint, query, ttl, weight = 1) {
    const key = this.keys[p];
    if (!key) throw new Fault('MISSING_KEY', 503, p);
    const [base, allowed] = origins[p];
    requireThat(allowed.includes(endpoint));
    const url = new URL(endpoint, base);
    url.search = new URLSearchParams(query);
    const headers = p === 'td' ? { Authorization: 'apikey ' + key } : { 'X-Finnhub-Token': key };
    return this.cache.once(url.href, ttl, async () => {
      for (let attempt = 0; ; attempt++) {
        this.budget.take(p, weight);
        try {
          const response = await this.network(url.href, {
            headers, redirect: 'error', signal: AbortSignal.timeout(8500)
          });
          if (!response.ok) {
            const retry = response.headers.get('Retry-After');
            const wait = Number(retry) || Math.ceil(Date.parse(retry) / 1000 - now()) || 0;
            throw upstreamError(response.status, p, Math.max(0, wait));
          }
          // No upstream error strings, raw headers, or response bodies cross the public API.
          const text = await response.text();
          if (text.length > 4000000 || text.includes(key)) throw new Fault('INVALID_DATA', 502, p);
          return { data: checkBody(JSON.parse(text), p), retrievedAt: now() };
        } catch (e) {
          const error = e instanceof Fault ? e : new Fault('NETWORK', 502, p);
          // 429 retries are scheduled on the client after Retry-After, never in a tight loop.
          if (attempt >= 2 || !['NETWORK','UPSTREAM'].includes(error.code)) throw error;
          await new Promise(resolve => setTimeout(resolve, 300 * 2 ** attempt + Math.random() * 150));
        }
      }
    });
  }
}
