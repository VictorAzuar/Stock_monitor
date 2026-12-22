import test from 'node:test';
import assert from 'node:assert/strict';
import { normalized, delta, smooth, align, clip, change, quality, convert, startOf, rankAssets } from '../docs/js/analytics.js';
import { newDashboard, validate, current, createCollection, removeInstrument, move, instrument, sources } from '../docs/js/dashboards.js';
import { save,load,workerOrigin,csv } from '../docs/js/storage.js';
import { dedupe } from '../docs/js/news.js';
import { priceAxisLabel } from '../docs/js/charts.js';
import { inMarket, availableAsset, noProviderCoverage, desktopGrid } from '../docs/js/config.js';

const rows = [100,125,100,150].map((close,i) => ({ time:300*i, close }));
const stamp = date => Date.parse(date)/1000;

test('normalization starts at the first positive finite observation',() => {
  const values = normalized([{ time:-300,close:null },{ time:-1,close:0 },...rows]);
  assert.deepEqual(values.map(x => x.value),[0,25,0,50]);
  assert.deepEqual(normalized([]),[]);
  assert.equal(change(0,20),null);
});
test('delta uses the previous observation, SMA has no partial warm-up',() => {
  const changes = delta(rows,300);
  assert.deepEqual(changes.map(x => Math.round(x.value)),[25,-20,50]);
  assert.deepEqual(smooth(changes,2).map(x => Math.round(x.value*10)),[25,150]);
});
test('gaps, invalid observations and overnight breaks never become zero changes',() => {
  assert.deepEqual(delta([rows[0],rows[2]],300),[]);
  assert.deepEqual(delta([rows[0],{ time:300,close:null },rows[2]],300),[]);
  const values=delta([...rows.slice(0,2),{ time:900,close:10 },{ time:1200,close:15 }],300);
  assert.deepEqual(smooth(values,2),[]);
});
test('aligned timestamps retain separate observations and real zero returns',() => {
  const result = align([{points:normalized(rows.slice(0,2))},{points:normalized(rows.slice(1,3))}]);
  assert.deepEqual(result[0].points,[{ time:0,value:0 },{ time:300,value:25 },{ time:600 }]);
  assert.deepEqual(result[1].points.slice(0,2),[{ time:0 },{ time:300,value:0 }]);
});
test('historical FX is matched by time without forward filling',() => {
  assert.deepEqual(convert(rows,[{ time:300,close:.8 },{ time:900,close:0 }]),[{ time:300,close:100 }]);
});
test('24 hours, weekend, last session and exchange date across UTC midnight',() => {
  const times = ['2026-01-08T19:00Z','2026-01-09T15:00Z','2026-01-09T20:00Z'];
  const points = times.map((x,i) => ({ time:stamp(x),close:i+1 }));
  const zone = 'America/New_York';
  assert.equal(clip(points,'24h',zone,stamp('2026-01-09T15:30Z')).points.length,2);
  assert.equal(clip(points,'session',zone,stamp('2026-01-09T15:30Z')).points.length,1);
  assert.equal(clip(points,'24h',zone,stamp('2026-01-11T19:00Z')).session,'2026-01-09');
  assert.equal(clip(points,'24h',zone,stamp('2026-01-12T19:00Z')).points.length,2);
  assert.equal(clip(points,'24h','Asia/Tokyo',stamp('2026-01-12T21:00Z')).session,'2026-01-10');
  assert.equal(clip(points,'5d',zone,stamp('2026-02-01T00:00Z')).points.length,0);
  assert.equal(startOf('1m',stamp('2024-03-31')),stamp('2024-02-29'));
  assert.equal(quality({ time:100, open:true },3801),'Obsoleto');
});
test('dashboard persistence, copy, reorder, shared entities, filters and foreign settings',() => {
  const d=newDashboard();
  createCollection(d,'Mi colección',true);
  move(d,'XNAS:AMD',-1);
  const local=new Map();
  const store={ setItem:(k,v) => local.set(k,v),getItem:k => local.get(k) };
  save(d,store);
  const restored=load(store);
  assert.equal(current(restored).assets[0],'XNAS:AMD');
  assert.equal(restored.collections[0].assets[0],'XNAS:NVDA');
  const a=instrument(restored,'XETR:NVD');
  assert.equal(a.entity,instrument(restored,'XNAS:NVDA').entity);
  assert.ok(inMarket(a,'DE') && inMarket(a,'EU') && !inMarket(a,'US'));
  assert.ok(sources(restored,a).includes('anthropic'));
  assert.equal(validate({ ...d,origin:'https://invalid.example' }).origin,undefined);
  assert.throws(() => validate({ ...d,schemaVersion:9 }));
  current(d).assets.push('not-listed');
  assert.throws(() => validate(d));
});
test('strict Worker origin validation and safe CSV export',() => {
  assert.equal(workerOrigin('https://stock-monitor-api.example.workers.dev/'),'https://stock-monitor-api.example.workers.dev');
  for (const url of ['http://stock-monitor-api.test.workers.dev','https://evil.example','https://stock-monitor-api.test.workers.dev/?key','https://u@stock-monitor-api.test.workers.dev']) assert.throws(() => workerOrigin(url));
  assert.equal(csv([['=x',1]]),`"'=x","1"`);
});
test('same canonical article keeps both source records',() => {
  const result=dedupe([{ id:'1',url:'https://example.org/a?utm_source=x' },{ id:'2',url:'https://example.org/a' }]);
  assert.equal(result.length,1);
  assert.equal(result[0].origins.length,2);
});

