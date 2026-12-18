// Named styles are configuration only; never interpolate unvalidated CSS from an import.
const fields=['accent','text','positive','negative'];
const hex = value => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value);
export const classicStyle = theme => theme==='light'
  ? {theme:'light',accent:'#087b67',text:'#172231',positive:'#00865f',negative:'#c92e50'}
  : {theme:'dark',accent:'#5de3bf',text:'#f2f5fa',positive:'#41d7a1',negative:'#ff7487'};
export const builtInStyles = [
  {id:'classic',name:'Original · verde',style:classicStyle('dark')},
  {id:'tensor-blue',name:'TensorThal · azul',style:{theme:'dark',accent:'#0094ff',text:'#e0f4ff',positive:'#0094ff',negative:'#ff7487'}},
  {id:'tensor-green',name:'TensorThal · verde bursátil',style:{theme:'dark',accent:'#0094ff',text:'#e0f4ff',positive:'#41d7a1',negative:'#ff7487'}},
  {id:'midnight',name:'Midnight · violeta',style:{theme:'dark',accent:'#7c6bff',text:'#e7eaff',positive:'#a6b3ff',negative:'#ff9b80'}},
  {id:'slate-light',name:'Slate · claro',style:{theme:'light',accent:'#005cc5',text:'#0f172a',positive:'#005cc5',negative:'#b42345'}},
  {id:'sand-light',name:'Sand · claro',style:{theme:'light',accent:'#c2683c',text:'#2f261f',positive:'#33786d',negative:'#b43d50'}}
];
export function validStyle(value) {
  return value && ['dark','light'].includes(value.theme) && fields.every(key=>hex(value[key]));
}
export function normalizeStyle(value,theme='dark') {
  if (!validStyle(value)) return classicStyle(theme);
  return {theme:value.theme,...Object.fromEntries(fields.map(key=>[key,value[key].toLowerCase()]))};
}
export function normalizePresets(values) {
  if (!Array.isArray(values)) return [];
  const seen=new Set();
  return values.slice(0,40).flatMap(p=>{
    if (!p || typeof p.id!=='string' || !/^custom-[a-z0-9-]{1,60}$/i.test(p.id) || seen.has(p.id)
      || typeof p.name!=='string' || !p.name.trim() || p.name.length>64 || !validStyle(p.style)) return [];
    seen.add(p.id);
    return [{id:p.id,name:p.name.trim(),style:normalizeStyle(p.style)}];
  });
}
export const selectedStyle = prefs => normalizeStyle(prefs.style,prefs.theme);
export const allStyles = prefs => [...builtInStyles,...normalizePresets(prefs.stylePresets)];
export function matchingStyle(prefs) {
  const style=selectedStyle(prefs);
  const matches=p=>['theme',...fields].every(k=>p.style[k]===style[k]);
  const presets=allStyles(prefs);
  return presets.find(p=>p.id===prefs.stylePresetId&&matches(p))?.id || presets.find(matches)?.id || '';
}
export function saveCustomStyle(prefs,style,editingId,name='') {
  if(!validStyle(style))throw Error('Colores de estilo no válidos.');
  const presets=normalizePresets(prefs.stylePresets);
  const old=presets.find(p=>p.id===editingId);
  name=name.trim();
  if(name.length>64)throw Error('El nombre del preset es demasiado largo.');
  if(!name){
    name=old?.name||'Personalizado';
    for(let i=2;!old&&presets.some(p=>p.name.toLowerCase()===name.toLowerCase());i++)name='Personalizado '+i;
  }
  if(presets.some(p=>p.id!==old?.id&&p.name.toLowerCase()===name.toLowerCase()))throw Error('Ya existe un preset con ese nombre.');
  const saved={id:old?.id||'custom-'+crypto.randomUUID(),name,style:normalizeStyle(style)};
  if(old)presets[presets.indexOf(old)]=saved;
  else {
    if(presets.length>=40)throw Error('Máximo de 40 presets personales.');
    presets.push(saved);
  }
  prefs.stylePresets=presets;
  prefs.stylePresetId=saved.id;
  return saved;

}

function rgb(color) { return [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)); }
function mix(a,b,t) {const v=rgb(a),w=rgb(b);return '#'+v.map((x,i)=>Math.round(x+(w[i]-x)*t).toString(16).padStart(2,'0')).join('');}
function lum(c) {return rgb(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);}
export function contrast(a,b) {const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function readable(color,backgrounds,ratio=4.5) {
  const passes=c=>backgrounds.every(bg=>contrast(c,bg)>=ratio);
  if(passes(color))return color;
  const target=backgrounds[0]==='#ffffff'||lum(backgrounds[0])>.4?'#000000':'#ffffff';
  for(let i=1;i<=100;i++){const c=mix(color,target,i/100);if(passes(c))return c;}
  return target;
}
export function tokens(value) {
  const s=normalizeStyle(value);
  const dark=s.theme==='dark', classic=JSON.stringify(s)===JSON.stringify(classicStyle(s.theme));
  const bg=dark?'#0b0f15':'#f3f6fa';
  const panel=classic?(dark?'#121820':'#ffffff'):mix(dark?'#121820':'#ffffff',s.accent,dark ? .045 : .015);
  const panel2=classic?(dark?'#19212b':'#edf2f7'):mix(dark?'#19212b':'#edf2f7',s.accent,dark ? .075 : .03);
  const active=classic?(dark?'#183631':'#cef1e6'):mix(panel,s.accent,dark ? .16 : .13);
  const tint=classic?(dark?'#112925':'#e7f6f1'):mix(panel,s.accent,.09);
  const outline=classic?(dark?'#215047':'#a7daca'):mix(panel,s.accent,.3);
  const surfaces=[bg,panel,panel2,active,tint];
  const ink=readable(s.text,surfaces);
  const accent=readable(s.accent,surfaces);
  const positive=readable(s.positive,surfaces);
  const negative=readable(s.negative,surfaces);
  const muted=readable(classic?(dark?'#99a7b9':'#52647a'):mix(ink,panel,.36),surfaces);
  const face=contrast(s.accent,'#000000')>=contrast(s.accent,'#ffffff')?'#000000':'#ffffff';
  return {bg,panel,panel2,edge:classic?(dark?'#252f3b':'#dae1e8'):mix(panel,s.accent,.19),ink,muted,subtle:readable(classic?(dark?'#76869a':'#62758a'):muted,surfaces),
    accent,green:positive,red:negative,tint,active,outline,'button-fill':s.accent,'button-ink':face,
    'button-hover':mix(s.accent,face,.1),'button-hover-ink':contrast(mix(s.accent,face,.1),'#000000')>=contrast(mix(s.accent,face,.1),'#ffffff')?'#000000':'#ffffff',
    'plot-positive':s.positive,'plot-negative':s.negative};
}
export function applyAppearance(root,prefs) {
  const style=selectedStyle(prefs);
  root.dataset.theme=style.theme;
  const vars=tokens(style);
  // Actual plot strokes also need contrast against the canvas, without changing saved choices.
  vars['plot-positive']=readable(style.positive,[vars.panel],3);
  vars['plot-negative']=readable(style.negative,[vars.panel],3);
  for(const [key,value] of Object.entries(vars))root.style.setProperty('--'+key,value);
  return vars;
}
