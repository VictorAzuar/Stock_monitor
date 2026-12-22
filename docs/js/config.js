export const VERSION = '0.1.0';

// Choose a real matrix, not a preallocated 7×3 board. Prefer filled, reasonably
// proportioned cards; preserve legibility and vertical scroll above capacity.
export function desktopGrid(count,width,height,{gap=10,minWidth=330,minHeight=285}={}) {
  count=Math.max(1,count);
  const maxColumns=Math.max(1,Math.min(7,Math.floor((width+gap)/(minWidth+gap))));
  const fitRows=Math.max(1,Math.min(3,Math.floor((height+gap)/(minHeight+gap))));
  const rowLimit=count<=maxColumns*fitRows?fitRows:3;
  let best;
  for(let columns=1;columns<=Math.min(count,maxColumns);columns++) {
    const rows=Math.ceil(count/columns);
    if(rows>rowLimit)continue;
    const cardWidth=(width-(columns-1)*gap)/columns;
    const cardHeight=Math.max(minHeight,(height-(rows-1)*gap)/rows);
    const holes=columns*rows-count;
    const score=Math.abs(Math.log(Math.max(1,cardWidth)/cardHeight/1.05))+1.6*holes/count;
    if(!best||score<best.score)best={columns,rows,holes,score};
  }
  if(!best) {
    const rows=Math.ceil(count/maxColumns);
    best={columns:maxColumns,rows,holes:maxColumns*rows-count};
  }
  return {columns:best.columns,rows:best.rows,visibleRows:Math.min(3,best.rows),holes:best.holes};
}
export const windows = { '24h': '24 h', session: 'Sesión', '5d': '5 d', '1m': '1 m', '3m': '3 m', '6m': '6 m', '1y': '1 a', '5y': '5 a' };
export const modes = { cards: 'Tarjetas', normalized: 'Rentabilidad', delta: 'Delta', smooth: 'Delta suavizada', calendar:'Calendario' };
// Cards are the primary view; recall the selected secondary independently.
export const isSecondary = mode => mode !== 'cards' && Object.hasOwn(modes,mode);
export const secondaryMode = prefs => isSecondary(prefs.mode) ? prefs.mode : isSecondary(prefs.lastSecondary) ? prefs.lastSecondary : 'calendar';
export function setMode(prefs,mode) {
  if (!Object.hasOwn(modes,mode)) return;
  prefs.lastSecondary = isSecondary(mode) ? mode : secondaryMode(prefs);
  prefs.mode = mode;
}
export function toggleMode(prefs) { setMode(prefs,prefs.mode==='cards' ? secondaryMode(prefs) : 'cards'); }
export const markets = { all: 'Todos los mercados', US: 'Estados Unidos', EU: 'Europa', DE: 'Alemania · Xetra', ES: 'España · BME', UK: 'Reino Unido', AS: 'Asia' };
export const refreshOptions = [0, 5, 15, 30, 60];
export const us = mic => ['XNAS','XNYS','XNGS','XNMS','XNCM','ARCX','XASE','BATS'].includes(mic);
// US-focused catalog; other listings remain in saved panels.
export const availableAsset = a => Boolean(a && us(a.mic) && a.currency === 'USD');
// Only hide a loaded card when neither endpoint offers data; a temporary
// failure, missing API key, or unsupported historical interval alone is not proof.
export function noProviderCoverage(record) {
  const absent = error => ['NO_COVERAGE','PLAN_OR_PERMISSION','NO_QUOTE','NO_SERIES'].includes(error?.code);
  return Boolean(record && !record.series && !record.quote && absent(record.seriesError)
    && absent(record.quoteError) && (!record.quoteError.fallbackError || absent(record.quoteError.fallbackError)));
}
export const providers = { td: 'Twelve Data', fh: 'Finnhub', manual: 'Manual', app: 'Worker' };
export function inMarket(a, market) {
  switch (market) {
    case 'US': return us(a.mic) || a.country === 'United States';
    case 'EU': return a.timezone.startsWith('Europe/');
    case 'DE': return a.mic === 'XETR' || a.country === 'Germany' || a.timezone === 'Europe/Berlin';
    case 'ES': return a.mic === 'XMAD' || a.country === 'Spain' || a.timezone === 'Europe/Madrid';
    case 'UK': return a.mic === 'XLON' || a.timezone === 'Europe/London';
    case 'AS': return a.timezone.startsWith('Asia/');
    default: return true;
  }
}
export function colorFor(id) {
  const palette = ['#76cc45','#f88775','#58b6ff','#ffb54e','#c498ff','#ff78ae','#56dacf','#7594ff',
    '#dbcf5b','#67e3a9','#ea8bf1','#c4bcfe','#efad88','#73cbe3','#a0af65','#f57183'];
  const index = ['NVDA','AMD','MSFT','AMZN','GOOGL','ORCL','AAPL','META','AVGO','CRWV','MU','VRT','INTC','TSM','ASML','NVD'].indexOf(id.split(':')[1]);
  if (index >= 0) return palette[index];
  const hash = [...id].reduce((acc,c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7);
  return `hsl(${hash % 360} 70% 64%)`;
}
