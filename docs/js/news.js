import { sources } from './dashboards.js';
import { isoDate, seconds } from './analytics.js';

export function dedupe(items) {
  const byKey = new Map();
  for (const item of items) {
    let key = item.id;
    if (item.url) {
      try {
        const u = new URL(item.url);
        for (const param of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(param)) u.searchParams.delete(param);
        key = u.origin + u.pathname + u.search;
      } catch { /* ID is still usable. */ }
    }
    const prev = byKey.get(key);
    if (!prev) byKey.set(key,{ ...item, origins:[{ entity:item.entity, provider:item.provider, source:item.source, id:item.id }] });
    else prev.origins.push({ entity:item.entity, provider:item.provider, source:item.source, id:item.id });
  }
  return [...byKey.values()];
}

export function itemsFor(d,a,remote=[]) {
  const entities = [a.entity,...sources(d,a)];
  const all = [...d.manual,...remote].filter(n => entities.includes(n.entity));
  all.sort((x,y) => Number(y.entity === a.entity) - Number(x.entity === a.entity));
  return {
    news:dedupe(all.filter(n => n.kind === 'news')).sort((x,y) => y.publishedAt-x.publishedAt),
    events:dedupe(all.filter(n => n.kind === 'event' && n.eventDate >= isoDate(seconds()))).sort((x,y) => x.eventDate.localeCompare(y.eventDate))
  };
}

// A source adapter can also be added for RSS, investor relations or regulatory feeds.
export async function collect(api,d,a) {
  const calls = [];
  for (const entity of [a.entity, ...sources(d,a)]) {
    const listing = d.instruments.find(x => x.entity === entity && x.symbols.fh);
    const name = d.entities.find(x => x.id === entity).name;
    const tagged = rows => rows.map(x => ({ ...x, entity }));
    if (listing) {
      calls.push(api.request('news',{ asset:listing.id },3,900).then(tagged));
      if (entity === a.entity && listing.type !== 'ETF')
        calls.push(api.request('events',{ asset:listing.id },3,21600).then(tagged));
    } else if (name.length >= 3) {
      // Only literal mentions in actual general headlines. No causal inference.
      calls.push(api.request('headlines',{},4,900).then(rows => tagged(rows.filter(row =>
        row.headline.toLocaleLowerCase().includes(name.toLocaleLowerCase())))));
    }
  }
  const results = await Promise.allSettled(calls);
  return { entries:results.flatMap(x => x.value || []), issues:results.filter(x => x.reason).map(x => x.reason) };
}
