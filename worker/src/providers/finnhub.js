import { clean, date, Fault, positive, us } from '../core.js';

export async function quote(api, asset) {
  if (!us(asset.mic)) throw new Fault('NO_COVERAGE',422,'fh');
  const { data, retrievedAt } = await api.get('fh', 'quote', { symbol: asset.symbol }, 60);
  if (!positive(data.c) || !positive(data.t)) throw new Fault('NO_QUOTE',422,'fh');
  return { asset: asset.id, price: +data.c, previousClose: positive(data.pc), time: +data.t,
    timeKind: 'quote', open: null, currency: 'USD', provider: 'fh', retrievedAt };
}

function link(value) {
  try {
    const u = new URL(value);
    if (['https:', 'http:'].includes(u.protocol) && !u.username && !u.password) return u.href;
  } catch { /* Leave unsafe URLs out. */ }
  return null;
}

export async function news(api, asset) {
  const { data, retrievedAt } = asset
    ? await api.get('fh', 'company-news', { symbol: asset.symbol, from: date(-7), to: date() }, 900)
    : await api.get('fh', 'news', { category: 'general' }, 900);
  if (!Array.isArray(data)) throw new Fault('INVALID_DATA',502,'fh');
  return data.filter(n => n.headline && positive(n.datetime)).slice(0, asset ? 20 : 100).map(n => ({
    id: 'fh:' + (n.id || n.datetime + ':' + clean(n.headline, 40)),
    asset: asset?.id || null, headline: clean(n.headline, 350), summary: clean(n.summary, 1200),
    source: clean(n.source) || 'Finnhub', url: link(n.url), publishedAt: Number(n.datetime),
    eventDate: null, retrievedAt, category: clean(n.category) || 'news', provider: 'fh', kind: 'news'
  }));
}

export async function events(api, asset) {
  // A 30-day window misses many upcoming quarterly releases. Request 90 days;
  // an empty response is not a forecast and provider permissions still apply.
  const from=date();
  let to=date(90), response;
  const query=()=>api.get('fh','calendar/earnings',{symbol:asset.symbol,from,to},6*3600);
  try { response=await query(); }
  catch(e) {
    // Preserve the old shorter calendar if the wider window is denied; never
    // retry a quota, authentication or network failure through another query.
    if (!['PLAN_OR_PERMISSION','NO_COVERAGE'].includes(e?.code)) throw e;
    to=date(30); response=await query();
  }
  const {data,retrievedAt}=response;
  if (!Array.isArray(data.earningsCalendar)) throw new Fault('INVALID_DATA',502,'fh');
  const rows=data.earningsCalendar.filter(e => e?.symbol === asset.symbol && /^\d{4}-\d\d-\d\d$/.test(e.date) && e.date>=from && e.date<=to);
  console.log({event:'provider.calendar.result',provider:'fh',from,to,count:rows.length});
  return rows
    .map(e => ({
      id: 'fh:earnings:' + e.symbol + ':' + e.date, asset: asset.id, headline: 'Resultados financieros',
      summary: '', source: 'Finnhub', url: null, publishedAt: null, eventDate: e.date,
      timing: clean(e.hour), retrievedAt, category: 'earnings', provider: 'fh', kind: 'event'
    }));
}
