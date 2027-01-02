/* Visor territorial: ensayos aislados y edición explícita de infraestructura. */
(()=>{
'use strict';
const M=window.IslaCampo;if(!M)return;
const {PI,TAU,clip,mix,mul,sub,sum,dot,lerp,pt,inside,camera,seeded}=M;
const {sin,cos,hypot,max,min,abs,atan2,round,floor}=Math;
const paths={
 volver:'M19 12H5m6-6-6 6 6 6',
 ruta:'M4 18C-2 8 23 15 17 6M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 sol:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 luna:'M21 14A9 9 0 0 1 10 3a9.2 9.2 0 1 0 11 11z',
 buscar:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 norte:'M12 2 4 21l8-4 8 4-8-19ZM12 2v15',
 casa:'M3 11 12 3l9 8M5 9v11h5v-6h4v6h5V9',tags:'M3 4h11l8 8-8 8H3zM7 12h.25',
 mas:'M5 12h14M12 5v14',menos:'M5 12h14',x:'M6 6l12 12M18 6 6 18',
 dron:'M6 6l12 12M18 6 6 18M9 5.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0m13 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M9 18.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0m13 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
 play:'M7 4v16l13-8-13-8z',stop:'M6 6h12v12H6z',
 cubo:'M12 2 2 7.5v10L12 23l10-5.5v-10L12 2Zm0 21V13L2 7.5M12 13l10-5.5M7 5l10 5.5',
 subir:'M5 15l7-7 7 7',bajar:'M5 9l7 7 7-7',
 mapa:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3V5zm7-3v17M15 5v17',
 agua:'M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13Z',rayo:'M13 2 4 14h7l-1 8 10-12h-7z',cerca:'M3 5v15M10 5v15M17 5v15M21 5v15M2 9h20M2 16h20',
 grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
 hand:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
 ayuda:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9c0-4 6-4 6 0 0 2-3 2-3 5m0 3h.01'
};
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const control=(id,key,t,short='')=>'<button type="button" id="f3-'+id+'" title="'+t+'" aria-label="'+t+'">'+svg(key)+(short?'<span>'+short+'</span>':'')+'</button>';
const $=k=>document.getElementById('f3-'+k);
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
const button=(txt,fn,cls='')=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;return b};
const fmt=n=>n==null||!Number.isFinite(Number(n))?'—':new Intl.NumberFormat('es-VE',{maximumFractionDigits:2}).format(n);
const clean=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const angle=(a,b)=>a+atan2(sin(b-a),cos(b-a)),smooth=t=>t*t*(3-2*t);
const approach=(a,b,t)=>mix(a,b,1-Math.exp(-t));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const node=el('dialog');node.id='f3';
node.setAttribute('aria-label','Finca en 3D');
node.innerHTML=`
 <canvas id="f3-world" tabindex="0" aria-label="Maqueta de la finca. Arrastra para girar o usa las flechas."></canvas>
 <canvas id="f3-hud" aria-hidden="true"></canvas><div id="f3-pins"></div>
 <div id="f3-top">
  <div class="fi-group">
   ${control('exit','volver','Volver al mapa satelital')}
   <button type="button" id="f3-name" aria-label="Elegir finca o ejemplo"><span><small id="f3-kicker"></small><strong id="f3-title"></strong></span>${svg('bajar')}</button>
  </div>
  <div class="fi-group">
   ${control('time','sol','Cambiar luz del día','16:00')}
   ${control('search','buscar','Buscar animal o terreno')}
   ${control('help','ayuda','Cómo usar la vista 3D')}
  </div>
 </div>
 <aside id="f3-rail">
  ${control('compass','norte','Orientar al norte')}
  ${control('home','casa','Vista completa')}
  ${control('labels','tags','Mostrar u ocultar nombres')}
  ${control('aerial','mapa','Vista aérea del plano')}
  ${control('pan','hand','Mover el plano')}
  ${control('grid','grid','Cuadrícula métrica')}
  ${control('plan','layers','Estado de infraestructura')}
  ${control('sattex','mapa','Imagen satelital 3D')}
  ${control('plus','mas','Acercar')}
  ${control('minus','menos','Alejar')}
 </aside>
 <div id="f3-flights" hidden>
  <canvas id="f3-mini" width="272" height="204" aria-label="Posición y dirección de la cámara"></canvas>
  <div id="f3-joy" role="group" aria-label="Palanca de movimiento"><i></i></div>
  <div id="f3-alt">${control('up','subir','Ascender')}${control('down','bajar','Descender')}</div>
 </div>
 <div id="f3-peek" hidden></div>
 <div id="f3-note" role="status" hidden></div>
 <section id="f3-pop" hidden>${control('hide','x','Cerrar panel')}<div id="f3-body"></div></section>
 <div id="f3-scale" aria-label="Escala del mapa" hidden><span id="f3-scale-label"></span><i id="f3-scale-bar"></i><small id="f3-grid-label"></small></div>
 <div id="f3-satstatus" role="status" hidden></div>
 <div id="f3-mapkey" hidden><span><i></i>Existente</span><span><i></i>Proyectado</span></div>
 <div id="f3-foot">
  <div id="f3-toolstrip" aria-label="Construcción rápida" hidden></div>
  <div id="f3-dock">
   ${control('tour','play','Iniciar recorrido','Recorrido')}
   ${control('fly','dron','Pilotar dron virtual','Pilotar')}
   ${control('drive','ruta','Simular arreo','Arreo')}
   ${control('build','cubo','Construir y gestionar infraestructura','Construir')}
   ${control('map','mapa','Abrir mapa satelital','Satélite')}
  </div>
  <span id="f3-disclosure"></span>
 </div>`;
document.body.append(node);
const canvas=$('world'),hud=$('hud'),pen=hud.getContext('2d'),pop=$('pop'),body=$('body'),joy=$('joy'),mini=$('mini');
function modeButton(id,key,title,caption,on=false){
 const b=$(id);b.innerHTML=svg(key);b.append(el('span',caption));b.title=title;b.setAttribute('aria-label',title);b.setAttribute('aria-pressed',String(on));
}
let W=0,H=0,ratio=1,world=null,renderer=null,source,returnTo,currentFarm='',lastKey='',frame=0,prev=0,running=0;
let story=null,move=null,fly=null,target,view,mode='',focus=null,look=null,showTags=true,hour=15.9;
let stageLabels=[],keys=new Set(),joyPos=[0,0],lift=0,timeout,activePointers=new Map(),touch=null,lastTick=0;
let refreshTimer,quality=1,cam=null,saveInfra=null,savePlot=null,saveReshape=null,draft=null,drawing=false,demoInfra=[],beforeDraw=null,drawHistory=[],hoverPoint=null,drawPan=true,selectedVertex=-1;
const tipos=()=>({...window.Territorio.infraTipos,plot:{label:'Potrero / terreno',geo:'polygon',color:'#b7f88b'},cut:{label:'Dividir terreno',geo:'line',color:'#ffbd71'},join:{label:'Unir terrenos',geo:'polygon',color:'#94edae'}});
const plotUses={pasto:'Pastoreo',palma:'Palma',corte:'Pasto de corte',cultivo:'Cultivo',infra:'Infraestructura',reserva:'Reserva',otro:'Sin asignar'};
const demoGeo=([x,z])=>({lat:-8*z/111195,lng:8*x/111195});
let demoPlots=[],snapVertices=true,freeDraw=false,navPan=false,gridOverride=null,planOverride=null;
let satOn=false,satTask=null,satCache=null,routePreview=null,serviceReturn=null,serviceResult=null;
function satelliteStatus(message=''){
 $('sattex').setAttribute('aria-pressed',String(satOn&&!world?.demo));
 $('sattex').disabled=!!world?.demo||!!renderer?.lite;
 const status=$('satstatus');status.textContent=message;status.hidden=!message;
}
function requestSatellite(){
 satTask?.abort();satTask=null;
 if(!world||world.demo||!satOn||renderer?.lite){if(world)world.satellite=null;satelliteStatus();return}
 const local=world,plan=M.satellitePlan(local);
 if(!plan){satelliteStatus('Sin coordenadas válidas');return}
 if(satCache?.key===plan.key){local.satellite={...satCache,bounds:[plan.b.x,plan.b.z,plan.b.w,plan.b.h]};satelliteStatus('Imagen Esri, Maxar, Earthstar Geographics y comunidad GIS · Sin relieve medido');return}
 const ctl=new AbortController();satTask=ctl;satelliteStatus('Cargando imagen satelital…');
 M.satelliteAtlas(local,ctl.signal).then(atlas=>{
  if(ctl.signal.aborted||world!==local||!satOn)return;
  satCache=atlas;local.satellite=atlas;satelliteStatus('Imagen Esri, Maxar, Earthstar Geographics y comunidad GIS · Sin relieve medido');
 }).catch(()=>{
  if(ctl.signal.aborted||world!==local)return;
  local.satellite=null;satOn=false;satelliteStatus('Satélite no disponible · Vista ilustrativa');announce('No se pudo cargar la imagen. El plano sigue disponible.');
 });
}
const gridVisible=()=>gridOverride??(mode==='build');
const planVisible=()=>planOverride??(mode==='build'||mode==='services'||!world?.demo&&!!world);
const metricScale=()=>world.demo?1/8:world.scale;
const gridStep=m=>{const a=10**floor(Math.log10(max(.01,m)));return [1,2,5,10].map(k=>k*a).find(n=>n>=m)||10*a};
const measureLabel=m=>m>=1000?fmt(m/1000)+' km':fmt(m)+' m';
function mapControls(){
 const build=mode==='build'&&!draft;
 $('toolstrip').hidden=!build;
 node.classList.toggle('fi-quickbar',build);
 $('grid').setAttribute('aria-pressed',String(gridVisible()));
 $('plan').setAttribute('aria-pressed',String(planVisible()));
 $('pan').setAttribute('aria-pressed',String(navPan));
 $('mapkey').hidden=!planVisible()||!!fly;
}
function toolbar(){
 const strip=$('toolstrip');strip.replaceChildren();
 for(const [k,name,key] of [['plot','Potrero','mapa'],['camino','Camino','ruta'],['cerca','Cerca','cerca'],['porton','Portón','casa'],['corral','Corral','cubo'],['bebedero','Agua','agua'],['electrica','Luz','rayo']]){
  if(!world.demo&&(k==='plot'?!savePlot:!saveInfra))continue;
  const b=button('',()=>k==='plot'?plotForm(null,true):infraForm(null,k,true));
  b.append(el('span',name));b.insertAdjacentHTML?.('afterbegin',svg(key));b.setAttribute('aria-label','Crear '+name+' en el plano');b.title='Crear '+name;strip.append(b);
 }
 const select=button('Seleccionar',()=>{pop.hidden=true;navPan=true;mapControls();announce('Toca un terreno o una instalación para editar. Arrastra para mover el plano.');});strip.append(select,button('Redes',()=>servicePanel()),button('Lista',infraMenu));
}

const plotGeo=()=>world.demo?demoGeo:world.toGeo;

const small=()=>W<675,portrait=()=>H>W*1.38;
function announce(text,ms=3600){
 clearTimeout(timeout);
 $('note').hidden=!text;$('note').textContent=text||'';
 if(text&&ms)timeout=setTimeout(()=>$('note').hidden=true,ms);
}
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 W=w;H=h;
 ratio=min(window.devicePixelRatio||1,2,Math.sqrt(2400000/(W*H)));
 const q=min(ratio,Math.sqrt(1590000/(W*H)))*quality;
 canvas.width=round(W*q);canvas.height=round(H*q);
 hud.width=round(W*ratio);hud.height=round(H*ratio);
 pen.setTransform(ratio,0,0,ratio,0,0);
 if(target?.home)target=overview();
}
const fov=()=>portrait()?.482:.371;
function overview(){
 const yaw=portrait()?.169:.382,pitch=portrait()?1.009:.675;
 let d=max(43/(fov()*.855),(portrait()?53:58)/(fov()*W/H*.921))+12;
 if(world&&!world.demo){
  const basis=camera([0,0,0],dir(yaw,pitch),W/H,fov());
  const marginY=clip(1-2*122/H,.52,.8);
  let radius=10;
  for(const p of [...(world.workspace||world.limite),...world.zones.flatMap(a=>a.polygon)]){
    const v=[p[0],-2.2,p[1]-.4];
    const vr=abs(dot(v,basis.right))/(fov()*W/H*.85);
    const vt=abs(dot(v,basis.top))/(fov()*marginY);
    radius=max(radius,max(vr,vt)-dot(v,basis.fwd));
  }
  d=radius;
 }
 return {x:0,y:1,z:.4,dist:d,yaw,pitch,home:true};
}
function centerView(){
 cancelAction();clearFocus();dismiss();target=overview();if(reduce)view={...target};
}
function focusArea(a,animal=null){
 const c=animal?[animal.obj.x,animal.obj.z]:a.mid;
 const dist=animal?max(8,11*animal.obj.size):clip(max(a.width/(W/H),a.height)*1.37,17,overview().dist*.82);
 target={x:c[0],y:animal?1.18*animal.obj.size:a.use==='palma'?2.95:1.09,z:c[1],dist,yaw:animal?angle(view.yaw,-animal.obj.rot+.32):view.yaw-.14,pitch:animal?.24:.62};
 if(small()){target.dist*=1.14;target.y-=target.dist*.119}
 if(reduce)view={...target};
}
function setHour(h){
 hour=h;
 const txt=String(floor(hour)).padStart(2,'0')+':'+String(floor(hour*60+.000001)%60).padStart(2,'0');
 $('time').innerHTML=svg(hour>18.4||hour<5.6?'luna':'sol');$('time').append(el('span',txt));
 if($('slider'))$('slider').value=hour;
 if($('clock'))$('clock').textContent=txt;
}
function panel(kind,title,sub=''){
 if(kind!=='move')routePreview=null;
 if(kind!=='services')serviceResult=null;
 if(kind!=='build'&&kind!=='services')serviceReturn=null;
 if(kind!=='build'){if(mode==='build')refresh();draft=null;drawing=false;node.classList.remove('fi-building');$('build').setAttribute('aria-pressed','false')}
 announce('');mode=kind;pop.hidden=false;pop.dataset.mode=kind;body.replaceChildren();
 if(sub)body.append(el('small',sub,'fi-sub'));
 body.append(el('h2',title));pop.scrollTop=0;mapControls();
}
function dismiss(){
 draft=null;drawing=false;node.classList.remove('fi-building');$('build').setAttribute('aria-pressed','false');
 mode='';routePreview=null;serviceReturn=null;serviceResult=null;pop.hidden=true;body.replaceChildren();announce('');$('search').setAttribute('aria-pressed','false');mapControls();
}
function clearFocus(){if(look)look.obj.mark=false;look=null;focus=null}
function leavePanel(){if(mode==='build'&&drawing){infraFields();return}if(mode==='zone'||mode==='cow')centerView();else{dismiss();refresh()}}
function metrics(entries){
 const grid=el('div',null,'fi-metrics');
 for(const [k,v] of entries){const item=el('div');item.append(el('small',k),el('strong',v));grid.append(item)}
 body.append(grid);
}
function actions(...buttons){const row=el('div',null,'fi-actions');row.append(...buttons);body.append(row)}
function text(s){body.append(el('p',s))}
function back(id='',animal=''){
 const fn=returnTo,demo=world?.demo;
 close();fn?.(demo?'':id,demo?'':animal);
}

