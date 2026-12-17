import { asset, failure, Fault, us } from './core.js';
import * as td from './providers/twelve.js';
import * as fh from './providers/finnhub.js';

async function quotes(api, assets) {
  let batch, issue;
  try { batch = await td.quoteBatch(api, assets); }
  catch (e) { issue = e; }
  return Promise.all(assets.map(async a => {
    try {
      if (issue) throw issue;
      return td.readQuote(batch, a);
    } catch (e) {
      const error = failure(e);
      if (us(a.mic) && !['INSTRUMENT_MISMATCH','NO_COVERAGE'].includes(error.code)) {
        try { return { ...await fh.quote(api, a), warning: error }; }
        catch (other) { return { asset: a.id, error, fallbackError: failure(other) }; }
      }
      return { asset: a.id, error };
    }
  }));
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
