import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { Budget, Cache, Fault, parse, asset } from '../worker/src/core.js';
import { handle } from '../worker/src/http.js';
import { Gateway } from '../worker/src/gateway.js';
import { serve } from '../worker/src/service.js';
import { readQuote, history } from '../worker/src/providers/twelve.js';

const origin='https://victorazuar.github.io';
const env={ APP_ACCESS_TOKEN:randomUUID(), ALLOWED_ORIGIN:origin, TWELVE_DATA_API_KEY:randomUUID(), FINNHUB_API_KEY:randomUUID() };
const storage=() => {
  const db=new Map();
  return { get:k => structuredClone(db.get(k)),put:(k,v) => db.set(k,structuredClone(v)) };
};
const request=(headers={},method='GET') => new Request('https://example.org/v1/diagnostics',{ headers,method });
const parsePath=path => parse(new URL('https://example.org/v1/' + path));
const ok=async () => ({ data:true });

test('fail closed without token, reject mismatches, restrict CORS separately',async () => {
  const headers={ Origin:origin,Authorization:'Bearer ' + env.APP_ACCESS_TOKEN };
  assert.equal((await handle(request(headers),{ ALLOWED_ORIGIN:origin },ok)).status,503);
  assert.equal((await handle(request({ Origin:origin }),env,ok)).status,401);
  assert.equal((await handle(request({ ...headers,Origin:'https://other.invalid' }),env,ok)).status,403);
  const pre=await handle(request({ Origin:origin },'OPTIONS'),env,ok);
  assert.equal(pre.status,204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'),origin);
  const res=await handle(request(headers),env,ok);
  assert.equal(res.status,200);
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  assert.equal((await handle(request(headers,'POST'),env,ok)).status,405);
});
test('remembered session uses signed, HttpOnly cookie without exposing personal token',async () => {
  const requestAt = (path,headers={},method='GET') => new Request('https://example.org/v1/'+path,{headers,method});
  const auth={Origin:origin,Authorization:'Bearer '+env.APP_ACCESS_TOKEN};
  let ran=0;
  const run=async () => { ran++; return {data:true}; };
  const login=await handle(requestAt('session',auth,'POST'),env,run);
  assert.equal(login.status,200);
  assert.equal(login.headers.get('Access-Control-Allow-Credentials'),'true');
  const cookie=login.headers.get('Set-Cookie');
  for (const attr of ['Secure','HttpOnly','SameSite=None','Partitioned','Max-Age=2592000','Path=/']) assert.ok(cookie.includes(attr));
  assert.ok(!cookie.includes(env.APP_ACCESS_TOKEN));
  const saved=cookie.split(';')[0];
  const browser={Origin:origin,Cookie:saved};
  assert.equal((await handle(requestAt('session',browser),env,run)).status,200);
  assert.equal(ran,0,'restoring session must not use a provider or the application budget');
  assert.equal((await handle(requestAt('diagnostics',browser),env,run)).status,200);
  assert.equal(ran,1);
  assert.equal((await handle(requestAt('diagnostics',{Cookie:saved}),env,run)).status,401);
  assert.equal((await handle(requestAt('diagnostics',{...browser,Origin:'https://other.invalid'}),env,run)).status,403);
  assert.equal((await handle(requestAt('session',{...browser,Authorization:'Bearer invalid'},'POST'),env,run)).status,401);
  assert.equal((await handle(requestAt('session',{...browser,Cookie:saved.slice(0,-1)+(saved.endsWith('0')?'1':'0')}),env,run)).status,401);
  assert.equal((await handle(requestAt('session',browser),{...env,APP_ACCESS_TOKEN:randomUUID()},run)).status,401);
  const logout=await handle(requestAt('logout',browser,'POST'),env,run);
  assert.equal(logout.status,200);
  assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0.*HttpOnly.*Partitioned/);
  assert.equal((await handle(requestAt('session',{Origin:origin}),env,run)).status,401);
  assert.equal((await handle(requestAt('logout',{Origin:'https://other.invalid'},'POST'),env,run)).status,403);
});
test('reject arbitrary URLs, parameter smuggling, cross-MIC batches and unsupported feeds',() => {
  for (const path of ['proxy?url=x','quotes?assets=XNAS:AAPL,XETR:NVD','quotes?assets=XNAS:AAPL&token=x',
    'series?asset=XNAS:AAPL&window=all','search?q=X&q=Y','news?asset=XETR:NVD','fx?pair=abc&window=1y'])
    assert.throws(() => parsePath(path),Fault);
  assert.equal(parsePath('quotes?assets=XNAS:AMD,XNAS:NVDA').assets.length,2);
});
test('weighted minute quota, second burst and daily UTC reset',() => {
  const b=new Budget(storage());
  for (let n=0;n<100;n++) b.take('td',8,n*60);
  assert.throws(() => b.take('td',1,6200),{ code:'DAILY_LIMIT' });
  b.take('td',8,86400);
  assert.throws(() => b.take('td',1,86458),{ status:429,retryAfter:2 });
  b.take('fh',25,20);
  assert.throws(() => b.take('fh',1,20),{ status:429,retryAfter:1 });
});
test('coalesces requests, retains successful responses, retries failures',async () => {
  const cache=new Cache();
  let count=0;
  const get=() => cache.once('a',100,async () => ++count);
  assert.deepEqual(await Promise.all([get(),get(),get()]),[1,1,1]);
  assert.equal(await get(),1);
  await assert.rejects(cache.once('b',10,async () => { throw Error('test'); }));
  assert.equal(await cache.once('b',10,async () => 2),2);
});
test('diagnostics distinguish missing credentials without external calls',async () => {
  const gateway=new Gateway({},storage(),() => assert.fail());
  const data=await serve(gateway,parsePath('diagnostics'));
  assert.equal(data.td.configured,false);
  assert.equal(data.fh.error.code,'MISSING_KEY');
});
test('keys remain in separate upstream headers, never in URLs or returned failures',async () => {
  const gateway=new Gateway(env,storage(),async (url,init) => {
    assert.ok(!url.includes(env.TWELVE_DATA_API_KEY) && !url.includes(env.FINNHUB_API_KEY));
    assert.equal(init.redirect,'error');
    if (url.startsWith('https://api.twelvedata.com/')) assert.equal(init.headers.Authorization,'apikey ' + env.TWELVE_DATA_API_KEY);
    else assert.equal(init.headers['X-Finnhub-Token'],env.FINNHUB_API_KEY);
    return new Response(JSON.stringify(env),{ status:401 });
  });
  const result=await serve(gateway,parsePath('diagnostics'));
  for (const k of ['td','fh']) assert.equal(result[k].error.code,'PROVIDER_AUTH');
  for (const k of Object.keys(env)) assert.ok(!JSON.stringify(result).includes(env[k]));
});
test('handles retry-after, JSON-level failures, and provider permission errors',async () => {
  for (const [status,code] of [[429,'RATE_LIMIT'],[403,'PLAN_OR_PERMISSION'],[200,'RATE_LIMIT']]) {
    const gateway=new Gateway(env,storage(),async () => Response.json({ code:429,status:'error' },{ status,headers:{ 'Retry-After':'27' } }));
    await assert.rejects(gateway.get('td','quote',{},1),status===429 ? { code,retryAfter:27 } : { code });
  }
});
test('a different exchange must never substitute a quote',async () => {
  assert.throws(() => readQuote({ data:{ symbol:'NVD',mic_code:'XNAS' } },asset('XETR:NVD')),{ code:'INSTRUMENT_MISMATCH' });
  const gateway=new Gateway(env,storage(),async url => {
    assert.equal(new URL(url).hostname,'api.twelvedata.com');
    return new Response('',{ status:403 });
  });
  const [record]=await serve(gateway,parsePath('quotes?assets=XETR:NVD'));
  assert.equal(record.error.code,'PLAN_OR_PERMISSION');
  assert.equal(record.fallbackError,undefined);
});
test('intraday timestamps are UTC, invalid OHLC rows are dropped',async () => {
  const a=asset('XNAS:AAPL');
  const api={ get:async (p,path,q) => {
    assert.equal(q.timezone,'UTC');
    return { data:{ meta:{ symbol:'AAPL',mic_code:'XNGS',interval:'5min' },
      values:[{ datetime:'2021-09-16 15:59:00',close:'148.85001' },{ datetime:'invalid',close:null }] } };
  }};
  const series=await history(api,{ asset:a,window:'24h' });
  assert.equal(series.dropped,1);
  assert.equal(series.points[0].time,Date.parse('2021-09-16T15:59:00Z')/1000);
});
test('public assets contain neither provider keys nor upstream URLs or storage of tokens',async () => {
  const dir=new URL('../docs/',import.meta.url);
  for (const f of await readdir(dir,{ recursive:true })) {
    if (!/\.(?:m?js|html|webmanifest)$/.test(f)) continue;
    const source=await readFile(new URL(f,dir),'utf8');
    assert.doesNotMatch(source,/TWELVE_DATA_API_KEY|FINNHUB_API_KEY|APP_ACCESS_TOKEN|api\.twelvedata\.com|finnhub\.io\/api|(?:localStorage|sessionStorage)\.setItem\([^\n]*token/i);
  }
});

test('uses last_quote_at, preserves previous close and handles a closed market',() => {
  // Field semantics from https://twelvedata.com/docs/market-data/quote
  const q=readQuote({data:{ symbol:'AAPL',mic_code:'XNAS',currency:'USD',close:'148.85001',
    previous_close:'149.09000',timestamp:1631772000,last_quote_at:1631818800,is_market_open:false }},
    asset('XNAS:AAPL'));
  assert.equal(q.open,false);
  assert.equal(q.time,1631818800);
  assert.equal(q.previousClose,149.09);
});
test('US quotes use Finnhub without consuming Twelve Data credits',async () => {
  const calls = [];
  const gateway = new Gateway(env,storage(),async url => {
    calls.push(new URL(url).hostname);
    return Response.json({ c:148.85001,pc:149.09,t:1631772000 });
  });
  const [record]=await serve(gateway,parsePath('quotes?assets=XNAS:AAPL'));
  assert.equal(record.provider,'fh');
  assert.equal(record.warning,undefined);
  assert.equal(record.open,null);
  assert.deepEqual(calls,['finnhub.io']);
});
test('failed Finnhub quote uses Twelve Data and labels the original error',async () => {
  const gateway = new Gateway(env,storage(),async url => new URL(url).hostname === 'finnhub.io'
    ? new Response('',{ status:403 }) : Response.json({ symbol:'AAPL',mic_code:'XNAS',close:150,
      currency:'USD',timestamp:1631772000,is_market_open:false }));
  const [record]=await serve(gateway,parsePath('quotes?assets=XNAS:AAPL'));
  assert.equal(record.provider,'td');
  assert.equal(record.warning.code,'PLAN_OR_PERMISSION');
  assert.equal(record.open,false);
});
test('upstream rate limit cools down other uncached requests without another call',async () => {
  let calls=0;
  const gateway=new Gateway(env,storage(),async () => {
    calls++;
    return new Response('',{status:429,headers:{'Retry-After':'30'}});
  });
  await assert.rejects(gateway.get('td','quote',{symbol:'AAPL'},60),{code:'RATE_LIMIT'});
  await assert.rejects(gateway.get('td','quote',{symbol:'NVDA'},60),{code:'RATE_LIMIT'});
  assert.equal(calls,1);
});
test('transient errors use bounded retries and keep the original quota weight',async () => {
  let n=0;
  const gateway = new Gateway(env,storage(),async () => ++n === 1 ? new Response('',{status:503}) : Response.json([]));
  await gateway.get('fh','news',{category:'general'},5);
  assert.equal(n,2);
});

test('default fetch keeps the global receiver required by Workers', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', function(url, init) {
    assert.equal(this, globalThis, 'native fetch requires its global receiver');
    assert.equal(new URL(url).hostname, 'finnhub.io');
    assert.equal(init.headers['X-Finnhub-Token'], env.FINNHUB_API_KEY);
    calls++;
    return Response.json({ c: 150, t: 1631772000 });
  });
  const result = await new Gateway(env,storage()).get('fh','quote',{ symbol:'AAPL' },60);
  assert.equal(result.data.c,150);
  assert.equal(calls,1);
});

