import { calendarView, calendarTargets, fetchCalendar, shiftCalendar, shiftPeriod, focusPeriod, validDay, today, scales } from './calendar.js';
import { applyAppearance, allStyles, selectedStyle, classicStyle, validStyle, normalizeStyle, saveCustomStyle } from './appearance.js';
import { availableAsset, noProviderCoverage, setMode, toggleMode, windows, desktopGrid } from './config.js';
import { current, instrument, addInstrument, createCollection, newDashboard, removeInstrument, move, validate } from './dashboards.js';
import { load, save, snapshot, download, csv, workerOrigin, endpointKey, rememberKey, roleKey } from './storage.js';
import { align, clip, isoDate, quality, seconds, rankAssets } from './analytics.js';
import { Session, describe } from './market-data.js';
import { tabCacheEnabled, setTabCachePreference, TabMarketCache } from './market-cache.js';
import { collect, itemsFor } from './news.js';
import { draw, dispose } from './charts.js';
import { action, btn, esc, header, sidebar, controls, windowSelector, notice, cardHead, priceView, feed, desktopFeed, desktopFeedContent, dataStatusView, comparison } from './view.js';
import * as dialogs from './dialogs.js';

const $ = s => document.querySelector(s);
const { modal, show } = dialogs;
const board = $('#board');
const desktop = matchMedia('(min-width: 1000px) and (hover: hover) and (pointer: fine)');
const railKey='tensorthal.stock.v1.rail-open';
let railOpen=false;
try { railOpen=localStorage.getItem(railKey)==='true'; } catch {/* Device preference only. */}
const popover=document.createElement('section');
popover.id='feed-popover'; popover.className='feed-popover'; popover.hidden=true;
popover.setAttribute('role','region'); popover.setAttribute('aria-labelledby','feed-popover-title');
document.body.append(popover);
let activeFeed=null, leaveTimer;
let d, origin = '', session = null, diag = null, epoch = 0, auto, toastTimer, frame;
let assets = [], observer, remote = [], selected, compareChart, expanded;
let expandedZoom=false, expandedWindow=null, expandedHistory=null, expandedRequest=0;
let collectionDraft=new Map(), collectionRemote=[];
let layoutFrame=0;
let rankFrame=0, rankScan=null, rankTouch=new Set();
const hidden = new Set(), more = new Set(), records = new Map(), cards = new Map(), visible = new Set();
const retries = new Map();
const unavailable = new Set();
const calendarRecords=new Map();
let calendarAnchor=today(), calendarPinch=null, calendarExpanded=false, calendarScrollTimer, calendarSwiping=false, calendarDeferred=false;
let previousMode;
let roleHint='unknown', restoring=false, pendingInvite=null, adminEntry=false;
const isOwner=()=>session?.role==='owner';
const guestView=()=>session?.role==='guest'||(!isOwner()&&roleHint==='guest');
function rememberRole(role) {
  if(!['owner','guest'].includes(role))return;
  roleHint=role;
  try {localStorage.setItem(roleKey,role);}catch{/* Presentation only. */}
}
function openSettings() {return dialogs.settings(d,!!session,diag,session?.role,roleHint,restoring);}
function requireOwner() {if(!isOwner())throw Error('Esta opción está reservada al administrador.');}
function requireAdminLogin() {if((guestView()&&!adminEntry)||restoring||session&&!isOwner())throw Error('Acceso de administración no disponible.');}

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; },4000);
}
function report(message) {
  const err = $('#form-error');
  if (modal.open && err) { err.textContent = message; err.scrollIntoView({ block:'nearest' }); }
  else toast(message);
}

try {
  d = load();
  const url = localStorage.getItem(endpointKey);
  if (url) origin = workerOrigin(url);
  const lastRole=localStorage.getItem(roleKey);
  if(['owner','guest'].includes(lastRole))roleHint=lastRole;
  restoring=Boolean(origin&&localStorage.getItem(rememberKey)===origin);
} catch {
  try { d = validate(await snapshot()); }
  catch { d = newDashboard(); }
  toast('No se pudo leer el almacenamiento principal. Revisa las preferencias.');
}

for (const id of d.prefs.hidden) hidden.add(id);
function persist() {
  d.prefs.hidden=[...hidden];
  let stored=true;
  try { save(d); }
  catch { stored=false; toast('No se pudo guardar en el almacenamiento local. Exporta el panel.'); }
  snapshot(structuredClone(d)).catch(() => toast('Copia de IndexedDB no disponible.'));
  return stored;
}
function invalidate() {
  epoch++;
  cancelAnimationFrame(frame);
  cancelAnimationFrame(rankFrame); rankFrame=0; rankScan=null; rankTouch.clear();
  for (const id of retries.values()) clearTimeout(id);
  retries.clear();
  records.clear(); calendarRecords.clear();
  session?.dropQueue();
}
function resetTimer() {
  clearInterval(auto);
  if (session && !document.hidden && d.prefs.refresh)
    auto = setInterval(refresh,d.prefs.refresh * 60000);
}
function setAppearance() {
  const vars=applyAppearance(document.documentElement,d.prefs);
  $('meta[name=theme-color]').content=vars.bg;
}
function appearanceDraft(form) {
  const v=Object.fromEntries(new FormData(form));
  return {theme:v.theme,accent:v.accent,text:v.text,positive:v.positive,negative:v.negative};
}
function previewAppearance(form=$('#appearance')) {
  if (!form) return;
  const preview=$('#style-preview');
  if (preview) applyAppearance(preview,{theme:form.elements.theme.value,style:appearanceDraft(form)});
  const del=form.querySelector('[data-act=delete-preset]');
  if(del) del.disabled=!form.dataset.editId;
}
function applyStyle(style,id='') {
  if(!validStyle(style)) throw Error('Colores de estilo no válidos.');
  d.prefs.style=normalizeStyle(style);
  d.prefs.theme=style.theme;
  d.prefs.stylePresetId=id;
  const stored=persist();
  setAppearance();
  renderSidebar();
  if(d.prefs.mode==='cards') for(const a of assets) paint(a,'price');
  else if(d.prefs.mode==='calendar') paintCalendar();
  else plotComparison();
  return stored;
}
function appearanceDialog(saved=false) {
  dialogs.appearance(d,saved);
  previewAppearance();
}
function renderSidebar() {
  const rail=$('#rail');
  const pref=rail.contains(document.activeElement)?document.activeElement.dataset.pref:null;
  rail.innerHTML=sidebar(d,true);
  if(pref)rail.querySelector('[data-pref="'+pref+'"]')?.focus({preventScroll:true});
  syncRail();
}
function syncRail() {
  $('.shell').classList.toggle('rail-open',railOpen);
  const toggle=$('#top .rail-toggle');
  if(toggle) {
    toggle.setAttribute('aria-expanded',String(railOpen));
    toggle.title=railOpen?'Cerrar barra lateral':'Abrir barra lateral';
    toggle.setAttribute('aria-label',toggle.title);
  }
}
// Size the desktop matrix from the actual card count and available aspect ratio.
// On touch layouts keep responsive columns and only fill the last partial row.
function fitBoard() {
  layoutFrame=0;
  const set=(key,value)=>{if(board.style.getPropertyValue(key)!==value)board.style.setProperty(key,value);};
  const reset=()=>['--board-available','--board-columns','--board-rows'].forEach(key=>board.style.removeProperty(key));
  const count=cards.size;
  if(!board.classList.contains('grid')||!count||board.querySelector('.empty')) {
    board.querySelectorAll('.add-slot').forEach(node=>node.remove());
    reset();return;
  }
  let desired;
  if(desktop.matches) {
    const footer=$('main footer'), main=$('main');
    const top=board.getBoundingClientRect().top+window.scrollY;
    const bottom=footer.getBoundingClientRect().height+parseFloat(getComputedStyle(footer).marginTop)+parseFloat(getComputedStyle(main).paddingBottom);
    const height=Math.max(0,Math.floor(document.documentElement.clientHeight-top-bottom));
    const css=getComputedStyle(board),gap=parseFloat(css.columnGap)||10;
    const matrix=desktopGrid(count,board.clientWidth,height,{gap,minWidth:board.classList.contains('compact')?228:330,minHeight:parseFloat(css.getPropertyValue('--card-min'))||285});
    set('--board-available',height+'px');
    set('--board-columns',String(matrix.columns));
    set('--board-rows',String(matrix.visibleRows));
    desired=matrix.holes;
  } else {
    reset();
    const columns=getComputedStyle(board).gridTemplateColumns.trim().split(/\s+/).length;
    desired=columns>1?(columns-count%columns)%columns:0;
  }
  const slots=[...board.querySelectorAll('.add-slot')];
  slots.slice(desired).forEach(node=>node.remove());
  for(let i=slots.length;i<desired;i++) {
    const slot=document.createElement('button');
    slot.type='button';slot.className='add-slot';slot.dataset.act='add';
    slot.setAttribute('aria-label','Añadir activo a la colección');
    slot.innerHTML='<span class="add-symbol" aria-hidden="true">+</span><span>Añadir activo</span>';
    board.append(slot);
  }
}
function queueLayout() {
  if(!layoutFrame)layoutFrame=requestAnimationFrame(fitBoard);
}
const layoutObserver=new ResizeObserver(queueLayout);
for(const el of [board,$('#top'),$('#controls'),$('#connection'),$('main footer')])layoutObserver.observe(el);
window.addEventListener('resize',queueLayout);
function toggleRail() {
  closeFeedPopover();
  railOpen=!railOpen;
  try { localStorage.setItem(railKey,String(railOpen)); } catch {/* Works for this page. */}
  syncRail();
  queueLayout();
}

