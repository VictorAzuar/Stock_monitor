import { normalizeStyle, normalizePresets } from './appearance.js';
import { markets, modes, windows, refreshOptions, us, secondaryMode } from './config.js';

const locations = {
  XNAS: ['Nasdaq', 'USD', 'America/New_York'], XNYS: ['NYSE', 'USD', 'America/New_York'],
  ARCX: ['NYSE Arca', 'USD', 'America/New_York'], XETR: ['Xetra', 'EUR', 'Europe/Berlin'],
  XTKS: ['Tokyo', 'JPY', 'Asia/Tokyo'], XTAI: ['Taiwán', 'TWD', 'Asia/Taipei'],
  XLON: ['LSE', 'GBp', 'Europe/London'], XMAD: ['BME', 'EUR', 'Europe/Madrid'],
  XPAR: ['Euronext París', 'EUR', 'Europe/Paris'], XAMS: ['Euronext Ámsterdam', 'EUR', 'Europe/Amsterdam']
};
const catalog = [
  ['NVDA','NVIDIA'],['AMD','AMD'],['MSFT','Microsoft'],['AMZN','Amazon'],
  ['GOOGL','Alphabet'],['ORCL','Oracle','XNYS'],['AAPL','Apple'],['META','Meta'],
  ['AVGO','Broadcom'],['CRWV','CoreWeave'],['MU','Micron'],['VRT','Vertiv','XNYS'],
  ['INTC','Intel'],['TSM','TSMC','XNYS',null,'ADR'],['ASML','ASML'],
  ['TSLA','Tesla'],['7203','Toyota','XTKS'],['BMW','BMW','XETR'],['MBG','Mercedes-Benz','XETR'],
  ['F','Ford','XNYS'],['AIR','Airbus','XPAR'],['BA','Boeing','XNYS'],['RR','Rolls-Royce','XLON'],
  ['NKE','Nike','XNYS'],['ADS','Adidas','XETR'],['ITX','Inditex','XMAD'],
  ['SPY','S&P 500 · SPDR','ARCX',null,'ETF'],['QQQ','Nasdaq 100 · Invesco','XNAS',null,'ETF'],
  ['SOXX','iShares Semiconductor','XNAS',null,'ETF'],['FEZ','Euro Stoxx 50 · SPDR','ARCX',null,'ETF'],
  ['NVD','NVIDIA','XETR','NVDA'],['2330','TSMC','XTAI','TSM'],['ASML','ASML','XAMS','ASML'],
  ['TM','Toyota','XNYS','7203','ADR']
];
const lists = [
  ['Artificial Intelligence','NVDA AMD MSFT AMZN GOOGL ORCL AAPL META'],
  ['AI Infrastructure','NVDA AVGO CRWV ORCL MU VRT'], ['Semiconductors','NVDA AMD INTC TSM ASML AVGO MU'],
  ['Automotive','TSLA 7203 BMW MBG F'], ['Aerospace','AIR BA RR'], ['Fashion','NKE ADS ITX'],
  ['Market Benchmarks','SPY QQQ SOXX FEZ']
];

export function newDashboard() {
  const entities = [{ id:'openai', name:'OpenAI' },{ id:'anthropic', name:'Anthropic' }];
  const instruments = catalog.map(([ticker,name,mic='XNAS',parent,type='Acción']) => {
    if (!parent) entities.push({ id:ticker, name });
    const [exchange,currency,timezone] = locations[mic];
    return { id:mic + ':' + ticker,ticker,name,mic,exchange,currency,timezone,type,
      entity:parent || ticker, symbols:{ td:ticker, fh:us(mic) ? ticker : null } };
  });
  const collections = lists.map(([name,tickers],i) => ({
    id:'group-' + i, name, assets:tickers.split(' ').map(t => instruments.find(x => x.ticker === t).id)
  }));
  const relations = [];
  function relate(source, targets) {
    for (const to of targets.split(' ')) relations.push({ from:source, to });
  }
  relate('anthropic','NVDA AMZN GOOGL');
  relate('openai','MSFT ORCL NVDA CRWV');
  relate('TSM','NVDA AMD');
  relate('ASML','NVDA AMD INTC TSM AVGO MU');
  return { schemaVersion:1, entities,instruments,collections,relations,overrides:[],manual:[],
    prefs:{ collection:collections[0].id, market:'all', mode:'cards', lastSecondary:'calendar', layout:'normal', sort:'losses', sortVersion:2, axisDetails:false, window:'24h', theme:'dark', sma:5, refresh:0, currency:'local', hidden:[] } };
}

export const current = d => d.collections.find(c => c.id === d.prefs.collection);
export const instrument = (d,id) => d.instruments.find(a => a.id === id);
export function sources(d,a) {
  return d.overrides.find(o => o.asset === a.id)?.entities ??
    d.relations.filter(r => r.to === a.entity).map(r => r.from);
}
export function createCollection(d,name,duplicate = false) {
  if (d.collections.length >= 100) throw Error('Se ha alcanzado el límite de 100 colecciones.');
  const id = crypto.randomUUID();
  d.collections.push({ id, name, assets:duplicate ? [...current(d).assets] : [] });
  d.prefs.collection = id;
}
// Membership is local to the active collection; keep the instrument and its other memberships.
export function removeInstrument(d,id) {
  const c=current(d);
  if (!c.assets.includes(id)) return false;
  c.assets=c.assets.filter(asset=>asset!==id);
  return true;
}
export function move(d, id, offset) {
  const items = current(d).assets;
  const i = items.indexOf(id);
  if (i >= 0 && i + offset >= 0 && i + offset < items.length) items.splice(i + offset, 0, ...items.splice(i,1));
}
export function addInstrument(d, row, entity) {
  if (!instrument(d, row.id)) {
    if (!entity) {
      entity = crypto.randomUUID();
      d.entities.push({ id:entity, name:row.name });
    }
    d.instruments.push({ ...row, entity, symbols:{ td:row.ticker, fh:us(row.mic) ? row.ticker : null } });
  }
  if (!current(d).assets.includes(row.id)) current(d).assets.push(row.id);
}

