import test from 'node:test';
import assert from 'node:assert/strict';
import { builtInStyles, classicStyle, tokens, contrast, selectedStyle, applyAppearance, normalizePresets } from '../docs/js/appearance.js';
import { newDashboard, validate } from '../docs/js/dashboards.js';
import { calendarState, collect, itemsFor } from '../docs/js/news.js';

test('six built-in palettes include the exact TensorThal accent and both light/dark bases',()=>{
  assert.equal(builtInStyles.length,6);
  assert.equal(builtInStyles[1].style.accent,'#0094ff');
  assert.equal(builtInStyles[1].style.positive,'#0094ff');
  assert.notEqual(builtInStyles[2].style.positive,builtInStyles[2].style.accent);
  assert.ok(builtInStyles.some(p=>p.style.theme==='light'));
  assert.deepEqual(selectedStyle({theme:'dark'}),classicStyle('dark'));
});
test('text, trend labels and controls remain readable in every preset and extreme custom palettes',()=>{
  const extremes=['light','dark'].flatMap(theme=>['#000000','#ffffff','#ff0000','#00ff00'].map(c=>({theme,accent:c,text:c,positive:c,negative:c})));
  for(const s of [...builtInStyles.map(p=>p.style),...extremes]){
    const t=tokens(s);
    for(const key of ['ink','muted','accent','green','red'])for(const bg of ['bg','panel','panel2','active','tint'])assert.ok(contrast(t[key],t[bg])>=4.5,JSON.stringify({s,key,bg,t}));
    assert.ok(contrast(t['button-fill'],t['button-ink'])>=4.5);
    assert.ok(contrast(t['button-hover'],t['button-hover-ink'])>=4.5);
    const vars={};const root={dataset:{},style:{setProperty:(k,v)=>vars[k]=v}};
    applyAppearance(root,{style:s});
    assert.ok(contrast(vars['--plot-positive'],vars['--panel'])>=3);
    assert.ok(contrast(vars['--plot-negative'],vars['--panel'])>=3);
    assert.equal(root.dataset.theme,s.theme);
  }
});
test('custom style and named presets survive validation; malformed imported CSS is discarded',()=>{
  const d=newDashboard();
  d.prefs.theme='light';
  d.prefs.style={theme:'light',accent:'#663399',text:'#222222',positive:'#1166ff',negative:'#aa1111'};
  d.prefs.stylePresets=[{id:'custom-123',name:'Mi estilo',style:d.prefs.style},{id:'invalid',name:'Bad',style:d.prefs.style}];
  const r=validate(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(r.prefs.style,d.prefs.style);
  assert.equal(r.prefs.stylePresets.length,1);
  assert.equal(r.prefs.stylePresets[0].name,'Mi estilo');
  d.prefs.style.accent='url(evil)';
  assert.deepEqual(validate(d).prefs.style,classicStyle('light'));
  assert.equal(normalizePresets(d.prefs.stylePresets).length,0);
});
test('calendar distinguishes success with no results, denied access, waiting and ETFs',async()=>{
  const d=newDashboard(),a=d.instruments.find(a=>a.ticker==='NVDA');
  const ok=await collect({request:async()=>[]},d,a);
  assert.equal(ok.eventStatus,'ok');
  assert.equal(calendarState({feed:ok},0,true).count,'0');
  const error=Object.assign(new Error('PLAN_OR_PERMISSION'),{code:'PLAN_OR_PERMISSION'});
  const bad=await collect({request:async path=>{if(path==='events')throw error;return [];}},d,a);
  assert.equal(bad.eventStatus,'error');
  assert.equal(bad.eventError,error);
  assert.equal(calendarState({feed:bad},0,true).count,'—');
  assert.equal(calendarState({feed:bad},1,true).count,'1+');
  assert.equal(calendarState({loadingFeed:true},0,true).count,'…');
  const fund=await collect({request:async()=>[]},d,d.instruments.find(a=>a.ticker==='SPY'));
  assert.equal(fund.eventStatus,'unsupported');
  assert.equal(calendarState({feed:fund},0,true).count,'—');
  const event={id:'earnings',kind:'event',eventDate:'2099-01-01',headline:'Resultados financieros'};
  const complete=await collect({request:async path=>path==='events'?[event]:[]},d,a);
  assert.equal(itemsFor(d,a,complete.entries).events.length,1);
});