function findAnimal(cow,a){
 cancelAction();clearFocus();focus=a;
 look=world.herd.find(x=>x.zone===a&&x.cow===cow)||null;
 if(look)look.obj.mark=true;
 if(a)focusArea(a,look);
 panel('cow','#'+(cow.tag||'Sin arete'),world.demo?'Ejemplo ficticio':(a?.name||'Sin potrero asociado'));
 metrics([['Chip',cow.chip||'Sin chip'],['Peso',cow.kg?fmt(cow.kg)+' kg':'Sin pesaje'],['Lote',cow.group||'Sin lote'],['Atención',cow.alert?'Manipulación pendiente':'Sin marca']]);
 text(!a?'El lote no tiene una rotación activa en el plano.':look?'Figura ilustrativa del lote. El chip no da una ubicación GPS.':'Las figuras son una muestra del lote. La posición individual no se conoce.');
 const btns=[];
 if(!world.demo&&cow.id)btns.push(button('Ficha en Hato',()=>back('',cow.id),'fi-main'));
 if(a)btns.push(button('Ver potrero',()=>pickZone(a)));
 if(btns.length)actions(...btns);
}
function mass(cows){
 return cows.length&&cows.every(a=>a.kg>0)?cows.reduce((n,a)=>n+Number(a.kg),0):null;
}
const gateTitle=a=>(a.accionamiento==='electrico'?'Eléctrico':'Manual')+' · '+(a.abierto?'Abierto':'Cerrado');
const oldGates=()=>world.refs.filter(r=>r.tipo==='Portón'&&r.id).map(r=>({...r,tipo:'porton',ps:[r.p],estado:'existente',legacyId:r.id}));
const corralOf=d=>world.infra.find(a=>a.id===d?.corralId&&a.tipo==='corral');
function gateZone(d){return world.zones.find(a=>!a.onlyBorder&&a.id===d?.terrenoId)}
function gateEdge(d){
 if(d?.tipo!=='porton')return null;
 const z=gateZone(d),c=corralOf(d),edge=c&&d.cercaId?world.infra.find(a=>a.id===d.cercaId&&a.corralId===c.id&&a.tipo==='cerca'):c;
 return z?{polygon:z.polygon,name:z.name,closed:true}:edge?{polygon:edge.ps,name:edge.nombre,closed:!d.cercaId}:null;
}
function gateSnap(d,q){
 const z=gateEdge(d);if(!z||!q)return q;
 const hit=window.Territorio.gateOnEdge(z.polygon,q,d.paso*(world.demo?.52:world.scale),z.closed);
 return hit?.q||null;
}
function centerCorral(c){
 const b=M.bounds(c.ps),dist=clip(max(b.w/(W/H),b.h)*3.3,2.6,overview().dist*1.35);
 target={x:b.cx-(small()?0:b.w*.22),z:b.cz,y:.01,dist,yaw:0,pitch:1.425,home:false};view={...target};
}
function corralDesigner(c,center=true){
 if(!c)return infraMenu();
 cancelAction();clearFocus();draft=null;drawing=false;node.classList.remove('fi-building');
 if(center)centerCorral(c);
 panel('corral',c.nombre,'Corraleja · '+(c.estado==='existente'?'Existente':'Proyectada'));
 const children=world.infra.filter(a=>a.corralId===c.id),area=window.GeoCampo.ha(c.ps.map(plotGeo()))*10000;
 metrics([['Superficie',fmt(area)+' m²'],['Instalaciones',String(children.length)]]);
 text('Traza divisiones y mangas en el interior. Los portones se ajustan al lindero o a la división elegida.');
 actions(button('División interna',()=>newCorralChild(c,'cerca'),'fi-main'),button('Manga',()=>newCorralChild(c,'manga')));
 actions(button('Portón exterior',()=>newCorralChild(c,'porton')),button('Bebedero',()=>newCorralChild(c,'bebedero')),button('Embarcadero',()=>newCorralChild(c,'embarcadero')));
 const divs=children.filter(a=>a.tipo==='cerca');
 if(divs.length){
  const sel=el('select');for(const a of divs)sel.add(new Option(a.nombre,a.id));sel.value=divs[0].id;
  const l=el('label','División para portón interior');l.append(sel);body.append(l);
  actions(button('Añadir portón interior',()=>newCorralChild(c,'porton',sel.value)));
 }
 if(children.length){const list=el('div',null,'fi-results');for(const a of children){const b=button(a.nombre,()=>infraForm(a));b.append(el('small',tipos()[a.tipo].label+' · '+(a.estado==='existente'?'Existente':'Proyectado')));list.append(b)}body.append(list)}
 actions(button('Editar contorno',()=>infraForm(c)),button('Volver a construcción',infraMenu));
}
function newCorralChild(c,k,fenceId=''){
 infraForm(null,k,false);draft.corralId=c.id;draft.cercaId=fenceId;
 draft.nombre=(tipos()[k].label.split(' / ')[0]+' '+c.nombre+' '+(1+world.infra.filter(a=>a.corralId===c.id&&a.tipo===k).length)).slice(0,100);
 centerCorral(c);drawInfra(true);
}
function startGate(z){
 cancelAction();clearFocus();infraForm(null,'porton',false);
 draft.terrenoId=z.id;
 draft.nombre=('Portón '+z.name+' '+(1+world.infra.filter(x=>x.tipo==='porton'&&x.terrenoId===z.id).length)).slice(0,100);
 const d=max(z.width/(W/H),z.height)*(small()?2.45:2.55);
 target={x:z.mid[0]-(small()?0:z.width*.17),z:z.mid[1]+(small()?z.height*.25:0),y:.25,yaw:0,pitch:1.425,dist:clip(d,8,overview().dist*1.35),home:false};
 drawInfra(true);
}
function pickZone(a){
 cancelAction();clearFocus();focus=a;focusArea(a);
 panel('zone',a.name,a.state);
 if(!a.onlyBorder){
  const linked=world.infra.filter(g=>g.tipo==='porton'&&g.terrenoId===a.id);
  actions(button('Añadir portón',()=>startGate(a),'fi-main'),button('Bebedero',()=>{clearFocus();infraForm(null,'bebedero',true)}));
  if(!world.demo&&savePlot||world.demo&&demoPlots.some(p=>p.id===a.id))actions(button('Editar terreno en 3D',()=>plotForm(a)),button('Modificar contorno',()=>plotForm(a,true)));
  if(!world.demo&&saveReshape){const split=button('Dividir',()=>startCut(a)),join=button('Unir',()=>startJoin(a));split.disabled=join.disabled=a.reshapeAllowed===false;actions(split,join);if(a.reshapeAllowed===false)text('Termina las actividades actuales para rediseñar el terreno.');}
  if(linked.length){
   const list=el('div',null,'fi-results');
   for(const g of linked){const b=button(g.nombre,()=>{clearFocus();infraForm(g)});b.append(el('small',gateTitle(g)+' · '+fmt(g.paso||4)+' m'));list.append(b)}
   body.append(list);
  }
 }
 const rows=[['Superficie',fmt(a.area)+' ha']];
 if(a.use==='pasto'){
  const kg=mass(a.cows);
  rows.push(['Capacidad',a.cap??'Sin definir'],['Lote',a.group||'—'],['Animales asociados',String(a.cows.length)],['Peso vivo',kg?fmt(kg)+' kg':'—'],['Carga',kg&&a.area?fmt(kg/a.area)+' kg/ha':'—']);
 }else if(a.use==='palma')rows.push(['Palmas vivas',a.vivas??'—'],['Variedad',a.variedad||'—'],['Próxima labor',a.lab||'—']);
 if(a.cost!=null&&a.area>0)rows.push(['Costo e inversión/ha','$'+fmt(a.cost/a.area)]);
 metrics(rows);
 const marked=a.cows.filter(x=>x.alert).length;
 if(marked)text(marked+(marked===1?' animal requiere atención.':' animales requieren atención.'));
 if(a.cows.length>a.rendered)text('Se muestran '+a.rendered+' figuras de '+a.cows.length+' animales identificados.');
 const btns=[];
 if(!world.demo)btns.push(button(a.onlyBorder?'Abrir satélite':'Ficha del terreno',()=>back(a.onlyBorder?'':a.id),'fi-main'));
 if(a.cows.length)btns.push(button('Ver animales',()=>search(a)),button('Ensayar arreo',()=>simulate(a),'fi-main'));
 if(!btns.length)btns.push(button('Volar aquí',()=>startFlight(a),'fi-main'));
 actions(...btns);
}
function search(area=null){
 if(mode==='search'&&!area){dismiss();return}
 cancelAction();
 panel('search',area?area.name:'Buscar en la finca',world.demo?'Solo datos de ejemplo':world.name);
 $('search').setAttribute('aria-pressed','true');
 const input=el('input');input.type='search';input.placeholder=area?'Arete o chip':'Terreno, arete, chip o lote';input.setAttribute('aria-label',input.placeholder);
 const list=el('div',null,'fi-results');body.append(input,list);
 const draw=()=>{
  const q=clean(input.value);list.replaceChildren();
  const animals=area?area.cows:world.roster||world.zones.flatMap(a=>a.cows);
  const zones=area?[]:world.zones.filter(a=>!q||clean(a.name+' '+a.state).includes(q));
  const rows=animals.filter(a=>!q||[a.tag,a.chip,a.group].some(x=>clean(x).includes(q))).sort((a,b)=>Number(!!b.alert)-Number(!!a.alert));
  const total=zones.length+rows.length;
  if(!total){list.append(el('p','Sin coincidencias en esta finca.'));return}
  list.append(el('small',total+' resultados'+(total>60?' · Mostrando los primeros 60. Afina la búsqueda.':'')));
  for(const a of zones.slice(0,60)){
   const b=button(a.name,()=>pickZone(a));b.append(el('small',a.state+' · '+fmt(a.area)+' ha'));list.append(b);
  }
  for(const cow of rows.slice(0,max(0,60-zones.length))){
   const a=area||world.zones.find(v=>v.cows.includes(cow));
   const b=button('#'+(cow.tag||'Sin arete')+(cow.alert?'  ·  Atención':''),()=>findAnimal(cow,a));
   b.append(el('small',(cow.chip||'Sin chip')+'  ·  '+(cow.group||'Sin lote')+'  ·  '+(a?.name||'Sin ubicación')));list.append(b);
  }
 };
 draw();input.oninput=draw;input.focus({preventScroll:true});
}
function timePanel(){
 if(mode==='time'){dismiss();return}
 if(story)cancelAction();
 panel('time','Luz del día','Hora simulada');
 const box=el('div',null,'fi-solar'),slider=el('input'),clock=el('strong');
 clock.id='f3-clock';slider.id='f3-slider';slider.type='range';slider.min='0';slider.max='23.95';slider.step='.05';
 slider.setAttribute('aria-label','Hora simulada');slider.oninput=()=>setHour(Number(slider.value));
 box.append(clock,slider);body.append(box);
 actions(...[['Alba',6.9],['Día',13.3],['Tarde',17.1],['Noche',21.25]].map(([t,v])=>button(t,()=>setHour(v))));
 setHour(hour);
}
const hasPlan=f=>!!(f.items.length||f.limite.length>=3||f.refs?.length||f.infra?.length||f.anchor);
function scenes(){
 if(mode==='scenes'){dismiss();return}
 cancelAction();
 panel('scenes','Elegir escenario','Finca en 3D');
 const list=el('div',null,'fi-results');
 for(const f of source().farms){
  const n=f.items.length,valid=hasPlan(f);
  const b=button(f.name,()=>{if(valid)loadFarm(f.name);else back()});
  b.append(el('small',valid?(n?n+' terrenos trazados':f.limite.length?'Contorno registrado':f.infra?.length?'Infraestructura registrada':'Zona de trabajo'):'Ubicar la finca en el satélite'));list.append(b);
 }
 const b=button('La Ribera',()=>loadFarm('demo'));
 b.append(el('small','Demostración ficticia · Sin guardado'));list.append(b);
 body.append(list);
 if(!source().farms.some(hasPlan))text('Acércate a tu finca en el satélite o guarda un potrero o camino para abrirla aquí. No se requiere perímetro.');
}
function infraMenu(){
 serviceReturn=null;serviceResult=null;cancelAction();clearFocus();draft=null;drawing=false;hoverPoint=null;node.classList.remove('fi-building');
 panel('build','Construir',world.demo?'La Ribera · Ensayo sin guardado':world.name+' · Plano de la finca');
 $('build').setAttribute('aria-pressed','true');toolbar();
 if(!world.demo&&!saveInfra&&!savePlot){text('La edición no está disponible en este contexto.');return}
 text(world.demo?'Elige un objeto y prueba. Los ensayos se borran al cerrar.':'Selecciona una herramienta o toca un elemento del mapa. No necesitas un perímetro exterior.');
 actions(button('Redes de agua y electricidad',()=>servicePanel(),'fi-main'));
 const palette=el('div',null,'fi-palette');
 for(const k of ['plot',...Object.keys(window.Territorio.infraTipos).filter(k=>!M.serviceKinds(k).length||['pozo','bebedero','electrica'].includes(k))]){
  if(k==='plot'&&!world.demo&&!savePlot||k!=='plot'&&!world.demo&&!saveInfra)continue;
  const t=tipos()[k],b=button('',()=>k==='plot'?plotForm(null,true):infraForm(null,k,true));
  const symbol=el('i',null,'fi-type');symbol.style.setProperty('--swatch',t.color);symbol.innerHTML=svg(({plot:'mapa',camino:'ruta',corral:'cubo',porton:'casa',bebedero:'agua',electrica:'rayo',cerca:'cerca',manga:'cerca',embarcadero:'ruta',drenaje:'ruta',pozo:'agua',almacen:'casa',otro:'mas'})[k]);
  b.append(symbol,el('span',t.label));b.setAttribute('aria-label','Dibujar '+t.label);palette.append(b);
 }
 body.append(palette);
 if(savePlot||world.demo){
  const plots=el('div',null,'fi-results');
  for(const z of world.zones.filter(z=>!z.onlyBorder&&(!world.demo||demoPlots.some(p=>p.id===z.id)))){
   const b=button(z.name,()=>plotForm(z));b.append(el('small',plotUses[z.use]+' · '+fmt(z.area)+' ha'));plots.append(b);
  }
  if(plots.childElementCount)body.append(el('small','Terrenos · Editar','fi-sub'),plots);
 }
 const list=el('div',null,'fi-results');
 for(const a of [...world.infra,...oldGates()]){
  const b=button(a.nombre,()=>infraForm(a));b.append(el('small',(a.tipo==='porton'?gateTitle(a):tipos()[a.tipo].label)+' · '+(a.estado==='existente'?'Existente':'Proyectado')));list.append(b);
 }
 if(list.childElementCount)body.append(el('small','Gestionar elementos guardados','fi-sub'),list);
 else text('Todavía no has añadido infraestructura.');
}
function servicePanel(kind='agua',includeProjected=false){
 cancelAction();clearFocus();draft=null;drawing=false;node.classList.remove('fi-building');
 panel('services','Redes de la finca',world.name);
 serviceReturn={kind,includeProjected};const cfg=M.serviceTypes[kind],result=M.serviceNetwork(world,kind,includeProjected);serviceResult=result;
 const tabs=el('div',null,'fi-gate-switch');
 for(const [id,t] of Object.entries(M.serviceTypes)){const b=button(t.label,()=>servicePanel(id,includeProjected));b.setAttribute('aria-pressed',String(kind===id));tabs.append(b)}body.append(tabs);
 const filters=el('div',null,'fi-gate-switch');
 for(const [p,label] of [[false,'Solo existentes'],[true,'Incluir proyectados']]){const b=button(label,()=>servicePanel(kind,p));b.setAttribute('aria-pressed',String(p===includeProjected));filters.append(b)}body.append(filters);
 metrics([['Trazado',world.demo?'Ensayo':measureLabel(result.length)],['Fuentes registradas',String(result.sources)],['Con conexión',result.available?String(result.connected):'—'],['Por revisar',result.available?String(result.pending):'—'],...(kind==='agua'?[['Almacenamiento declarado',fmt(result.storage)+' L']]:[])]);
 text(kind==='agua'?'Traza desde un pozo o tanque hasta los bebederos. Añade una unión si dos tuberías se cruzan.':kind==='energia'?'Conecta la fuente eléctrica con el energizador declarado de red.':'Traza la cerca desde un energizador autónomo o conectado a la red registrada.');
 text('Verde/azul: conexión en el plano · Ámbar: revisar · Discontinuo: proyectado. Proximidad de 0,5 m. No verifica agua, tensión ni funcionamiento real.');
 if(!result.available)text('Red demasiado extensa para calcular en esta vista. Puedes seguir editando los elementos.');
 if(world.demo||saveInfra){
  const tools=el('div',null,'fi-palette');
  for(const k of cfg.types){const t=tipos()[k],b=button(t.label,()=>infraForm(null,k,true));b.setAttribute('aria-label','Dibujar '+t.label);tools.append(b)}body.append(tools);
 }
 const labels={source:'Fuente vinculada',isolated:'Sin enlace',connected:'Con conexión',pending:'Sin fuente vinculada',autonomous:'Autónomo declarado',unknown:'Alimentación por definir'};
 const list=el('div',null,'fi-results');
 for(const a of result.items){const b=button(a.nombre,()=>infraForm(a));b.disabled=!world.demo&&!saveInfra;b.append(el('small',tipos()[a.tipo].label+' · '+(a.estado==='existente'?'Existente':'Proyectado')+' · '+(labels[result.status.get(a.id)]||'No calculado')));list.append(b)}
 if(result.items.length)body.append(list);else text('No hay elementos en este filtro. Para ver los diseños elige Incluir proyectados.');
 actions(button('Volver a herramientas',infraMenu));
}
function startCut(a){
 if(!saveReshape||world.demo||a.reshapeAllowed===false)return;
 cancelAction();clearFocus();focusArea(a);view={...target};
 draft={tipo:'cut',zone:a,id:a.id,ps:[],revision:world.revision,baseRevision:a.revision||0};
 drawInfra(true);
}
const countLabels={capacidad:'Capacidad de animales',vivas:'Palmas vivas',muertas:'Palmas muertas',resiembras:'Resiembras'};
function reviewCut(){
 const d=draft;drawing=false;node.classList.remove('fi-building');
 panel('build','Dividir terreno',d.zone.name);
 try{if(d.ps.length!==2)throw Error('Marca dos puntos distintos para orientar el corte.');d.parts=window.GeoCampo.split(d.zone.polygon.map(world.toGeo),...d.ps.map(world.toGeo));d.preview=d.parts.map(p=>p.map(world.toScene))}
 catch(e){d.preview=null;text(e.message);actions(button('Ajustar corte',()=>drawInfra(false),'fi-main'));return}
 const makeName=(label,value)=>{const l=el('label',label),input=el('input');input.value=value;input.maxLength=100;l.append(input);body.append(l);return input};
 const nameA=makeName('A · '+fmt(window.GeoCampo.ha(d.parts[0]))+' ha',d.zone.name);
 const nameB=makeName('B · '+fmt(window.GeoCampo.ha(d.parts[1]))+' ha',d.zone.name+' B');
 const values={};for(const [k,v] of Object.entries(d.zone.counts||{}))if(v!=null&&v!==''){
  const l=el('label',countLabels[k]+' para B (total '+v+')'),input=el('input');input.type='number';input.value=0;input.min=0;input.max=v;input.step=1;l.append(input);body.append(l);values[k]=input;
 }
 text('A conserva la ficha e historial; B es una ficha nueva. Distribuye los conteos existentes. Los portones se mantienen o reasignan al lado correspondiente.');
 const save=button('Guardar división',()=>persistReshape({type:'split',id:d.id,other:crypto.randomUUID(),nombre:nameA.value,nombreB:nameB.value,cut:d.ps.map(world.toGeo),allocations:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Number(v.value)])),baseRevision:d.baseRevision,revision:d.revision},save),'fi-main');
 actions(save,button('Ajustar corte',()=>drawInfra(false)),button('Cancelar',()=>pickZone(d.zone)));
}
function startJoin(a){
 if(!saveReshape||world.demo||a.reshapeAllowed===false)return;
 cancelAction();clearFocus();draft={tipo:'join',zone:a,id:a.id,ps:[],revision:world.revision,baseRevision:a.revision||0};drawing=false;
 panel('build','Unir terrenos',a.name);
 const d=draft,G=window.GeoCampo,options=[];
 for(const b of world.zones.filter(z=>!z.onlyBorder&&z.id!==a.id&&z.use===a.use&&z.reshapeAllowed!==false)){
  try{options.push({b,ps:G.join(a.polygon.map(world.toGeo),b.polygon.map(world.toGeo))})}catch{}
 }
 if(!options.length){text('No hay terrenos libres del mismo uso con un lindero compartido.');actions(button('Volver al terreno',()=>pickZone(a)));return}
 const sel=el('select');for(const v of options)sel.add(new Option(v.b.name,v.b.id));sel.value=options[0].b.id;
 const label=el('label','Terreno vecino');label.append(sel);body.append(label);
 const name=el('input');name.value=a.name;name.maxLength=100;const l=el('label','Nombre del terreno unido');l.append(name);body.append(l);
 const summary=el('strong');body.append(summary);
 const preview=()=>{const v=options.find(x=>x.b.id===sel.value)||options[0];d.other=v.b;d.preview=[v.ps.map(world.toScene)];summary.textContent=fmt(G.ha(v.ps))+' ha unidas';};sel.onchange=preview;preview();
 text('A conserva sus registros; B se archiva con su historial. Portones interiores pierden el vínculo al lindero, pero no se eliminan. Los conteos desconocidos siguen sin estar confirmados.');
 const save=button('Unir y archivar',()=>persistReshape({type:'join',id:d.id,other:d.other.id,nombre:name.value,baseRevision:d.baseRevision,otherRevision:d.other.revision||0,revision:d.revision},save),'fi-main');
 actions(save,button('Cancelar',()=>pickZone(a)));
}
async function persistReshape(data,btn){
 const d=draft,scene=currentFarm,oldWorld=world,oldCamera={...view},g=world.toGeo([view.x,view.z]);
 btn.disabled=true;const caption=btn.textContent;btn.textContent='Guardando…';
 try{await saveReshape(scene,data);if(!node.open||world!==oldWorld)return;loadFarm(scene);restoreCamera(oldCamera,g,oldWorld);infraMenu();announce(data.type==='split'?'División guardada.':'Terrenos unidos e historial conservado.')}
 catch(e){if(node.open&&draft===d){btn.disabled=false;btn.textContent=caption;body.append(el('p',e.message||'No se pudo guardar.','fi-warn'))}}
}
function plotForm(a,quick=false){
 if(!world.demo&&!savePlot)return;
 cancelAction();clearFocus();
 const num=world.zones.filter(z=>!z.onlyBorder).length+1;
 draft={tipo:'plot',id:a?.id||crypto.randomUUID(),nombre:a?.name||'Potrero '+num,uso:a?.use||'pasto',ps:(a?.polygon||[]).map(q=>q.slice()),edit:!!a,baseRevision:a?.revision||0,revision:world.revision||0};
 selectedVertex=-1;drawing=false;hoverPoint=null;
 if(a){focusArea(a);if(quick)view={...target}}
 if(quick)drawInfra(false);else plotFields();
}
function plotFields(){
 const d=draft;if(!d)return;
 drawing=false;hoverPoint=null;node.classList.remove('fi-building');
 panel('build',d.edit?'Editar terreno':'Nuevo terreno',world.name);
 $('build').setAttribute('aria-pressed','true');
 const field=(label,input)=>{const l=el('label',label);l.append(input);body.append(l)};
 const name=el('input');name.maxLength=100;name.value=d.nombre;name.oninput=()=>d.nombre=name.value;field('Nombre',name);
 const use=el('select');for(const [k,v] of Object.entries(plotUses)){if(k==='palma'&&world.name==='El Sur')continue;use.add(new Option(v,k))}
 use.value=d.uso;use.onchange=()=>d.uso=use.value;field('Uso del terreno',use);
 const ps=d.ps.map(plotGeo()),G=window.GeoCampo,err=G.test(ps);
 metrics([['Superficie',fmt(G.ha(ps))+' ha'],['Perímetro',fmt(G.length(ps,true))+' m']]);
 if(err)body.append(el('p',err,'fi-warn'));
 text(world.demo?'Ensayo local, no modifica la finca.':'Se guarda en el mapa territorial y conserva las rotaciones y datos existentes al editar.');
 const save=button(world.demo?'Aplicar en la maqueta':'Guardar terreno',()=>persistPlot(save),'fi-main');save.disabled=!!err;
 actions(save);actions(button('Ajustar esquinas',()=>drawInfra(false)),button('Redibujar',()=>drawInfra(true)),button('Volver a construcción',infraMenu));
 if(d.edit&&!world.demo&&saveReshape){const a=world.zones.find(z=>z.id===d.id);if(a){const cut=button('Dividir',()=>startCut(a)),join=button('Unir',()=>startJoin(a));cut.disabled=join.disabled=a.reshapeAllowed===false;actions(cut,join);}}
}
async function persistPlot(btn){
 if(!draft||btn.disabled)return;
 const d=draft,scene=currentFarm,oldWorld=world,oldCamera={...view},G=window.GeoCampo;
 const ps=d.ps.map(plotGeo()),err=G.test(ps),name=d.nombre.trim();
 if(err||!name){announce(err||'Escribe el nombre del terreno.');return}
 btn.disabled=true;btn.textContent='Guardando…';
 try{
  if(world.demo){
   const existing=world.zones.filter(z=>z.id!==d.id&&!z.onlyBorder);
   if(existing.some(z=>G.overlap(ps,z.polygon.map(demoGeo))))throw Error('El terreno se superpone con otro. Ajusta las esquinas.');
   if(!G.contains(world.limite.map(demoGeo),ps))throw Error('Traza dentro de la maqueta.');
   const item={id:d.id,name,use:d.uso,polygon:d.ps.map(p=>p.slice()),area:G.ha(ps),state:'Ensayo',cows:[],available:true};
   demoPlots=[...demoPlots.filter(p=>p.id!==d.id),item];
  }else await savePlot(scene,{id:d.id,nombre:name,uso:d.uso,puntos:ps},{edit:d.edit,baseRevision:d.baseRevision});
  if(!node.open||currentFarm!==scene||world!==oldWorld)return;
  const geoCenter=!world.demo?world.toGeo([oldCamera.x,oldCamera.z]):null;
  loadFarm(scene);
  restoreCamera(oldCamera,geoCenter,oldWorld);infraMenu();
  announce(world.demo?'Terreno añadido al ensayo.':'Terreno guardado en el mapa de la finca.');
 }catch(e){if(node.open&&draft===d){btn.disabled=false;btn.textContent=world.demo?'Aplicar en la maqueta':'Guardar terreno';body.append(el('p',e.message||'No se pudo guardar.','fi-warn'));announce(e.message,6500)}}
}
function restoreCamera(oldCamera,geoCenter,oldWorld){
 if(!oldCamera)return;
 if(geoCenter&&world.toScene){const q=world.toScene(geoCenter);oldCamera.x=q[0];oldCamera.z=q[1];oldCamera.dist=clip(oldCamera.dist*world.scale/oldWorld.scale,2.6,overview().dist*1.45)}
 target={...oldCamera,home:false};view={...target};
}
function infraForm(a,k='camino',quick=false){
 const count=(world.infra||[]).filter(x=>x.tipo===k).length+1;
 selectedVertex=-1;
 draft={capacidadLitros:a?.capacidadLitros??'',diametroMm:a?.diametroMm??'',hilos:a?.hilos??'',alimentacion:a?.alimentacion||'sin_definir',accionamiento:a?.accionamiento||'manual',abierto:!!a?.abierto,paso:a?.paso||4,terrenoId:a?.terrenoId||'',corralId:a?.corralId||'',cercaId:a?.cercaId||'',legacyId:a?.legacyId||'',id:a?.id||crypto.randomUUID(),tipo:a?.tipo||k,nombre:a?.nombre||tipos()[k].label.split(' / ')[0]+' '+count,estado:a?.estado||'proyectado',
  ancho:a?.ancho||tipos()[k].ancho||0,notas:a?.notas||'',ps:(a?.ps||[]).map(p=>p.slice()),edit:!!a&&!a.legacyId,revision:world.revision||0,baseRevision:a?.revision||0};
 drawing=false;hoverPoint=null;node.classList.remove('fi-building');
 if(a?.corralId&&corralOf(draft))centerCorral(corralOf(draft));
 else if(a?.ps?.length){const p=a.ps[0];target={x:p[0],y:1,z:p[1],dist:min(overview().dist,a.tipo==='porton'?max(9,(a.paso||4)*world.scale*2):36),yaw:view.yaw,pitch:.82}}
 if(quick)drawInfra(true);else infraFields();
}
const minPoints=t=>({point:1,line:2,polygon:3}[t.geo]);
function infraMeasure(d){
 if(d.tipo==='plot'){const ps=d.ps.map(plotGeo());return fmt(window.GeoCampo.ha(ps))+' ha · '+fmt(window.GeoCampo.length(ps,true))+' m'}
 if(world.demo)return 'Ensayo visual';
 const ps=d.ps.map(world.toGeo),t=tipos()[d.tipo],g=window.GeoCampo;
 if(t.geo==='line'&&ps.length>1){const m=g.length(ps);return m>=1000?fmt(m/1000)+' km':fmt(m)+' m'}
 if(t.geo==='polygon'&&ps.length>2)return fmt(g.ha(ps))+' ha';
 return t.geo==='point'?'Ubicación':'—';
}
function infraFields(){
 if(!draft)return;
 if(draft.tipo==='plot'){plotFields();return}
 if(draft.tipo==='cut'){reviewCut();return}
 drawing=false;hoverPoint=null;node.classList.remove('fi-building');
 const d=draft,t=tipos()[d.tipo];
 panel('build',d.edit?'Editar infraestructura':'Revisar construcción',world.name);
 $('build').setAttribute('aria-pressed','true');
 const field=(label,input)=>{const l=el('label',label);l.append(input);body.append(l);return input};
 const select=el('select');for(const [k,v] of Object.entries(window.Territorio.infraTipos))select.add(new Option(v.label,k));
 select.value=d.tipo;select.disabled=d.edit||!!d.corralId;
 select.onchange=()=>{d.tipo=select.value;d.ps=[];d.ancho=tipos()[d.tipo].ancho||0;d.nombre=tipos()[d.tipo].label.split(' / ')[0]+' '+((world.infra||[]).filter(x=>x.tipo===d.tipo).length+1);drawInfra(true)};
 if(d.tipo!=='porton')field('Tipo',select);
 else{
  pop.dataset.mode='gate';
  if(d.corralId){const c=corralOf(d);text('Corraleja: '+(c?.nombre||'No disponible')+' · '+(gateEdge(d)?.name||'División no disponible'));}
  else{const owner=el('select');owner.add(new Option('Ubicación libre',''));
  for(const z of world.zones.filter(z=>!z.onlyBorder))owner.add(new Option(z.name,z.id));
  if(d.terrenoId&&!gateZone(d))owner.add(new Option('Terreno pendiente de reasignar',d.terrenoId));
  owner.value=d.terrenoId;
  owner.onchange=()=>{d.terrenoId=owner.value;if(d.ps.length){const q=gateSnap(d,d.ps[0]);d.ps=q?[q]:[]}infraFields()};
  field('Cerca del terreno',owner);}
  const gates=el('div',null,'fi-gate-switch');
  for(const [key,label] of [['manual','Manual'],['electrico','Eléctrico']]){
   const b=button(label,()=>{d.accionamiento=key;infraFields()});b.setAttribute('aria-pressed',String(d.accionamiento===key));gates.append(b);
  }
  body.append(gates);
  const width=el('input');width.type='number';width.min=1;width.max=20;width.step=.5;width.value=d.paso;
  width.oninput=()=>{d.paso=Number(width.value);if(d.ps.length&&d.paso>=1&&d.paso<=20){const q=gateSnap(d,d.ps[0]);if(q)d.ps=[q]}};
  field('Ancho de paso (m)',width);
  const open=button(d.abierto?'Marcar cerrado':'Marcar abierto',()=>{d.abierto=!d.abierto;infraFields()});
  actions(open,button('Mover portón',()=>drawInfra(false)));
  text(gateTitle(d)+' en el plano. Sin conexión al equipo físico.');
  if(d.legacyId)text('Guardar convierte la referencia anterior en un portón editable.');
 }
 const name=el('input');name.maxLength=100;name.placeholder=t.label;name.value=d.nombre;name.oninput=()=>d.nombre=name.value;field('Nombre',name);
 const status=el('select');for(const [k,v] of [['proyectado','Proyectado'],['existente','Existente']])status.add(new Option(v,k));status.value=d.estado;status.onchange=()=>d.estado=status.value;field('Estado',status);
 if(t.ancho){const width=el('input');width.type='number';width.min=t.min||1;width.max=t.max||40;width.step=.5;width.value=d.ancho||5;width.oninput=()=>d.ancho=Number(width.value);field('Ancho (m)',width)}
 const quantity=(prop,label,min,max,step=1)=>{const input=el('input');input.type='number';input.min=min;input.max=max;input.step=step;input.value=d[prop]??'';input.placeholder='Opcional';input.oninput=()=>d[prop]=input.value;field(label,input)};
 if(['tanque','bebedero'].includes(d.tipo))quantity('capacidadLitros','Capacidad (litros)',0,1000000000,.1);
 if(d.tipo==='tuberia')quantity('diametroMm','Diámetro registrado (mm)',1,2000,.1);
 if(d.tipo==='cerca_electrica')quantity('hilos','Número de hilos',1,30);
 if(d.tipo==='energizador'){const select=el('select');for(const [v,k] of [['sin_definir','Sin definir'],['red','Red eléctrica'],['autonoma','Autónomo (solar / batería)']])select.add(new Option(k,v));select.value=d.alimentacion;select.onchange=()=>d.alimentacion=select.value;field('Alimentación declarada',select)}
 if(serviceReturn){const context={...serviceReturn};actions(button('Volver a redes',()=>servicePanel(context.kind,context.includeProjected)))}
 const note=el('input');note.maxLength=500;note.placeholder='Opcional';note.value=d.notas;note.oninput=()=>d.notas=note.value;field('Notas',note);
 if(d.tipo!=='porton')metrics([['Puntos',String(d.ps.length)],['Medida',infraMeasure(d)]]);
 if(!world.demo&&world.limite.length&&d.ps.length>=minPoints(t)&&!window.Territorio.infraDentro(world.limite.map(world.toGeo),d.ps.map(world.toGeo),t.geo))body.append(el('p','Parte del trazo queda fuera del contorno de referencia. Se puede guardar.','fi-warn'));
 const save=button(world.demo?'Aplicar en la maqueta':'Guardar en finca',()=>persistInfra(false,save),'fi-main');
 save.disabled=d.ps.length<minPoints(t);actions(save);if(d.tipo==='porton')body.lastElementChild.classList.add('fi-save-gate');
 if(d.corralId){const c=corralOf(d);if(c)actions(button('Volver a corraleja',()=>corralDesigner(c,false)))}
 if(d.tipo==='corral'&&d.edit)actions(button('Diseñar corraleja',()=>corralDesigner(world.infra.find(a=>a.id===d.id)),'fi-main'));
 if(d.tipo==='porton'){const z=gateZone(d);actions(button('Herramientas',infraMenu),...(z?[button('Volver al terreno',()=>pickZone(z))]:[]))}
 else actions(button(d.ps.length?'Ajustar puntos':'Marcar en 3D',()=>drawInfra(false)),button('Redibujar',()=>drawInfra(true)),button('Volver a herramientas',infraMenu));
 if(d.edit)actions(button('Eliminar elemento',()=>{
  panel('build','¿Eliminar '+d.nombre+'?',world.name);text('Se quitará solo el elemento de infraestructura.');
  const remove=button('Confirmar eliminación',()=>persistInfra(true,remove));actions(remove,button('Cancelar',infraFields));
 }));
}
function drawRecord(){
 drawHistory.push(draft.ps.map(p=>p.slice()));if(drawHistory.length>100)drawHistory.shift();
}
function updateDraw(){
 if(!draft||!drawing)return;
 const t=tipos()[draft.tipo],count=$('build-count'),done=$('build-done'),undo=$('build-undo');
 if(count)count.textContent=draft.ps.length+' puntos · '+infraMeasure(draft);
 if(done)done.disabled=draft.ps.length<minPoints(t);
 if(undo)undo.disabled=!drawHistory.length;
 const rm=$('build-remove');if(rm)rm.disabled=selectedVertex<0;
}
function undoDraw(){if(drawHistory.length){draft.ps=drawHistory.pop();selectedVertex=-1;updateDraw()}}
function aerial(){
 if(!target||!view)return;
 target={...target,pitch:1.425,yaw:0,y:.25,home:false};view={...target};drawPan=true;freeDraw=false;if(W&&H)cam=orbitTick(.016);
}
function canPlace(p){
 if(!p||!p.every(Number.isFinite))return false;
 const c=corralOf(draft);if(c&&!inside(c.ps,p[0],p[1])&&M.margin(c.ps,p[0],p[1])>.00001)return false;
 if(world.demo)return inside(world.limite,p[0],p[1])||M.margin(world.limite,p[0],p[1])<.001;
 const b=world.workspace;
 if(b&&!inside(b,p[0],p[1])&&M.margin(b,p[0],p[1])>.001)return false;
 return window.GeoCampo.valid(world.toGeo(p));
}
function expandWorkspace(){
 if(world.demo)return;
 const b=M.bounds(world.workspace),cx=b.cx,cz=b.cz,x=b.w*.77,z=b.h*.77;
 if(max(b.w,b.h)>500){announce('Acércate a la zona para construir con precisión.');return}
 const plan={...world,workspace:[[cx-x,cz-z],[cx+x,cz-z],[cx+x,cz+z],[cx-x,cz+z]]};
 world=M.world(plan);labels();requestSatellite();announce('Área de trabajo ampliada. El lindero real no cambió.');
}
function snapAt(q,x,y){
 if(!q)return null;
 if(draft?.tipo==='porton')return gateSnap(draft,q);
 if(!snapVertices)return q;
 const services=M.serviceKinds(draft?.tipo);
 if(services.length){
  let best=q,d=14;
  for(const a of world.infra.filter(a=>a.id!==draft.id&&M.serviceKinds(a.tipo).some(k=>services.includes(k)))){
   const candidates=[...a.ps];if(tipos()[a.tipo].geo==='line')for(let i=1;i<a.ps.length;i++)candidates.push(M.serviceProjection(q,a.ps[i-1],a.ps[i]));
   for(const p of candidates){const [u,v,depth]=screen(pt(p,.02)),dist=hypot(u-x,v-y);if(depth>0&&dist<d){best=p.slice();d=dist}}
  }
  if(draft.tipo==='cerca_electrica')for(const z of world.zones.filter(z=>!z.onlyBorder))for(let i=0;i<z.polygon.length;i++){const p=M.serviceProjection(q,z.polygon[i],z.polygon[(i+1)%z.polygon.length]),[u,v,depth]=screen(pt(p,.02)),dist=hypot(u-x,v-y);if(depth>0&&dist<d){best=p;d=dist}}
  return best;
 }
 if(!['plot','camino','cerca'].includes(draft?.tipo))return q;
 let best=q,d=14;
 const candidates=[...world.zones.filter(z=>!z.onlyBorder&&z.id!==draft.id).flatMap(z=>z.polygon),...world.infra.filter(z=>z.id!==draft.id&&['camino','cerca'].includes(z.tipo)).flatMap(z=>z.ps)];
 for(const p of candidates){const [u,v,depth]=screen(pt(p,.02)),dist=hypot(u-x,v-y);if(depth>0&&dist<d){best=p.slice();d=dist}}
 const c=corralOf(draft);if(c&&draft.tipo==='cerca'){
  const hit=window.Territorio.gateOnEdge(c.ps,q,0),uv=hit&&screen(pt(hit.q,.02));
  if(uv&&uv[2]>0&&hypot(uv[0]-x,uv[1]-y)<d)best=hit.q;
 }
 return best;
}
function drawInfra(reset=false){
 if(!draft)return;
 draft.preview=null;
 if(!drawing){beforeDraw=draft.ps.map(p=>p.slice());drawHistory=[];selectedVertex=-1}
 if(reset){if(draft.ps.length)drawRecord();draft.ps=[];selectedVertex=-1}
 drawing=true;hoverPoint=null;node.classList.add('fi-building');aerial();
 panel('build',tipos()[draft.tipo].label,'Trazar sobre el terreno');pop.dataset.mode='draw';
 const t=tipos()[draft.tipo];
 const count=el('strong','');count.id='f3-build-count';body.append(count);
 text(draft.tipo==='cut'?'Marca dos puntos para orientar el corte; se extenderá hasta el lindero.':gateEdge(draft)?'Toca la cerca de '+gateEdge(draft).name+'. El portón se ajusta al tramo más cercano.':t.geo==='point'?'Toca para colocar. Arrastra el punto para corregir.':t.geo==='line'?'Haz clic para prolongar el trazado. Arrastra los puntos para ajustar.':'Marca las esquinas en orden. Arrastra para ajustar.');
 const undo=button('Deshacer',undoDraw);undo.id='f3-build-undo';
 const rm=button('Quitar punto',()=>{if(selectedVertex>=0){drawRecord();draft.ps.splice(selectedVertex,1);selectedVertex=-1;updateDraw()}});rm.id='f3-build-remove';
 const done=button('Revisar y guardar',infraFields,'fi-main');done.id='f3-build-done';actions(undo,rm,done);
 const moveBtn=button('Arrastrar: desplazar',()=>{freeDraw=false;drawPan=!drawPan;moveBtn.textContent=drawPan?'Arrastrar: desplazar':'Arrastrar: girar';announce(drawPan?'Arrastra para desplazar el plano.':'Arrastra para girar el paisaje.')});
 const snapBtn=button(M.serviceKinds(draft.tipo).length?'Ajustar a conexiones':'Ajustar a vértices',()=>{snapVertices=!snapVertices;snapBtn.setAttribute('aria-pressed',String(snapVertices))});snapBtn.setAttribute('aria-pressed',String(snapVertices));
 if(['plot','camino','cerca'].includes(draft.tipo)||M.serviceKinds(draft.tipo).length)actions(snapBtn);
 if(t.geo==='line'&&draft.tipo!=='cut'){const free=button('Trazar arrastrando',()=>{freeDraw=!freeDraw;free.setAttribute('aria-pressed',String(freeDraw));announce(freeDraw?'Arrastra sobre el terreno para dibujar.':'Toca para añadir puntos.')});free.setAttribute('aria-pressed','false');actions(free)}
 if(!world.demo)actions(button('Ampliar área de trabajo',expandWorkspace));
 actions(button('Vista aérea',()=>{aerial();moveBtn.textContent='Arrastrar: desplazar'}),moveBtn,button('Cancelar',()=>{
  draft.ps=beforeDraw||[];beforeDraw=null;drawing=false;hoverPoint=null;infraFields();
 }));
 updateDraw();
}
function groundAt(x,y){
 if(!cam)return null;
 const dir=sum(cam.fwd,sum(mul(cam.right,(x*2/W-1)*cam.tan*W/H),mul(cam.top,(1-y*2/H)*cam.tan)));
 if(dir[1]>=-.001)return null;
 const p=sum(cam.eye,mul(dir,-cam.eye[1]/dir[1]));return [p[0],p[2]];
}
function placeInfra(x,y){
 if(!draft||!drawing)return;
 const p=snapAt(groundAt(x,y),x,y),t=tipos()[draft.tipo];
 if(!canPlace(p)){announce(world.demo?'Marca dentro de La Ribera.':'Toca el suelo del área de trabajo. Puedes ampliar el plano desde el satélite.');return}
 if(t.geo==='point'){const q=gateSnap(draft,p);if(!q){announce('Reduce el ancho de paso en la ficha del portón.');return}drawRecord();draft.ps=[q];selectedVertex=0}
 else{
  const cap=draft.tipo==='plot'?600:draft.tipo==='cut'?2:200;if(draft.ps.length>=cap){announce('Máximo de '+cap+' puntos.');return}
  if(draft.ps.some(q=>hypot(p[0]-q[0],p[1]-q[1])<.00001)){announce('Ese punto ya está marcado.');return}
  drawRecord();draft.ps.push(p);selectedVertex=draft.ps.length-1;
 }
 hoverPoint=null;updateDraw();
}
async function persistInfra(remove,btn){
 if(!draft||btn.disabled)return;
 const d=draft,scene=currentFarm,wasDemo=world.demo,oldWorld=world,network=serviceReturn&&{...serviceReturn};
 btn.disabled=true;const original=btn.textContent;btn.textContent='Guardando…';
 try{
  if(!remove&&d.tipo==='porton'&&(d.terrenoId||d.corralId)){
   const q=gateSnap(d,d.ps[0]);
   if(!q||!gateEdge(d))throw Error('Revisa la cerca y el ancho del portón.');
   d.ps=[q];
  }
  if(wasDemo){
   const fake=([x,z])=>({lat:-z/(111195*.52),lng:x/(111195*.52)});
   if(remove){if(demoInfra.some(a=>a.corralId===d.id||a.cercaId===d.id))throw Error('Retira las instalaciones vinculadas primero.');demoInfra=demoInfra.filter(a=>a.id!==d.id);}
   else{
    const clean=window.Territorio.validarInfra({...d,puntos:d.ps.map(fake)},world.limite.map(fake),true);
    const c=corralOf(d);if(c&&!window.Territorio.infraDentro(c.ps.map(fake),d.ps.map(fake),tipos()[d.tipo].geo))throw Error('La instalación debe quedar dentro de la corraleja.');
    const item={...clean,ps:d.ps.map(p=>p.slice())};delete item.puntos;
    const next=d.edit?demoInfra.map(a=>a.id===d.id?item:a):[...demoInfra,item];
    window.Territorio.validarCorrales(next.map(a=>({...a,puntos:a.ps.map(fake)})),d.id);demoInfra=next;
   }
  }else{
   const data={capacidadLitros:d.capacidadLitros,diametroMm:d.diametroMm,hilos:d.hilos,alimentacion:d.alimentacion,accionamiento:d.accionamiento,terrenoId:d.terrenoId,corralId:d.corralId||'',cercaId:d.cercaId||'',paso:d.paso,abierto:d.abierto,id:d.id,tipo:d.tipo,nombre:d.nombre,estado:d.estado,ancho:d.ancho,notas:d.notas,puntos:d.ps.map(world.toGeo)};
   await saveInfra(scene,data,{remove,legacyId:d.legacyId,edit:d.edit,revision:d.revision,...(d.edit?{baseRevision:d.baseRevision}:{})});
  }
  if(!node.open||currentFarm!==scene||world!==oldWorld)return;
  const oldCamera=view&&{...view},geoCenter=!wasDemo&&oldCamera?oldWorld.toGeo([oldCamera.x,oldCamera.z]):null;
  loadFarm(scene);
  if(!wasDemo&&world.demo){announce('El elemento fue eliminado. Regresa al satélite para ubicar la finca.');return}
  if(oldCamera){
   if(geoCenter&&world.toScene){const q=world.toScene(geoCenter);oldCamera.x=q[0];oldCamera.z=q[1];oldCamera.dist=clip(oldCamera.dist*world.scale/oldWorld.scale,2.6,overview().dist*1.45)}
   target={...oldCamera,home:false};view={...target};
  }
  const savedGate=d.tipo==='porton'&&!remove&&world.infra.find(g=>g.id===d.id);
  if(d.corralId&&corralOf(d))corralDesigner(corralOf(d),false);
  else if(d.tipo==='corral'&&!remove)corralDesigner(world.infra.find(a=>a.id===d.id));
  else if(savedGate){dismiss();clearFocus();const [x,z]=savedGate.ps[0];target={x,y:.7,z,dist:clip(savedGate.paso*(world.demo?.52:world.scale)*2.5,9,overview().dist),yaw:atan2(1,2),pitch:.57,home:false};if(reduce)view={...target}}
  else if(network&&M.serviceKinds(d.tipo).length)servicePanel(M.serviceKinds(d.tipo).includes(network.kind)?network.kind:M.serviceKinds(d.tipo)[0],network.includeProjected||d.estado==='proyectado');
  else infraMenu();
  announce(remove?'Elemento eliminado.':wasDemo?'Elemento añadido al ensayo.':'Infraestructura guardada en la finca.');
 }catch(err){if(node.open&&draft===d){announce(err.message||'No se pudo guardar.',6500);body.append(el('p',err.message||'No se pudo guardar.','fi-warn'));btn.disabled=false;btn.textContent=original}}
}
function help(){
 if(mode==='help'){dismiss();return}
 if(story)cancelAction();
 panel('help','Cómo explorar','Controles');
 text('Arrastra para girar y cambiar la inclinación. Pellizca con dos dedos o usa la rueda para acercarte. Toca un terreno o un animal para ver su ficha.');
 text('En Pilotar, mueve la palanca y arrastra el paisaje para mirar. Sube y baja con las flechas. Con teclado usa WASD y Q/E.');
 text('Toca un potrero y elige Añadir portón. Puedes cambiar el tipo, la ubicación y el estado del portón desde su ficha 3D.');
 text('Construir permite dibujar caminos, cercas, corrales, ubicar bebederos y líneas eléctricas. Los cambios en La Ribera son solo ensayos.');
 text('La lupa busca por arete, chip, lote o terreno. El arreo es un ensayo visual sin cambios en Hato ni Rotación.');
 text(world.demo?'La Ribera es una finca ficticia. Dibuja potreros o caminos en Satélite para ver tu propio plano, sin marcar perímetro.':'El plano usa coordenadas guardadas y una base ilustrativa alrededor de los potreros. Las figuras, el fondo, las cercas, las alturas y la luz son ilustrativos. La asignación de animales depende de la rotación activa del lote.');
 actions(button('Entendido',dismiss,'fi-main'),button('Ver escenarios',scenes));
}
function toggleControls(){
 modeButton('tour',story?'stop':'play',story?'Finalizar recorrido':'Iniciar recorrido',story?'Detener':'Recorrido',!!story);
 modeButton('fly',fly?'stop':'dron',fly?'Aterrizar':'Pilotar dron virtual',fly?'Aterrizar':'Pilotar',!!fly);
 modeButton('drive',move?'volver':'ruta',move?'Salir del ensayo':'Simular arreo',move?'Regresar':'Arreo',!!move);
 $('flights').hidden=!fly;$('rail').hidden=!!fly;
 $('peek').hidden=!story&&!move;
 node.classList.toggle('fi-fly',!!fly);mapControls();
}
function cancelAction(){
 if(story){setHour(story.hour);story=null}
 if(fly||move){target=overview();fly=null;move=null}
 $('peek').replaceChildren();keys.clear();stickEnd();lift=0;toggleControls();announce('');
}
function showPeek(heading,detail){
 const wrap=$('peek');wrap.replaceChildren(el('small',heading),el('strong',detail),el('div',null,'fi-line'));
}
function simulate(a){
 if(move){centerView();return}
 cancelAction();clearFocus();
 const origins=world.zones.filter(q=>q.cows.length>0&&q.use==='pasto');
 const targets=world.zones.filter(q=>q.use==='pasto'&&q.available&&!q.cows.length||world.demo&&q.id==='cedro');
 panel('move','Ensayar arreo','Simulación · Sin guardado');
 if(!origins.length||!targets.length){
  text(!origins.length?'Necesitas un potrero en pastoreo con animales asociados al lote.':'Se necesita otro potrero libre, sin descanso ni mantenimiento.');
  actions(button('Probar con el ejemplo',()=>{loadFarm('demo');simulate()},'fi-main'),button('Ver satélite',()=>back()));return;
 }
 const choose=(title,list,id)=>{
  const l=el('label',title),s=el('select');s.setAttribute('aria-label',title);
  list.forEach(i=>s.add(new Option(i.name,i.id)));s.value=id||list[0]?.id||'';
  l.append(s);body.append(l);return s;
 };
 const from=choose('Origen',origins,a?.id),to=choose('Destino',targets);
 const summary=el('div');body.append(summary);
 const start=button('Ver arreo',()=>runMove(origins.find(q=>q.id===from.value),targets.find(q=>q.id===to.value)),'fi-main');
 const preview=()=>{
  const a=origins.find(q=>q.id===from.value),b=targets.find(q=>q.id===to.value),kg=mass(a.cows);
  const load=kg&&b.area?fmt(kg/b.area)+' kg/ha':'peso incompleto';
  const gap=b.cap==null?null:Number(b.cap)-a.cows.length;
  const msg=gap==null?'Sin capacidad definida':gap<0?'Excede la capacidad por '+(-gap):'Quedarían '+gap+' cupos libres';
  summary.replaceChildren(el('p',a.cows.length+' animales · '+load+'. '+msg+'.',gap<0?'fi-warn':''));
  routePreview=world.demo?null:M.routePlan(world,a,b);
  start.disabled=!world.demo&&!routePreview?.ok;
  if(routePreview)summary.append(el('p',routePreview.ok?'Ruta · '+measureLabel(routePreview.meters)+' · '+routePreview.gates.length+' portones abiertos':routePreview.message,routePreview.ok?'':'fi-warn'));
 };
 from.onchange=to.onchange=preview;preview();
 text(world.demo?'Demostración ficticia, sin guardado.':'Solo caminos existentes y portones abiertos registrados. Las cercas y linderos son restricciones del plano; confirma su estado físico antes de arrear. El ensayo no guarda traslados.');
 actions(start);
}
function runMove(a,b){
 const route=world.demo?null:M.routePlan(world,a,b);if(route&&!route.ok){announce(route.message);return}
 dismiss();const routes=new Map(),rand=seeded(88223);
 const movers=world.herd.filter(c=>c.zone===a);if(!movers.length){announce('Este lote supera la cantidad de figuras que caben en el visor. Consulta su ficha en Satélite.');return}
 for(const cow of movers){
  const end=[...b.mid];
  for(let j=0;j<30;j++){
   const x=b.mid[0]+(rand()-.5)*b.width*.72,z=b.mid[1]+(rand()-.5)*b.height*.72;
   if(inside(b.polygon,x,z)&&M.margin(b.polygon,x,z)>1.83&&(!world.demo||x<34&&x>8)){end[0]=x;end[1]=z;break}
  }
  const across=17+(rand()-.5)*3.4;
  if(route&&!route.clear([cow.x,cow.z],a.mid))continue;
  if(route&&!route.clear(b.mid,end))end.splice(0,2,...b.mid);
  const path=world.demo?[[cow.x,cow.z],[-7,across],[2,across],end]:[[cow.x,cow.z],...route.path,end];
  const lengths=path.slice(1).map(([x,z],i)=>hypot(x-path[i][0],z-path[i][1]));
  function pos(q){
   let d=q*lengths.reduce((s,l)=>s+l,0);
   for(let i=0;i<lengths.length;i++){
    const l=lengths[i];
    if(d<=l){const t=l?clip(d/l):1;return [mix(path[i][0],path[i+1][0],t),mix(path[i][1],path[i+1][1],t)]}
    d-=l;
   }
   return end;
  }
  routes.set(cow,{delay:cow.idx/max(1,movers.length-1),pos});
 }
 if(!routes.size){announce('No se puede acercar la muestra de animales a la ruta sin cruzar un lindero.');return}
 const span=hypot(a.mid[0]-b.mid[0],a.mid[1]-b.mid[1]);
 target={...overview(),home:false,x:(a.mid[0]+b.mid[0])/2,z:(a.mid[1]+b.mid[1])/2,yaw:world.demo?.03:.21,pitch:.69,dist:min(overview().dist,max(40,span*1.65,(span+37)*.65/(W/H*fov())))};
 move={routes,a,b,path:route?.path,progress:0,elapsed:0,follow:!reduce,wide:target.dist};toggleControls();
 showPeek('Ensayo  ·  '+a.cows.length+' animales'+(routes.size<a.cows.length?' · Muestra visual':''),a.name+'   →   '+b.name);
}
// Acercar la cámara al grupo que cruza y abrir el encuadre al llegar.
function followHerd(){
 const {a,b,routes,progress:p,wide}=move;
 let x=0,z=0,scale=0;
 for(const {obj} of routes.keys()){x+=obj.x;z+=obj.z;scale=max(scale,obj.size)}
 x/=routes.size;z/=routes.size;
 const enter=smooth(clip((p-.02)/.33)),exit=smooth(clip((p-.70)/.3)),close=enter*(1-exit);
 const yaw=-atan2(b.mid[1]-a.mid[1],b.mid[0]-a.mid[0]);
 const size=max(.32,scale),near=size*(portrait()?29:21);
 target.x=x;target.z=z;target.y=size*1.17;
 target.dist=min(wide,mix(size*(portrait()?58:42),near,close));
 target.pitch=mix(.58,.214,close);
 target.yaw=yaw-.52+.89*p;
}
function startTour(){
 if(story){centerView();return}
 cancelAction();dismiss();clearFocus();
 const home=overview(),steps=[],extra=portrait()?1.27:1;
 const add=(title,desc,x,y,z,dist,yaw,pitch,h)=>steps.push({title,desc,x,y,z,dist:dist*extra,yaw,pitch,h});
 if(world.demo){
  add('La Vaquera','El molino y los silos',-16,3.6,-12.5,42,.54,.29,14.7);
  add('La Vega','12 animales · Lote Levante',-22,2.25,12,26,-.36,.18,14.25);
  add('El Palmar','Hileras de palma aceitera',11,4,-13,29,1.27,.25,16.55);
  add('La Laguna','Última luz sobre la finca',-36,1.35,-14,36,1.11,.18,17.55);
  add('La Ribera','Se encienden las luces',-9,2,1,90,.17,.485,20.25);
 }else{
  const zones=world.zones.slice(0,7);
  zones.forEach((a,i)=>add(a.name,a.state+' · '+fmt(a.area)+' ha',a.mid[0],a.use==='palma'?3:1,a.mid[1],max(16,min(87,max(a.width,a.height)*1.19)),i*.93-.4,i%2?.48:.335,13.7+i*.54));
 }
 steps.push({...home,title:world.name,desc:'Vista completa',h:hour});
 story={steps,idx:-1,elapsed:0,hour,from:{...view,h:hour}};toggleControls();
}
function tourTick(dt){
 story.elapsed+=dt;
 const len=6.1,i=floor(story.elapsed/len);
 if(i>=story.steps.length){centerView();return}
 const key=story.steps[i];
 if(i!==story.idx){
  story.idx=i;story.from={...view,h:hour};
  showPeek(String(i+1).padStart(2,'0')+' / '+String(story.steps.length).padStart(2,'0')+'  ·  '+key.title,key.desc);
 }
 const f=story.elapsed/len-i,u=smooth(clip(f/.49)),from=story.from;
 for(const k of ['x','y','z','dist','pitch'])view[k]=mix(from[k],key[k],u);
 view.yaw=mix(from.yaw,angle(from.yaw,key.yaw+(f-.49)*.44),u);
 target={...view,home:false};const h=mix(from.h,key.h,u);
 if(abs(h-hour)>.007)setHour(h);
 $('peek').lastChild.style.transform='scaleX('+f+')';
}

