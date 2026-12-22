import { allStyles, matchingStyle, selectedStyle } from './appearance.js';
import { action, btn, esc, options, sidebar, viewOptions, dataStatusView } from './view.js';
import { current, instrument, sources } from './dashboards.js';
import { availableAsset, providers, refreshOptions } from './config.js';
import { describe } from './market-data.js';
import { tabCacheEnabled } from './market-cache.js';
import { badge, icon } from './icons.js';

export const modal = document.querySelector('#modal');
export function show(title, content, cls='', kind='') {
  modal.className = cls;
  modal.dataset.kind = kind;
  modal.innerHTML = `<div class="row modal-head"><h2 id="modal-title">${esc(title)}</h2>${btn('close','close','Cerrar')}</div>
    <div class="modal-body">${content}<p role="alert" class="error" id="form-error"></p></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
const submit = label => `<button type="submit" class="primary">${esc(label)}</button>`;
const entities = d => Object.fromEntries([...d.entities].sort((a,b) => a.name.localeCompare(b.name)).map(e => [e.id,e.name]));
export function diagnostics(data) {
  return Object.entries(data || {}).map(([p,v]) =>
    `<div class="checkrow"><strong>${providers[p]}</strong><span class="${v.ok ? 'gain' : 'error'}">${v.ok ? 'Conexión verificada' : esc(describe(v.error))}</span></div>`).join('');
}
export function adminLogin(origin,connected) {
  show('Conexión de administrador',`<form id="login" autocomplete="off">
    <label>URL del Worker<input type="url" required name="origin" value="${esc(origin)}" placeholder="https://stock-monitor-api.…workers.dev" spellcheck="false" autocapitalize="off" autocomplete="off"></label>
    <label>Token de administrador<input type="password" name="token" autocomplete="off" required minlength="32" maxlength="256" placeholder="Token personal del Worker"></label>
    <label class="inline"><input name="remember" type="checkbox" value="yes">Mantener sesión durante 30 días en este dispositivo</label>
    <p class="hint">Solo para el propietario del Worker. Las claves de los proveedores permanecen en Cloudflare.</p>
    ${submit(connected ? 'Volver a conectar' : 'Conectar y verificar')}
    </form><div class="actions">${action('settings','Volver a configuración')}</div>`,'','admin-login');
}
export function settings(d,connected,diag,role='unknown',hint='unknown',restoring=false) {
  const owner=connected&&role==='owner',guest=role==='guest'||(!owner&&hint==='guest');
  show('Configuración',`<div class="section stack">
    <div class="checkrow"><h3>Cuenta</h3><span class="muted">${owner?'Administrador':guest?'Usuario invitado':connected?'Usuario':'Sin sesión'}</span></div>
    ${connected?action('logout','Cerrar sesión','','danger'):restoring?'<p class="hint">Restaurando sesión…</p>':guest?'<p class="hint">Sesión cerrada. Abre tu enlace privado de invitación para volver a acceder.</p>':`<p class="hint">Si eres invitado, abre el enlace que te ha enviado el propietario.</p>${action('admin-login','Acceso de administrador','lock')}`}
    </div>
    <div class="section"><h3>Preferencias</h3><label>Actualización con el panel visible
    <select data-pref="refresh">${options(Object.fromEntries(refreshOptions.map(n => [n,n ? 'Cada ' + n + ' minutos' : 'Solo manual'])),d.prefs.refresh)}</select></label>
    <p class="hint">Cada consulta puede consumir créditos. Se aplican límites y caché.</p>
    <label class="inline"><input id="tab-market-cache" type="checkbox" ${tabCacheEnabled()?'checked':''}>Conservar gráficas y precios al recargar la pestaña</label>
    <p class="hint">Reutilización en esta pestaña durante un máximo de una hora. Actívala solo si tu licencia permite almacenar datos durante ese plazo. No se guardan claves ni noticias.</p>
    <div class="actions">${action('transfer','Datos del panel','data')}</div>
    </div>
    ${owner?`<div class="section stack"><h3>Administración</h3>
    ${action('guests','Invitar compañeros','connect')}
    ${action('admin-login','Conexión al Worker','settings')}
    ${action('diagnose','Verificar proveedores','refresh')}
    <div class="checks" id="diagnostics">${diagnostics(diag)}</div>
    <a class="button" href="https://github.com/VictorAzuar/Stock_monitor/blob/main/DEPLOYMENT.md" rel="noopener noreferrer" target="_blank">Guía de conexión ${icon('arrow')}</a></div>`:''}`,'','settings');
}
export function guests(data,link='') {
  show('Invitar compañeros',`<div class="stack">
    <p class="hint">Acceso privado sin correo ni contraseña propia. Cada código es personal y revocable. Los invitados comparten los límites de tus proveedores.</p>
    <div class="checkrow"><strong>Datos compartidos</strong><span class="${data.enabled?'gain':'muted'}">${data.enabled?'Habilitados':'Desactivados'}</span></div>
    ${data.enabled?action('guests-disable','Desactivar acceso compartido','','danger'):`<form id="guests-enable"><label class="inline"><input name="confirm" type="checkbox" required>Confirmo que mis licencias de datos permiten compartirlos con terceros.</label><button type="submit">Habilitar acceso compartido</button></form>`}
    <form id="guest-create"><label>Nombre o alias<input name="name" maxlength="60" required placeholder="Nombre del compañero"></label>${submit('Crear invitación')}</form>
    ${link?`<div class="section stack"><strong>Enlace privado · cópialo ahora</strong><input id="guest-link" readonly value="${esc(link)}" aria-label="Enlace de invitación">${action('guest-copy','Copiar enlace','connect')}<small>El enlace es una credencial. Envíalo solo a su destinatario; no se puede recuperar después.</small></div>`:''}
    <div class="section stack"><h3>Invitados (${data.users.length}/20)</h3>${data.users.map(u=>`<div class="row"><strong>${esc(u.name)}</strong>${action('guest-revoke','Revocar','','danger',u.id)}</div>`).join('')||'<small>No hay invitados.</small>'}</div>
    </div>`,'','guests');
}
export function inviteLogin() {
  show('Acceso por invitación',`<form id="invite-login"><p class="hint">Te han invitado a TensorThal Stock Monitor. No necesitas correo electrónico ni claves de proveedores.</p>
  <label class="inline"><input name="remember" type="checkbox" value="yes" checked>Mantener sesión durante 30 días en este dispositivo</label>${submit('Acceder al monitor')}</form>`,'','invite');
}
export function collectionMenu(d) { show('Dashboards',sidebar(d) + '<div class="section">' + action('manage','Gestionar colección','more') + '</div>','drawer'); }
export function displayOptions(d) { show('Visualización',viewOptions(d),'','view-options'); }
export function appearance(d,saved=false) {
  const p=d.prefs, style=selectedStyle(p), presets=allStyles(p), match=matchingStyle(p);
  const name=presets.find(x=>x.id===match && x.id.startsWith('custom-'))?.name || '';
  const color=(key,label)=>`<div class="color-field"><label for="color-${key}">${label}</label><div class="row"><input type="color" id="color-${key}" name="${key}" value="${style[key]}"><input class="color-hex" data-hex="${key}" aria-label="Hexadecimal de ${label}" value="${style[key]}" pattern="#[0-9a-fA-F]{6}" maxlength="7" required spellcheck="false"></div></div>`;
  show('Estilo y presets',`<form id="appearance" data-edit-id="${esc(match.startsWith('custom-')?match:'')}">
    <label>Preset<select id="appearance-preset"><option value="">Personalizado</option>${presets.map(x=>`<option value="${esc(x.id)}" ${match===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label>Fondo<select name="theme">${options({dark:'Oscuro',light:'Claro'},style.theme)}</select></label>
    <div class="palette-fields">${color('accent','Estilo de interfaz')}${color('text','Texto')}${color('positive','Gráfica positiva')}${color('negative','Gráfica negativa')}</div>
    <div class="style-preview" id="style-preview"><div class="row"><strong>NVDA</strong><span>+0,8 %</span></div><div class="preview-trends"><i></i><i></i></div><span class="preview-button">Vista previa</span></div>
    <small>Los colores se ajustan si es necesario para mantener el contraste.</small>
    <label>Nombre del preset (opcional)<input name="presetName" value="${esc(name)}" maxlength="64" placeholder="Personalizado"></label>
    <button class="primary" type="submit" value="save">Guardar y aplicar</button>
    ${saved?'<small role="status" class="save-status">Estilo guardado en este dispositivo.</small>':''}
    <div class="actions">${action('delete-preset','Eliminar preset','','danger')}</div>
    </form>`,'','appearance');
}
export function manage(d) {
  const c = current(d);
  show('Gestionar colección',`<form id="rename"><label>Nombre<input name="name" value="${esc(c.name)}" required maxlength="64"></label>
    ${submit('Guardar nombre')}</form><div class="section stack">
    ${action('duplicate','Guardar como nueva colección','folder') }
    ${action('create','Crear colección','add')}
    ${d.collections.length > 1 ? action('remove-group','Eliminar colección','','danger') : ''}</div>
    <div class="section"><h3>Orden de tarjetas</h3>${c.assets.map((id,i) => {
      const a = instrument(d,id);
      return `<div class="order">${badge(a)}<span>${esc(a.ticker)} · ${esc(a.exchange)}${availableAsset(a) ? '' : ' · Oculto'}</span>
        ${i ? btn('up','down','Subir ' + a.ticker,'up',id) : ''}
        ${i < c.assets.length-1 ? btn('down','down','Bajar ' + a.ticker,'',id) : ''}</div>`;
    }).join('') || '<p>La colección está vacía.</p>'}</div>`);
}
export function collectionForm(d,copy,connected=false) {
  show(copy ? 'Guardar como nueva colección' : 'Crear colección',`<form id="${copy ? 'copy' : 'create'}">
    <label>Nombre<input required autofocus maxlength="64" name="name" value="${copy ? esc((current(d).name + ' · copia').slice(0,64)) : ''}"></label>
    ${copy?`<p class="hint">Se copiarán los ${current(d).assets.length} activos guardados en «${esc(current(d).name)}». La colección original conservará su composición actual.</p>`:`<div class="collection-picker">
      <h3>Activos de la colección</h3>
      <div class="collection-query"><label>Empresa o ticker<input name="collectionQuery" type="search" placeholder="Buscar por nombre o símbolo" maxlength="60"></label>
      ${connected?action('collection-search','Buscar','search'):''}</div>
      <div id="collection-selection" class="collection-selection" aria-live="polite"></div>
      <div id="collection-results" class="results" aria-label="Activos disponibles"></div>
      <p class="hint">Puedes seleccionar varios activos antes de crear la colección.</p>
    </div>`}
    ${submit(copy?'Guardar como nueva colección':'Crear colección')}</form>`,'',copy?'copy':'create');
}
export function collectionResults(d,query,remote,draft) {
  const q=query.trim().toLocaleLowerCase();
  const local=d.instruments.filter(a=>availableAsset(a)&&[a.name,a.ticker,a.exchange,a.mic].some(t=>t.toLocaleLowerCase().includes(q)));
  const merged=[...new Map([...remote.filter(availableAsset),...local].map(a=>[a.id,a])).values()];
  return merged.map(a=>`<button class="result" type="button" data-act="collection-pick" data-id="${esc(a.id)}" aria-pressed="${draft.has(a.id)}">
    ${badge(a)}<span><b>${esc(a.ticker)} · ${esc(a.name)}</b><small>${esc(a.exchange)} · ${esc(a.currency)}</small></span>${icon(draft.has(a.id)?'check':'add')}</button>`).join('') || '<p class="hint">Sin coincidencias.</p>';
}
export function collectionSelection(d,draft) {
  if(!draft.size)return '<small>Ningún activo seleccionado</small>';
  return [...draft.values()].map(({row,entity})=>{
    const remote=!instrument(d,row.id);
    return `<div class="collection-chip ${remote?'remote-chip':''}"><div class="row"><b>${esc(row.ticker)}</b>${btn('collection-pick','close','Quitar '+row.ticker,'',row.id)}</div>
      ${remote?`<label>Emisor<select data-collection-entity="${esc(row.id)}">${options({'':'Crear entidad con el nombre del activo',...entities(d)},entity||'')}</select></label>`:''}</div>`;
  }).join('');
}
export function searchForm(connected) {
  show('Añadir activo',`<form id="search"><label>Empresa o ticker<input name="q" type="search" autofocus placeholder="Buscar por nombre o símbolo" maxlength="60"></label>
    ${connected ? submit('Buscar en Twelve Data') : '<p class="hint">Catálogo local de EE. UU. Inicia sesión para verificar cobertura.</p>'}</form>
    <div class="results" id="results"></div>`,'','search');
}
export function searchResults(d,query,remote) {
  const q = query.trim().toLocaleLowerCase();
  const local = d.instruments.filter(a => availableAsset(a) && [a.name,a.ticker,a.exchange,a.mic].some(t => t.toLocaleLowerCase().includes(q)));
  const merged = [...new Map([...remote.filter(availableAsset),...local].map(a => [a.id,a])).values()];
  return merged.map(a => {
    const included = current(d).assets.includes(a.id);
    return `<button class="result" type="button" data-act="include" data-id="${esc(a.id)}" ${included ? 'disabled' : ''}>
      ${badge(a)}<span><b>${esc(a.ticker)} · ${esc(a.name)}</b><small>${esc(a.exchange)} · ${esc(a.mic)} · ${esc(a.currency)} · ${esc(a.type)}</small></span>
      ${icon(included ? 'check' : 'add')}</button>`;
  }).join('') || '<p class="hint">Sin coincidencias.</p>';
}
export function entityForm(d,a) {
  show('Identificar emisor',`<form id="issuer"><p>${esc(a.name)} · ${esc(a.id)}</p>
    <label>Vincular a una entidad<select name="entity">${options({ '':'Crear entidad con el nombre del activo', ...entities(d) },'')}</select></label>
    <p class="hint">Selecciona la empresa existente si se trata de otra cotización del mismo emisor.</p>${submit('Añadir a la colección')}</form>`);
}
function checklist(d,except,selected) {
  return `<div class="checklist">${Object.entries(entities(d)).filter(([id]) => id !== except).map(([id,name]) =>
    `<label><input type="checkbox" name="entity" value="${esc(id)}" ${selected.includes(id) ? 'checked' : ''}>${esc(name)}</label>`).join('')}</div>`;
}
export function relations(d,to) {
  show('Entidades y vínculos',`<form id="new-entity">
    <label>Nueva entidad informativa<input name="name" required maxlength="120" placeholder="Nombre"></label>
    ${submit('Añadir entidad')}</form>
    <form class="section" id="relations"><label>Entidad que recibe la información<select id="target" name="target">${options(entities(d),to)}</select></label>
    <h3>Incluir información de</h3>${checklist(d,to,d.relations.filter(r => r.to === to).map(r => r.from))}
    <p class="hint">Los vínculos son manuales y se aplican a sus instrumentos salvo las excepciones configuradas en cada tarjeta.</p>
    ${submit('Guardar vínculos')}</form>`);
}
export function assetForm(d,a,connected) {
  show(a.ticker + ' · ' + a.name,`<div class="row"><small>${esc(a.mic)} · ${esc(a.currency)} · ${esc(a.timezone)}</small>
    ${connected ? action('metadata','Verificar','search','',a.id) : ''}</div><p id="metadata" class="hint"></p>
    ${action('data-info','Estado de los datos','info','',a.id)}
    <form id="asset" data-id="${esc(a.id)}"><h3>Noticias relacionadas</h3>
    <p class="hint">${d.overrides.some(o => o.asset === a.id) ? 'Selección individual' : 'Vínculos de la entidad'}. Las empresas privadas dependen de menciones literales y aportaciones manuales.</p>
    ${checklist(d,a.entity,sources(d,a))}
    ${submit('Guardar selección individual')}
    ${action('inherit','Usar vínculos de la entidad','','',a.id)}</form>
    <div class="section stack">${action('manual','Añadir noticia o evento','news','',a.id)}
    ${action('manage','Reordenar tarjetas','sliders') }
    ${action('remove','Quitar de la colección','','danger',a.id)}</div>`);
}
export function dataInfo(a,r,connected) {
  show(a.ticker+' · Estado de los datos',`<div class="data-info-body">${dataStatusView(a,r,connected)}</div>`,'','data-info');
}
export function manual(d,entity) {
  show('Noticias y eventos',`<form id="manual">
    <div class="fields"><label>Entidad<select name="entity">${options(entities(d),entity)}</select></label>
    <label>Tipo<select name="kind"><option value="news">Noticia</option><option value="event">Evento</option></select></label></div>
    <label>Titular o acontecimiento<input required name="headline" maxlength="350"></label>
    <label>Fuente<input name="source" placeholder="Manual" maxlength="120"></label>
    <label>Enlace original<input type="url" name="url" maxlength="2048" placeholder="https://"></label>
    <div class="fields"><label>Publicación local<input name="published" type="datetime-local"></label>
    <label>Fecha del evento<input type="date" name="eventDate"></label></div>
    <label>Categoría<input name="category" maxlength="100" placeholder="Corporativa"></label>
    <label>Resumen<textarea name="summary" maxlength="2000"></textarea></label>
    ${submit('Guardar registro')}</form>
    <div class="section"><h3>Registros manuales</h3>${d.manual.map(n => `<div class="order"><span>${esc(n.headline)}</span>${btn('remove-item','close','Eliminar registro','',n.id)}</div>`).join('') || '<p class="hint">Sin registros.</p>'}</div>`);
}
export function transfer(connected) {
  show('Importar y exportar',`<div class="stack"><h3>Panel personal</h3>
    <p class="hint">Incluye colecciones, preferencias, instrumentos, entidades, vínculos y entradas manuales. Se excluyen la URL de conexión y las credenciales.</p>
    ${action('export','Descargar panel JSON','data')}
    <label>Restaurar panel JSON<input type="file" id="upload" accept=".json,application/json"></label></div>
    ${connected ? `<div class="section stack"><h3>Datos de la vista actual</h3><p class="hint">Solo los registros cargados. Comprueba los permisos de almacenamiento de tus proveedores antes de guardar una copia privada.</p>
    <label class="inline"><input type="checkbox" id="rights">Tengo permiso para guardar estos datos</label>
    ${action('dataset','Registros JSON') }${action('csv','Series OHLC en CSV')}</div>` : ''}`);
}

