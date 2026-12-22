import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { server } from './server.js';

const srv=await server();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  const page=await browser.newPage({viewport:{width:2560,height:1440},locale:'es-ES'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const worker='https://stock-monitor-api.test.workers.dev';
  const calls=[];
  const now=Math.floor(Date.now()/86400000)*86400;
  const eventDate=new Date(now*1000+14*86400000).toISOString().slice(0,10);
  // 21 instruments to check three full rows. All market data is deterministic and local.
  await page.goto(srv.url);
  await page.waitForSelector('.card');
  await page.evaluate(async()=>{
    const {newDashboard}=await import('./js/dashboards.js');
    const {save}=await import('./js/storage.js');
    const d=newDashboard();
    d.collections[0].assets=d.instruments.filter(a=>a.currency==='USD').map(a=>a.id);
    // Keep exactly 21 cards, adding a fixture listing if necessary.
    while(d.collections[0].assets.length<21){
      const ticker='TEST'+d.collections[0].assets.length;
      const entity={id:ticker,name:ticker};
      d.entities.push(entity);
      d.instruments.push({...d.instruments[0],id:'XNAS:'+ticker,ticker,name:ticker,entity:ticker,symbols:{td:ticker,fh:ticker}});
      d.collections[0].assets.push('XNAS:'+ticker);
    }
    d.collections[0].assets=d.collections[0].assets.slice(0,21);
    d.prefs.window='1m';d.prefs.sort='custom';save(d);
  });
  await page.route(worker+'/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname,asset=url.searchParams.get('asset');
    const headers={'Access-Control-Allow-Origin':new URL(srv.url).origin,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    calls.push({path,asset,window:url.searchParams.get('window')});
    const data=path.endsWith('/access')?{role:'owner'}:path.endsWith('/diagnostics')?{td:{ok:true},fh:{ok:true}}
      :path.endsWith('/series')?{asset,provider:'td',currency:'USD',interval:'1day',timeKind:'session-date',retrievedAt:now,points:Array.from({length:25},(_,i)=>({time:now-(24-i)*86400,close:120+i}))}
      :path.endsWith('/quotes')?url.searchParams.get('assets').split(',').map(asset=>({asset,provider:'td',currency:'USD',price:145,previousClose:144,time:now,open:true}))
      :path.endsWith('/events')?[{id:'event-'+asset,kind:'event',headline:'Resultados de prueba',source:'Finnhub',provider:'fh',eventDate,timing:'amc'}]
      :path.endsWith('/news')?Array.from({length:asset==='XNAS:NVDA'?8:2},(_,i)=>({id:'news-'+asset+i,headline:'Titular de prueba '+i,source:'Prueba',kind:'news',provider:'fh',publishedAt:now-i,url:'https://example.com/'+asset+'/'+i,summary:'Resumen de prueba'})):[];
    return route.fulfill({status:200,headers,json:{schemaVersion:1,data}});
  });
  await page.reload();
  await page.waitForSelector('.desktop-feed');
  await page.locator('#top [data-act=settings]').click();
  await page.locator('#modal [data-act=admin-login]').click();
  await page.fill('#login [name=origin]',worker);
  await page.fill('#login [name=token]',crypto.randomUUID());
  await page.click('#login button[type=submit]');
  await page.waitForSelector('.card .plot canvas');
  await page.waitForFunction(()=>Number(document.querySelector('.card [data-act=open-news] b')?.textContent)>=8);
  await page.waitForFunction(()=>[...document.querySelectorAll('.card')].every(card=>card.querySelector('.plot canvas')&&/^\d+$/.test(card.querySelector('[data-act=open-news] b')?.textContent)));
  const grid=()=>page.locator('#board').evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,rects:[...el.querySelectorAll('.card')].map(card=>{const r=card.getBoundingClientRect();return [r.x,r.y,r.width,r.height];})}));
  await page.waitForFunction(()=>document.querySelector('.card').getBoundingClientRect().height>320);
  const full=await grid();
  assert.equal(full.columns,7);
  assert.equal(full.rects.length,21);
  assert.ok(Math.max(...full.rects.map(r=>r[3]))-Math.min(...full.rects.map(r=>r[3]))<1);
  assert.equal(new Set(full.rects.map(r=>r[1])).size,3);
  assert.ok(full.rects.at(-1)[1]+full.rects.at(-1)[3]<=1440,'3 rows visible');
  assert.ok(full.rects.at(-1)[1]+full.rects.at(-1)[3]>=1390,'three rows fill available height');
  assert.equal(await page.locator('.add-slot').count(),0);
  assert.ok((await page.locator('.card .plot').first().boundingBox()).height>180,'taller chart');
  assert.equal(await page.locator('#board .headline').count(),0);
  assert.equal(await page.locator('#rail').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),2560);
  const first=page.locator('.card').first();
  const openNews=first.locator('[data-act=open-news]');
  await openNews.click();
  const pop=page.locator('#feed-popover');
  await pop.waitFor();
  assert.equal(await openNews.getAttribute('aria-expanded'),'true');
  await pop.locator('a').first().waitFor();
  assert.equal(await pop.locator('a').count(),Number(await openNews.locator('b').textContent()));
  assert.deepEqual(await grid(),full,'popover cannot change card geometry');
  await pop.locator('a').first().hover();
  await page.waitForTimeout(250);
  assert.equal(await pop.isVisible(),true,'moving into the popover keeps it open');
  await pop.locator('summary').first().click();
  assert.equal(await pop.locator('details[open]').count(),1);
  assert.deepEqual(await grid(),full);
  await page.mouse.move(2,2);
  await pop.waitFor({state:'hidden'});
  await first.locator('[data-act=open-events]').click();
  await pop.getByText('Resultados de prueba').waitFor();
  assert.equal(await pop.locator('.headline').count(),1);
  await page.keyboard.press('Escape');
  await pop.waitFor({state:'hidden'});
  assert.equal(await first.locator('[data-act=open-events]').getAttribute('aria-expanded'),'false');
  await first.locator('[data-act=open-news]').focus();
  await page.keyboard.press('Enter');
  await pop.waitFor();
  await page.keyboard.press('Escape');
  await pop.waitFor({state:'hidden'});
  assert.equal(await openNews.evaluate(el=>el===document.activeElement),true);
  // Near the right and bottom edges, the popover must still fit within the viewport.
  const last=page.locator('.card').last();
  await last.locator('[data-act=open-news]').click();
  const box=await pop.boundingBox();
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=2560&&box.y+box.height<=1440);
  await page.keyboard.press('Escape');
  // Full-screen period selection only requests the focused asset, not the board.
  const focusedId=await first.getAttribute('data-id'),periodBefore=calls.length;
  await first.locator('[data-act=expand]').click();
  assert.equal(await page.locator('#modal [data-act=expanded-window][aria-pressed=true]').getAttribute('data-id'),'1m');
  await page.locator('#modal [data-act=expanded-window][data-id="3m"]').click();
  await page.waitForFunction(()=>document.querySelector('#modal .trend')?.textContent.includes('3 m'));
  assert.equal(await page.locator('#controls [data-act=window][aria-pressed=true]').getAttribute('data-id'),'1m');
  assert.deepEqual(calls.slice(periodBefore).filter(x=>x.path.endsWith('/series')).map(x=>[x.asset,x.window]),[[focusedId,'3m']]);
  assert.ok(calls.slice(periodBefore).every(x=>x.path.endsWith('/series')));
  await page.locator('#modal [data-act=close]').click();
  await page.waitForSelector('#modal',{state:'hidden'});
  // Rail toggles without re-rendering cards or asking for data.
  const firstNode=await first.elementHandle();
  const before=calls.length;
  await page.click('#top [data-act=rail]');
  assert.equal(await page.locator('#rail').isVisible(),true);
  assert.equal(await page.locator('#top [data-act=rail]').getAttribute('aria-expanded'),'true');
  assert.ok(await firstNode.evaluate(el=>el.isConnected));
  const railBox=await page.locator('#rail').boundingBox();
  assert.ok(Math.abs(railBox.y+railBox.height-1440)<2,'rail fits the viewport without scrolling the page');
  const railSettings=await page.locator('#rail [data-act=settings]').boundingBox();
  assert.ok(railSettings.y+railSettings.height<=1440);
  await page.selectOption('#rail [data-pref=sort]','custom');
  await page.click('#top [data-act=view-options]');
  assert.equal(await page.locator('#modal [data-pref=sort]').inputValue(),'custom');
  await page.click('#modal [data-act=close]');
  await page.check('#rail [data-pref=axisDetails]');
  await page.click('#top [data-act=view-options]');
  assert.equal(await page.locator('#modal [data-pref=axisDetails]').isChecked(),true);
  await page.uncheck('#modal [data-pref=axisDetails]');
  await page.click('#modal [data-act=close]');
  assert.equal(await page.locator('#rail [data-pref=axisDetails]').isChecked(),false);
  await page.selectOption('#rail [data-pref=layout]','compact');
  assert.ok(await page.locator('#board.compact').count());
  await page.selectOption('#rail [data-pref=layout]','normal');
  await page.waitForSelector('#board:not(.compact)');
  await page.click('#top [data-act=rail]');
  assert.equal(await page.locator('#rail').isVisible(),false);
  assert.equal(await page.locator('#top [data-act=rail]').getAttribute('aria-expanded'),'false');
  // No new collection or pricing requests are needed by toggling UI preferences.
  assert.equal(calls.length,before);
  await page.setViewportSize({width:1280,height:900});
  assert.equal((await grid()).columns,3);
  await page.setViewportSize({width:2560,height:1440});
  assert.equal((await grid()).columns,7);
  await page.setViewportSize({width:2560,height:1030});
  await page.waitForFunction(()=>document.querySelector('.card').getBoundingClientRect().height<330);
  assert.ok((await grid()).rects.at(-1)[1]+(await grid()).rects.at(-1)[3]<=1030,'three rows at shorter desktop height');
  await last.locator('[data-act=open-news]').click();
  const edgeBox=await pop.boundingBox();
  assert.ok(edgeBox.x>=0&&edgeBox.y>=0&&edgeBox.x+edgeBox.width<=2560&&edgeBox.y+edgeBox.height<=1030);
  await page.keyboard.press('Escape');
  // Reproduce the user's 1280px-wide tall viewport with eight instruments.
  await page.setViewportSize({width:1280,height:1350});
  await page.locator('#top [data-act=menu]').click();
  await page.locator('#modal [data-act=create]').click();
  await page.fill('#create [name=name]','Selección múltiple');
  for(const ticker of ['AMD','GOOGL','META','AMZN','ORCL','MSFT','NVDA','AAPL']){
    await page.fill('#create [name=collectionQuery]',ticker);
    await page.locator('#collection-results [data-id$=":'+ticker+'"]').click();
  }
  assert.equal(await page.locator('#collection-selection .collection-chip').count(),8);
  await page.fill('#create [name=collectionQuery]','AMD');
  assert.equal(await page.locator('#collection-results [data-id="XNAS:AMD"]').getAttribute('aria-pressed'),'true');
  await page.click('#create button[type=submit]');
  await page.waitForSelector('#modal',{state:'hidden'});
  await page.waitForFunction(()=>document.querySelectorAll('#board .card').length===8&&document.querySelectorAll('.add-slot').length===1);
  const tall=await grid();
  assert.equal(tall.columns,3);
  assert.ok(tall.rects[0][3]>380,'tall viewport fills remaining space');
  assert.ok(Math.max(...tall.rects.map(r=>r[3]))-Math.min(...tall.rects.map(r=>r[3]))<1);
  const slot=await page.locator('#board .add-slot').boundingBox();
  assert.ok(Math.abs(slot.height-tall.rects[0][3])<1);
  await page.locator('#board .add-slot').click();
  await page.fill('#search [name=q]','AVGO');
  await page.locator('#results [data-id="XNAS:AVGO"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#board .card').length===9&&document.querySelectorAll('.add-slot').length===0);
  await page.waitForFunction(()=>[...document.querySelectorAll('.card')].every(card=>card.querySelector('.plot canvas')&&/^\d+$/.test(card.querySelector('[data-act=open-news] b')?.textContent)));
  const currentDashboard=()=>page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('tensorthal.stock.v1'));return {current:d.collections.find(c=>c.id===d.prefs.collection),all:d.collections};});
  const old=await currentDashboard(),copyCalls=calls.length;
  const keep=await page.locator('.card[data-id="XNAS:AMD"]').elementHandle();
  await page.locator('#top [data-act=menu]').click();
  await page.locator('#modal [data-act=duplicate]').click();
  await page.fill('#copy [name=name]','Copia personalizada');
  await page.click('#copy button[type=submit]');
  await page.waitForSelector('#modal',{state:'hidden'});
  const copied=await currentDashboard();
  assert.equal(copied.current.name,'Copia personalizada');
  assert.deepEqual(copied.current.assets,old.current.assets);
  assert.notEqual(copied.current.id,old.current.id);
  await page.locator('.card[data-id="XNAS:AVGO"] [data-act=remove]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#board .card').length===8&&document.querySelectorAll('.add-slot').length===1);
  const removed=await currentDashboard();
  assert.ok(!removed.current.assets.includes('XNAS:AVGO'));
  assert.ok(removed.all.find(c=>c.id===old.current.id).assets.includes('XNAS:AVGO'));
  assert.ok(await keep.evaluate(el=>el.isConnected));
  assert.equal(calls.length,copyCalls,'copy and removal do not refresh market data');
  await page.setViewportSize({width:2560,height:1440});
  await page.click('#top [data-act=rail]');
  await page.reload();
  await page.waitForSelector('#rail');
  assert.equal(await page.locator('#top [data-act=rail]').getAttribute('aria-expanded'),'true');
  assert.deepEqual(errors,[]);
  console.log('✓ Desktop: adaptive row heights, floating feeds, rail, multi-select, empty slots, focused period isolation, axis details, copying and removal.');
} finally {
  await browser.close();srv.close();
}
