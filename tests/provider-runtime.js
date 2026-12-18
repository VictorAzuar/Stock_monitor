import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const { Miniflare, convertV4MiniflareOptions } = createRequire(new URL('../worker/package.json',import.meta.url))('miniflare');
const token = randomUUID();
const tdKey = randomUUID(), fhKey = randomUUID();
const calls = [];
const edge = new Miniflare(convertV4MiniflareOptions({
  modules: true, scriptPath: 'worker/.wrangler/check/index.js', compatibilityDate: '2026-10-01', compatibilityFlags: ['fetch_redirect_error'],
  bindings: { APP_ACCESS_TOKEN: token, ALLOWED_ORIGIN:'https://victorazuar.github.io',
    TWELVE_DATA_API_KEY: tdKey, FINNHUB_API_KEY: fhKey },
  durableObjects: { GATE: { className:'MarketGate', useSQLite:true } },
  outboundService: async request => {
    const url = new URL(request.url);
    calls.push(url.hostname + url.pathname);
    if (url.hostname === 'api.twelvedata.com' && url.pathname === '/quote') {
      assert.equal(request.headers.get('Authorization'), 'apikey ' + tdKey);
      return Response.json({ symbol:'AAPL', mic_code:'XNAS', close:'150', currency:'USD', timestamp:1631772000 });
    }
    if (url.hostname === 'finnhub.io') {
      assert.equal(request.headers.get('X-Finnhub-Token'), fhKey);
      if (url.pathname === '/api/v1/quote') return Response.json({ c:150, t:1631772000 });
      if (url.pathname === '/api/v1/company-news') {
        if (url.searchParams.get('symbol') === 'ASML')
          return new Response(null,{status:302, headers:{ Location:'https://redirect.invalid/' }});
        return Response.json([]);
      }
      if (url.pathname === '/api/v1/calendar/earnings') return Response.json({ earningsCalendar:[] });
    }
    return new Response(null,{status:500});
  }
}));
try {
  const request = async path => {
    const response = await edge.dispatchFetch('https://worker.example' + path, { headers:{ Authorization:'Bearer ' + token } });
    const body = await response.json();
    assert.equal(response.status,200,JSON.stringify(body));
    return body.data;
  };
  assert.deepEqual(await request('/v1/diagnostics'),{td:{configured:true,ok:true},fh:{configured:true,ok:true}});
  assert.deepEqual(await request('/v1/news?asset=XNAS:NVDA'),[]);
  assert.deepEqual(await request('/v1/events?asset=XNAS:NVDA'),[]);
  assert.deepEqual(calls.sort(), ['api.twelvedata.com/quote','finnhub.io/api/v1/quote','finnhub.io/api/v1/company-news','finnhub.io/api/v1/calendar/earnings'].sort());
  calls.length = 0;
  const redirected = await edge.dispatchFetch('https://worker.example/v1/news?asset=XNAS:ASML',
    { headers:{ Authorization:'Bearer ' + token } });
  assert.equal(redirected.status,502);
  assert.equal((await redirected.json()).error.code,'NETWORK');
  assert.equal(calls.length,3);
  assert.ok(calls.every(path => path === 'finnhub.io/api/v1/company-news'));
  const origin='https://victorazuar.github.io';
  const guestReq=(path,credential,body,cookie)=>edge.dispatchFetch('https://worker.example/v1/'+path,{
    method:body?'POST':'GET',headers:{Origin:origin,...(credential?{Authorization:'Bearer '+credential}:{}),...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})
  });
  const created=await guestReq('invites',token,{action:'create',name:'Runtime test'});
  assert.equal(created.status,200);
  const invite=(await created.json()).data;
  assert.equal(invite.enabled,false);
  assert.equal((await guestReq('session',invite.code,{})).status,403);
  assert.equal((await guestReq('invites',token,{action:'enable',confirm:true})).status,200);
  const login=await guestReq('session',invite.code,{});
  assert.equal(login.status,200);
  const cookie=login.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await guestReq('access',null,null,cookie)).status,200);
  assert.equal((await guestReq('invites',null,null,cookie)).status,403);
  assert.equal((await guestReq('invites',token,{action:'revoke',id:invite.users[0].id})).status,200);
  assert.equal((await guestReq('access',null,null,cookie)).status,401);
  console.log('Guest access, cookie, ownership and revocation passed in workerd.');
  console.log('Both providers, news, earnings and redirect rejection passed in workerd with stubbed upstreams.');
} finally { await edge.dispose(); }
