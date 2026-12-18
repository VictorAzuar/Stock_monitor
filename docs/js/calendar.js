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
export function isoWeek(day) {
  const thursday=date(addDays(weekStart(day),3)),year=thursday.getUTCFullYear();
  const first=weekStart(year+'-01-04');
  return {year,week:1+Math.round((date(weekStart(day))-date(first))/(7*DAY))};
}
export function calendarPeriod(anchor,scale) {
  const start=scale==='months'?monthStart(anchor):scale==='weeks'?weekStart(anchor):anchor;
  const length=scale==='months'?(date(monthStart(start,1))-date(start))/DAY:scale==='weeks'?7:1;
  return {start,end:addDays(start,length-1),days:range(start,length),offset:scale==='months'?(date(start).getUTCDay()+6)%7:0};
}
export function shiftPeriod(anchor,scale,direction) {
  if(scale==='months'){
    const start=monthStart(anchor,direction);
    const length=(date(monthStart(start,1))-date(start))/DAY;
    return addDays(start,Math.min(date(anchor).getUTCDate(),length)-1);
  }
  return addDays(anchor,direction*(scale==='weeks'?7:1));
}
export function calendarPeriods(anchor,scale) {
  const start=scale==='days'?weekStart(anchor):anchor;
  return Array.from({length:scale==='days'?7:4},(_,i)=>calendarPeriod(shiftPeriod(start,scale,i),scale));
}
export function expandedPeriods(anchor,scale) {
  return Array.from({length:7},(_,i)=>calendarPeriod(shiftPeriod(anchor,scale,i-3),scale));
}
export function focusPeriod(anchor,scale,start) {
  const p=calendarPeriod(start,scale);
  if(anchor>=p.start&&anchor<=p.end)return anchor;
  if(today()>=p.start&&today()<=p.end)return today();
  if(scale==='months')return addDays(start,Math.min(date(anchor).getUTCDate(),p.days.length)-1);
  if(scale==='weeks')return addDays(start,(date(anchor).getUTCDay()+6)%7);
  return start;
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
function eventRow(e,scale) {
  const url=/^https?:\/\//i.test(e.url)?e.url:null;
  return `<div class="calendar-event"><b>${esc(e.tickers.join(' · '))}</b><div><span>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(e.headline)}</a>`:esc(e.headline)}</span><small>${scale==='days'?esc(short(e.eventDate)):`<button class="calendar-date" data-act="calendar-day" data-id="${e.eventDate}" aria-label="Ver semana de ${esc(dayLabel(e.eventDate))}">${esc(short(e.eventDate))}</button>`} · ${esc(e.source)}${timing[e.timing]?' · '+esc(timing[e.timing]):''}</small></div></div>`;
}
const periodTitle=(p,scale)=>{
  if(scale==='months')return monthLabel(p.start);
  if(scale==='weeks'){const {week,year}=isoWeek(p.start);return 'Semana '+week+' · '+year+' · '+short(p.start)+' – '+short(p.end);}
  return dayLabel(p.start);
};
function dayGrid(p,rows,scale,todays) {
  if(scale==='days')return '';
  const weekdays=['L','M','X','J','V','S','D'];
  return `<div class="calendar-day-grid" role="group" aria-label="Días del periodo">${weekdays.map(x=>`<small class="calendar-weekday">${x}</small>`).join('')}${'<span></span>'.repeat(p.offset)}${p.days.map(day=>{
    const events=rows.filter(e=>e.eventDate===day),tickers=[...new Set(events.flatMap(e=>e.tickers))];
    return `<button class="calendar-day-cell ${day===todays?'today':''} ${events.length?'has-event':''}" data-act="calendar-day" data-id="${day}" aria-label="${esc(dayLabel(day))}${tickers.length?' · '+esc(tickers.join(', ')):''}" ${day===todays?'aria-current="date"':''}><span>${date(day).getUTCDate()}</span>${tickers.length?`<small>${esc(tickers[0])}${tickers.length>1?' +'+(tickers.length-1):''}</small>`:''}</button>`;
  }).join('')}</div>`;
}
export function calendarView(d,targets,records,anchor,scale,connected,expanded=false) {
  const events=calendarEvents(d,targets,records),periods=expanded?expandedPeriods(anchor,scale):calendarPeriods(anchor,scale);
  const todays=today();
  const fullPeriod=p=>events.filter(e=>e.eventDate>=p.start&&e.eventDate<=p.end);
  const status=targets.filter(t=>t.listing);
  const pending=connected?status.filter(t=>!records.has(t.entity)||records.get(t.entity).status==='loading').length:0;
  const failures=status.filter(t=>records.get(t.entity)?.status==='error');
  const emptyLabel=pending?'Consultando…':!connected?'Sin eventos manuales':!status.length?'Calendario automático no aplicable':failures.length?'Sin eventos cargados · cobertura parcial':'Sin eventos publicados';
  const label=expanded?periodTitle(calendarPeriod(anchor,scale),scale):scale==='months'?monthLabel(periods[0].start)+' – '+monthLabel(periods.at(-1).end):short(periods[0].start)+' – '+short(periods.at(-1).end)+' '+date(periods.at(-1).end).getUTCFullYear();
  return `<div class="calendar-toolbar"><div class="row calendar-zoom-row"><div class="segments" role="group" aria-label="Resolución del calendario">${Object.entries(scales).map(([k,v])=>`<button data-act="calendar-scale" data-id="${k}" aria-pressed="${scale===k}">${v}</button>`).join('')}</div>
    ${btn('quick-mode','grid','Volver a tarjetas')}</div><div class="row calendar-nav">${btn('calendar-prev','left','Periodo anterior')}<b id="calendar-range">${esc(label)}</b>${btn('calendar-next','right','Periodo siguiente')}${action('calendar-today','Hoy','','text')}</div></div>
    <div class="calendar-periods ${scale} ${expanded?'calendar-carousel':'calendar-collapsed'}" ${expanded?'tabindex="0" aria-label="Desliza horizontalmente para cambiar de periodo"':''}>${periods.map(p=>{
      const rows=fullPeriod(p),current=p.start<=todays&&todays<=p.end,title=periodTitle(p,scale);
      return `<section class="calendar-period ${current?'current-period':''}" data-period="${p.start}" data-title="${esc(title)}"><button class="calendar-heading calendar-disclosure" data-act="${expanded?'calendar-collapse':'calendar-expand'}" data-id="${p.start}" aria-expanded="${expanded}"><span>${esc(title)}${current?' <small class="calendar-current-label">Hoy</small>':''}</span><small>${rows.length?rows.length+' '+(rows.length===1?'evento':'eventos'):''}</small>${icon('down')}</button>
        ${expanded?dayGrid(p,rows,scale,todays):''}
        <div class="calendar-agenda">${rows.map(e=>eventRow(e,scale)).join('')||`<small class="calendar-empty">${esc(p.start>addDays(todays,90)?'Fuera del horizonte automático':emptyLabel)}</small>`}</div></section>`;
    }).join('')}</div>
    <div class="calendar-meta"><small>${pending?'Consultando '+pending+' emisores…':!connected?'Sin conexión · eventos manuales':!status.length?'Calendario automático no aplicable para estos activos':failures.length?'Cobertura parcial · '+failures.length+' emisores sin consultar':'Calendario de resultados de Finnhub · hasta 90 días según cobertura'}</small>
    ${failures.length?`<details class="data-issues"><summary>Ver incidencias</summary>${failures.map(t=>`<small>${esc(t.tickers.join(', '))} · ${esc(records.get(t.entity)?.message||'No disponible')}</small>`).join('')}</details>`:''}</div>`;
}
