import { esc, btn, action } from './view.js';
import { icon } from './icons.js';
import { availableAsset } from './config.js';

const DAY=86400000;
export const scales={months:'Meses',weeks:'Semanas',days:'Días'};
export const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
export function validDay(day) {
  return typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day+'T00:00:00Z'))
    && new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
}
const date=day=>new Date(day+'T00:00:00Z');
const iso=d=>d.toISOString().slice(0,10);
export const addDays=(day,n)=>iso(new Date(date(day).getTime()+n*DAY));
export function monthStart(day,n=0) { const d=date(day); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth()+n); return iso(d); }
export const weekStart=day=>addDays(day,-(date(day).getUTCDay()+6)%7);
const range=(start,n)=>Array.from({length:n},(_,i)=>addDays(start,i));
export function calendarPeriods(anchor,scale) {
  if(scale==='months')return Array.from({length:4},(_,i)=>{
    const start=monthStart(anchor,i), next=monthStart(start,1), length=(date(next)-date(start))/DAY;
    return {start,end:addDays(next,-1),days:range(start,length),offset:(date(start).getUTCDay()+6)%7};
  });
  const start=scale==='weeks'?weekStart(anchor):anchor;
  return Array.from({length:scale==='weeks'?4:7},(_,i)=>{
    const day=addDays(start,i*(scale==='weeks'?7:1));
    return {start:day,end:addDays(day,scale==='weeks'?6:0),days:range(day,scale==='weeks'?7:1),offset:0};
  });
}
export function shiftCalendar(anchor,scale,direction) {
  return scale==='months'?monthStart(anchor,direction*4):addDays(anchor,direction*(scale==='weeks'?28:7));
}
export function calendarTargets(d,assets) {
  const result=new Map();
  for(const a of assets.filter(availableAsset)){
    if(result.has(a.entity)) {
      result.get(a.entity).tickers.push(a.ticker); continue;
    }
    const listing=d.instruments.find(x=>x.entity===a.entity && availableAsset(x) && x.symbols.fh && x.type!=='ETF');
    result.set(a.entity,{entity:a.entity,tickers:[a.ticker],listing,asset:a});
  }
  return [...result.values()];
}
export async function fetchCalendar(api,target) {
  if(!target.listing)return {status:'unsupported',events:[]};
  const rows=await api.request('events',{asset:target.listing.id},3,21600);
  if(!Array.isArray(rows))throw Object.assign(Error('INVALID_DATA'),{code:'INVALID_DATA'});
  return {status:'ok',events:rows.filter(n=>n?.kind==='event' && validDay(n.eventDate)).map(n=>({...n,entity:target.entity}))};
}
export function calendarEvents(d,targets,records) {
  const unique=new Map();
  for(const t of targets){
    const events=[...d.manual.filter(e=>e.entity===t.entity),...(records.get(t.entity)?.events||[])];
    for(const n of events){
      if(n.kind!=='event'||!validDay(n.eventDate))continue;
      const key=t.entity+':'+n.id+':'+n.eventDate;
      if(!unique.has(key))unique.set(key,{...n,tickers:[...new Set(t.tickers)].sort()});
    }
  }
  return [...unique.values()].sort((a,b)=>a.eventDate.localeCompare(b.eventDate)||a.tickers.join().localeCompare(b.tickers.join()));
}
const format=(day,options)=>date(day).toLocaleDateString('es-ES',{timeZone:'UTC',...options});
const dayLabel=day=>format(day,{weekday:'short',day:'numeric',month:'short'});
const monthLabel=day=>format(day,{month:'long',year:'numeric'});
const short=day=>format(day,{day:'numeric',month:'short'});
const timing={bmo:'Antes de apertura',amc:'Tras cierre',dmh:'Durante sesión'};
function eventRow(e) {
  const url=/^https?:\/\//i.test(e.url)?e.url:null;
  return `<div class="calendar-event"><b>${esc(e.tickers.join(' · '))}</b><div><span>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(e.headline)}</a>`:esc(e.headline)}</span><small>${esc(short(e.eventDate))} · ${esc(e.source)}${timing[e.timing]?' · '+esc(timing[e.timing]):''}</small></div></div>`;
}
export function calendarView(d,targets,records,anchor,scale,connected) {
  const events=calendarEvents(d,targets,records);
  const periods=calendarPeriods(anchor,scale);
  const byDay=new Map();
  for(const e of events){if(!byDay.has(e.eventDate))byDay.set(e.eventDate,[]);byDay.get(e.eventDate).push(e);}
  const todays=today();
  const dayCell=day=>{
    const rows=byDay.get(day)||[],code=rows.map(e=>e.tickers.join('/')).join(', ');
    return `<button class="calendar-cell ${day===todays?'today':''} ${rows.length?'has-event':''}" data-act="calendar-day" data-id="${day}" aria-label="${esc(dayLabel(day))}${code?' · '+esc(code):''}"><span>${date(day).getUTCDate()}</span>${rows.length?`<small class="calendar-ticker">${esc(rows[0].tickers[0])}</small>${rows.length>1?`<i>+${rows.length-1}</i>`:''}`:''}</button>`;
  };
  const fullPeriod=p=>events.filter(e=>e.eventDate>=p.start&&e.eventDate<=p.end);
  const status=targets.filter(t=>t.listing);
  const pending=connected?status.filter(t=>!records.has(t.entity)||records.get(t.entity).status==='loading').length:0;
  const failures=status.filter(t=>records.get(t.entity)?.status==='error');
  const emptyLabel=pending?'Consultando…':!connected?'Sin eventos manuales':!status.length?'Calendario automático no aplicable':failures.length?'Sin eventos cargados · cobertura parcial':'Sin eventos publicados';
  const label=scale==='months'?monthLabel(periods[0].start)+' – '+monthLabel(periods.at(-1).end):short(periods[0].start)+' – '+short(periods.at(-1).end)+' '+date(periods.at(-1).end).getUTCFullYear();
  return `<div class="calendar-toolbar"><div class="row calendar-zoom-row"><div class="segments" role="group" aria-label="Zoom del calendario">${Object.entries(scales).map(([k,v])=>`<button data-act="calendar-scale" data-id="${k}" aria-pressed="${scale===k}">${v}</button>`).join('')}</div>
    ${btn('quick-mode','grid','Volver a tarjetas')}</div><div class="row calendar-nav">${btn('calendar-prev','left','Periodo anterior')}<b>${esc(label)}</b>${btn('calendar-next','right','Periodo siguiente')}${action('calendar-today','Hoy','','text')}</div></div>
    <div class="calendar-periods ${scale}">${periods.map(p=>{
      const rows=fullPeriod(p);
      const title=scale==='months'?monthLabel(p.start):scale==='weeks'?short(p.start)+' – '+short(p.end):dayLabel(p.start);
      return `<section class="calendar-period"><div class="row calendar-heading">${scale==='days'?`<h3>${esc(title)}</h3>`:`<button class="calendar-drill" data-act="calendar-drill" data-id="${p.start}">${esc(title)}${icon('right')}</button>`}<small>${rows.length||''}</small></div>
        ${scale!=='days'?`<div class="calendar-grid">${['L','M','X','J','V','S','D'].map(x=>`<small class="calendar-weekday">${x}</small>`).join('')}${'<span></span>'.repeat(p.offset)}${p.days.map(dayCell).join('')}</div>`:''}
        <div class="calendar-agenda">${rows.map(eventRow).join('')||`<small class="calendar-empty">${esc(p.start>addDays(todays,90)?'Fuera del horizonte automático':emptyLabel)}</small>`}</div></section>`;
    }).join('')}</div>
    <div class="calendar-meta"><small>${pending?'Consultando '+pending+' emisores…':!connected?'Sin conexión · eventos manuales':!status.length?'Calendario automático no aplicable para estos activos':failures.length?'Cobertura parcial · '+failures.length+' emisores sin consultar':'Calendario de resultados de Finnhub · hasta 90 días según cobertura'}</small>
    ${failures.length?`<details class="data-issues"><summary>Ver incidencias</summary>${failures.map(t=>`<small>${esc(t.tickers.join(', '))} · ${esc(records.get(t.entity)?.message||'No disponible')}</small>`).join('')}</details>`:''}</div>`;
}
