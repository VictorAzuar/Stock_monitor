import test from 'node:test';
import assert from 'node:assert/strict';
import {validDay,calendarPeriods,shiftCalendar,isoWeek,expandedPeriods,focusPeriod,shiftPeriod,calendarTargets,calendarEvents,fetchCalendar,calendarView} from '../docs/js/calendar.js';
import {newDashboard,validate} from '../docs/js/dashboards.js';
import {secondaryMode,setMode,toggleMode} from '../docs/js/config.js';
import {feed,compactFeed,desktopFeed,desktopFeedContent,sidebar,viewOptions,controls,windowSelector,priceView,quoteView,cardHead,dataStatusView} from '../docs/js/view.js';
import {saveCustomStyle,matchingStyle,classicStyle,builtInStyles} from '../docs/js/appearance.js';
import {save,load} from '../docs/js/storage.js';
test('calendar zoom uses calendar dates, Monday weeks, leap days and year boundaries',()=>{
  const months=calendarPeriods('2027-12-18','months');
  assert.equal(months.length,4);
  assert.equal(months[0].start,'2027-12-01');assert.equal(months[3].end,'2028-03-31');
  assert.equal(months[2].days.length,29);
  assert.equal(calendarPeriods('2026-12-18','weeks')[0].start,'2026-12-14');
  assert.equal(calendarPeriods('2026-12-18','days').at(-1).end,'2026-12-20');
  assert.equal(shiftCalendar('2026-12-18','months',1),'2027-04-01');
  assert.equal(shiftCalendar('2026-12-18','weeks',-1),'2026-11-20');
  assert.ok(!validDay('2027-02-29'));assert.ok(validDay('2028-02-29'));
});
test('calendar aggregates actual events per issuer and never asks for quotes or history',async()=>{
  const d=newDashboard();
  const a=d.instruments.find(a=>a.id==='XNAS:NVDA'), b=d.instruments.find(a=>a.id==='XNYS:ORCL');
  const targets=calendarTargets(d,[a,a,b]);
  assert.equal(targets.length,2);
  const calls=[];
  const data=await fetchCalendar({request:async(...args)=>{calls.push(args);return [{id:'e1',kind:'event',headline:'Resultados financieros',eventDate:'2027-01-20',source:'Finnhub',provider:'fh',timing:'amc'},{id:'invalid',kind:'event',eventDate:'2027-02-30'}];}},targets[0]);
  assert.equal(data.events.length,1);assert.equal(calls.length,1);assert.equal(calls[0][0],'events');assert.equal(calls[0][3],21600);
  const records=new Map([[a.entity,data]]);
  const rows=calendarEvents(d,targets,records);
  assert.equal(rows.length,1);assert.deepEqual(rows[0].tickers,['NVDA']);
  const html=calendarView(d,targets,records,'2026-12-18','months',true);
  assert.match(html,/2027-01-20/);assert.match(html,/NVDA/);assert.match(html,/Tras cierre/);assert.match(html,/Consultando 1 emisores/);
  assert.doesNotMatch(html,/calendar-grid|calendar-cell/);
  assert.equal((html.match(/<section class="calendar-period/g)||[]).length,4);
  const weekly=calendarView(d,targets,records,'2027-01-20','weeks',true);
  assert.doesNotMatch(weekly,/calendar-grid|calendar-cell/);
  assert.match(weekly,/NVDA/);
  const daily=calendarView(d,targets,records,'2027-01-20','days',true);
  assert.equal((daily.match(/<section class="calendar-period/g)||[]).length,7);
  assert.match(daily,/data-period="2027-01-18"/);
  assert.match(daily,/NVDA/);

});
test('events precede news in compact cards, normal cards and detail',()=>{
  const d=newDashboard(),a=d.instruments.find(a=>a.id==='XNAS:NVDA');
  const record={feed:{eventStatus:'ok',entries:[{id:'n',entity:a.entity,kind:'news',headline:'NOTICIA X',publishedAt:1,source:'Test'},{id:'e',entity:a.entity,kind:'event',headline:'EVENTO X',eventDate:'2099-01-01',source:'Test'}]}};
  for(const detail of [false,true]){const html=feed(d,a,record,true,true,detail);assert.ok(html.indexOf('EVENTO X')<html.indexOf('NOTICIA X'));}
  const compact=compactFeed(d,a,record,true);assert.ok(compact.indexOf('Eventos <b>')<compact.indexOf('Noticias <b>'));
});
test('save and edit an unnamed custom preset via stable ID; reload keeps exact raw colors',()=>{
  const d=newDashboard(),p=d.prefs;
  const first=saveCustomStyle(p,{...classicStyle('dark'),accent:'#603399'},'');
  assert.equal(first.name,'Personalizado');
  const edited=saveCustomStyle(p,{...first.style,accent:'#604499'},first.id,'');
  assert.equal(edited.id,first.id);assert.equal(p.stylePresets.length,1);
  p.style=edited.style;p.theme=edited.style.theme;
  const store=new Map();const storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
  save(d,storage);const restored=load(storage);
  assert.equal(restored.prefs.style.accent,'#604499');
  assert.equal(matchingStyle(restored.prefs),first.id);
  const same=saveCustomStyle(restored.prefs,builtInStyles[0].style,'');
  restored.prefs.style=same.style;restored.prefs.theme=same.style.theme;
  assert.equal(matchingStyle(restored.prefs),same.id);
  restored.prefs.mode='calendar';restored.prefs.calendarScale='weeks';
  assert.equal(validate(restored).prefs.calendarScale,'weeks');assert.equal(validate(restored).prefs.mode,'calendar');
});

test('quick toggle defaults to calendar and persists the last secondary including legacy migration',()=>{
  const d=newDashboard(),p=d.prefs;
  assert.equal(secondaryMode(p),'calendar');
  assert.match(controls(d,3),/Ver Calendario/);
  toggleMode(p);assert.equal(p.mode,'calendar');
  toggleMode(p);assert.equal(p.mode,'cards');
  setMode(p,'smooth');toggleMode(p);assert.equal(p.mode,'cards');
  assert.equal(p.lastSecondary,'smooth');
  assert.match(controls(d,3),/Ver Delta suavizada/);
  const store=new Map(),storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
  save(d,storage);const restored=load(storage);
  toggleMode(restored.prefs);assert.equal(restored.prefs.mode,'smooth');
  setMode(restored.prefs,'cards');toggleMode(restored.prefs);assert.equal(restored.prefs.mode,'smooth');
  delete p.lastSecondary;assert.equal(validate(d).prefs.lastSecondary,'calendar');
  p.mode='delta';assert.equal(validate(d).prefs.lastSecondary,'delta');
});

test('ISO week numbers, horizontal period pages and focus do not drift across resolutions',()=>{
  assert.deepEqual(isoWeek('2027-01-01'),{year:2026,week:53});
  assert.deepEqual(isoWeek('2027-01-04'),{year:2027,week:1});
  assert.deepEqual(isoWeek('2026-12-18'),{year:2026,week:51});
  const anchor='2026-12-18';
  assert.equal(expandedPeriods(anchor,'months')[3].start,'2026-12-01');
  assert.equal(expandedPeriods(anchor,'weeks')[3].start,'2026-12-14');
  assert.equal(expandedPeriods(anchor,'days')[3].start,anchor);
  assert.equal(focusPeriod(anchor,'months','2026-12-01'),anchor);
  assert.equal(focusPeriod(anchor,'weeks','2026-12-14'),anchor);
  assert.equal(shiftPeriod('2028-01-31','months',1),'2028-02-29');
  const d=newDashboard();
  const html=calendarView(d,[],new Map(),anchor,'months',false,true);
  assert.match(html,/calendar-carousel/);
  assert.equal((html.match(/class="calendar-day-cell/g)||[]).length,expandedPeriods(anchor,'months').reduce((n,p)=>n+p.days.length,0));
  const week=calendarView(d,[],new Map(),anchor,'weeks',false);
  assert.match(week,/Semana 51/);assert.doesNotMatch(week,/calendar-day-cell/);
});

test('desktop feed shows independent counters and only renders the requested detail',()=>{
  const d=newDashboard(),a=d.instruments.find(a=>a.id==='XNAS:NVDA');
  const record={feed:{eventStatus:'ok',entries:[{id:'n',entity:a.entity,kind:'news',headline:'NOTICIA X',publishedAt:1,source:'Test',url:'https://example.com'},{id:'e',entity:a.entity,kind:'event',headline:'EVENTO X',eventDate:'2099-01-01',source:'Test'}]}};
  const counts=desktopFeed(d,a,record,true);
  assert.match(counts,/data-act="open-events"/);assert.match(counts,/data-act="open-news"/);
  assert.doesNotMatch(counts,/NOTICIA X|EVENTO X/);
  const event=desktopFeedContent(d,a,record,true,'events');
  const news=desktopFeedContent(d,a,record,true,'news');
  assert.match(event,/EVENTO X/);assert.doesNotMatch(event,/NOTICIA X/);
  assert.match(news,/NOTICIA X/);assert.doesNotMatch(news,/EVENTO X/);
  assert.match(news,/href="https:\/\/example.com"/);
  assert.match(desktopFeedContent(d,a,{feed:{eventStatus:'error'}},true,'events'),/Calendario no disponible/);
  assert.match(desktopFeed(d,a,null,false),/—/);
});
test('desktop rail uses the same view preference fields without changing the mobile dashboard menu',()=>{
  const d=newDashboard();
  assert.doesNotMatch(sidebar(d),/data-pref="mode"/);
  for(const pref of ['mode','sort','layout','axisDetails']){
    assert.ok(sidebar(d,true).includes('data-pref="'+pref+'"'));
    assert.ok(viewOptions(d).includes('data-pref="'+pref+'"'));
  }
  setMode(d.prefs,'smooth');
  assert.match(sidebar(d,true),/data-pref="currency"/);
  assert.match(sidebar(d,true),/data-pref="sma"/);
});

test('expanded chart uses its own time window without changing the dashboard preference',()=>{
  const d=newDashboard(),a=d.instruments[0];
  const now=Math.floor(Date.now()/86400000)*86400;
  d.prefs.window='1m';
  const record={series:{interval:'1day',currency:'USD',points:Array.from({length:25},(_,i)=>({time:now-(24-i)*86400,close:100+i}))}};
  const global=priceView(d,a,record,true,false);
  const focused=priceView(d,a,record,true,true,'5d');
  assert.ok(focused.points.length<global.points.length);
  assert.match(focused.html,/Ventana · 5 d/);
  assert.equal(d.prefs.window,'1m');
  assert.match(windowSelector('5d','expanded-window'),/data-act="expanded-window" data-id="5d" aria-pressed="true"/);
  assert.match(controls(d,3),/data-act="window" data-id="1m" aria-pressed="true"/);
});

test('quote shows absolute and percentage change against prior close, independently of chart trend',()=>{
  const d=newDashboard(),a=d.instruments[0];
  const q={price:90,previousClose:100,currency:'USD',provider:'fh',time:Math.floor(Date.now()/1000),open:true};
  const html=quoteView(q);
  assert.match(html,/-10,00 USD · -10,00 %/);
  assert.match(html,/vs\. cierre anterior/);
  assert.match(cardHead(a),/data-act="expand".*data-act="remove"/);
  assert.doesNotMatch(cardHead(a,true),/data-act="remove"/);
  assert.match(sidebar(d),/Guardar como nueva colección/);
  const now=Math.floor(Date.now()/86400000)*86400;
  const r={quote:q,series:{interval:'1day',currency:'USD',points:[{time:now-86400,close:80},{time:now,close:90}]}};
  d.prefs.window='5d';
  assert.doesNotMatch(priceView(d,a,r,true,false).html,/Fecha de sesión/);
  d.prefs.axisDetails=true;
  const detailed=priceView(d,a,r,true,false);
  assert.equal(detailed.trend,12.5);
  assert.match(detailed.html,/Fecha de sesión/);
  assert.match(viewOptions(d),/data-pref="axisDetails" checked/);
});

test('mobile counters open separate dialogs and technical status uses available records only',()=>{
  const d=newDashboard(),a=d.instruments[0];
  const now=Math.floor(Date.now()/1000);
  const r={quote:{price:10,previousClose:9,provider:'fh',currency:'USD',time:now-3600,retrievedAt:now,open:null},series:{provider:'td',interval:'5min',retrievedAt:now,points:[{time:now-300,close:10}],dropped:2},seriesStale:true};
  const counters=desktopFeed(d,a,r,true,false);
  assert.match(counters,/data-act="open-events".*aria-haspopup="dialog"/);
  assert.match(counters,/data-act="open-news".*aria-controls="modal"/);
  const info=dataStatusView(a,r,true);
  assert.match(info,/Finnhub/);
  assert.match(info,/Twelve Data/);
  assert.match(info,/Desconocido/);
  assert.match(info,/Recuperado del proveedor/);
  assert.match(info,/Muestras descartadas<\/strong><span>2/);
  assert.match(info,/Datos anteriores/);
  assert.match(dataStatusView(a,null,false),/Sin conectar/);
});
