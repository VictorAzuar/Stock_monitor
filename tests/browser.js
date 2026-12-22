import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { server } from './server.js';
const { Miniflare,convertV4MiniflareOptions }=createRequire(new URL('../worker/package.json',import.meta.url))('miniflare');

const srv=await server();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const testToken=crypto.randomUUID();
const edge=new Miniflare(convertV4MiniflareOptions({
  modules:true, scriptPath:'worker/.wrangler/check/index.js',compatibilityDate:'2026-10-01',compatibilityFlags:['fetch_redirect_error'],
  bindings:{ APP_ACCESS_TOKEN:testToken,ALLOWED_ORIGIN:new URL(srv.url).origin },
  durableObjects:{GATE:{className:'MarketGate',useSQLite:true}}
}));
const issues=[];
try {
  const page=await browser.newPage({ isMobile:true,hasTouch:true,locale:'es-ES',timezoneId:'Europe/Madrid',
    userAgent:'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36' });
  page.setDefaultTimeout(5000);
  page.on('pageerror',err => issues.push(err.message));
  const size=async (width,height) => { await page.setViewportSize({ width,height }); await page.waitForTimeout(120); };
  const act=(name,root='') => page.locator(root + ' [data-act="' + name + '"]').first().tap();
  const close=() => act('close','#modal');
  const viewPref=async (pref,value) => {
    await act('view-options','#top');
    await page.selectOption('#modal [data-pref='+pref+']',value);
    if (pref==='sort') await close();
  };
  const manage=async () => { await act('menu','#top'); await act('manage','#modal'); };

  await page.goto(srv.url);
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(),8);
  assert.equal(await page.locator('canvas').count(),0);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const cdp=await page.context().newCDPSession(page);
  const manifest=await cdp.send('Page.getAppManifest');
  assert.equal(manifest.errors.length,0);
  const { installabilityErrors }=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors,[]);
  for (const [w,h,n] of [[320,720,1],[360,800,1],[412,915,1],[640,1024,2],[740,360,3],[915,412,3],[1024,768,3],[1280,920,4],[1600,900,5]]) {
    await size(w,h);
    const dimensions=await page.evaluate(() => [document.documentElement.scrollWidth,
      getComputedStyle(document.querySelector('#board')).gridTemplateColumns.split(' ').length]);
    assert.deepEqual(dimensions,[w,n]);
    console.log(w,h,'✓',n,'columns');
  }
  await size(390,844);
  await viewPref('layout','compact');
  assert.equal(await page.locator('#board').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),390);
  await page.reload();
  await page.waitForSelector('#board.compact .card');
  assert.equal(await page.locator('#board').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  await viewPref('layout','normal');
  await page.waitForSelector('#board:not(.compact) .card');
  await act('view-options','#top'); await act('appearance','#modal');
  await page.selectOption('#appearance-preset','tensor-blue');
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--plot-positive')),'#0094ff');
  await page.locator('#appearance input[name=accent]').evaluate(el=>{el.value='#663399';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.fill('#appearance [name=presetName]','Mi preset');
  await page.tap('#appearance button[value=save]');
  assert.equal(await page.locator('#appearance-preset option:checked').innerText(),'Mi preset');
  await close();
  await page.reload(); await page.waitForSelector('.card');
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--button-fill')),'#663399');
  await act('view-options','#top'); await act('appearance','#modal');
  await page.fill('#appearance [data-hex=accent]','#664499');
  await page.tap('#appearance button[value=save]');
  assert.equal(await page.locator('#appearance-preset option:checked').innerText(),'Mi preset');
  assert.equal(await page.locator('#appearance-preset option').filter({hasText:'Mi preset'}).count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--button-fill')),'#664499');
  await page.selectOption('#appearance-preset','slate-light'); await close();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await act('view-options','#top'); await act('appearance','#modal');
  await page.selectOption('#appearance-preset','classic'); await close();
  await act('view-options','#top'); await act('theme','#modal');
  await manage(); await act('duplicate','#modal');
  await page.fill('#copy [name=name]','Prueba de integración');
  await page.tap('#copy button[type=submit]');
  await manage(); await act('down','#modal'); await close();
  assert.equal(await page.locator('.card').first().getAttribute('data-id'),'XNAS:AMD');
  await act('add','#top');
  await page.fill('#search input','Xetra');
  assert.equal(await page.locator('#results .result').count(),0);
  await page.fill('#search input','Ford');
  await page.tap('#results [data-id="XNYS:F"]');
  assert.equal(await page.locator('.card').count(),9);
  assert.equal(await page.locator('[data-pref=market]').count(),0);
  await page.reload();
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').first().getAttribute('data-id'),'XNAS:AMD');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  assert.equal(await page.evaluate(async () => (await (await import('./js/storage.js')).snapshot()).collections.length),8);
  await act('asset','.card');
  await page.locator('.checklist input').first().check();
  await page.tap('#asset button[type=submit]');
  await act('expand','.card');
  assert.equal(await page.locator('#modal').getAttribute('class'),'full');
  await close();
  for (const mode of ['normalized','delta','smooth','cards']) {
    await viewPref('mode',mode);
    if(mode!=='cards'){
      assert.equal(await page.locator('#board [data-pref=currency]').count(),0);
      assert.equal(await page.locator('#board .compare-options').count(),0);
      await act('view-options','#top');
      assert.equal(await page.locator('#modal [data-pref=currency]').count(),1);
      await close();
    }
  }
  await page.tap('[data-act=window][data-id="5y"]');
  await act('menu','#top'); await act('transfer','#modal');
  const file=page.waitForEvent('download');
  await act('export','#modal');
  const path=await (await file).path();
  page.once('dialog',d => d.accept());
  await page.setInputFiles('#upload',path);
  await page.waitForSelector('#modal',{ state:'hidden' });
  console.log('✓ Touch, collections, filters, versioned export/import and IndexedDB');

  // Use the real local Worker in workerd. It has no financial keys and cannot fetch quotes.
  const worker='https://stock-monitor-api.test.workers.dev';
  const calls=[];
  await page.route(worker + '/**',async route => {
    const req=route.request();
    assert.ok(!req.url().includes(testToken));
    const headers=await req.allHeaders();
    calls.push(new URL(req.url()).pathname);
    const res=await edge.dispatchFetch(req.url(),{ headers,method:req.method(),...(req.postData()?{body:req.postData()}:{}) });
    await route.fulfill({ status:res.status, headers:Object.fromEntries(res.headers), body:await res.text() });
  });
  await act('settings','#connection');
  await act('admin-login','#modal');
  const login=async token => {
    await page.fill('[name=origin]',worker);
    await page.fill('[name=token]',token);
    await page.tap('#login button[type=submit]');
  };
  await login(crypto.randomUUID());
  await page.getByText('Credencial incorrecta o acceso revocado',{ exact:true }).waitFor();
  await login(testToken);
  await page.waitForSelector('#diagnostics .error');
  assert.equal(await page.locator('#diagnostics .error').count(),2);
  await act('guests','#modal');
  await page.getByText('Desactivados',{exact:true}).waitFor();
  await page.fill('#guest-create [name=name]','Colega de prueba');
  await page.tap('#guest-create button[type=submit]');
  const invite=await page.locator('#guest-link').inputValue();
  const invitation=new URL(invite);
  assert.match(new URLSearchParams(invitation.hash.slice(1)).get('invite'),/^guest_[a-f0-9]{64}$/);
  assert.ok(!invite.includes(testToken));
  // An invited user is never shown owner credentials, even without market keys.
  await page.check('#guests-enable [name=confirm]');
  await page.tap('#guests-enable button[type=submit]');
  await page.getByText('Habilitados',{exact:true}).waitFor();
  const guestPage=await browser.newPage({isMobile:true,hasTouch:true,locale:'es-ES'});
  try {
    await guestPage.route(worker + '/**',async route=>{
      const req=route.request(),headers=await req.allHeaders();
      const res=await edge.dispatchFetch(req.url(),{headers,method:req.method(),...(req.postData()?{body:req.postData()}:{})});
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
    });
    await guestPage.goto(invite);
    await guestPage.waitForSelector('#invite-login');
    assert.equal(await guestPage.locator('#modal [name=token],#modal [name=origin]').count(),0);
    assert.equal(new URL(guestPage.url()).hash,'');
    await guestPage.tap('#invite-login button[type=submit]');
    await guestPage.waitForSelector('#modal',{state:'hidden'});
    const guestSettings=async()=>{
      await guestPage.tap('#top [data-act=settings]');
      await guestPage.getByText('Usuario invitado',{exact:true}).waitFor();
      assert.equal(await guestPage.locator('#modal [name=token],#modal [name=origin],#modal [data-act=admin-login],#modal [data-act=guests],#modal [data-act=diagnose],#diagnostics').count(),0);
      assert.equal(await guestPage.locator('#modal [data-pref=refresh],#modal [data-act=transfer]').count(),2);
    };
    await guestSettings();
    assert.equal(await guestPage.locator('#modal [data-act=logout]').count(),1);
    // Migrate an already remembered guest without a stored role hint.
    await guestPage.evaluate(()=>localStorage.removeItem('tensorthal.stock.v1.last-role'));
    await guestPage.reload();
    await guestPage.getByRole('button',{name:'Configuración · Sesión iniciada'}).waitFor();
    await guestSettings();
    await guestPage.tap('#modal [data-act=logout]');
    await guestPage.waitForFunction(()=>!localStorage.getItem('tensorthal.stock.v1.remember-origin'));
    await guestPage.reload();
    await guestSettings();
    assert.equal(await guestPage.locator('#modal [data-act=logout]').count(),0);
    assert.match(await guestPage.locator('#modal').innerText(),/Abre tu enlace privado/);
    await guestPage.goto(invite);
    await guestPage.waitForSelector('#invite-login');
    assert.equal(await guestPage.locator('#modal [name=token]').count(),0);
  } finally {await guestPage.close();}
  await page.tap('#modal [data-act=guests-disable]');
  await page.getByText('Desactivados',{exact:true}).waitFor();

  page.once('dialog',d=>d.accept());
  await act('guest-revoke','#modal');
  await page.getByText('No hay invitados.').waitFor();

  await close();
  await page.waitForSelector('.card .error');
  await page.waitForTimeout(300);
  for (const path of ['diagnostics','quotes','series','news','events']) assert.ok(calls.includes('/v1/' + path),path);
  assert.equal(await page.evaluate(async token => {
    const stored=JSON.stringify([localStorage,sessionStorage,await (await import('./js/storage.js')).snapshot()]);
    const cached=await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r=>r.url)));
    return stored.includes(token) || cached.flat().some(url => url.includes('workers.dev'));
  },testToken),false);
  await page.reload();
  await page.getByText('Inicia tu sesión').waitFor();
  // The remember option is explicit; the signed cookie is not readable by JS.
  await act('settings','#connection');
  await act('admin-login','#modal');
  await page.check('[name=remember]');
  await login(testToken);
  await page.waitForSelector('#diagnostics .error');
  await close();
  await page.reload();
  await page.getByRole('button',{name:'Configuración · Sesión iniciada'}).waitFor();
  assert.ok(!await page.evaluate(() => document.cookie.includes('__Host-stock-session')));
  assert.equal(await page.evaluate(token => JSON.stringify([localStorage,sessionStorage]).includes(token),testToken),false);
  await act('settings','#top');
  await act('logout','#modal');
  await page.waitForFunction(() => !localStorage.getItem('tensorthal.stock.v1.remember-origin'));
  await page.reload();
  await page.getByText('Inicia tu sesión').waitFor();
  console.log('✓ Worker authentication, diagnostics, missing keys, session and cache isolation');

  // Populated dashboard with deterministic monthly data, not real provider calls.
  await page.unroute(worker + '/**');
  const end=Math.floor(Date.now()/1800000)*1800;
  const eventDate=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
  const marketCalls=[];
  const mockPoints=Array.from({ length:1000 },(_,i) => ({
    time:end-(999-i)*1800,close:120+i/100+Math.sin(i/18)*3
  }));
  await page.route(worker + '/**',async route => {
    const req=route.request(), url=new URL(req.url()), path=url.pathname;
    const headers={'Access-Control-Allow-Origin':new URL(srv.url).origin,
      'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'};
    if (req.method()==='OPTIONS') return route.fulfill({ status:204,headers });
    const asset=url.searchParams.get('asset');
    marketCalls.push(path);
    const data=path.endsWith('/access') ? {role:'owner'} : path.endsWith('/diagnostics') ? { td:{configured:true,ok:true},fh:{configured:true,ok:true} }
      : path.endsWith('/series') ? { asset,provider:'td',currency:'USD',interval:'30min',timeKind:'utc',retrievedAt:end,points:mockPoints.map((p,i)=>({...p,close:120+i*(asset==='XNAS:NVDA'?0.04:asset==='XNAS:AMD'?-0.04:0.01)})) }
      : path.endsWith('/quotes') ? url.searchParams.get('assets').split(',').map(asset => ({
          asset,provider:'td',currency:'USD',price:130,previousClose:128,time:end,open:true }))
      : path.endsWith('/events') ? [{id:'earnings-'+asset,kind:'event',headline:'Resultados de prueba',source:'Finnhub',provider:'fh',eventDate,timing:'amc'}]
      : path.endsWith('/news') ? [{ id:'test-'+asset,headline:'Titular de prueba',source:'Prueba',kind:'news',provider:'fh',publishedAt:end }]
      : [];
    await route.fulfill({ status:200,headers,json:{schemaVersion:1,data} });
  });
  await page.tap('[data-act=window][data-id="1m"]');
  await act('settings','#connection');
  await act('admin-login','#modal');
  await login(testToken);
  await page.waitForSelector('.card .plot canvas');
  const customOrder=await page.evaluate(()=>JSON.parse(localStorage.getItem('tensorthal.stock.v1')).collections.find(c=>c.id===JSON.parse(localStorage.getItem('tensorthal.stock.v1')).prefs.collection).assets);
  await viewPref('sort','gains');
  await page.waitForFunction(()=>document.querySelector('#board .card')?.dataset.id==='XNAS:NVDA');
  await page.waitForFunction(()=>!document.querySelector('#rank-status')?.textContent);
  await viewPref('sort','losses');
  await page.waitForFunction(()=>document.querySelector('#board .card')?.dataset.id==='XNAS:AMD');
  await viewPref('sort','custom');
  await page.waitForFunction(order=>JSON.stringify([...document.querySelectorAll('#board .card')].map(n=>n.dataset.id))===JSON.stringify(order),customOrder);
  await viewPref('layout','compact');
  await page.waitForSelector('#board.compact .card .scrub-layer');
  assert.equal(await page.locator('#board').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  await page.waitForSelector('.desktop-feed');
  assert.equal(await page.locator('#board .headline').count(),0);
  await page.waitForFunction(() => Number(document.querySelector('.card [data-act=open-news] b')?.textContent)>0);
  assert.equal(await page.locator('.card').first().locator('.feed-trigger').count(),2);
  assert.equal(await page.locator('.card').first().locator('.quote-source').isVisible(),false);
  assert.equal(await page.locator('.card').first().locator('.series-meta').isVisible(),false);
  await page.waitForFunction(()=>document.querySelectorAll('.add-slot').length===1);
  assert.equal(await page.locator('.add-slot').count(),1,'odd compact collection has one real empty cell');
  await page.locator('.add-slot').tap();
  await page.locator('#search [name=q]').waitFor();
  await close();
  await page.evaluate(()=>window.scrollTo(0,0));
  await act('open-events','.card');
  await page.getByText('Resultados de prueba',{exact:true}).first().waitFor();
  assert.equal(await page.locator('#modal').getByText('Titular de prueba',{exact:true}).count(),0);
  await close();
  await act('open-news','.card');
  await page.getByText('Titular de prueba',{exact:true}).first().waitFor();
  assert.equal(await page.locator('#modal').getByText('Resultados de prueba',{exact:true}).count(),0);
  await close();
  await act('asset','.card');
  await act('data-info','#modal');
  await page.locator('#modal .data-info-body').waitFor();
  assert.match(await page.locator('#modal .data-info-body').innerText(),/Twelve Data/);
  await close();
  await viewPref('layout','normal');
  await page.waitForSelector('#board:not(.compact) .desktop-feed');
  assert.equal(await page.locator('#board .headline').count(),0);
  await page.waitForFunction(()=>!document.querySelector('.add-slot'));
  assert.equal(await page.locator('.add-slot').count(),0);
  await act('expand','.card');
  const fullPlot=page.locator('#modal .full-scrub');
  await fullPlot.waitFor();
  const fullBox=await fullPlot.boundingBox();
  await page.touchscreen.tap(fullBox.x+fullBox.width*0.25,fullBox.y+fullBox.height*0.5);
  await page.waitForSelector('#modal .plot-readout:not([hidden])');
  assert.match(await page.locator('#modal .plot-readout strong').textContent(),/USD/);
  await act('chart-zoom','#modal');
  assert.equal(await page.locator('#modal .full-scrub').count(),0);
  await act('chart-zoom','#modal');
  await fullPlot.waitFor();
  await close();
  await page.waitForTimeout(300);
  await page.evaluate(()=>window.scrollTo(0,500));
  await page.waitForFunction(()=>window.scrollY>80);
  assert.ok(Math.abs((await page.locator('#controls').boundingBox()).y)<2);
  await page.evaluate(()=>window.scrollTo(0,0));
  await viewPref('mode','calendar');
  await page.waitForSelector('.calendar-event');
  assert.equal(await page.locator('.calendar-periods.months .calendar-period').count(),4);
  assert.equal(await page.locator('.calendar-grid,.calendar-cell').count(),0);
  await page.waitForFunction(()=>!document.querySelector('.calendar-meta')?.textContent.includes('Consultando'));
  const countBefore=marketCalls.length;
  await page.locator('[data-act=calendar-scale][data-id=weeks]').tap();
  assert.equal(await page.locator('.calendar-periods.weeks .calendar-period').count(),4);
  await page.locator('[data-act=calendar-scale][data-id=months]').tap();
  await page.locator('[data-act=calendar-expand]').first().tap();
  await page.waitForSelector('.calendar-carousel.months .calendar-day-cell');
  assert.equal(await page.locator('.calendar-carousel .calendar-period').count(),7);
  const currentPage=page.locator('.calendar-carousel .calendar-period').nth(3);
  assert.ok(await currentPage.locator('.calendar-day-cell.today').count()>0);
  await page.locator('.calendar-carousel').evaluate(el=>el.scrollLeft+=el.clientWidth);
  await page.waitForTimeout(350);
  await page.locator('[data-act=calendar-today]').tap();
  await page.locator('.calendar-carousel .calendar-period').nth(3).locator('[data-act=calendar-collapse]').tap();
  assert.equal(await page.locator('.calendar-collapsed .calendar-period').count(),4);
  await page.locator('[data-act=calendar-day][data-id="'+eventDate+'"]').first().tap();
  assert.equal(await page.locator('.calendar-carousel.days .calendar-period').count(),7);
  assert.ok(await page.locator('.calendar-event').count()>0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(marketCalls.length,countBefore);
  await act('quick-mode','#board'); await page.waitForSelector('.card');
  assert.equal(await page.locator('#controls [data-act=quick-mode]').getAttribute('aria-label'),'Ver Calendario');
  await act('quick-mode','#controls'); await page.waitForSelector('.calendar-collapsed.months');
  await act('quick-mode','#board'); await page.waitForSelector('.card');
  await viewPref('mode','delta');
  await act('quick-mode','#controls'); await page.waitForSelector('.card');
  assert.equal(await page.locator('#controls [data-act=quick-mode]').getAttribute('aria-label'),'Ver Delta');
  await act('quick-mode','#controls'); await page.waitForSelector('#board.compare');
  await act('quick-mode','#controls'); await page.waitForSelector('.card');
  await act('view-options','#top');
  assert.equal(await page.locator('#modal [data-act=fullscreen]').count(),1);
  await close();
  console.log('✓ Populated dashboard, event order, calendar zoom, fullscreen control and original layout');


  // Exercise renderer mechanics independently of the app and its financial data sources.
  await page.evaluate(async () => {
    const { draw }=await import('./js/charts.js');
    const div=document.createElement('div');
    div.id='render-test';
    div.style.cssText='position:fixed;inset:0;background:#111;z-index:100';
    document.body.append(div);
    const points=Array.from({ length:100 },(_,i) => ({ time:(i+1)*300, value:i }));
    const renderer=draw(div,[{ label:'x',color:'#44ccaa',points }],{ interactive:true,interval:'5min',
      onCursor:s => { div.dataset.cursor=s; } });
    div.getRange=() => renderer.timeScale().getVisibleLogicalRange();
  });
  await page.waitForSelector('#render-test canvas');
  const range=() => page.evaluate(() => document.getElementById('render-test').getRange());
  const before=await range();
  const touch=async (type,points) => cdp.send('Input.dispatchTouchEvent',{ type,touchPoints:points.map(([x,y],id) => ({x,y,id})) });
  await touch('touchStart',[[170,210]]);
  await page.waitForTimeout(500);
  await touch('touchMove',[[180,210]]);
  await page.waitForFunction(() => !!document.getElementById('render-test').dataset.cursor);
  await touch('touchEnd',[]);
  await touch('touchStart',[[140,200],[220,200]]);
  for(let i=1;i<=6;i++) { await touch('touchMove',[[140-i*12,200],[220+i*12,200]]); await page.waitForTimeout(35); }
  await touch('touchEnd',[]);
  await page.waitForTimeout(150);
  const after=await range();
  assert.ok(after.to-after.from < before.to-before.from);
  await touch('touchStart',[[230,180]]);
  for(let i=1;i<=6;i++) { await touch('touchMove',[[230-i*15,180]]); await page.waitForTimeout(35); }
  await touch('touchEnd',[]);
  assert.notEqual((await range()).from,after.from);
  await size(844,390);
  assert.equal(await page.locator('#render-test .tv-lightweight-charts').evaluate(n=>n.clientWidth),844);
  // Card scrubbing uses immediate horizontal touch selection; no long press.
  await size(390,844);
  await page.evaluate(async () => {
    const { draw,dispose } = await import('./js/charts.js');
    const div=document.getElementById('render-test');
    dispose(div);
    div.style.cssText='position:fixed;left:8px;top:100px;width:175px;height:150px;z-index:100;background:#111';
    const points=Array.from({ length:30 },(_,i) => ({ time:Date.UTC(2026,10,1+i)/1000, value:100+i }));
    const renderer=draw(div,[{ label:'NVDA',color:'#44ccaa',points }],{ scrub:true,compact:true,interval:'1day',currency:'USD',
      onCursor:s => { div.dataset.cursor=s; } });
    div.getChartOptions=() => renderer.options();
  });
  await page.waitForSelector('#render-test .scrub-layer');
  const chartOptions = await page.evaluate(() => document.getElementById('render-test').getChartOptions());
  assert.equal(chartOptions.rightPriceScale.visible,true);
  assert.equal(chartOptions.timeScale.visible,true);
  await touch('touchStart',[[30,150]]);
  await page.waitForFunction(() => /NVDA.*USD/.test(document.getElementById('render-test').dataset.cursor));
  await page.waitForSelector('#render-test .plot-readout:not([hidden])');
  assert.match(await page.locator('#render-test .plot-readout strong').textContent(),/USD/);
  assert.match(await page.locator('#render-test .plot-readout small').textContent(),/2026/);
  const cursorBefore=await page.locator('#render-test').getAttribute('data-cursor');
  await touch('touchMove',[[95,150]]);
  await page.waitForFunction(before => document.getElementById('render-test').dataset.cursor !== before,cursorBefore);
  await touch('touchEnd',[]);
  assert.match(await page.locator('#render-test').getAttribute('data-cursor'),/\d{2}\/\d{2}\/2026.*NVDA.*USD/);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('.card');
  console.log('✓ Touch crosshair, pinch, drag, orientation, installability and offline shell');
  assert.deepEqual(issues,[]);
} finally {
  await edge.dispose(); await browser.close(); srv.close();
}