// Rebuild from a whitelist. An imported file may never change the Worker origin or session.
export function validate(data) {
  const ok = pass => { if (!pass) throw Error('Archivo de panel incompatible o incompleto.'); };
  const str = (v, max=120, optional=false) => {
    ok((optional && v == null) || (typeof v === 'string' && v.length <= max && (optional || v.trim())));
    return v;
  };
  const list = (v, max=1000) => { ok(Array.isArray(v) && v.length <= max); return v; };
  const ids = rows => {
    const set = new Set(rows.map(r => str(r.id,64)));
    ok(set.size === rows.length && [...set].every(id => /^[A-Za-z0-9.:_-]+$/.test(id)));
    return set;
  };
  const ref = (set, id) => { ok(set.has(id)); return id; };
  const refs = (set,v) => [...new Set(list(v).map(x => ref(set,x)))];
  ok(data?.schemaVersion === 1);
  const entities = list(data.entities).map(x => ({ id:x.id, name:str(x.name) }));
  const es = ids(entities);
  ok(es.size > 0);
  const instruments = list(data.instruments).map(x => {
    ok(typeof x.mic === 'string' && typeof x.ticker === 'string');
    ok(/^[A-Z0-9]{4}:[A-Z0-9][A-Z0-9.-]{0,20}$/.test(x.id) && x.id === x.mic + ':' + x.ticker);
    ok(typeof x.currency === 'string' && /^[a-zA-Z]{3}$/.test(x.currency));
    new Intl.DateTimeFormat('es', { timeZone:str(x.timezone) });
    return { id:x.id, name:str(x.name), mic:x.mic, ticker:x.ticker, exchange:str(x.exchange),
      currency:x.currency, timezone:x.timezone, type:str(x.type,120,true) || 'Valor', country:str(x.country,120,true),
      entity:ref(es,x.entity), symbols:{ td:x.ticker, fh:us(x.mic) ? x.ticker : null } };
  });
  const ins = ids(instruments);
  const collections = list(data.collections,100).map(x => ({ id:x.id, name:str(x.name,64), assets:refs(ins,x.assets) }));
  const cs = ids(collections);
  const relations = list(data.relations,5000).map(x => ({ from:ref(es,x.from), to:ref(es,x.to) }));
  const overrides = list(data.overrides).map(x => ({ asset:ref(ins,x.asset), entities:refs(es,x.entities) }));
  const manual = list(data.manual).map(x => {
    ok(['news','event'].includes(x.kind) && Number.isFinite(x.retrievedAt) && Number.isFinite(x.publishedAt));
    ok(!x.url || /^https?:\/\//i.test(x.url));
    ok(x.kind !== 'event' || /^\d{4}-\d\d-\d\d$/.test(x.eventDate));
    return { id:str(x.id), kind:x.kind, headline:str(x.headline,350), summary:str(x.summary,2000,true), entity:ref(es,x.entity),
      url:str(x.url,2048,true), publishedAt:x.publishedAt, eventDate:str(x.eventDate,10,true), category:str(x.category),
      retrievedAt:x.retrievedAt, source:str(x.source), provider:'manual' };
  });
  const p = data.prefs;
  ok(Object.hasOwn(markets,p.market) && Object.hasOwn(modes,p.mode) && Object.hasOwn(windows,p.window));
  ok(['light','dark'].includes(p.theme) && Number.isInteger(p.sma) && p.sma >= 2 && p.sma <= 50);
  ok(refreshOptions.includes(p.refresh) && ['local','EUR','USD'].includes(p.currency));
  const prefs = { collection:ref(cs,p.collection), market:p.market, mode:p.mode, lastSecondary:secondaryMode(p), layout:p.layout === 'compact' ? 'compact' : 'normal', sort:p.sort === 'custom' || p.sort === 'losses' || (p.sort === 'gains' && p.sortVersion === 2) ? p.sort : 'losses', sortVersion:2, axisDetails:p.axisDetails === true, window:p.window,
    theme:p.theme, style:p.style ? normalizeStyle({...p.style,theme:p.theme},p.theme) : null, stylePresets:normalizePresets(p.stylePresets), stylePresetId:typeof p.stylePresetId==='string' && /^[a-z0-9-]{1,70}$/i.test(p.stylePresetId)?p.stylePresetId:'', calendarScale:['months','weeks','days'].includes(p.calendarScale)?p.calendarScale:'months', sma:p.sma, refresh:p.refresh, currency:p.currency, hidden:refs(ins,p.hidden || []) };
  return { schemaVersion:1, entities, instruments, collections, relations, overrides, manual, prefs };
}