test('non-equivalent daily deltas are not plotted as comparable observations',() => {
  const values=align([{ points:[{ time:200,previous:100,value:1 }] },{ points:[{ time:200,previous:50,value:2 }] }]);
  assert.deepEqual(values.map(x => x.points),[[{ time:200 }],[{ time:200 }]]);
});

test('compact preference is persisted and older dashboards retain normal layout',() => {
  const d=newDashboard();
  assert.equal(d.prefs.layout,'normal');
  delete d.prefs.layout;
  assert.equal(validate(d).prefs.layout,'normal');
  d.prefs.layout='compact';
  assert.equal(validate(d).prefs.layout,'compact');
});


test('rank gains and losses by selected window, no-data last, ties stable and custom intact',()=>{
  const now=stamp('2026-12-17T18:00:00Z');
  const assets=['loss','win','missing','tie','flat','short'].map(id=>({id,timezone:'UTC'}));
  const series=(a,b)=>({series:{points:[{time:now-120,close:a},{time:now,close:b}]}});
  const records=new Map([
    ['loss',series(10,8)],['win',series(10,13)],['tie',series(20,26)],['flat',series(10,10)],
    ['short',{series:{points:[{time:now,close:12}]}}]
  ]);
  const ids=order=>rankAssets(assets,records,'24h',order,now).map(x=>x.asset.id);
  assert.deepEqual(ids('gains'),['win','tie','flat','loss','missing','short']);
  assert.deepEqual(ids('losses'),['loss','flat','win','tie','missing','short']);
  assert.deepEqual(ids('custom'),assets.map(x=>x.id));
  const r={series:{points:[{time:now-2*86400,close:20},{time:now-3600,close:10},{time:now,close:12}]}};
  records.set('win',r);
  assert.equal(rankAssets(assets,records,'5d','gains',now).find(x=>x.asset.id==='win').trend,-40);
  assert.ok(Math.abs(rankAssets(assets,records,'24h','gains',now).find(x=>x.asset.id==='win').trend-20)<1e-10);
});
test('default losses sorts legacy default gains once and persists subsequent preferences',()=>{
  const d=newDashboard();
  assert.equal(d.prefs.sort,'losses');
  delete d.prefs.sort;
  assert.equal(validate(d).prefs.sort,'losses');
  d.prefs.sort='gains'; delete d.prefs.sortVersion;
  assert.equal(validate(d).prefs.sort,'losses');
  d.prefs.sort='custom';
  assert.equal(validate(d).prefs.sort,'custom');
  const next=validate(d);
  next.prefs.sort='gains';
  assert.equal(validate(next).prefs.sort,'gains');
  assert.equal(next.prefs.axisDetails,false);
  next.prefs.axisDetails=true;
  assert.equal(validate(next).prefs.axisDetails,true);
  next.prefs.axisDetails='true';
  assert.equal(validate(next).prefs.axisDetails,false);
});
test('copy and removal mutate only the active collection, not the catalog or original',()=>{
  const d=newDashboard(),original=current(d),asset=original.assets[0];
  const membership=[...original.assets];
  createCollection(d,'Mi panel',true);
  assert.notEqual(current(d).id,original.id);
  assert.deepEqual(current(d).assets,membership);
  assert.ok(removeInstrument(d,asset));
  assert.equal(removeInstrument(d,asset),false);
  assert.ok(instrument(d,asset));
  assert.deepEqual(original.assets,membership);
  assert.ok(!current(d).assets.includes(asset));
  assert.ok(!current(validate(d)).assets.includes(asset));
});