function feedAnchor() {
  return activeFeed?.card.querySelector('[data-act="open-'+activeFeed.kind+'"]');
}
function updateFeedTrigger() {
  feedAnchor()?.setAttribute('aria-expanded','true');
}
function placeFeedPopover() {
  const anchor=feedAnchor();
  if(!anchor || !anchor.isConnected) return closeFeedPopover();
  const rect=anchor.getBoundingClientRect(), margin=8;
  const {clientWidth:w,clientHeight:h}=document.documentElement;
  if(rect.bottom<0 || rect.top>h) return closeFeedPopover();
  const width=Math.min(380,w-margin*2);
  const below=h-rect.bottom-margin, above=rect.top-margin;
  const down=below>=Math.min(300,above);
  popover.style.width=width+'px';
  popover.style.maxHeight=Math.min(440,Math.max(0,down?below:above))+'px';
  popover.style.left=Math.max(margin,Math.min(rect.left,w-width-margin))+'px';
  popover.style.top=(down?rect.bottom:Math.max(margin,rect.top-popover.offsetHeight))+'px';
}
function refreshFeedPopover() {
  if(!activeFeed)return;
  const a=instrument(d,activeFeed.id);
  if(!a)return closeFeedPopover();
  const content=popover.querySelector('.feed-popover-content');
  const html=desktopFeedContent(d,a,records.get(a.id),!!session,activeFeed.kind);
  // Don't replace links or expanded summaries for unrelated price/quote updates.
  if(activeFeed.html!==html) {
    const scroll=content.scrollTop;
    content.innerHTML=html; activeFeed.html=html; content.scrollTop=scroll;
  }
  updateFeedTrigger();
  placeFeedPopover();
}
function openFeedPopover(a,kind,keyboard=false) {
  const card=cards.get(a.id);
  if(!card)return;
  if(!desktop.matches) {
    expanded=a.id;
    show(a.ticker+' · '+(kind==='events'?'Próximos eventos':'Noticias'),
      `<div class="feed-content">${desktopFeedContent(d,a,records.get(a.id),!!session,kind)}</div>`,'','feed-'+kind);
    if(!records.has(a.id)||records.get(a.id).rankOnly)fetchCard(a);
    return;
  }
  if(activeFeed?.id===a.id && activeFeed.kind===kind)return closeFeedPopover();
  closeFeedPopover(false,false);
  activeFeed={id:a.id,kind,card};
  popover.innerHTML=`<div class="feed-popover-head"><h3 id="feed-popover-title" tabindex="-1">${esc(a.ticker)} · ${kind==='events'?'Próximos eventos':'Noticias'}</h3>${btn('close-feed','close','Cerrar detalle')}</div><div class="feed-popover-content"></div>`;
  popover.hidden=false;
  refreshFeedPopover();
  // Keyboard activation moves focus into the detail; mouse activation can keep scrubbing.
  if(keyboard && activeFeed)popover.querySelector('h3').focus();
}
function closeFeedPopover(restoreFocus=false,reorder=true) {
  clearTimeout(leaveTimer);
  if(!activeFeed)return;
  const anchor=feedAnchor();
  anchor?.setAttribute('aria-expanded','false');
  activeFeed=null;
  popover.hidden=true;
  popover.replaceChildren();
  if(restoreFocus)anchor?.focus();
  if(reorder)scheduleOrder();
}
function withinFeed(target) {
  return target instanceof Node && (popover.contains(target) || activeFeed?.card.contains(target));
}
function leaveFeed(e) {
  if(e.pointerType==='touch'||!activeFeed||withinFeed(e.relatedTarget))return;
  clearTimeout(leaveTimer);
  leaveTimer=setTimeout(()=>closeFeedPopover(),160);
}
function cancelLeave() {clearTimeout(leaveTimer);}
// An expanded summary or a newly loaded feed can change the panel's height.
new ResizeObserver(()=>{if(activeFeed)placeFeedPopover();}).observe(popover);
popover.addEventListener('pointerenter',cancelLeave);
popover.addEventListener('pointerleave',leaveFeed);
document.addEventListener('pointerdown',e=>{
  if(activeFeed&&!withinFeed(e.target))closeFeedPopover();
},true);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&activeFeed){e.preventDefault();closeFeedPopover(true);}
});
window.addEventListener('resize',()=>closeFeedPopover());
window.addEventListener('scroll',()=>closeFeedPopover(),{passive:true});
desktop.addEventListener('change',()=>{
  closeFeedPopover();
  queueLayout();
  if(d.prefs.mode==='cards')for(const a of assets)paint(a,'feed');
});
document.addEventListener('fullscreenchange',renderSidebar);

function render() {
  closeFeedPopover(false,false);
  invalidate();
  observer?.disconnect();
  visible.clear();
  dispose(board);
  cards.clear();
  const p = d.prefs;
  if(p.mode!==previousMode){clearTimeout(calendarScrollTimer);calendarSwiping=false;calendarDeferred=false;}
  if(p.mode==='calendar' && previousMode!=='calendar'){calendarAnchor=today();calendarExpanded=false;p.calendarScale='months';}
  previousMode=p.mode;
  assets = current(d).assets.map(id => instrument(d,id)).filter(a => availableAsset(a) && (p.mode==='calendar'||!unavailable.has(a.id)));
  setAppearance();
  $('#top').innerHTML = header(d,!!session,diag,isOwner(),railOpen);
  renderSidebar();
  $('#controls').innerHTML = controls(d,assets.length);
  $('#connection').innerHTML = notice(!!session,origin,diag,guestView(),isOwner());
  board.className = p.mode === 'cards' ? 'grid' + (p.layout === 'compact' ? ' compact' : '') : p.mode==='calendar'?'calendar-board':'compare';
  board.replaceChildren();
  if (!assets.length) {
    board.innerHTML = `<div class="empty${current(d).assets.length?'':' empty-collection'}"><b>${current(d).assets.some(id=>unavailable.has(id)) ? 'Sin activos con cobertura en esta ventana' : current(d).assets.length ? 'Sin activos de EE. UU. en esta colección' : 'Colección vacía'}</b>
      ${action('add','Añadir activo','add','primary')}</div>`;
  } else if (p.mode === 'cards') {
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = entry.target.dataset.id;
        if (!entry.isIntersecting) { visible.delete(id); continue; }
        visible.add(id);
        if ((!focusedAsset()||focusedAsset()===id) && (!records.has(id) || records.get(id).rankOnly)) fetchCard(instrument(d,id));
      }
    },{ rootMargin:'50px 0px' });
    for (const a of assets) {
      const node = document.createElement('article');
      node.dataset.id = a.id;
      node.className = 'card';
      node.addEventListener('pointerenter',()=>{if(activeFeed?.card===node)cancelLeave();});
      node.addEventListener('pointerleave',e=>{if(activeFeed?.card===node)leaveFeed(e);});
      node.innerHTML = cardHead(a) + '<div class="body"></div><div class="bottom"></div>';
      board.append(node);
      cards.set(a.id,node);
      paint(a);
      observer.observe(node);
    }
    scheduleOrder();
    startRankScan();
  } else if(p.mode==='calendar') {
    paintCalendar(true); loadCalendar();
  } else {
    plotComparison();
    assets.filter(a => !hidden.has(a.id)).forEach(a => fetchCard(a));
  }
  queueLayout();
  resetTimer();
}
function saveRender(close=true) {
  if (close) modal.close();
  persist();
  render();
}
function refresh() {
  if (document.hidden || !session) return;
  if(focusedAsset()){refreshExpanded();resetTimer();return;}
  if(d.prefs.mode==='calendar'){loadCalendar();resetTimer();return;}
  for (const a of assets) {
    if (d.prefs.mode === 'cards' ? visible.has(a.id) || a.id === expanded : !hidden.has(a.id)) fetchCard(a);
  }
  startRankScan();
  resetTimer();
}

