import { asset, failure, Fault, us } from './core.js';
import * as td from './providers/twelve.js';
import * as fh from './providers/finnhub.js';

async function quotes(api, assets) {
  // Save Twelve Data credits for historical series. Finnhub is preferred
  // only for US symbols without an exchange ambiguity; foreign quotes
  // remain on Twelve Data and are never substituted by a US listing.
  const results = new Map(), fallback = [];
  await Promise.all(assets.map(async a => {
    if (!us(a.mic)) { fallback.push(a); return; }
    try { results.set(a.id, await fh.quote(api,a)); }
    catch (e) { fallback.push(a); results.set(a.id,{ asset:a.id,error:failure(e) }); }
  }));
  if (fallback.length) {
    let batch, issue;
    try { batch = await td.quoteBatch(api,fallback); }
    catch (e) { issue = e; }
    for (const a of fallback) {
      const first = results.get(a.id)?.error;
      try {
        if (issue) throw issue;
        const row = td.readQuote(batch,a);
        results.set(a.id,first ? { ...row, warning:first } : row);
      } catch (e) {
        const error = failure(e);
        results.set(a.id,{ asset:a.id,error, ...(first ? { fallbackError:first } : {}) });
      }
    }
  }
  return assets.map(a => results.get(a.id));
}

async function diagnostics(api) {
  const a = asset('XNAS:AAPL');
  return Object.fromEntries(await Promise.all(['td','fh'].map(async p => {
    const configured = Boolean(api.keys[p]);
    try {
      if (p === 'td') td.readQuote(await td.quoteBatch(api, [a]), a);
      else await fh.quote(api, a);
      console.log({ event: 'provider.diagnostics', provider: p, configured, ok: true });
      return [p, { configured, ok: true }];
    } catch (e) {
      const error = failure(e);
      console.warn({ event: 'provider.diagnostics', provider: p, configured, ok: false, code: error.code });
      return [p, { configured, ok: false, error }];
    }
  })));
}

export async function serve(api, args) {
  api.budget.take('app', 1);
  switch (args.path) {
    case '/v1/diagnostics': return diagnostics(api);
    case '/v1/quotes': return quotes(api, args.assets);
    case '/v1/fx':
    case '/v1/series': return td.history(api, args);
    case '/v1/search': return td.search(api, args.q);
    case '/v1/metadata': {
      const row = (await td.search(api, args.asset.symbol)).find(x => x.id === args.asset.id);
      if (!row) throw new Fault('NO_COVERAGE', 422, 'td');
      return row;
    }
    case '/v1/headlines':
    case '/v1/news': return fh.news(api, args.asset);
    case '/v1/events': return fh.events(api, args.asset);
    default: throw new Fault('ROUTE',404);
  }
}

