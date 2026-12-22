import { availableAsset, colorFor, modes, providers, windows, secondaryMode } from './config.js';
import { current, instrument } from './dashboards.js';
import { badge, icon } from './icons.js';
import { change, clip, compare, convert, quality, timeLabel, valid } from './analytics.js';
import { describe } from './market-data.js';
import { itemsFor, calendarState } from './news.js';

export const esc = val => String(val ?? '').replace(/[&<>"']/g,c => (
  { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
export const btn = (act,key,label,extra='',id='') =>
  `<button type="button" class="icon ${' ' + extra}" data-act="${act}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${icon(key)}</button>`;
export const action = (act,label,key='',cls='',id='') =>
  `<button type="button" data-act="${act}" data-id="${esc(id)}" class="${cls}">${key ? icon(key) : ''}${esc(label)}</button>`;
export const options = (values,current) => Object.entries(values).map(([v,label]) =>
  `<option value="${esc(v)}" ${v === String(current) ? 'selected' : ''}>${esc(label)}</option>`).join('');
export const select = (name,label,values,current,key) =>
  `<label class="picker">${icon(key)}<select aria-label="${label}" data-pref="${name}">${options(values,current)}</select>${icon('down')}</label>`;
const num = (x, signed=false) => Number.isFinite(x)
  ? x.toLocaleString('es-ES',{ minimumFractionDigits:2,maximumFractionDigits:Math.abs(x) < 1 && x ? 4 : 2,
    signDisplay:signed ? 'exceptZero' : 'auto',useGrouping:'always' }) : '—';
const pct = n => Number.isFinite(n) ? num(n,true) + ' %' : '—';
const sign = n => n > 0 ? 'gain' : n < 0 ? 'loss' : '';
const menus = ['network','bars','processor','car','plane','shirt','globe'];

export function sidebar(d,quick=false) {
  return `<nav aria-label="Colecciones"><div class="row"><h3>Colecciones</h3>${btn('create','add','Crear colección')}</div>
    ${d.collections.map(c => `<button class="collection ${c.id === d.prefs.collection ? 'selected' : ''}" data-act="group" data-id="${esc(c.id)}">
      ${icon(menus[Number(c.id.split('-')[1])] || 'folder')}<span>${esc(c.name)}</span><small>${c.assets.filter(id => availableAsset(instrument(d,id))).length}</small></button>`).join('')}
    ${action('duplicate','Guardar como nueva colección','folder','save-collection')}
    </nav>${quick?`<div class="rail-visual"><h3>Vista</h3>
    ${visualizationFields(d)}
    <div class="rail-shortcuts">
      ${action('appearance','Estilo y presets','theme')}
      ${action('fullscreen',fullscreenLabel(),'expand')}
      ${action('theme','Cambiar tema',d.prefs.theme === 'dark' ? 'theme' : 'moon')}
      ${action('manage','Gestionar colección','more')}
    </div></div>`: ''}<div class="side-actions">
    ${action('manual','Noticias y eventos','news') }
    ${action('relations','Entidades y vínculos','network')}
    ${action('transfer','Importar y exportar','data')}
    ${action('settings','Configuración','settings')}</div>`;
}

export function header(d,connected,diag,owner=false,railOpen=false) {
  const ready = connected && diag && Object.values(diag).every(x => x.ok);
  const state = ready ? 'Conectado' : connected ? (diag ? (owner?'Revisar proveedores':'Datos no disponibles') : 'Sesión iniciada') : 'Sin conectar';
  return `<div class="top-tools">
    <button class="icon rail-toggle" type="button" data-act="rail" aria-controls="rail" aria-expanded="${railOpen}" aria-label="${railOpen?'Cerrar':'Abrir'} barra lateral" title="${railOpen?'Cerrar':'Abrir'} barra lateral">${icon('menu')}</button>
    ${btn('view-options','sliders','Opciones de visualización')}
    ${btn('refresh','refresh','Actualizar')}
    </div><button class="dashboard-switch" data-act="menu" aria-label="Cambiar dashboard: ${esc(current(d).name)}">
      <span>${esc(current(d).name)}</span>${icon('down')}</button>
    <div class="top-tools top-right">
      ${btn('add','add','Añadir activo','top-add')}
      <button class="brand top-brand" data-act="settings" title="${state}" aria-label="Configuración · ${state}">
        <svg class="brand-mark" aria-hidden="true" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="var(--panel2)"/><path fill="var(--accent)" d="M17 29h94L98 47H76v43l-21 17V47H30Z"/><path fill="var(--accent)" opacity=".65" d="M35 55h13v30L35 73ZM83 55h13v18L83 84Z"/></svg><b>TensorThal</b><i class="connection-dot ${ready ? 'online' : ''}"></i>
        <span class="connection-label">${state}</span>
      </button>
    </div>`;
}
export function windowSelector(window,act='window') {
  return `<div class="segments" role="group" aria-label="Ventana temporal">${Object.entries(windows).map(([k,v]) =>
      `<button type="button" data-act="${act}" data-id="${k}" aria-pressed="${window === k}">${v}</button>`).join('')}</div>`;
}
export function controls(d,count) {
  const p = d.prefs;
  if(p.mode==='calendar') return count ? '' : `<div class="row calendar-return">${btn('quick-mode','grid','Volver a tarjetas')}</div>`;
  const next=secondaryMode(p);
  return `<div class="filters time-controls">${windowSelector(p.window)}
    ${btn('quick-mode',p.mode === 'cards' ? (next==='calendar'?'calendar':'bars') : 'grid',p.mode === 'cards' ? 'Ver '+modes[next] : 'Volver a tarjetas','quick-mode')}</div>
    <small id="rank-status" class="rank-status" role="status"></small>`;
}
function visualizationFields(d) {
  const p = d.prefs;
  return `<label>Visualización<select data-pref="mode">${options(modes,p.mode)}</select></label>
    ${!['cards','calendar'].includes(p.mode) ? `<label>Divisa de comparación<select data-pref="currency">${options({local:'Divisa local',EUR:'EUR',USD:'USD'},p.currency)}</select></label>${p.mode === 'smooth' ? `<label>Periodos de la media<input aria-label="Periodos de la media" data-pref="sma" type="number" min="2" max="50" value="${p.sma}"></label>` : ''}<details><summary>Cómo se calcula</summary><p class="hint">${p.mode === 'normalized' ? 'Base 0 % en la primera muestra válida de cada serie.' : 'Cambio entre muestras consecutivas. Se omiten los saltos intradía.'} ${p.currency === 'local' ? 'En divisa local, sin conversión.' : 'Solo con cambios de la misma fecha o intervalo.'}</p></details>` : ''}
    ${p.mode === 'cards' ? `<label>Orden de tarjetas<select data-pref="sort">${options({losses:'Mayor caída',gains:'Mayor subida',custom:'Orden manual'},p.sort)}</select></label>
    <label>Densidad<select data-pref="layout">${options({normal:'Normal',compact:'Compacta'},p.layout)}</select></label>
    <label class="inline axis-option" title="Mostrar la divisa en el eje de precios y la referencia temporal de la gráfica"><input type="checkbox" data-pref="axisDetails" ${p.axisDetails?'checked':''}>Detalles de ejes</label>` : ''}`;
}
const fullscreenLabel=()=>typeof document!=='undefined' && document.fullscreenElement?'Salir de pantalla completa':'Pantalla completa';
export function viewOptions(d) {
  const p=d.prefs;
  return `<div class="stack">
    ${visualizationFields(d)}
    ${action('appearance','Estilo y presets','theme')}
    ${action('fullscreen',fullscreenLabel(),'expand')}
    ${action('duplicate','Guardar como nueva colección','folder')}
    <div class="actions">${action('manage','Gestionar colección','more')}${action('theme','Cambiar tema',p.theme === 'dark' ? 'theme' : 'moon')}</div>
    <p class="hint">Mercados activos: EE. UU. · Nasdaq, NYSE y otras bolsas compatibles. Las cotizaciones internacionales guardadas se conservan ocultas.</p>
    ${action('settings','Configuración','settings')}</div>`;
}
export function notice(connected,origin,diag,guest=false,owner=false) {
  if (!connected) return `<div class="notice"><div class="symbol">${icon('connect')}</div>
    <div><strong>${origin ? 'Inicia tu sesión' : 'Conexión pendiente'}</strong>
    <p>${guest ? 'Abre tu enlace privado de invitación para volver a acceder.' : 'Accede mediante una invitación o configura tu acceso de administrador.'}</p></div>
    ${guest?'':action('settings','Conectar','','primary')}</div>`;
  const errors = Object.values(diag || {}).filter(x => !x.ok).map(x => describe(x.error));
  return errors.length ? `<div class="notice warn"><span>${owner?esc(errors.join(' · ')):'Algunos datos de mercado no están disponibles en este momento.'}</span>${action('settings','Revisar')}</div>` : '';
}

export function cardHead(a,full=false) {
  return `<div class="row card-head">${badge(a)}<div class="identity"><div><b>${esc(a.ticker)}</b>
    <span>${esc(a.exchange)} · ${esc(a.currency)}${['ETF','ADR'].includes(a.type) ? ' · ' + a.type : ''}</span></div>
    <div class="company">${esc(a.name)}</div></div>
    ${full ? '' : btn('asset','more','Opciones de ' + a.ticker,'',a.id) + btn('expand','expand','Ampliar ' + a.ticker,'',a.id) + btn('remove','close','Quitar ' + a.ticker + ' de esta colección','remove-card',a.id)}</div>`;
}

function article(n,d,a) {
  const source = d.entities.find(e => e.id === n.entity)?.name;
  const tag = n.entity === a.entity ? 'Directa' : 'Vía ' + source;
  const link = /^https?:\/\//i.test(n.url) ? `<a rel="noopener noreferrer" target="_blank" href="${esc(n.url)}">${esc(n.headline)} ${icon('arrow')}</a>` : esc(n.headline);
  return `<div class="item"><div class="headline">${link}</div><div class="byline">
    <span>${esc(tag)}</span> · ${esc(n.source)} · ${n.eventDate ? esc(n.eventDate) : timeLabel(n.publishedAt)}${n.kind==='event' && n.provider==='fh' ? ' · Calendario'+(n.timing==='bmo'?' · Antes de apertura':n.timing==='amc'?' · Tras cierre':n.timing==='dmh'?' · Durante sesión':'') : ''}</div>
    ${n.summary ? `<details><summary>Resumen</summary><p>${esc(n.summary)}</p></details>` : ''}</div>`;
}
export function feed(d,a,record,showAll,connected,inDialog=false) {
  const { news, events } = itemsFor(d,a,record?.feed?.entries);
  if (!connected && !news.length && !events.length) return '';
  const errors = record?.feed?.issues || [];
  const calendar=calendarState(record,events.length,connected);
  return `<div class="feed">
    <div class="row"><h3>Próximos eventos</h3>${btn('manual','add','Añadir noticia o evento','',a.id)}</div>
    <div class="events first-events">${events.length ? events.slice(0,inDialog?undefined:5).map(n => article(n,d,a)).join('') :
      `<small>${esc(calendar.label)}${record?.feed?.eventError ? ' · '+esc(describe(record.feed.eventError)) : ''}</small>`}</div>
    ${events.length && record?.feed?.eventStatus!=='ok' ? `<small>${esc(calendar.label)}</small>` : ''}
    <div class="news-after-events"><h3>Noticias</h3>
    ${news.slice(0,showAll ? undefined : 2).map(n => article(n,d,a)).join('') || `<small>${record?.loadingFeed ? 'Consultando…' : 'Sin titulares disponibles'}</small>`}
    ${!inDialog && news.length > 2 ? action('more-news',showAll ? 'Ver menos' : 'Ver todas (' + news.length + ')','','text',a.id) : ''}</div>
    ${inDialog ? '<small class="hint">Calendario automático de resultados de Finnhub (hasta 90 días según cobertura).</small>' : ''}
    ${compactIssues(errors,!!(news.length||events.length))}</div>`;
}

// Keep errors readable without letting duplicated status text dominate cards.
function compactIssues(errors,hasData=false,stale=false) {
  const validErrors=errors.filter(Boolean);
  const details=[...new Set(validErrors.map(e => typeof e==='string' ? e : describe(e)))];
  const limited=validErrors.some(e => ['RATE_LIMIT','DAILY_LIMIT'].includes(e?.code));
  const summary=stale ? (limited ? 'Datos anteriores · cuota' : 'Datos anteriores') :
    limited ? 'Límite temporal' : hasData ? 'Cobertura parcial' : 'Consulta incompleta';
  if (!details.length) return stale ? '<small class="data-status">Datos anteriores · actualizando…</small>' : '';
  return '<details class="data-issues"><summary class="error">'+summary+'</summary><div>'+
    details.map(w=>'<small>'+esc(w)+'</small>').join('')+'</div></details>';
}

export function compactFeed(d,a,record,connected) {
  const { news, events } = itemsFor(d,a,record?.feed?.entries);
  if (!connected && !news.length && !events.length) return '';
  const count = list => record?.loadingFeed ? '…' : list.length;
  const calendar=calendarState(record,events.length,connected);
  return `<button class="compact-feed" data-act="open-feed" data-id="${esc(a.id)}" aria-label="Eventos y noticias de ${esc(a.ticker)}">
    <span title="${esc(calendar.label)}" aria-label="Eventos: ${esc(calendar.label)}">${icon('calendar')}Eventos <b>${esc(calendar.count)}</b></span>
    <span>${icon('news')}Noticias <b>${count(news)}</b></span>
    ${record?.feed?.issues?.length ? '<small class="error">Cobertura parcial</small>' : ''}
  </button>`;
}

// Shared card counters: desktop uses an overlay, touch uses a scrollable dialog.
export function desktopFeed(d,a,record,connected,popover=true) {
  const { news, events } = itemsFor(d,a,record?.feed?.entries);
  const calendar=calendarState(record,events.length,connected);
  const partial=record?.feed?.issues?.length;
  const newsCount=record?.loadingFeed ? (news.length?news.length+'+':'…')
    : partial ? (news.length?news.length+'+':'—') : news.length || (connected && record?.feed ? 0 : '—');
  const button=(kind,key,label,count,title)=>`<button type="button" class="feed-trigger" data-act="open-${kind}" data-id="${esc(a.id)}" ${popover?'aria-controls="feed-popover" aria-expanded="false"':'aria-haspopup="dialog" aria-controls="modal"'} title="${esc(title)}" aria-label="${esc(label+' de '+a.ticker+': '+count)}">${icon(key)}<span>${label}</span><b>${esc(count)}</b></button>`;
  return `<div class="desktop-feed">${button('events','calendar','Eventos',calendar.count,calendar.label)}
    ${button('news','news','Noticias',newsCount,record?.feed?.issues?.length?'Cobertura parcial':'Ver noticias')}</div>`;
}

export function desktopFeedContent(d,a,record,connected,kind) {
  const { news, events }=itemsFor(d,a,record?.feed?.entries);
  const isEvents=kind==='events';
  const entries=isEvents?events:news;
  const calendar=calendarState(record,events.length,connected);
  const message=isEvents ? calendar.label+(record?.feed?.eventError?' · '+describe(record.feed.eventError):'')
    : record?.loadingFeed?'Consultando…':connected?'Sin titulares disponibles':'Sin conectar';
  return `<div class="feed-popover-body">
    ${entries.map(n=>article(n,d,a)).join('') || `<small>${esc(message)}</small>`}
    ${entries.length && isEvents && record?.feed?.eventStatus!=='ok'?`<small>${esc(message)}</small>`:''}
    ${compactIssues(record?.feed?.issues || [],!!entries.length)}
    ${action('manual','Añadir noticia o evento','add','text',a.id)}
    </div>`;
}

export function quoteView(q) {
  if (!q) return '';
  const diff = valid(q.previousClose) ? q.price-q.previousClose : null;
  const state = q.open === true ? 'Abierto' : q.open === false ? 'Cerrado' : 'Estado desconocido';
  return `<div class="row price"><b>${num(q.price)} <small>${esc(q.currency)}</small></b>
    <div class="quote-change ${sign(diff)}" title="Variación absoluta en ${esc(q.currency)} y variación porcentual respecto al cierre anterior">
      ${num(diff,true)}${Number.isFinite(diff)?' '+esc(q.currency):''} · ${pct(change(q.previousClose,q.price))}<small>vs. cierre anterior</small></div></div>
    <div class="quote-meta quote-source">${state} · ${quality(q)}<br>${providers[q.provider]} · ${timeLabel(q.time)}</div>
    `;
}
export function priceView(d,a,r,connected,full,window=d.prefs.window) {
  if (!connected) return { html:`<div class="pending"><b>—</b><span>${icon('lock')}Sin datos</span></div>` };
  const series = r?.series;
  const { points,session } = clip(series?.points || [],window,a.timezone);
  const trend = points.length > 1 ? change(points[0].close,points.at(-1).close) : null;
  const warnings = [r?.quoteError,r?.quoteError?.fallbackError,r?.seriesError,r?.quote?.warning].filter(Boolean);
  const stale = Boolean(r?.quoteStale || r?.seriesStale);
  const final = points.at(-1);
  const latest = !r?.quote && final ? `<div class="price"><b>${num(final.close)} <small>${esc(series.currency || a.currency)}</small></b></div>` : '';
  const html = (r?.quote ? quoteView(r.quote) : latest || '<div class="price"><b>—</b></div>') +
    (points.length ? `<div class="row trend"><span>${session ? 'Última sesión · ' + session : 'Ventana · ' + windows[window]}</span>
      <strong class="${sign(trend)}" title="Variación porcentual entre la primera y la última muestra de la ventana mostrada">${pct(trend)}</strong></div>
      <div class="plot"></div>
      ${full ? '' : '<div class="cursor card-cursor"></div>'}
      <div class="quote-meta series-meta"><span class="provider-detail">Twelve Data · ${timeLabel(final.time, series.interval === '1day')}${quality(final) === 'Obsoleto' ? ' · obsoleto' : ''}${series.dropped ? ' · muestras incompletas' : ''}</span>${d.prefs.axisDetails ? `<span class="axis-reference">${series.interval === '1day' ? 'Fecha de sesión' : 'Hora local'}</span>` : ''}</div>` :
      `<small class="placeholder">${['RATE_LIMIT','DAILY_LIMIT'].includes(r?.seriesError?.code) ? 'Esperando créditos' : r?.seriesError ? 'Histórico no disponible' : series ? 'Sin muestras en la ventana' : 'Consultando mercado…'}</small>`)
    + compactIssues(warnings,!!(points.length||r?.quote),stale);
  return { html, points, trend, interval:series?.interval, currency:series?.currency || a.currency, full };
}

// Read existing records only: no market requests, no misleading freshness claims.
export function dataStatusView(a,r,connected) {
  const q=r?.quote,s=r?.series,latest=s?.points?.at(-1);
  const stamp=t=>Number.isFinite(t)?new Date(t*1000).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'}):'—';
  const date=t=>Number.isFinite(t)?new Date(t*1000).toLocaleDateString('es-ES',{timeZone:'UTC'}):'—';
  const row=(name,value)=>`<div class="checkrow"><strong>${esc(name)}</strong><span>${esc(value)}</span></div>`;
  const errors=[r?.quoteError,r?.quoteError?.fallbackError,q?.warning,r?.seriesError,...(r?.feed?.issues||[])].filter(Boolean);
  return `<div class="section"><h3>Cotización</h3>
    ${q?row('Proveedor',providers[q.provider]||q.provider||'—')+row('Estado del mercado',q.open===true?'Abierto':q.open===false?'Cerrado':'Desconocido')+row('Calidad',quality(q))+row('Hora de cotización',stamp(q.time))+row('Recuperado del proveedor',stamp(q.retrievedAt))+(r?.quoteStale?row('Caché','Datos anteriores'):''):row('Estado',connected?'No disponible todavía':'Sin conectar')}</div>
    <div class="section"><h3>Histórico</h3>
    ${s?row('Proveedor',providers[s.provider]||'Twelve Data')+row('Última muestra',s.interval==='1day'?date(latest?.time):stamp(latest?.time))+row('Recuperado del proveedor',stamp(s.retrievedAt))+row('Intervalo',s.interval)+row('Muestras disponibles',s.points?.length??0)+(s.dropped?row('Muestras descartadas',s.dropped):'')+(r?.seriesStale?row('Caché','Datos anteriores'):''):row('Estado',connected?'No disponible todavía':'Sin conectar')}</div>
    ${errors.length?`<div class="section"><h3>Incidencias</h3>${[...new Set(errors.map(describe))].map(e=>`<p class="hint">${esc(e)}</p>`).join('')}</div>`:''}
    <p class="hint">Información disponible en esta sesión; consultar estos detalles no solicita nuevos datos al proveedor.</p>`;
}

export function comparison(d,assets,records,hidden,connected) {
  const p = d.prefs;
  const issues = new Set(), rows = [];
  let interval;
  for (const a of assets.filter(x => !hidden.has(x.id))) {
    const r = records.get(a.id);
    const label = a.ticker + ' · ' + a.mic;
    if (!r?.series) {
      if (r?.seriesError) issues.add(label + ' · ' + describe(r.seriesError));
      continue;
    }
    if (r.seriesStale || r.seriesError) issues.add(label + ' · datos anteriores' + (r.seriesError ? ' · ' + describe(r.seriesError) : ''));
    interval = r.series.interval;
    const subset = clip(r.series.points,p.window,a.timezone);
    let points = subset.points;
    if (subset.session) issues.add(label + ' · última sesión ' + subset.session);
    if (p.currency !== 'local' && r.pair) {
      if (!r.fx) {
        issues.add(label + ' · ' + (r.fxError ? 'Sin conversión · ' + describe(r.fxError) : 'Consultando cambio…'));
        continue;
      }
      points = convert(points,r.fx.points,r.factor);
      if (points.length < subset.points.length) issues.add(label + ' · faltan cambios históricos coincidentes');
    }
    const result = compare(points,p.mode,interval,p.sma);
    if (!result.length) issues.add(label + ' · sin muestras suficientes');
    else rows.push({ id:a.id,label,color:colorFor(a.id),points:result });
  }
  const html = `<div class="row compare-legend"><div class="legend">${assets.map(a => `<button data-act="toggle" data-id="${esc(a.id)}" aria-pressed="${!hidden.has(a.id)}">
      <i style="background:${colorFor(a.id)}"></i>${esc(a.ticker)}<small>${esc(a.mic)}</small></button>`).join('')}</div>
    ${btn('fit','expand','Ajustar gráfica')}</div>
    <div class="cursor" aria-live="off"></div>
    ${rows.length ? '<div class="plot"></div>' : `<div class="empty">${icon('bars')}${connected ? 'Sin series visibles todavía' : 'Conecta el Worker para comparar los activos'}</div>`}
    ${issues.size ? `<details class="data-issues"><summary>Información de series (${issues.size})</summary><div>${[...issues].map(x=>`<small>${esc(x)}</small>`).join('')}</div></details>` : ''}`;
  return { html, rows, interval };
}