const rankedMode=()=>d.prefs.mode==='cards' && d.prefs.sort!=='custom';
function scheduleOrder() {
  if (d.prefs.mode!=='cards' || rankFrame || rankTouch.size || activeFeed) return;
  rankFrame=requestAnimationFrame(()=>{
    rankFrame=0;
    if (rankTouch.size || activeFeed || d.prefs.mode!=='cards') return;
    const ranked=rankAssets(assets,records,d.prefs.window,d.prefs.sort);
    // Move existing card nodes only; charts, feeds and custom collection order stay intact.
    ranked.forEach(({asset},index)=>{
      const node=cards.get(asset.id);
      if (node && board.children[index]!==node) board.insertBefore(node,board.children[index]||null);
    });
    const status=$('#rank-status');
    if (status) {
      const known=ranked.filter(x=>Number.isFinite(x.trend)).length;
      status.textContent=rankedMode() && session && known<ranked.length ? 'Orden parcial · '+known+'/'+ranked.length+' con datos' : '';
    }
  });
}
board.addEventListener('pointerdown',e=>rankTouch.add(e.pointerId),true);
function endRankTouch(e) {
  rankTouch.delete(e.pointerId);
  if (!rankTouch.size) scheduleOrder();
}
window.addEventListener('pointerup',endRankTouch,true);
window.addEventListener('pointercancel',endRankTouch,true);

// Ranking the whole collection requires all historical series, not quotes or
// feeds from offscreen cards. Fetch at most one background history at a time
// and stop at the provider's daily limit; visible cards retain priority.
function startRankScan() {
  if (!rankedMode() || !session || document.hidden || rankScan || focusedAsset()) return;
  const job={epoch,api:session}; rankScan=job;
  const active=()=>rankScan===job && epoch===job.epoch && rankedMode() && !document.hidden;
  (async()=>{
    for (const a of assets) {
      if (!active()) return;
      if (unavailable.has(a.id)) continue;
      for (let attempt=0;attempt<4;attempt++) {
        if (!active()) return;
        const old=records.get(a.id);
        const cached=job.api.peekSeries(a.id,d.prefs.window);
        if (cached) {
          if (!old?.series || (!cached.stale && old.seriesStale)) {
            const record=old || {rankOnly:true};
            Object.assign(record,{series:cached.result,seriesStale:cached.stale,seriesError:undefined});
            records.set(a.id,record);
            paint(a,'price');
          }
          if (!cached.stale) break;
        }
        try {
          const series=await job.api.series(a.id,d.prefs.window,2);
          if (!active()) return;
          const record=records.get(a.id);
          // The visible card may have joined the same pending request. Mutate
          // its current record rather than replacing it mid-fetch.
          const target=record || {rankOnly:true};
          const changed=target.series!==series || target.seriesStale || target.seriesError;
          Object.assign(target,{series,seriesStale:false,seriesError:undefined});
          records.set(a.id,target);
          if (changed) paint(a,'price');
          break;
        } catch (error) {
          if (!active()) return;
          const record=records.get(a.id);
          const target=record || {rankOnly:true};
          Object.assign(target,{seriesError:error,seriesStale:!!target.series});
          records.set(a.id,target);
          paint(a,'price');
          if (error.code==='DAILY_LIMIT') return;
          if (error.code!=='RATE_LIMIT' || attempt===3) break;
          await new Promise(resolve=>setTimeout(resolve,Math.max(1,error.retryAfter||1)*1000+600));
        }
      }
    }
  })().finally(()=>{if(rankScan===job){rankScan=null;scheduleOrder();}});
}

function paintPrice(node,a,r,full=false) {
  const target = node.querySelector('.body');
  dispose(target);
  const view = priceView(d,a,r,!!session,full,full?(expandedWindow||d.prefs.window):d.prefs.window);
  target.innerHTML = view.html;
  if (!view.points?.length) return;
  const color = getComputedStyle(document.documentElement).getPropertyValue(view.trend < 0 ? '--plot-negative' : view.trend > 0 ? '--plot-positive' : '--accent').trim();
  const rows = [{ label:a.ticker,color,points:view.points.map(p => ({ time:p.time,value:p.close })) }];
  const chart = draw(target.querySelector('.plot'),rows,{ interactive:full && expandedZoom,scrub:!full || !expandedZoom,full,
    compact:!full && d.prefs.layout === 'compact',interval:view.interval,currency:view.currency,axisDetails:d.prefs.axisDetails,
    onCursor:s => { const out = full ? modal.querySelector('.cursor') : target.querySelector('.cursor');
      if (out) out.textContent=s; } });
  if (full) compareChart = chart;
}
function paint(a,part='all') {
  if(d.prefs.mode==='calendar')return;
  if (d.prefs.mode !== 'cards') {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(plotComparison);
    return;
  }
  const node = cards.get(a.id);
  if (!node) return;
  const r = records.get(a.id);
  if (part !== 'feed') {
    scheduleOrder();
    paintPrice(node,a,r);
    if (expanded === a.id && modal.open && modal.dataset.kind === 'expanded') paintPrice(modal,a,focusedRecord(a),true);
  }
  if (part !== 'price') {
    const bottom=node.querySelector('.bottom');
    const markup=desktopFeed(d,a,r,!!session,desktop.matches);
    // Keep an active keyboard anchor stable when background data updates its counter.
    const focused=bottom.contains(document.activeElement)?document.activeElement.dataset.act:null;
    bottom.innerHTML=markup;
    if(focused)bottom.querySelector('[data-act="'+focused+'"]')?.focus({preventScroll:true});
    if(activeFeed?.id===a.id)refreshFeedPopover();
    if (expanded === a.id && modal.open) {
      const kind=modal.dataset.kind;
      if(kind==='feed')modal.querySelector('.feed-content').innerHTML=feed(d,a,r,true,!!session,true);
      if(kind==='feed-events'||kind==='feed-news')modal.querySelector('.feed-content').innerHTML=desktopFeedContent(d,a,r,!!session,kind.slice(5));
    }
  }
  if(expanded===a.id&&modal.open&&modal.dataset.kind==='data-info')
    modal.querySelector('.data-info-body').innerHTML=dataStatusView(a,r,!!session);
}
function plotComparison() {
  if (['cards','calendar'].includes(d.prefs.mode)) return;
  dispose(board);
  const view = comparison(d,assets,records,hidden,!!session);
  board.innerHTML = view.html;
  if (view.rows.length) compareChart = draw(board.querySelector('.plot'),align(view.rows),{
    percent:true,interactive:true,interval:view.interval,
    onCursor:s => { const out=board.querySelector('.cursor'); if (out) out.textContent=s; }
  });
}
const calendarScale=()=>d.prefs.calendarScale||'months';
function paintCalendar(force=false) {
  if(d.prefs.mode!=='calendar'||!assets.length)return;
  if(calendarSwiping&&!force){calendarDeferred=true;return;}
  clearTimeout(calendarScrollTimer);calendarSwiping=false;calendarDeferred=false;
  board.innerHTML=calendarView(d,calendarTargets(d,assets),calendarRecords,calendarAnchor,calendarScale(),!!session,calendarExpanded);
  const carousel=board.querySelector('.calendar-carousel');
  if(carousel)carousel.scrollLeft=carousel.children[3].offsetLeft-carousel.children[0].offsetLeft;
}
board.addEventListener('scroll',e=>{
  const carousel=e.target;
  if(!carousel.classList?.contains('calendar-carousel')||!calendarExpanded)return;
  const pages=[...carousel.children],offset=carousel.scrollLeft;
  const index=pages.reduce((best,p,i)=>Math.abs(p.offsetLeft-pages[0].offsetLeft-offset)<Math.abs(pages[best].offsetLeft-pages[0].offsetLeft-offset)?i:best,0);
  const page=pages[index];
  if(!page)return;
  calendarAnchor=focusPeriod(calendarAnchor,calendarScale(),page.dataset.period);
  const title=$('#calendar-range');if(title)title.textContent=page.dataset.title;
  calendarSwiping=true;clearTimeout(calendarScrollTimer);
  calendarScrollTimer=setTimeout(()=>{
    calendarSwiping=false;
    if(calendarDeferred||index===0||index===pages.length-1)paintCalendar(true);
  },200);
},true);