test('US scope keeps Nasdaq and NYSE listings visible without deleting international holdings',() => {
  const d=newDashboard();
  assert.ok(availableAsset(instrument(d,'XNAS:NVDA')));
  assert.ok(availableAsset(instrument(d,'XNYS:TM')));
  assert.ok(availableAsset(instrument(d,'ARCX:SPY')));
  assert.ok(!availableAsset(instrument(d,'XETR:NVD')));
  assert.ok(!availableAsset(instrument(d,'XAMS:ASML')));
  current(d).assets.push('XETR:NVD');
  const restored=validate(d);
  assert.ok(current(restored).assets.includes('XETR:NVD'));
  assert.ok(!current(restored).assets.map(id=>instrument(restored,id)).filter(availableAsset).some(a=>a.mic==='XETR'));
});

test('coverage removal needs both historical and quote failures, never a quota or stale sample',() => {
  const no={code:'NO_COVERAGE'};
  assert.ok(noProviderCoverage({seriesError:no,quoteError:{...no,fallbackError:no}}));
  assert.ok(!noProviderCoverage({seriesError:no,quoteError:{code:'RATE_LIMIT'}}));
  assert.ok(!noProviderCoverage({seriesError:{code:'DAILY_LIMIT'},quoteError:no}));
  assert.ok(!noProviderCoverage({seriesError:no,quoteError:{...no,fallbackError:{code:'NETWORK'}}}));
  assert.ok(!noProviderCoverage({seriesError:no,quoteError:no,quote:{price:10}}));
});

test('detailed monetary axes append the actual data currency',()=>{
  assert.equal(priceAxisLabel(123.4,'USD'),'123,40 USD');
  assert.equal(priceAxisLabel(12,'EUR'),'12,00 EUR');
  assert.equal(priceAxisLabel(12,''),'12,00');
});

test('desktop grid uses real rows, chooses the expansion direction and caps visible density',()=>{
  const shape=(n,w,h)=>desktopGrid(n,w,h);
  assert.deepEqual(shape(4,2510,1300),{columns:2,rows:2,visibleRows:2,holes:0});
  assert.deepEqual(shape(5,2510,1300),{columns:3,rows:2,visibleRows:2,holes:1});
  assert.deepEqual(shape(5,1250,1220),{columns:2,rows:3,visibleRows:3,holes:1});
  assert.deepEqual(shape(8,1250,1220),{columns:3,rows:3,visibleRows:3,holes:1});
  assert.deepEqual(shape(8,2510,1300),{columns:4,rows:2,visibleRows:2,holes:0});
  assert.deepEqual(shape(21,2510,1300),{columns:7,rows:3,visibleRows:3,holes:0});
  assert.deepEqual(shape(22,2510,1300),{columns:7,rows:4,visibleRows:3,holes:6});
  assert.equal(shape(21,1250,760).columns,3);
  assert.ok(desktopGrid(40,4000,1600,{minWidth:228}).columns<=7);
});
