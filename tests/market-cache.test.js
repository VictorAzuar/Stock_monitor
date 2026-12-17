import test from 'node:test';
import assert from 'node:assert/strict';
import { TabMarketCache } from '../docs/js/market-cache.js';
import { Session } from '../docs/js/market-data.js';

const origin='https://stock-monitor-api.test.workers.dev';
const memory=()=>{
  const data=new Map();
  return { getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data };
};
test('tab cache is origin scoped, bounded, and retains stale data only within the allowed reuse window',()=>{
  let now=10000000;
  const store=memory();
  let cache=new TabMarketCache(origin,store,()=>now);
  const entry={result:{points:[{time:123,close:42}]},storedAt:now,until:now+240000};
  cache.put('series:asset=AAPL',entry);
  cache.put('diagnostics:bad',{...entry,result:'not allowed'});
  assert.equal(cache.get('diagnostics:bad'),undefined);
  assert.equal(new TabMarketCache('https://another.invalid',store,()=>now).get('series:asset=AAPL'),undefined);
  now+=241000;
  cache=new TabMarketCache(origin,store,()=>now);
  assert.deepEqual(cache.get('series:asset=AAPL'),entry);
  now+=3600000;
  assert.equal(cache.get('series:asset=AAPL'),undefined);
  assert.equal(store.data.size,0);
});
test('fresh series cache is reused after reload; expired data remains available on provider rate limit',async t=>{
  const store=memory();
  t.mock.method(Date,'now',()=>10000000);
  const oldDoc=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;});
  let calls=0;
  const data={points:[{time:123,close:42}],interval:'5min'};
  let fail=false;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return fail
    ? Response.json({schemaVersion:1,error:{code:'RATE_LIMIT',provider:'td',retryAfter:15}},{status:429})
    : Response.json({schemaVersion:1,data});});
  let s=new Session(origin,'private-test-value');
  s.useTabCache(true,store);
  assert.deepEqual(await s.series('XNAS:AAPL','24h'),data);
  s.close();
  s=new Session(origin,'private-test-value');
  s.useTabCache(true,store);
  assert.deepEqual(await s.series('XNAS:AAPL','session'),data);
  assert.equal(calls,1);
  assert.ok(!JSON.stringify([...store.data]).includes('private-test-value'));
  t.mock.method(Date,'now',()=>10241000);
  fail=true;
  assert.deepEqual(s.peekSeries('XNAS:AAPL','24h'),{result:data,stale:true});
  await assert.rejects(s.series('XNAS:AAPL','24h'),{code:'RATE_LIMIT'});
  assert.deepEqual(s.peekSeries('XNAS:AAPL','24h'),{result:data,stale:true});
  assert.equal(calls,2);
  s.clearTabCache();
  assert.equal(store.data.size,0);
  s.close();
});
test('a provider-confirmed closed quote is reused longer without assuming unknown state is closed',async t=>{
  const store=memory();
  let time=10000000;
  t.mock.method(Date,'now',()=>time);
  const oldDoc=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;});
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    calls++;
    const ids=new URL(url).searchParams.get('assets').split(',');
    return Response.json({schemaVersion:1,data:ids.map(asset=>({asset,price:42,time:123,open:asset.endsWith('AAPL')?false:null}))});
  });
  const a={id:'XNAS:AAPL',mic:'XNAS'},b={id:'XNAS:NVDA',mic:'XNAS'};
  let s=new Session(origin,'private-test-value');
  s.useTabCache(true,store);
  await Promise.all([s.quote(a),s.quote(b)]);
  assert.equal(calls,1);
  s.close();
  time+=120000;
  s=new Session(origin,'private-test-value');
  s.useTabCache(true,store);
  await s.quote(a);
  assert.equal(calls,1);
  await s.quote(b);
  assert.equal(calls,2);
  s.close();
});