function loadCalendar() {
  if(!session||document.hidden||d.prefs.mode!=='calendar')return;
  const api=session, run=epoch;
  for(const target of calendarTargets(d,assets)) {
    if(!target.listing) { calendarRecords.set(target.entity,{status:'unsupported',events:[]}); continue; }
    const previous=calendarRecords.get(target.entity);
    if(previous?.status==='loading')continue;
    calendarRecords.set(target.entity,{status:'loading',events:previous?.events||[]});
    fetchCalendar(api,target).then(result=>{
      if(epoch===run&&api===session)calendarRecords.set(target.entity,result);
    }).catch(error=>{
      if(epoch===run&&api===session)calendarRecords.set(target.entity,{status:'error',events:previous?.events||[],message:describe(error)});
    }).finally(()=>{if(epoch===run&&api===session)paintCalendar();});
  }
  paintCalendar();
}
function zoomCalendar(scale,anchor) {
  if(!Object.hasOwn(scales,scale))return;
  if(validDay(anchor))calendarAnchor=anchor;
  d.prefs.calendarScale=scale;
  persist(); paintCalendar(true);
}
board.addEventListener('touchstart',e=>{
  if(d.prefs.mode!=='calendar'||e.touches.length!==2)return;
  const [a,b]=e.touches;
  calendarPinch={distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),used:false,anchor:e.target.closest('[data-act=calendar-day]')?.dataset.id || calendarAnchor};
  if(e.cancelable)e.preventDefault();
},{passive:false});
board.addEventListener('touchmove',e=>{
  if(!calendarPinch||e.touches.length!==2||d.prefs.mode!=='calendar')return;
  if(e.cancelable)e.preventDefault();
  if(calendarPinch.used||!calendarPinch.distance)return;
  const [a,b]=e.touches, ratio=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/calendarPinch.distance;
  const list=Object.keys(scales),next=list.indexOf(calendarScale())+(ratio>1.3?1:ratio<.75?-1:0);
  if(next>=0&&next<list.length&&list[next]!==calendarScale()) {
    calendarPinch.used=true;zoomCalendar(list[next],calendarPinch.anchor);
  }
},{passive:false});
for(const event of ['touchend','touchcancel'])board.addEventListener(event,()=>{calendarPinch=null;},{passive:true});
function focusedAsset() {
  return modal.open && modal.dataset.kind==='expanded' ? expanded : null;
}
function focusedRecord(a) {
  const shared=records.get(a.id);
  return expandedHistory?{...shared,series:expandedHistory.series,seriesError:expandedHistory.error,seriesStale:expandedHistory.stale}:shared;
}
function expand(a) {
  if(!a)return;
  expanded = a.id;
  expandedZoom=false;expandedWindow=d.prefs.window;expandedHistory=null;++expandedRequest;
  rankScan=null;
  show(a.name,`${cardHead(a,true)}<div class="row"><div class="cursor"></div><div class="row expanded-tools"><button data-act="chart-zoom" aria-pressed="false">Zoom</button>${btn('fit','expand','Ajustar gráfica')}</div></div>
    <div class="body"></div><p class="hint">${session ? 'Desliza el dedo para consultar precio y fecha. Activa Zoom para ampliar o mover la gráfica.' : 'Inicia sesión para consultar el histórico.'}</p>
    ${session ? '' : action('settings','Conectar','','primary')}`,'full','expanded');
  modal.querySelector('.modal-head').insertAdjacentHTML('beforeend',`<div class="expanded-periods">${windowSelector(expandedWindow,'expanded-window')}</div>`);
  paintPrice(modal,a,focusedRecord(a),true);
  if (!records.has(a.id) || records.get(a.id).rankOnly) fetchCard(a);
}
async function loadExpandedWindow(window,force=false) {
  const id=focusedAsset(),a=instrument(d,id);
  if(!a||!Object.hasOwn(windows,window)||(!force&&expandedWindow===window))return;
  expandedWindow=window;
  const request=++expandedRequest,api=session;
  const active=()=>focusedAsset()===id&&expandedRequest===request&&session===api;
  for(const button of modal.querySelectorAll('[data-act=expanded-window]'))button.setAttribute('aria-pressed',String(button.dataset.id===window));
  modal.querySelector('.cursor').textContent='';
  const shared=records.get(id);
  if(!force&&window===d.prefs.window&&shared?.series){expandedHistory=null;paintPrice(modal,a,focusedRecord(a),true);return;}
  const cached=api?.peekSeries(id,window);
  expandedHistory={series:cached?.result,stale:Boolean(cached?.stale),error:undefined};
  paintPrice(modal,a,focusedRecord(a),true);
  if(!api||(!force&&cached&&!cached.stale))return;
  try {
    const series=await api.series(id,window);
    if(active())expandedHistory={series,stale:false};
  } catch(error) {
    if(active())expandedHistory={...expandedHistory,error,stale:Boolean(expandedHistory?.series)};
  }
  if(active())paintPrice(modal,a,focusedRecord(a),true);
}
function refreshExpanded() {
  const id=focusedAsset(),a=instrument(d,id),api=session;
  if(!a||!api)return;
  loadExpandedWindow(expandedWindow,true);
  api.quote(a).then(quote=>{
    if(focusedAsset()!==id||session!==api)return;
    const record=records.get(id)||{rankOnly:true};
    record.quote=quote;record.quoteStale=false;delete record.quoteError;
    records.set(id,record);paint(a,'price');
  }).catch(error=>{
    if(focusedAsset()!==id||session!==api)return;
    const record=records.get(id)||{rankOnly:true};
    record.quoteError=error;record.quoteStale=Boolean(record.quote);
    records.set(id,record);paint(a,'price');
  });
}
function retry(a,error,attempt) {
  if (error?.code !== 'RATE_LIMIT' || attempt >= 3 || retries.has(a.id)) return;
  const wait = Math.max(error.retryAfter || 1,2 ** attempt) * 1000 + 500;
  retries.set(a.id,setTimeout(() => {
    retries.delete(a.id);
    if (document.hidden) return;
    if(focusedAsset()&&focusedAsset()!==a.id){retry(a,error,attempt);return;}
    if (d.prefs.mode === 'cards' ? visible.has(a.id) || a.id === expanded : !hidden.has(a.id)) fetchCard(a,attempt+1);
    else if (rankedMode()) startRankScan();
    else records.delete(a.id);
  },wait));
}