test('structured provider logs expose status and retry metadata but never secrets or raw data', async t => {
  const events = [];
  for (const level of ['log','warn','error']) t.mock.method(console,level, record => events.push(record));
  let calls = 0;
  const secret = env.FINNHUB_API_KEY;
  const gateway = new Gateway(env,storage(),async () => {
    if (++calls === 1) throw new TypeError('arbitrary exception with ' + secret);
    return new Response('private response body ' + secret,{ status:401 });
  });
  await assert.rejects(gateway.get('fh','quote',{ symbol:'PRIVATE_QUERY_VALUE' },60),{ code:'PROVIDER_AUTH' });
  assert.equal(calls,2);
  assert.equal(events[0].event,'provider.request.retry');
  assert.equal(events[0].phase,'fetch');
  assert.equal(events[0].exceptionType,'TypeError');
  assert.equal(events[1].event,'provider.request.failed');
  assert.equal(events[1].httpStatus,401);
  assert.equal(events[1].code,'PROVIDER_AUTH');
  const serialized = JSON.stringify(events);
  for (const value of [...Object.values(env),'arbitrary exception','private response body','PRIVATE_QUERY_VALUE','https://'])
    assert.ok(!serialized.includes(value));
});



test('earnings calendar requests the next 90 days and retains future results only',async()=>{
  const {events}=await import('../worker/src/providers/finnhub.js');
  const {date}=await import('../worker/src/core.js');
  let query;
  const api={get:async(p,endpoint,q)=>{query=q;assert.equal(endpoint,'calendar/earnings');return {retrievedAt:1,data:{earningsCalendar:[
    {symbol:'AAPL',date:date(60),hour:'amc'},{symbol:'AAPL',date:date(-1)},{symbol:'OTHER',date:date(60)},{symbol:'AAPL',date:date(91)}
  ]}};}};
  const rows=await events(api,asset('XNAS:AAPL'));
  assert.equal(query.to,date(90));assert.equal(rows.length,1);assert.equal(rows[0].eventDate,date(60));assert.equal(rows[0].timing,'amc');
});
test('earnings permission fallback preserves 30-day calendar but never retries a quota failure',async()=>{
  const {events}=await import('../worker/src/providers/finnhub.js');
  const {date}=await import('../worker/src/core.js');
  const calls=[];
  await events({get:async(p,e,q)=>{calls.push(q.to);if(calls.length===1)throw new Fault('PLAN_OR_PERMISSION',403,'fh');return {data:{earningsCalendar:[]},retrievedAt:1};}},asset('XNAS:AAPL'));
  assert.deepEqual(calls,[date(90),date(30)]);
  let n=0;await assert.rejects(events({get:async()=>{n++;throw new Fault('RATE_LIMIT',429,'fh');}},asset('XNAS:AAPL')), {code:'RATE_LIMIT'});
  assert.equal(n,1);
});
