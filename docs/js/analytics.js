export const seconds = () => Math.floor(Date.now() / 1000);
export const steps = { '5min':300, '15min':900, '30min':1800, '1day':86400 };
export const isoDate = t => new Date(t * 1000).toISOString().slice(0,10);
export const valid = value => Number.isFinite(value) && value > 0;
export const change = (a,b) => valid(a) && valid(b) ? 100 * (b/a - 1) : null;
export const timeLabel = (t, daily = false) => !t ? '—' :
  new Date(t * 1000).toLocaleString('es-ES',daily ? { day:'numeric', month:'short',year:'2-digit',timeZone:'UTC' }
    : { day:'numeric', month:'short', hour:'2-digit',minute:'2-digit' });

export function startOf(window, now) {
  if (window === '24h') return now - 86400;
  if (window === '5d') return now - 5 * 86400;
  const months = { '1m':1, '3m':3, '6m':6, '1y':12, '5y':60 }[window] || 0;
  const day = new Date(now * 1000);
  const target = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - months, 1));
  const end = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  target.setUTCDate(Math.min(day.getUTCDate(), end.getUTCDate()));
  return target.getTime() / 1000;
}

export function clip(points, window, timezone, now = seconds()) {
  const clean = new Map();
  for (const p of points) if (Number.isInteger(p.time) && p.time <= now && valid(p.close)) clean.set(p.time,p);
  const all = [...clean.values()].sort((a,b) => a.time - b.time);
  if (!all.length) return { points:[], session:null };
  const lower = startOf(window,now);
  const subset = all.filter(x => x.time >= lower);
  if (window === '24h' || window === 'session') {
    const day = new Intl.DateTimeFormat('sv-SE',{ timeZone:timezone });
    const dateOf = t => day.format(t * 1000);
    const last = dateOf(all.at(-1).time);
    const weekend = [0,6].includes(new Date(dateOf(now) + 'T00:00Z').getUTCDay());
    if (window === 'session' || !subset.length || (weekend && last !== dateOf(now))) {
      return { points:all.filter(p => dateOf(p.time) === last), session:last };
    }
  }
  return { points:subset, session:null };
}

// Rank by the same local-currency percentage shown in each card. Missing or
// single-sample series do not represent a zero return; ties keep custom order.
export function rankAssets(assets,records,window,order='losses',now=seconds()) {
  const values=assets.map((asset,index)=>{
    const {points}=clip(records.get(asset.id)?.series?.points || [],window,asset.timezone,now);
    return {asset,index,trend:points.length>1 ? change(points[0].close,points.at(-1).close) : null};
  });
  if (order==='custom') return values;
  return values.sort((a,b)=>{
    const knownA=Number.isFinite(a.trend),knownB=Number.isFinite(b.trend);
    if (knownA!==knownB) return knownA?-1:1;
    if (!knownA) return a.index-b.index;
    return (order==='losses' ? a.trend-b.trend : b.trend-a.trend) || a.index-b.index;
  });
}

export function normalized(points) {
  const rows = points.filter(p => valid(p.close));
  return rows.map(p => ({ time:p.time, value:change(rows[0].close,p.close) }));
}
export function delta(points, step) {
  const values = [];
  for (let i=1; i<points.length; i++) {
    const p = points[i], prev = points[i-1];
    if (step < 86400 && p.time - prev.time !== step) continue;
    const value = change(prev.close,p.close);
    if (value !== null) values.push({ time:p.time,value, previous:prev.time });
  }
  return values;
}
export function smooth(values, n) {
  if (!Number.isInteger(n) || n < 2) throw RangeError('SMA');
  const out = [], buffer = [];
  let sum = 0;
  for (const item of values) {
    if (buffer.length && item.previous !== buffer.at(-1).time) { buffer.length=0; sum=0; }
    buffer.push(item);
    sum += item.value;
    if (buffer.length > n) sum -= buffer.shift().value;
    if (buffer.length === n) out.push({ time:item.time, value:sum/n, previous:buffer[0].previous });
  }
  return out;
}

// Outer join. Whitespace has only a timestamp. It is never a zero or a forward-filled price.
export function align(rows) {
  const times = [...new Set(rows.flatMap(r => r.points.map(p => p.time)))].sort((a,b) => a-b);
  // Different exchange holidays can also change the elapsed time of daily deltas.
  const ranges = new Map();
  for (const row of rows) for (const p of row.points) {
    if (p.previous == null) continue;
    if (!ranges.has(p.time)) ranges.set(p.time,new Set());
    ranges.get(p.time).add(p.previous);
  }
  return rows.map(row => {
    const lookup = new Map(row.points.map(p => [p.time,p]));
    return { ...row, points:times.map(time => ranges.get(time)?.size > 1 ? { time } : lookup.get(time) || { time }) };
  });
}
export function convert(points, rates, factor = 1) {
  const lookup = new Map(rates.filter(p => valid(p.close)).map(p => [p.time,p.close]));
  return points.flatMap(p => lookup.has(p.time) && valid(p.close)
    ? [{ time:p.time, close:p.close * lookup.get(p.time) * factor }] : []);
}
export function compare(points, mode, interval, n) {
  if (mode === 'normalized') return normalized(points);
  const values = delta(points,steps[interval]);
  return mode === 'smooth' ? smooth(values,n) : values;
}

export function quality(q, now = seconds()) {
  if (!q) return 'Sin cotización';
  const age = now - q.time;
  if (age > 4*86400 || (q.open && age > 3600 && q.timeKind !== 'bar-open')) return 'Obsoleto';
  if (q.timeKind === 'bar-open') return 'Hora de apertura de vela';
  if (q.open === false) return 'Última sesión';
  if (age > 900) return q.open ? 'Retrasado' : 'Antigüedad > 15 min';
  return 'Reciente';
}