function fetchCard(a,attempt=0) {
  const api = session, run = epoch;
  if (!api || !a || !current(d).assets.includes(a.id) || unavailable.has(a.id) || document.hidden || records.get(a.id)?.busy) return;
  const p = { ...d.prefs };
  const showCard = p.mode === 'cards';
  const previous = records.get(a.id);
  const retrying = attempt > 0 && !!previous;
  const record = { ...previous, busy:true, rankOnly:false };
  if (!record.series) {
    const cached=api.peekSeries(a.id,p.window);
    if (cached) { record.series=cached.result; record.seriesStale=cached.stale; }
  }
  if (showCard && !record.quote) {
    const cached=api.peekQuote(a);
    if (cached) { record.quote=cached.result; record.quoteStale=cached.stale; }
  }
  records.set(a.id,record);
  const limited = error => error?.code === 'RATE_LIMIT';
  const needHistory = !retrying || limited(record.seriesError) || limited(record.fxError);
  const needQuote = showCard && (!retrying || limited(record.quoteError) || limited(record.quoteError?.fallbackError));
  const needFeed = showCard && (!retrying || record.feed?.issues?.some(limited));
  record.loadingFeed = needFeed;
  if (record.series || record.quote) paint(a,'price');
  const active = () => epoch === run && records.get(a.id) === record;
  function failed(key,error) {
    if (!active()) return;
    record[key] = error;
    if (key === 'seriesError' && record.series) record.seriesStale=true;
    if (key === 'quoteError' && record.quote) record.quoteStale=true;
  }
  const history = needHistory ? api.series(a.id,p.window).then(async s => {
    if (!active()) return;
    record.series = s;
    record.seriesStale=false;
    delete record.seriesError;
    if (showCard || p.currency === 'local') return;
    const unit = s.currency || a.currency;
    record.factor = ['GBX','GBp'].includes(unit) ? 0.01 : 1;
    const base = record.factor === 0.01 ? 'GBP' : unit;
    if (base === p.currency) return;
    record.pair = base + '/' + p.currency;
    try { record.fx = await api.fx(record.pair,p.window); delete record.fxError; }
    catch (e) { failed('fxError',e); }
  }).catch(e => failed('seriesError',e)).finally(() => { if (active()) paint(a,'price'); }) : Promise.resolve();
  const tasks = [history];
  if (needQuote) {
    tasks.push(api.quote(a).then(q => { record.quote=q; record.quoteStale=false; delete record.quoteError; }).catch(e => failed('quoteError',e))
      .finally(() => { if (active()) paint(a,'price'); }));
  }
  if (needFeed) {
    tasks.push(collect(api,d,a).then(data => {
      record.feed = data;
    }).catch(e => { record.feed = { entries:[],issues:[e],eventStatus:'error',eventError:e }; }).finally(() => {
      record.loadingFeed=false;
      if (active()) paint(a,'feed');
    }));
  }
  Promise.allSettled(tasks).then(() => {
    record.busy=false;
    if (!active()) return;
    if (showCard && noProviderCoverage(record)) {
      unavailable.add(a.id);
      if (expanded===a.id) modal.close();
      const node=cards.get(a.id);
      if (node) { observer?.unobserve(node); dispose(node); node.remove(); }
      cards.delete(a.id); visible.delete(a.id); assets=assets.filter(x=>x.id!==a.id);
      if (!assets.length) { board.innerHTML='<div class="empty"><b>Sin activos con cobertura en esta ventana</b>'+action('refresh','Volver a comprobar','refresh')+'</div>'; }
      queueLayout();
      toast(a.ticker+' oculto: sin cobertura de precio e histórico. Actualiza para volver a comprobar.');
      scheduleOrder();
      return;
    }
    const limits = [record.seriesError,record.fxError,record.quoteError,record.quoteError?.fallbackError,
      ...(record.feed?.issues || [])].filter(limited);
    if (limits.length) retry(a,limits.reduce((a,b) => (a.retryAfter || 0) >= (b.retryAfter || 0) ? a : b),attempt);
  });
}
async function connect(form,values) {
  let candidate;
  try { candidate = new Session(values.origin.trim(),values.token); }
  catch { throw Error('Usa la URL HTTPS de stock-monitor-api en workers.dev, sin rutas ni parámetros.'); }
  if(form.elements.token)form.elements.token.value='';
  const next = await candidate.diagnostics().catch(e => { candidate.close(); throw e; });
  await candidate.identify();
  if (!modal.open || !form.isConnected) { candidate.close(); return; }
  let remembered = false;
  if (values.remember === 'yes') {
    try { await candidate.remember(); remembered = true; }
    catch { /* Continue with the in-memory bearer if the cookie was blocked. */ }
  } else {
    try { if (localStorage.getItem(rememberKey) === candidate.origin) await candidate.forget(); } catch { /* Local marker is removed below. */ }
  }
  if (!modal.open || !form.isConnected) { candidate.close(); return; }
  session?.close();
  unavailable.clear(); session = candidate; origin = candidate.origin; diag = next;
  rememberRole(candidate.role); pendingInvite=null; adminEntry=false;
  session.useTabCache(tabCacheEnabled());
  try {
    localStorage.setItem(endpointKey,origin);
    if (remembered) localStorage.setItem(rememberKey,origin);
    else localStorage.removeItem(rememberKey);
  } catch { /* Session still works. */ }
  modal.close(); render();
  if (values.remember === 'yes' && !remembered) toast('El navegador no pudo recordar la sesión. Puedes seguir usando el monitor.');
  else if (Object.values(diag).every(x => x.ok)) toast(remembered ? 'Sesión recordada durante 30 días.' : 'Twelve Data y Finnhub verificados.');
  if (isOwner() && !Object.values(diag).every(x => x.ok)) openSettings();
}
function renderCollectionPicker(selection=true) {
  const form=$('#create');
  if(!form)return;
  if(selection)$('#collection-selection').innerHTML=dialogs.collectionSelection(d,collectionDraft);
  const results=$('#collection-results'),scroll=selection?results.scrollTop:0;
  results.innerHTML=dialogs.collectionResults(d,form.elements.collectionQuery.value,collectionRemote,collectionDraft);
  results.scrollTop=scroll;
}
function pickCollectionAsset(id) {
  if(!$('#create'))return;
  if(collectionDraft.has(id))collectionDraft.delete(id);
  else {
    const row=instrument(d,id)||collectionRemote.find(a=>a.id===id);
    if(!availableAsset(row))return;
    collectionDraft.set(id,{row,entity:instrument(d,id)?.entity||''});
  }
  renderCollectionPicker();
}
async function searchCollection() {
  const form=$('#create'),api=session;
  const query=form?.elements.collectionQuery.value.trim();
  if(!api||!query)return;
  const rows=await api.search(query);
  if(!form.isConnected||api!==session||form.getAttribute('aria-busy')==='true'||form.elements.collectionQuery.value.trim()!==query)return;
  collectionRemote=rows.filter(availableAsset);
  renderCollectionPicker(false);
}
async function finishCollection(form,name) {
  const selected=[...collectionDraft.values()],api=session;
  const controls=[...form.querySelectorAll('input,button,select')].filter(el=>!el.disabled);
  for(const el of controls)el.disabled=true;
  form.setAttribute('aria-busy','true');
  try {
    // Known listings can be loaded by the normal dashboard queue. Validate only
    // selected remote additions before committing, without burning credits twice.
    if(api) {
      for(const entry of selected.filter(item=>!instrument(d,item.row.id))) {
        if(!form.isConnected||api!==session)return false;
        try { await api.series(entry.row.id,d.prefs.window); }
        catch(error) { if(form.isConnected&&api===session)throw Error('No se pudo verificar '+entry.row.ticker+': '+describe(error)+'. Puedes quitarlo o reintentar.');return false; }
      }
    }
    if(!form.isConnected||api!==session)return false;
    createCollection(d,name);
    for(const {row,entity} of selected){unavailable.delete(row.id);addInstrument(d,row,entity);}
    hidden.clear();
    d.prefs.market='all';
    return true;
  } finally {
    form.removeAttribute('aria-busy');
    for(const el of controls)el.disabled=false;
  }
}
function include(row,entity) {
  unavailable.delete(row.id);
  addInstrument(d,row,entity);
  d.prefs.market = 'all';
  saveRender();
  toast(row.ticker + ' añadido a ' + current(d).name);
}
function addManual(values) {
  const { kind, entity, eventDate } = values;
  if (kind === 'event' && !eventDate) throw Error('Indica la fecha del acontecimiento.');
  if (!values.headline.trim()) throw Error('Falta el titular.');
  const url = values.url ? new URL(values.url) : null;
  if (url && (!['http:','https:'].includes(url.protocol) || url.username || url.password)) throw Error('Enlace no válido.');
  d.manual.unshift({ id:crypto.randomUUID(), entity, kind, eventDate:eventDate || null,
    headline:values.headline.trim(), source:values.source.trim() || 'Manual', provider:'manual',
    summary:values.summary.trim(), url:url?.href || null, category:values.category.trim() || 'Corporativa',
    publishedAt:values.published ? Date.parse(values.published)/1000 : seconds(), retrievedAt:seconds() });
  saveRender();
}
function dataset(asCsv) {
  if (!$('#rights')?.checked) return report('Confirma que tienes permiso para guardar la información.');
  const rows = [], entries = [];
  for (const a of assets) {
    const r = records.get(a.id);
    if (!r) continue;
    const { points,session:label } = clip(r.series?.points || [],d.prefs.window,a.timezone);
    const feed = itemsFor(d,a,r.feed?.entries);
    entries.push({ asset:a.id, currency:a.currency, quote:r.quote, quality:{ freshness:quality(r.quote),
      session:label, errors:[r.quoteError,r.seriesError,r.fxError,...(r.feed?.issues || [])].filter(Boolean).map(describe) },
      series:r.series && { ...r.series,points }, fx:r.fx, ...feed });
    for (const p of points) rows.push([a.id,r.series.currency || a.currency,r.series.interval,
      r.series.timeKind === 'session-date' ? isoDate(p.time) : new Date(1000*p.time).toISOString(),
      p.open,p.high,p.low,p.close,p.volume,r.series.provider,r.series.retrievedAt]);
  }
  if (asCsv) return download('stock-ohlc.csv',csv([['asset','currency','interval','time','open','high','low','close','volume','provider','retrievedAt'],...rows]),'text/csv');
  download('stock-records.json',JSON.stringify({ schemaVersion:1, exportedAt:seconds(), dashboard:d, entries },null,2));
}

