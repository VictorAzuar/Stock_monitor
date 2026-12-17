import { canonical, clean, Fault, micPattern, periods, positive, sym } from '../core.js';
import { checkBody } from '../gateway.js';

const location = mic => mic === 'XNAS' ? { exchange: 'NASDAQ' } : { mic_code: mic };

function verify(meta, instrument) {
  const match = clean(meta?.symbol).toUpperCase() === instrument.symbol;
  const mic = canonical(clean(meta?.mic_code).toUpperCase());
  if (!match || mic !== canonical(instrument.mic))
    throw new Fault('INSTRUMENT_MISMATCH', 422, 'td');
}

export async function search(api, q) {
  const { data, retrievedAt } = await api.get('td','symbol_search',{ symbol: q, outputsize: 50 }, 3600);
  if (!Array.isArray(data.data)) throw new Fault('INVALID_DATA',502,'td');
  return data.data.flatMap(x => {
    const symbol = clean(x.symbol).toUpperCase();
    const mic = canonical(clean(x.mic_code).toUpperCase());
    const currency = clean(x.currency, 3);
    const timezone = clean(x.exchange_timezone);
    if (!sym.test(symbol) || !micPattern.test(mic) || !currency || !timezone) return [];
    return [{
      id: mic + ':' + symbol, ticker: symbol, mic, exchange: clean(x.exchange) || mic,
      currency, timezone, name: clean(x.instrument_name) || symbol,
      type: clean(x.instrument_type), country: clean(x.country), provider: 'td', retrievedAt
    }];
  });
}

export async function quoteBatch(api, assets) {
  const symbol = assets.map(a => a.symbol).join(',');
  return api.get('td','quote',{ symbol, ...location(assets[0].mic), interval: '1day' }, 60, assets.length);
}

export function readQuote({ data, retrievedAt }, a) {
  const x = checkBody(data.symbol ? data : data[a.symbol], 'td');
  verify(x, a);
  const price = positive(x.close);
  const last = positive(x.last_quote_at);
  const time = last || positive(x.timestamp);
  if (!price || !time || !x.currency) throw new Fault('NO_QUOTE', 422, 'td');
  return { asset: a.id, price, currency: clean(x.currency,3), previousClose: positive(x.previous_close),
    time, timeKind: last ? 'last-minute' : 'bar-open', retrievedAt, provider: 'td',
    open: typeof x.is_market_open === 'boolean' ? x.is_market_open : null };
}

export async function history(api, { asset, pair, window }) {
  const [interval, outputsize] = periods.get(window);
  const daily = interval === '1day';
  const query = { symbol: pair || asset.symbol, interval, outputsize, order: 'asc',
    ...(pair ? {} : location(asset.mic)), ...(daily ? {} : { timezone: 'UTC' }) };
  const { data, retrievedAt } = await api.get('td', 'time_series', query, daily ? 900 : 240);
  if (pair) {
    if (data.meta?.symbol !== pair) throw new Fault('FX_UNAVAILABLE', 422, 'td');
  } else verify(data.meta, asset);
  if (!Array.isArray(data.values) || data.meta.interval !== interval)
    throw new Fault('INVALID_DATA', 502, 'td');
  const unique = new Map();
  for (const v of data.values) {
    // Daily candles carry a trading date, not the timestamp of a closing trade.
    const stamp = clean(v.datetime);
    const time = Date.parse(daily ? stamp.slice(0,10) + 'T00:00:00Z' : stamp.replace(' ', 'T') + 'Z') / 1000;
    const close = positive(v.close);
    if (!Number.isInteger(time) || !close) continue;
    unique.set(time, { time, open: positive(v.open), high: positive(v.high), low: positive(v.low),
      close, volume: v.volume != null && v.volume !== '' && +v.volume >= 0 ? +v.volume : null });
  }
  if (!unique.size) throw new Fault('NO_SERIES',422,'td');
  return { provider: 'td', asset: pair || asset.id, interval, retrievedAt, currency: clean(data.meta.currency,3),
    timeKind: daily ? 'session-date' : 'utc', dropped: data.values.length - unique.size,
    points: [...unique.values()].sort((a,b) => a.time - b.time) };
}