function stickEnd(){
 joyPos=[0,0];joy.firstElementChild.style.transform='translate(0,0)';
}
function stick(ev){
 const r=joy.getBoundingClientRect(),x=ev.clientX-r.left-r.width/2,y=ev.clientY-r.top-r.height/2;
 const d=max(r.width*.32,hypot(x,y));
 joyPos=[x/d,y/d];joy.firstElementChild.style.transform='translate('+joyPos[0]*30+'px,'+joyPos[1]*30+'px)';
}
joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);stick(e)};
joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))stick(e)};
joy.onlostpointercapture=stickEnd;
for(const [id,sign] of [['up',1],['down',-1]]){
 const b=$(id);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);lift=sign};
 b.onlostpointercapture=()=>{lift=0};
 b.onclick=e=>{if(fly&&e.detail===0)fly.h=clip(fly.h+3*sign,2.5,68)};
}
function startFlight(a){
 if(fly){centerView();return}
 cancelAction();clearFocus();dismiss();
 const p=a?.mid||world.zones[0]?.mid||[0,0];
 fly={x:clip(p[0]+5,-53,53),z:clip(p[1]+23,-53,53),h:12,yaw:.21,pitch:.322,vx:0,vz:0};
 toggleControls();announce('Palanca para volar · Arrastra para mirar · Flechas para subir y bajar',4500);
}
const dir=(a,b)=>[-sin(a)*cos(b),-sin(b),-cos(a)*cos(b)];
const pushed=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
function flightTick(dt){
 const f=fly,dx=clip(joyPos[0]+pushed('d','a'),-1,1),dz=clip(joyPos[1]+pushed('s','w'),-1,1);
 f.yaw-=pushed('arrowright','arrowleft')*dt*1.22;
 f.pitch=clip(f.pitch+dt*pushed('arrowdown','arrowup'),-.31,1.5);
 const v=clip(f.h*.95,8,24);
 f.vx=approach(f.vx,v*(dx*cos(f.yaw)+dz*sin(f.yaw)),dt*5.1);
 f.vz=approach(f.vz,v*(-dx*sin(f.yaw)+dz*cos(f.yaw)),dt*5.1);
 f.x=clip(f.x+f.vx*dt,-65,65);f.z=clip(f.z+f.vz*dt,-65,65);
 let lower=2.5;
 if(world.demo){
  const near=(x,z,w,h,top)=>mix(2.5,top,smooth(clip(1-max(abs(f.x-x)-w,abs(f.z-z)-h)/6)));
  lower=max(lower,near(-16,-14,6.5,9,15.8),near(-19.7,-24,5.8,2.6,12),near(-7.67,-5.65,4,2,16.3),near(23,-16,22,15,9.1));
 }
 f.h=clip(f.h+(lift+pushed('e','q'))*dt*12,lower,68);
 const mm=mini.getContext('2d');
 mm.setTransform(1,0,0,1,0,0);mm.clearRect(0,0,272,204);
 mm.setTransform(1.93,0,0,1.55,136,102);mm.lineWidth=1.3;
 for(const a of world.zones){
  mm.fillStyle=a.use==='palma'?'#4b8854':a.use==='infra'?'#b99e7b':'#799d60';mm.strokeStyle='#fbf4cc';
  mm.beginPath();a.polygon.forEach(([x,z])=>mm.lineTo(x,z));mm.closePath();mm.fill();mm.stroke();
 }
 mm.translate(f.x,f.z);mm.rotate(f.yaw);
 mm.fillStyle='#ffe890';mm.strokeStyle='#062b33';mm.beginPath();mm.moveTo(0,-7);mm.lineTo(5,5);mm.lineTo(0,3);mm.lineTo(-5,5);mm.closePath();mm.fill();mm.stroke();
 return camera([f.x,f.h,f.z],dir(f.yaw,f.pitch),W/H,.543);
}
function orbitTick(dt){
 if(story)tourTick(dt);
 else{
  if(keys.size){
   target.home=false;
   target.yaw+=pushed('arrowright','arrowleft')*dt;
   target.pitch=clip(target.pitch+pushed('arrowup','arrowdown')*dt,.12,1.485);
  }
  const speed=reduce?1000:touch?24:4.8;
  for(const k of ['x','y','z','dist','pitch'])view[k]=approach(view[k],target[k],speed*dt);
  view.yaw=approach(view.yaw,angle(view.yaw,target.yaw),dt*speed);
 }
 const f=dir(view.yaw,view.pitch),eye=sub([view.x,view.y,view.z],mul(f,view.dist));
 eye[1]=max(2.3,eye[1]);return camera(eye,f,W/H,fov());
}
function interrupt(){
 if(move)move.follow=false;
 if(story){target={...view,home:false};cancelAction()}
 if(target)target.home=false;
}
function zoom(factor){
 interrupt();
 if(fly)fly.h=clip(fly.h*factor,2.5,68);
 else target.dist=clip(target.dist*factor,drawing?2.6:6,overview().dist*1.45);
}
function pinDistance(){
 const [a,b]=[...activePointers.values()];return max(1,hypot(a[0]-b[0],a[1]-b[1]));
}
function vertexAt(x,y){
 if(!draft||!cam)return -1;
 let best=-1,dist=20;
 draft.ps.forEach((p,i)=>{const [u,v,z]=screen(pt(p,.015)),d=hypot(u-x,v-y);if(z>.1&&d<dist){best=i;dist=d}});
 return best;
}
canvas.onpointerdown=e=>{
 if(!cam||!world)return;
 e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
 activePointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(activePointers.size===1){
  const r=canvas.getBoundingClientRect();
  const vertex=drawing?vertexAt(e.clientX-r.left,e.clientY-r.top):-1;
  touch={x:e.clientX,y:e.clientY,moved:false,vertex,recorded:false};
  if(drawing){selectedVertex=vertex;updateDraw()}
 }else if(touch){touch.d=pinDistance();touch.moved=true;touch.vertex=-1;hoverPoint=null}
};
canvas.onpointermove=e=>{
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 if(drawing&&activePointers.size===0){const q=groundAt(px,py);hoverPoint=canPlace(q)?snapAt(q,px,py):null;return}
 if(!touch||!activePointers.has(e.pointerId))return;
 const [x,y]=activePointers.get(e.pointerId);activePointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(activePointers.size>=2){const d=pinDistance();zoom(touch.d/d);touch.d=d;return}
 if(hypot(touch.x-e.clientX,touch.y-e.clientY)<4&&!touch.moved)return;
 interrupt();touch.moved=true;hoverPoint=null;
 if(drawing&&touch.vertex>=0){
  const q=snapAt(groundAt(px,py),px,py);
  if(canPlace(q)){if(!touch.recorded){drawRecord();touch.recorded=true}draft.ps[touch.vertex]=q;updateDraw()}
  return;
 }
 if(drawing&&freeDraw&&tipos()[draft.tipo].geo==='line'){
  const q=snapAt(groundAt(px,py),px,py),last=draft.ps.at(-1);
  if(canPlace(q)&&draft.ps.length<200&&(!last||hypot(q[0]-last[0],q[1]-last[1])>max(.12,(world.demo?.16:4*world.scale)))){
   if(!touch.recorded){drawRecord();touch.recorded=true;const first=groundAt(touch.x-r.left,touch.y-r.top);if(!last&&canPlace(first)&&hypot(q[0]-first[0],q[1]-first[1])>.01)draft.ps.push(first)}
   draft.ps.push(q);updateDraw();
  }
  return;
 }
 if(drawing&&drawPan||!drawing&&navPan&&!fly){
  const a=groundAt(x-r.left,y-r.top),b=groundAt(px,py);
  if(a&&b){const bnd=M.bounds(world.workspace||world.limite);target.x=clip(target.x+a[0]-b[0],bnd.x-10,bnd.x+bnd.w+10);target.z=clip(target.z+a[1]-b[1],bnd.z-10,bnd.z+bnd.h+10)}
  return;
 }
 const d=fly||target;
 d.yaw+=(e.clientX-x)*(fly?.005:-.007);
 d.pitch=clip(d.pitch+(e.clientY-y)*(fly?-.004:.005),fly?-.31:.12,1.49);
};
canvas.onpointerleave=()=>{hoverPoint=null};
function pointerEnd(e){
 if(!activePointers.has(e.pointerId))return;
 activePointers.delete(e.pointerId);if(activePointers.size)return;
 const tap=touch&&!touch.moved&&e.type==='pointerup',vertex=touch?.vertex;
 touch=null;if(!tap)return;
 if(['time','search','help','scenes','move'].includes(mode)){dismiss();return}
 if(move||story||fly)return;
 const r=canvas.getBoundingClientRect();if(mode==='build'&&drawing){if(!(vertex>=0))placeInfra(e.clientX-r.left,e.clientY-r.top);return}pick(e.clientX-r.left,e.clientY-r.top,mode==='build');
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=pointerEnd;
canvas.addEventListener('wheel',e=>{if(!world)return;e.preventDefault();zoom(Math.exp(clip(e.deltaY,-135,135)*.0025))},{passive:false});
canvas.oncontextmenu=e=>e.preventDefault();
node.addEventListener('keydown',e=>{
 if(!world||['INPUT','SELECT'].includes(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(drawing&&e.target===canvas){if(k==='enter'&&draft.ps.length>=minPoints(tipos()[draft.tipo])){e.preventDefault();infraFields();return}if(k==='backspace'||k==='z'){e.preventDefault();undoDraw();return}}
 if(k.startsWith('arrow')||fly&&['a','w','s','d','q','e'].includes(k)){e.preventDefault();keys.add(k);interrupt()}
 if(k==='+'||k==='=')zoom(.8);if(k==='-')zoom(1.25);
});
node.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();stickEnd();lift=0});
function screen(p){
 const [x,y,d]=cam.project(p);return [(1+x)*W/2,(1-y)*H/2,d];
}
function pick(x,y,editing=false){
 let closest=null,dist=Infinity;
 for(const a of editing?[]:world.herd){
  const o=a.obj,[u,v,d]=screen([o.x,1.24*o.size,o.z]);if(d<.1)continue;
  const len=hypot(x-u,y-v);
  if(len<max(8,H*.686*o.size/(d*cam.tan))&&len<dist){dist=len;closest=a}
 }
 if(closest){findAnimal(closest.cow,closest.zone);return}
 const dir=sum(cam.fwd,sum(mul(cam.right,(x*2/W-1)*cam.tan*W/H),mul(cam.top,(1-y*2/H)*cam.tan)));
 if(dir[1]>=0)return;
 const p=sum(cam.eye,mul(dir,-cam.eye[1]/dir[1]));
 let bestInfra=null,bestDist=14;
 for(const a of [...world.infra,...oldGates()]){
  const vs=a.ps.map(q=>screen(pt(q,.15)));
  const distTo=v=>hypot(v[0]-x,v[1]-y);
  const t=tipos()[a.tipo],len=t.geo==='polygon'?vs.length:vs.length-1;
  let d=min(...vs.map(distTo));
  for(let i=0;i<len;i++){
   const u=vs[i],v=vs[(i+1)%vs.length];if(u[2]<.1||v[2]<.1)continue;
   const dx=v[0]-u[0],dy=v[1]-u[1],k=clip(((x-u[0])*dx+(y-u[1])*dy)/(dx*dx+dy*dy||1));
   d=min(d,hypot(x-u[0]-dx*k,y-u[1]-dy*k));
  }
  if(t.geo==='polygon'&&inside(a.ps,p[0],p[2]))d=min(d,8);
  if(d<bestDist){bestDist=d;bestInfra=a}
 }
 if(bestInfra){infraMenu();infraForm(bestInfra);return}
 const a=world.zones.find(a=>inside(a.polygon,p[0],p[2]));
 if(a)pickZone(a);else if(focus)centerView();
}
function labels(){
 $('pins').replaceChildren();stageLabels=[];
 for(const a of world.zones.slice(0,80)){
  const b=button('',()=>pickZone(a),'fi-tag');
  const t=el('strong',a.name);
  b.append(t,el('small',a.cows.length?a.cows.length+' animales':a.state));
  b.style.setProperty('--spot',a.key==='alerta'?'#ff8a6d':a.use==='palma'?'#ffcc72':a.use==='reserva'?'#64e7f8':a.use==='infra'?'#ffc69a':'#b8f77c');
  b.hidden=true;$('pins').append(b);
  const y=a.use==='infra'?11:a.use==='palma'?6.9:1.2;
  stageLabels.push({b,p:pt(a.mid,y),a});
 }
 for(const a of (world.infra||[]).slice(0,100)){
  const b=button('',()=>{infraMenu();infraForm(a)},'fi-tag');
  b.append(el('strong',a.nombre),el('small',(a.tipo==='porton'?gateTitle(a):tipos()[a.tipo].label)+' · '+(a.estado==='existente'?'Existente':'Proyectado')));b.style.setProperty('--spot',a.estado==='existente'?'#60dcb1':'#ffcf77');
  b.hidden=true;$('pins').append(b);stageLabels.push({b,p:pt(a.ps[Math.floor((a.ps.length-1)/2)],3)});
 }
 for(const mark of world.refs.slice(0,40)){
  const b=button('',()=>{cancelAction();clearFocus();if(mark.tipo==='Portón'&&mark.id){infraForm(oldGates().find(g=>g.id===mark.id));return}dismiss();target={x:mark.p[0],z:mark.p[1],y:1,dist:20,yaw:view.yaw,pitch:.565};announce(mark.tipo+' · '+mark.nombre)},'fi-tag');
  b.append(el('strong',mark.nombre),el('small',mark.tipo));b.hidden=true;$('pins').append(b);
  stageLabels.push({b,p:pt(mark.p,4)});
 }
}
function labelTick(){
 const used=[],show=showTags&&!story&&!move&&!fly&&!focus&&!mode;
 for(const {b,p,a} of stageLabels){
  if(!show){b.hidden=true;continue}
  const [x,y,d]=screen(p);
  const w=small()?85:129,h=small()?38:53;
  if(d<2||x<w*.5||x>W-w*.5-9||y<113||y>H-92||used.some(q=>abs(q[0]-x)<w&&abs(q[1]-y)<h)){
   b.hidden=true;continue;
  }
  b.hidden=false;b.style.transform='translate3d('+round(x)+'px,'+round(y)+'px,0) translate(-50%,-100%)';used.push([x,y]);
 }
}
function halo(x,y,r,c){
 if(!Number.isFinite(r)||x< -r||x>W+r||y< -r||y>H+r||r<.4)return;
 const g=pen.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(255,173,45,0)');
 pen.fillStyle=g;pen.fillRect(x-r,y-r,r*2,r*2);
}
function highlight(a,t,color){
 const points=a.polygon.map(p=>screen(pt(p,.28)));
 if(points.some(p=>p[2]<.24))return;
 pen.beginPath();for(const [x,y] of points)pen.lineTo(x,y);
 pen.closePath();pen.strokeStyle=color;pen.lineWidth=2.6;pen.lineJoin='round';pen.shadowBlur=9;pen.shadowColor=color;pen.stroke();
 pen.setLineDash([7,14]);pen.lineDashOffset=-t*21;pen.strokeStyle='#ffffff';pen.lineWidth=1.3;pen.stroke();pen.setLineDash([]);pen.shadowBlur=0;
}
function metricOverlay(){
 const info=$('scale'),label=$('scale-label'),bar=$('scale-bar'),gridLabel=$('grid-label');
 if(!cam||fly||story){info.hidden=true;return}
 const a=groundAt(W*.72,H*.76),b=groundAt(W*.72+100,H*.76);
 if(!a||!b){info.hidden=true;return}
 const meters=window.GeoCampo.meters(plotGeo()(a),plotGeo()(b));
 if(!Number.isFinite(meters)||meters<=0){info.hidden=true;return}
 const step=gridStep(meters*.65);
 info.hidden=false;label.textContent=measureLabel(step);bar.style.width=clip(step/meters*100,15,185)+'px';
 gridLabel.textContent='';
 if(!gridVisible())return;
 const bounds=M.bounds(world.workspace||world.limite),p=metricScale();
 const u=groundAt(W*.5,H*.5),v=groundAt(W*.5+75,H*.5);
 if(!u||!v||!p)return;
 const spacing=gridStep(hypot(v[0]-u[0],v[1]-u[1])/p),raw=spacing*p;
 const corners=[[0,0],[W,0],[W,H],[0,H]].map(([x,y])=>groundAt(x,y)).filter(Boolean);
 const c=corners.length===4?M.bounds(corners):bounds;
 const l=max(bounds.x,c.x),r=min(bounds.x+bounds.w,c.x+c.w),t=max(bounds.z,c.z),d=min(bounds.z+bounds.h,c.z+c.h);
 if(r<l||d<t)return;
 const stepWorld=max(raw,gridStep(max(r-l,d-t)/p/36)*p);
 gridLabel.textContent='Cuadrícula '+measureLabel(stepWorld/p);
 pen.save();pen.lineWidth=1;
 let count=0;
 const line=(a,b,major)=>{const A=screen(pt(a,.019)),B=screen(pt(b,.019));if(A[2]>.1&&B[2]>.1){pen.strokeStyle=major?'#e9f2d078':'#e1ebd13a';pen.beginPath();pen.moveTo(A[0],A[1]);pen.lineTo(B[0],B[1]);pen.stroke()}};
 for(let i=Math.ceil(l/stepWorld);i*stepWorld<=r&&count<80;i++,count++)line([i*stepWorld,t],[i*stepWorld,d],i%5===0);
 for(let i=Math.ceil(t/stepWorld);i*stepWorld<=d&&count<160;i++,count++)line([l,i*stepWorld],[r,i*stepWorld],i%5===0);
 pen.restore();
}
function infrastructureOverlay(){
 if((!planVisible()&&mode!=='services')||fly||story)return;
 pen.save();pen.lineCap='round';pen.lineJoin='round';
 for(const a of [...world.infra,...oldGates()]){
  if(draft?.id===a.id||serviceResult&&!serviceResult.items.includes(a))continue;
  const t=tipos()[a.tipo],pts=a.ps.map(q=>screen(pt(q,.08))),planned=a.estado!=='existente';
  if(!pts.length||pts.some(p=>p[2]<.1))continue;
  const state=serviceResult?.status.get(a.id);const color=serviceResult?['source','connected','autonomous'].includes(state)?serviceReturn.kind==='agua'?'#65d8ff':'#8af2a6':'#ffc46e':planned?'#ffd079':'#65e0b3';
  pen.setLineDash(planned?[8,6]:[]);pen.lineWidth=serviceResult?4:2.4;pen.strokeStyle=color;pen.fillStyle=color;
  pen.shadowColor='#0d3235';pen.shadowBlur=3;
  if(t.geo==='point'){const [x,y]=pts[0];if(x<0||y<0||x>W||y>H)continue;pen.beginPath();pen.arc(x,y,7,0,TAU);pen.stroke();pen.setLineDash([]);pen.beginPath();pen.arc(x,y,2.5,0,TAU);pen.fill()}
  else{pen.beginPath();pts.forEach(([x,y],i)=>i?pen.lineTo(x,y):pen.moveTo(x,y));if(t.geo==='polygon')pen.closePath();pen.stroke()}
 }
 pen.restore();
}
function effects(t){
 pen.clearRect(0,0,W,H);
 metricOverlay();infrastructureOverlay();
 const night=1-M.daylight(hour).env[0];
 if(night>.01){
  pen.globalCompositeOperation='lighter';pen.globalAlpha=night;
  for(const l of world.lights){
   const [x,y,d]=screen(l.p);
   if(d>2)halo(x,y,min(100,l.h*H*1.3/(cam.tan*d)),'rgba(255,180,64,.59)');
  }
  for(let i=0;i<(world.demo?82:0);i++){
   const [x,y,d]=screen([43*sin(i*13.168)+sin(t+i),1.43+sin(i+t*.67),29*cos(i*4.66)+cos(t*.42+i)]);
   if(d>2)halo(x,y,(2+sin(t*1.76+i))*clip(133/d,1,3),'#ffed69');
  }
  pen.globalCompositeOperation='source-over';pen.globalAlpha=1;
 }
 if(look){
  const o=look.obj,ps=[];
  for(let i=0;i<=42;i++){const a=i*TAU/42;ps.push([o.x+2.31*o.size*cos(a),o.z+2.31*o.size*sin(a)])}
  highlight({polygon:ps},t,'#ffda65');
 }else if(focus)highlight(focus,t,'#d4ff74');
 if((routePreview?.ok||move?.path)&&cam){
  const pts=(move?.path||routePreview.path).map(p=>screen(pt(p,.025)));
  if(pts.every(p=>p[2]>.1)){pen.save();pen.strokeStyle='#4be7be';pen.lineWidth=4;pen.lineJoin='round';pen.setLineDash([9,5]);pen.beginPath();pts.forEach(([x,y],i)=>i?pen.lineTo(x,y):pen.moveTo(x,y));pen.stroke();pen.restore()}
 }
 if(move){
  highlight(move.b,t,'#c6fd89');
  const p=screen(pt(move.a.mid,2)),q=screen(pt(move.b.mid,2));
  if(!move.path&&(!move.follow||move.progress<.13||move.progress>.87)&&p[2]>0&&q[2]>0){
   pen.beginPath();pen.moveTo(...p.slice(0,2));pen.quadraticCurveTo((p[0]+q[0])/2,(p[1]+q[1])/2-abs(p[0]-q[0])*.28,...q.slice(0,2));
   pen.strokeStyle='#fff6c8';pen.lineWidth=2.25;pen.setLineDash([6,8]);pen.lineDashOffset=-t*33;pen.stroke();pen.setLineDash([]);
  }
 }
 if(mode==='build'&&draft){
  if(draft.preview){draft.preview.forEach((p,i)=>highlight({polygon:p},t,i?'#ffb976':'#87f0c3'))}
  const zone=gateZone(draft),c=corralOf(draft);
  if(zone||c)highlight(zone||{polygon:c.ps},running,'#c7ff7c');
  if(draft.tipo==='porton'&&(hoverPoint||draft.ps.length)){
   const q=hoverPoint||draft.ps[0],width=draft.paso*(world.demo?.52:world.scale);
   const targetEdge=gateEdge(draft),edge=targetEdge&&window.Territorio.gateOnEdge(targetEdge.polygon,q,width,targetEdge.closed);
   const u=edge?.u??1,v=edge?.v??0,w=(world.demo?max(1.35,width):width)/2;
   const a=screen([q[0]-u*w,world.demo?.3:.015,q[1]-v*w]),b=screen([q[0]+u*w,world.demo?.3:.015,q[1]+v*w]);
   if(a[2]>0&&b[2]>0&&Number.isFinite(w)){
    pen.save();pen.strokeStyle=draft.accionamiento==='electrico'?'#65f4fb':'#ffce74';pen.lineWidth=7;
    pen.beginPath();pen.moveTo(a[0],a[1]);pen.lineTo(b[0],b[1]);pen.stroke();
    pen.fillStyle='#10313b';pen.fillRect((a[0]+b[0])/2-62,(a[1]+b[1])/2-39,124,23);
    pen.fillStyle='#fff';pen.font='bold 12px sans-serif';pen.textAlign='center';pen.fillText((draft.accionamiento==='electrico'?'Eléctrico':'Manual')+' · '+fmt(draft.paso)+' m',(a[0]+b[0])/2,(a[1]+b[1])/2-23);pen.restore();
   }
  }
  const t=tipos()[draft.tipo],points=draft.ps.map(p=>screen(pt(p,.015)));
  if(points.length&&points.every(p=>p[2]>.05)){
   pen.beginPath();points.forEach(([x,y],i)=>i?pen.lineTo(x,y):pen.moveTo(x,y));
   if(t.geo==='polygon'&&points.length>=3){pen.closePath();pen.fillStyle=t.color+'44';pen.fill()}
   pen.lineCap='round';pen.lineJoin='round';pen.strokeStyle='#12343c';pen.lineWidth=7;pen.stroke();pen.strokeStyle=t.color;pen.lineWidth=4;pen.stroke();
   if(drawing&&hoverPoint&&t.geo!=='point'){
    const q=screen(pt(hoverPoint,.015));if(q[2]>.05){
      pen.beginPath();pen.moveTo(...points.at(-1).slice(0,2));pen.lineTo(q[0],q[1]);if(t.geo==='polygon'&&points.length>1)pen.lineTo(...points[0].slice(0,2));
      pen.strokeStyle='#fff5cd';pen.lineWidth=2;pen.setLineDash([6,5]);pen.stroke();pen.setLineDash([]);
    }
   }
   points.forEach(([x,y],i)=>{pen.beginPath();pen.arc(x,y,i===selectedVertex?9:7,0,TAU);pen.fillStyle=i===selectedVertex?'#fff':t.color;pen.fill();pen.strokeStyle='#17343b';pen.lineWidth=2;pen.stroke();pen.font='bold 11px sans-serif';pen.textAlign='center';pen.textBaseline='middle';pen.fillStyle='#15333b';pen.fillText(String(i+1),x,y);pen.textAlign='start';pen.textBaseline='alphabetic'});
  }
  if(drawing&&hoverPoint){const [x,y,d]=screen(pt(hoverPoint,.015));if(d>.05){pen.beginPath();pen.arc(x,y,5,0,TAU);pen.strokeStyle='#fff';pen.lineWidth=2;pen.stroke()}}
 }
 if(fly){
  pen.strokeStyle='rgba(255,255,255,.86)';pen.lineWidth=1.5;
  pen.beginPath();pen.arc(W/2,H/2,6,0,TAU);pen.stroke();
  for(let i=0;i<4;i++){
   const a=i*PI/2;pen.beginPath();pen.moveTo(W/2+10*cos(a),H/2+10*sin(a));pen.lineTo(W/2+17*cos(a),H/2+17*sin(a));pen.stroke();
  }
 }
 $('compass').firstElementChild.style.transform='rotate('+(view.yaw)+'rad)';
 labelTick();
}

function showFailure(){
 panel('failure','No se pudo iniciar el visor');
 text('Puedes seguir dibujando y consultando los terrenos desde el mapa satelital.');
 actions(button('Volver a Satélite',()=>back(),'fi-main'));
}
function loop(now){
 frame=0;
 if(!node.open||!world||document.hidden||!renderer)return;
 frame=requestAnimationFrame(loop);
 const elapsed=now-prev;
 if(elapsed<(renderer.lite?60:15))return;
 const dt=prev?clip(elapsed*.001,.001,.35):.016;prev=now;
 const moving=move||story||fly||!reduce;
 if(moving)running+=dt;
 if(move){
  move.elapsed+=dt;
  move.progress=clip((move.elapsed-.56)/10);
  $('peek').lastChild.style.transform='scaleX('+move.progress+')';
  if(move.progress===1&&!move.finished){
   move.finished=true;
   $('peek').querySelector('small').textContent='Ensayo completado · Sin guardar';
   $('peek').querySelector('strong').textContent=move.b.name+' · '+move.a.cows.length+' animales';
  }
 }
 M.animate(world,running,move);
 if(move?.follow)followHerd();
 cam=fly?flightTick(dt):orbitTick(dt);
 if(world.truck&&move){
  world.truck.z=-20;world.truck.rot=PI*.5;world.truck.x=-2.5;
 }
 try{renderer.render(cam,world,running,hour);effects(running)}
 catch(e){cancelAnimationFrame(frame);frame=0;console.error('Visor de campo',e);showFailure();return}
 if(!renderer.lite&&quality>.73&&elapsed>52&&elapsed<650&&now-lastTick>3600){quality*=.82;lastTick=now;resize()}
}
function labelStatus(){
 $('title').textContent=world.name;
 $('kicker').textContent=world.demo?'DEMO  /  FICTICIA':'PLANO  /  3D';
 $('disclosure').textContent=world.demo?'Finca de ejemplo · Sin datos reales ni guardado':world.anchorOnly?'Zona de trabajo · Centro del satélite, sin superficies registradas':world.limite.length?'Plano progresivo · Contorno de referencia · Escena ilustrativa':'Plano progresivo · Base ilustrativa, sin perímetro obligatorio';
 node.classList.toggle('fi-demo',world.demo);
}
function loadFarm(key,snap=source()){
 cancelAction();dismiss();clearFocus();
 const f=snap.farms.find(a=>a.name===key);
 const plan=f&&M.fromFarm(f);
 currentFarm=plan?key:'demo';
 if(plan)plan.roster=f.roster;
 lastKey=JSON.stringify(snap.farms);
 const scene=plan||M.sample();if(scene.demo){scene.infra=demoInfra;scene.zones.push(...demoPlots.map(p=>({...p,polygon:p.polygon.map(q=>q.slice())})))}world=M.world(scene);
 labelStatus();labels();resize();requestSatellite();
 target=overview();view={...target};
 if(!reduce){view.dist*=1.12;view.pitch+=.17;view.yaw-=.49}
 cam=null;running=2;prev=0;
 if(!frame)frame=requestAnimationFrame(loop);
}
function refresh(){
 if(!node.open||!source||!world)return;
 clearTimeout(refreshTimer);
 refreshTimer=setTimeout(()=>{
  if(!source||!node.open||!world)return;
  const snap=source(),next=JSON.stringify(snap.farms);
  if(lastKey===next||mode==='build'&&draft)return;
  if(currentFarm==='demo'){
   lastKey=next;
   if(mode==='scenes'){dismiss();scenes()}
   return;
  }
  const network=mode==='services'&&serviceReturn&&{...serviceReturn},wasBuilding=mode==='build',oldWorld=world,oldCam=view&&{...view},geoCenter=oldCam&&world.toGeo([oldCam.x,oldCam.z]);loadFarm(currentFarm,snap);if(!world.demo)restoreCamera(oldCam,geoCenter,oldWorld);if(network&&!world.demo)servicePanel(network.kind,network.includeProjected);else if(wasBuilding)infraMenu();
  announce('Plano actualizado con los últimos registros de la finca.');
 },220);
}
function close(){
 clearTimeout(timeout);clearTimeout(refreshTimer);cancelAnimationFrame(frame);frame=0;satTask?.abort();satTask=null;satOn=false;satCache=null;satelliteStatus();
 if(node.open)node.close();
 document.body.classList.remove('fi-lock');
 cancelAction();clearFocus();dismiss();activePointers.clear();touch=null;
 world=cam=source=returnTo=saveInfra=savePlot=saveReshape=null;demoInfra=[];demoPlots=[];lastKey='';currentFarm='';
 stageLabels=[];$('pins').replaceChildren();$('title').textContent='';$('disclosure').textContent='';
 renderer?.empty();canvas.width=hud.width=1;
 mini.getContext('2d').clearRect(-1000,-1000,2000,2000);
}
function open(get,ret,preferDemo=false,save=null,saveTerrain=null,reshape=null){
 if(node.open)return;
 source=get;returnTo=ret;saveInfra=save;savePlot=saveTerrain;saveReshape=reshape;demoInfra=[];demoPlots=[];
 node.showModal();document.body.classList.add('fi-lock');canvas.focus({preventScroll:true});
 quality=1;lastTick=performance.now();showTags=true;navPan=false;gridOverride=planOverride=null;mapControls();
 $('labels').setAttribute('aria-pressed','true');
 try{
  if(!renderer){
   const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
   renderer=gl?M.webGL(canvas,gl):M.software(canvas);
  }
  if(renderer.lite)quality=.66;
  const snap=get();
  setHour(15.85);
  const first=snap.farms.find(hasPlan);
  loadFarm(!preferDemo&&first?first.name:'demo',snap);
  if(preferDemo&&!reduce)startTour();
  else announce(world.demo?'Gira la finca o inicia el recorrido':'Toca una parcela o busca un animal',3400);
 }catch(e){console.error('Finca 3D',e);showFailure()}
}
function on(id,fn){$(id).onclick=()=>{if(world)fn()}}
$('exit').onclick=$('map').onclick=()=>back();$('hide').onclick=leavePanel;
on('fly',()=>startFlight());on('tour',startTour);on('drive',()=>simulate(focus?.cows.length?focus:undefined));
on('build',()=>{if(mode==='build'&&drawing){infraFields();return}if(mode==='build'){dismiss();refresh()}else infraMenu()});
on('name',scenes);on('time',timePanel);on('search',()=>search());on('help',help);
on('home',()=>{if(mode==='build'){target=overview();if(reduce)view={...target}}else centerView()});on('compass',()=>{interrupt();target.yaw=0});
on('labels',()=>{showTags=!showTags;$('labels').setAttribute('aria-pressed',String(showTags))});
on('plus',()=>zoom(.78));on('minus',()=>zoom(1.29));
on('aerial',()=>{if(story||fly||move)cancelAction();interrupt();target={...target,yaw:0,pitch:1.425,y:.25,home:false};view={...target};navPan=true;mapControls();announce('Vista aérea · Arrastra para mover el plano.')});
on('pan',()=>{if(fly)return;navPan=!navPan;mapControls();announce(navPan?'Arrastra para mover el plano.':'Arrastra para girar el paisaje.')});
on('grid',()=>{gridOverride=!gridVisible();mapControls()});
on('plan',()=>{planOverride=!planVisible();mapControls()});
on('sattex',()=>{if(world.demo||renderer?.lite){announce('La imagen real necesita una finca georreferenciada y WebGL.');return}satOn=!satOn;requestSatellite()});
node.oncancel=e=>{
 e.preventDefault();
 if(!world||mode==='failure')back();
 else if(mode)leavePanel();
 else if(story||fly||move)centerView();
 else back();
};
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);frame=0;if(node.open)showFailure()});
canvas.addEventListener('webglcontextrestored',()=>{
 renderer=null;if(node.open&&world){renderer=M.webGL(canvas,canvas.getContext('webgl2'));resize();centerView();if(!frame)frame=requestAnimationFrame(loop)}
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){cancelAnimationFrame(frame);frame=0;prev=0}
 else if(node.open&&world&&!frame)frame=requestAnimationFrame(loop);
});
if(window.ResizeObserver)new ResizeObserver(()=>{if(node.open&&canvas.clientWidth&&(W!==canvas.clientWidth||H!==canvas.clientHeight))resize()}).observe(node);
window.addEventListener('resize',()=>{if(node.open)resize()});
Object.assign(M,{open,close,refresh,isOpen:()=>node.open});
})();