async function click(act,id,keyboard=false) {
  const a = instrument(d,id);
  const c = current(d);
  switch (act) {
    case 'calendar-scale': return zoomCalendar(id);
    case 'calendar-day': calendarExpanded=true;return zoomCalendar('days',id);
    case 'calendar-expand': calendarAnchor=focusPeriod(calendarAnchor,calendarScale(),id);calendarExpanded=true;return paintCalendar(true);
    case 'calendar-collapse': calendarAnchor=focusPeriod(calendarAnchor,calendarScale(),id);calendarExpanded=false;return paintCalendar(true);
    case 'calendar-prev': calendarAnchor=(calendarExpanded?shiftPeriod:shiftCalendar)(calendarAnchor,calendarScale(),-1);return paintCalendar(true);
    case 'calendar-next': calendarAnchor=(calendarExpanded?shiftPeriod:shiftCalendar)(calendarAnchor,calendarScale(),1);return paintCalendar(true);
    case 'calendar-today': calendarAnchor=today();return paintCalendar(true);
    case 'rail': return toggleRail();
    case 'open-events': return openFeedPopover(a,'events',keyboard);
    case 'open-news': return openFeedPopover(a,'news',keyboard);
    case 'close-feed': return closeFeedPopover(true);
    case 'fullscreen': {
      modal.close();
      try {
        if(document.fullscreenElement) await document.exitFullscreen();
        else if(document.fullscreenEnabled&&document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
        else return toast('Tu navegador no permite pantalla completa. En Chrome usa Instalar aplicación o Añadir a pantalla de inicio.');
      } catch {toast('No se pudo activar pantalla completa. Prueba a instalar la aplicación desde Chrome.');}
      return;
    }
    case 'view-options': return dialogs.displayOptions(d);
    case 'appearance': return appearanceDialog();
    case 'delete-preset': {
      const id=$('#appearance')?.dataset.editId;
      if (!id?.startsWith('custom-')) return;
      if(!confirm('¿Eliminar este preset guardado?'))return;
      d.prefs.stylePresets=(d.prefs.stylePresets||[]).filter(p=>p.id!==id);
      if(d.prefs.stylePresetId===id)d.prefs.stylePresetId='';
      persist(); return appearanceDialog();
    }
    case 'quick-mode': toggleMode(d.prefs); break;
    case 'expanded-window': return loadExpandedWindow(id);
    case 'chart-zoom': {
      if (!expanded || modal.dataset.kind !== 'expanded') return;
      const range=compareChart?.timeScale().getVisibleLogicalRange();
      expandedZoom = !expandedZoom;
      const button=modal.querySelector('[data-act=chart-zoom]');
      button.setAttribute('aria-pressed',String(expandedZoom));
      button.textContent=expandedZoom?'Cursor':'Zoom';
      paintPrice(modal,instrument(d,expanded),focusedRecord(instrument(d,expanded)),true);
      if (range) compareChart?.timeScale().setVisibleLogicalRange(range);
      return;
    }
    case 'menu': return dialogs.collectionMenu(d);
    case 'guests': requireOwner(); return dialogs.guests(await session.access('invites'));
    case 'guest-revoke':
      requireOwner();
      if(confirm('¿Revocar este código y todas sus sesiones?')) dialogs.guests(await session.access('invites',{action:'revoke',id}));
      return;
    case 'guests-disable': requireOwner(); return dialogs.guests(await session.access('invites',{action:'disable'}));
    case 'guest-copy': {
      requireOwner();
      const field=$('#guest-link'); if(!field)return;
      try{await navigator.clipboard.writeText(field.value);toast('Enlace copiado.');}catch{field.select();toast('Selecciona y copia el enlace.');}
      return;
    }
    case 'settings': adminEntry=false; return openSettings();
    case 'admin-login': requireAdminLogin(); return dialogs.adminLogin(origin,!!session);
    case 'close': return modal.close();
    case 'diagnose': {
      requireOwner();
      const currentSession = session;
      const result = await currentSession.diagnostics();
      if (currentSession !== session) return;
      diag = result;
      $('#top').innerHTML = header(d,true,diag,isOwner(),railOpen);
      if ($('#diagnostics')) $('#diagnostics').innerHTML = dialogs.diagnostics(diag);
      $('#connection').innerHTML = notice(true,origin,diag,guestView(),isOwner());
      const checks = $('#diagnostics');
      if (checks) checks.insertAdjacentHTML('beforeend','<small>Verificación completada.</small>');
      return;
    }
    case 'logout': {
      const currentSession = session;
      if(!currentSession)return;
      rememberRole(currentSession.role);
      try { localStorage.removeItem(rememberKey); } catch { /* Attempt cookie removal regardless. */ }
      currentSession.clearTabCache(); currentSession.close(); session=null; diag=null; unavailable.clear(); remote=[]; selected=null; modal.close(); render();
      try { await currentSession.forget(); }
      catch { toast('Sesión cerrada localmente. No se pudo borrar la cookie del Worker.'); }
      return;
    }
    case 'refresh':
      if (!session) return openSettings();
      if (unavailable.size && d.prefs.mode!=='calendar') { unavailable.clear(); render(); }
      else refresh();
      return toast('Actualizando activos visibles…');
    case 'theme': {
      const theme=d.prefs.theme==='dark'?'light':'dark';
      const previous=selectedStyle(d.prefs);
      const classic=JSON.stringify(previous)===JSON.stringify(classicStyle(previous.theme));
      const style=classic ? classicStyle(theme) : {...previous,theme};
      applyStyle(style); modal.close(); return;
    }
    case 'group': d.prefs.collection = id; hidden.clear(); break;
    case 'window': unavailable.clear(); d.prefs.window = id; break;
    case 'all': d.prefs.market = 'all'; break;
    case 'create':
      collectionDraft=new Map();collectionRemote=[];
      dialogs.collectionForm(d,false,!!session);renderCollectionPicker();return;
    case 'collection-pick': return pickCollectionAsset(id);
    case 'collection-search': return searchCollection();
    case 'duplicate': return dialogs.collectionForm(d,true);
    case 'manage': return dialogs.manage(d);
    case 'remove-group':
      if (d.collections.length < 2 || !confirm('¿Eliminar la colección «' + c.name + '»?')) return;
      d.collections=d.collections.filter(x => x.id !== c.id);
      d.prefs.collection=d.collections[0].id; break;
    case 'remove': {
      if(!removeInstrument(d,id))return;
      hidden.delete(id); more.delete(id); unavailable.delete(id);
      // Leave every other chart, record and feed running; no full refetch.
      if(d.prefs.mode!=='cards')break;
      modal.close();
      rankScan=null;
      clearTimeout(retries.get(id)); retries.delete(id);
      records.delete(id); visible.delete(id);
      const node=cards.get(id);
      if(node){observer?.unobserve(node);dispose(node);node.remove();}
      cards.delete(id); assets=assets.filter(asset=>asset.id!==id);
      const stored=persist();
      if(!assets.length)render();
      else {renderSidebar();queueLayout();scheduleOrder();startRankScan();}
      if(stored)toast(a.ticker+' quitado de '+c.name);
      return;
    }
    case 'up':
    case 'down': {
      const top = modal.scrollTop;
      move(d,id,act === 'up' ? -1 : 1);
      d.prefs.sort='custom';
      saveRender(false); dialogs.manage(d); modal.scrollTop=top; return;
    }
    case 'add':
      remote=[]; dialogs.searchForm(!!session);
      $('#results').innerHTML=dialogs.searchResults(d,'',remote); return;
    case 'include': {
      const row=a || remote.find(x => x.id === id);
      if (!availableAsset(row)) return;
      const api=session;
      const form=$('#search');
      // Metadata is not evidence that the subscribed plan includes history.
      // Probe just the selected instrument, reusing cached history and existing limits.
      if (api) {
        try { await api.series(row.id,d.prefs.window); }
        catch (e) {
          if (api !== session || !form?.isConnected) return;
          if (['NO_COVERAGE','PLAN_OR_PERMISSION','NO_SERIES','INSTRUMENT_MISMATCH'].includes(e.code))
            return report('No se pudo verificar el histórico de '+row.ticker+' en esta ventana: '+describe(e));
          return report('No se pudo comprobar la cobertura. '+describe(e)+'. Inténtalo más tarde.');
        }
      }
      if (api !== session || !form?.isConnected) return;
      if (a) return include(a);
      selected=row;
      return dialogs.entityForm(d,selected);
    }
    case 'asset': return dialogs.assetForm(d,a,!!session);
    case 'data-info':
      expanded=a.id;
      return dialogs.dataInfo(a,records.get(a.id),!!session);
    case 'metadata': {
      const target = $('#metadata');
      const meta = await session.metadata(id);
      target.textContent=[meta.name,meta.exchange,meta.currency,meta.timezone].join(' · ');
      return;
    }
    case 'inherit': d.overrides=d.overrides.filter(o => o.asset !== id); break;
    case 'layout':
      d.prefs.layout = d.prefs.layout === 'compact' ? 'normal' : 'compact';
      board.classList.toggle('compact',d.prefs.layout === 'compact');
      persist();
      renderSidebar();
      $('#controls').innerHTML = controls(d,assets.length);
      for (const asset of assets) paint(asset);
      queueLayout();return;
    case 'open-feed':
      expanded=a.id;
      show(a.ticker + ' · Eventos y noticias',`<div class="feed-content">${feed(d,a,records.get(a.id),true,!!session,true)}</div>`,'','feed');
      if (!records.has(a.id) || records.get(a.id).rankOnly) fetchCard(a);
      return;
    case 'expand': return expand(a);
    case 'fit': return compareChart?.timeScale().fitContent();
    case 'toggle':
      if (hidden.has(id)) { hidden.delete(id); if (!records.has(id)) fetchCard(a); }
      else hidden.add(id);
      persist(); return plotComparison();
    case 'more-news':
      if (more.has(id)) more.delete(id); else more.add(id);
      return paint(a,'feed');
    case 'manual': return dialogs.manual(d,a?.entity || instrument(d,c.assets[0])?.entity || d.entities[0].id);
    case 'remove-item':
      if (!confirm('¿Eliminar el registro manual?')) return;
      d.manual=d.manual.filter(x => x.id !== id); break;
    case 'relations': return dialogs.relations(d,instrument(d,c.assets[0])?.entity || d.entities[0].id);
    case 'transfer': return dialogs.transfer(!!session);
    case 'export': return download('stock-dashboard.json',JSON.stringify(validate(d),null,2));
    case 'dataset': return dataset(false);
    case 'csv': return dataset(true);
    default: return;
  }
  saveRender();
}
function errorText(e) {
  return typeof e.code === 'string' ? describe(e) : (e.name === 'Error' ? e.message : 'Operación no disponible. Revisa los datos.');
}
document.addEventListener('click',async e => {
  const button = e.target.closest('[data-act]');
  if (!button || button.disabled) return;
  const simpleFeed=['open-events','open-news','close-feed'].includes(button.dataset.act);
  if(activeFeed&&!simpleFeed)closeFeedPopover();
  if(simpleFeed) {
    try { await click(button.dataset.act,button.dataset.id,e.detail===0); }
    catch (err) { report(errorText(err)); }
    return;
  }
  button.disabled=true;
  try { await click(button.dataset.act,button.dataset.id); }
  catch (err) { report(errorText(err)); }
  finally { button.disabled=false; }
});
modal.addEventListener('close',() => {
  if (modal.open) return;
  const wasFocused=expandedWindow!==null;
  expanded=null; expandedWindow=null;expandedHistory=null;++expandedRequest;
  collectionDraft.clear();collectionRemote=[];pendingInvite=null; adminEntry=false;
  dispose(modal); modal.replaceChildren();
  if(wasFocused) {
    for(const id of visible)if(!records.has(id)||records.get(id).rankOnly)fetchCard(instrument(d,id));
    startRankScan();scheduleOrder();
  }
});
function syncColorInput(t) {
  const form=$('#appearance');
  if(!form||t.id==='appearance-preset')return;
  const key=t.dataset.hex||t.name;
  if(['accent','text','positive','negative'].includes(key)){
    const picker=form.elements[key], hex=form.querySelector('[data-hex="'+key+'"]');
    if(t.dataset.hex) { if(/^#[0-9a-f]{6}$/i.test(t.value))picker.value=t.value; }
    else if(hex)hex.value=picker.value;
  }
  if(['theme','accent','text','positive','negative'].includes(key)){
    if(!form.dataset.editId)$('#appearance-preset').value='';
    form.querySelector('.save-status')?.remove();
    previewAppearance(form);
  }
}
modal.addEventListener('input',e => {
  if(e.target.closest('#appearance')) {
    syncColorInput(e.target);
  }
  if(e.target.name==='collectionQuery') {
    collectionRemote=[];renderCollectionPicker(false);
  }
  if (e.target.name === 'q') {
    remote=[];
    $('#results').innerHTML=dialogs.searchResults(d,e.target.value,[]);
  }
  if (e.target.name === 'kind') modal.querySelector('[name=eventDate]').required = e.target.value === 'event';
});
modal.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.name==='collectionQuery') {
    e.preventDefault();
    searchCollection().catch(error=>report(errorText(error)));
  }
});
modal.addEventListener('submit',async e => {
  e.preventDefault();
  const form=e.target;
  const data = new FormData(form);
  const v=Object.fromEntries(data);
  const submit = e.submitter || form.querySelector('button[type=submit]');
  if (submit?.disabled) return;
  if (submit) submit.disabled=true;
  $('#form-error').textContent='';
  try {
    if ('name' in v && !v.name.trim()) throw Error('Escribe un nombre.');
    switch (form.id) {
      case 'appearance': {
        const style=appearanceDraft(form);
        if (!validStyle(style)) throw Error('Colores de estilo no válidos.');
        const saved=saveCustomStyle(d.prefs,style,form.dataset.editId,v.presetName||'');
        const stored=applyStyle(saved.style,saved.id);
        appearanceDialog(stored);
        if(!stored)report('Estilo aplicado, pero no se pudo guardar localmente. Exporta el panel.');
        return;
      }
      case 'guest-create': {
        requireOwner();
        const result=await session.access('invites',{action:'create',name:v.name.trim()});
        const link=new URL('./',location.href);
        link.hash=new URLSearchParams({invite:result.code,worker:session.origin}).toString();
        return dialogs.guests(result,link.href);
      }
      case 'guests-enable': requireOwner(); return dialogs.guests(await session.access('invites',{action:'enable',confirm:v.confirm==='on'}));
      case 'login': requireAdminLogin(); return await connect(form,v);
      case 'invite-login': {
        if(!pendingInvite)throw Error('Vuelve a abrir tu enlace de invitación.');
        return await connect(form,{...pendingInvite,remember:v.remember});
      }
      case 'search': {
        if (!session || !v.q.trim()) return;
        const rows=await session.search(v.q.trim());
        if (!form.isConnected || form.elements.q.value !== v.q) return;
        remote=rows.filter(availableAsset);
        $('#results').innerHTML=dialogs.searchResults(d,v.q,remote); return;
      }
      case 'issuer': return include(selected,v.entity);
      case 'create':
        if(!await finishCollection(form,v.name.trim()))return;
        break;
      case 'copy': {
        createCollection(d,v.name.trim(),true);
        const stored=persist();
        modal.close();
        // Identical membership: retain the existing records, chart nodes and visibility.
        $('#top').innerHTML=header(d,!!session,diag,isOwner(),railOpen);
        renderSidebar();
        if(stored)toast('Colección guardada: '+current(d).name);
        return;
      }
      case 'rename': current(d).name=v.name.trim(); break;
      case 'manual': return addManual(v);
      case 'new-entity': {
        const name = v.name.trim();
        if (d.entities.some(x => x.name.toLowerCase() === name.toLowerCase())) throw Error('Ya existe esta entidad.');
        const id=crypto.randomUUID();
        d.entities.push({ id,name });
        persist(); return dialogs.relations(d,id);
      }
      case 'relations':
        d.relations = [...d.relations.filter(x => x.to !== v.target),...data.getAll('entity').map(from => ({ from,to:v.target }))]; break;
      case 'asset':
        d.overrides = [...d.overrides.filter(o => o.asset !== form.dataset.id),{ asset:form.dataset.id,entities:data.getAll('entity') }]; break;
      default: return;
    }
    saveRender();
  } catch (err) { report(errorText(err)); }
  finally { if (submit) submit.disabled=false; }
});
document.addEventListener('change',async e => {
  const t = e.target;
  if(t.dataset.collectionEntity) {
    const item=collectionDraft.get(t.dataset.collectionEntity);
    if(item)item.entity=t.value;
    return;
  }
  if(t.id==='appearance-preset') {
    const preset=allStyles(d.prefs).find(p=>p.id===t.value);
    if(preset) {
      const form=$('#appearance');
      for(const [key,value] of Object.entries(preset.style)){
        form.elements[key].value=value;
        const hex=form.querySelector('[data-hex="'+key+'"]');if(hex)hex.value=value;
      }
      form.dataset.editId=preset.id.startsWith('custom-')?preset.id:'';
      form.elements.presetName.value=form.dataset.editId?preset.name:'';
      form.querySelector('.save-status')?.remove();
      if(!applyStyle(preset.style,preset.id))report('No se pudo guardar el preset activo localmente.');
    }
    if(!preset) {const form=$('#appearance');form.dataset.editId='';form.elements.presetName.value='';}
    previewAppearance(); return;
  }
  if(t.closest('#appearance')) { syncColorInput(t); previewAppearance(); return; }
  if (t.id === 'upload' && t.files.length) {
    try {
      if (t.files[0].size > 3500000) throw Error();
      const next = validate(JSON.parse(await t.files[0].text()));
      if (!confirm('¿Reemplazar el panel local y sus registros manuales con el archivo importado?')) return;
      d=next; hidden.clear(); for (const id of d.prefs.hidden) hidden.add(id); more.clear(); saveRender(); toast('Panel restaurado.');
    } catch { report('Panel JSON no válido, incompatible o demasiado grande.'); }
  }
  if (t.id === 'target') return dialogs.relations(d,t.value);
  if (t.id === 'tab-market-cache') {
    setTabCachePreference(t.checked);
    if (session) session.useTabCache(t.checked);
    else if (!t.checked && origin) new TabMarketCache(origin).clear();
    toast(t.checked ? 'Caché temporal activada.' : 'Caché temporal desactivada.');
    return;
  }
  const pref=t.dataset.pref;
  if (!pref) return;
  if (pref === 'market') return;
  if (pref==='mode') { setMode(d.prefs,t.value); return saveRender(); }
  d.prefs[pref]=pref === 'sma' ? Math.min(50,Math.max(2,Math.round(+t.value))) : pref === 'refresh' ? +t.value : pref === 'axisDetails' ? t.checked : t.value;
  if (pref === 'layout') {
    d.prefs.layout = t.value === 'compact' ? 'compact' : 'normal';
    board.classList.toggle('compact',d.prefs.layout === 'compact');
    persist(); renderSidebar(); modal.close();
    for (const asset of assets) paint(asset);
    queueLayout();return;
  }
  if (pref === 'axisDetails') {
    persist();renderSidebar();
    if(d.prefs.mode==='cards')for(const asset of assets)paint(asset,'price');
    return;
  }
  if (pref === 'sort') {
    if (!['gains','losses','custom'].includes(d.prefs.sort)) d.prefs.sort='losses';
    d.prefs.sortVersion=2;
    persist();
    renderSidebar();
    if (d.prefs.sort==='custom') rankScan=null;
    scheduleOrder(); startRankScan();
    return;
  }
  if (pref === 'refresh') {
    resetTimer(); persist();
    $('#controls').innerHTML = controls(d,assets.length);
    scheduleOrder();
  }
  else saveRender();
});
document.addEventListener('visibilitychange',() => {
  resetTimer();
  if (!document.hidden && session) { session.resume(); refresh(); }
});
window.addEventListener('online',refresh);
window.addEventListener('pagehide',e => {
  if (!e.persisted) session?.close();
});
render();
async function restoreSession() {
  let candidate;
  try {
    if (!origin || localStorage.getItem(rememberKey) !== origin) return;
    candidate = new Session(origin);
    await candidate.restore();
    await candidate.identify();
    if (session || (modal.open&&modal.dataset.kind==='invite')) { candidate.close(); return; }
    session = candidate; diag = null; rememberRole(candidate.role); session.useTabCache(tabCacheEnabled()); render();
  } catch (e) {
    candidate?.close();
    if (['AUTH','GUEST_DISABLED'].includes(e.code)) try { localStorage.removeItem(rememberKey); } catch { /* Storage unavailable. */ }
  } finally {
    restoring=false;
    if(modal.open&&modal.dataset.kind==='settings')openSettings();
  }
}
// A same-document invitation link (e.g. after logout) must open the form as
// reliably as a fresh navigation. The credential is stripped immediately.
function handleEntryHash() {
  const inviteParams=new URLSearchParams(location.hash.slice(1));
  if(inviteParams.has('invite')){
    history.replaceState(null,'',location.pathname+location.search);
    const code=inviteParams.get('invite');
    try{
      const worker=workerOrigin(inviteParams.get('worker'));
      if(!/^guest_[a-f0-9]{64}$/.test(code))throw Error();
      restoring=false;
      if(roleHint!=='owner')rememberRole('guest');
      pendingInvite={origin:worker,token:code};
      dialogs.inviteLogin();
      render();
    }catch{toast('Enlace de invitación no válido.');restoreSession();}
    return true;
  }
  if(location.hash==='#admin'){
    history.replaceState(null,'',location.pathname+location.search);
    if(restoring)restoreSession();
    else {adminEntry=true;dialogs.adminLogin(origin,false);}
    return true;
  }
  return false;
}
window.addEventListener('hashchange',handleEntryHash);
if(!handleEntryHash())restoreSession();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => toast('Instalación sin conexión no disponible.'));


