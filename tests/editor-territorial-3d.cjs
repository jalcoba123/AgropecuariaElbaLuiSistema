const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const context={console,crypto:crypto.webcrypto};context.window=context;
const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(()=>{})});
const ids=new Map();
class Elem{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={setProperty(){}};this.dataset={};this.hidden=false;this.disabled=false;this.attrs={};this.classList={add(){},remove(){},toggle(){}};this.clientWidth=1280;this.clientHeight=800;this.open=false;this._txt='';}
 set id(v){this._id=v;ids.set(v,this)}get id(){return this._id}
 set textContent(t){this._txt=String(t);this.children=[]}get textContent(){return this._txt+this.children.map(c=>c.textContent||'').join('')}
 set innerHTML(t){this._html=t;for(const m of t.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g)){const n=new Elem(m[1]);n.id=m[2];this.append(n);if(m[1]==='button')n.append(new Elem('svg'))}}
 append(...args){this.children.push(...args)} appendChild(n){this.append(n);return n} replaceChildren(...args){this.children=args;this._txt=''}
 setAttribute(k,v){this.attrs[k]=String(v)} getAttribute(k){return this.attrs[k]}
 get childElementCount(){return this.children.length}get firstElementChild(){return this.children[0]||new Elem()}get lastElementChild(){return this.children.at(-1)||new Elem()}
 addEventListener(){} focus(){}setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,width:1280,height:800}}
 getContext(kind){return kind==='webgl2'?{}:ctx}showModal(){this.open=true}close(){this.open=false}add(o){this.append(o)}
}
const body=new Elem('body');context.document={body,hidden:false,createElement:t=>new Elem(t),getElementById:id=>ids.get(id)||null,addEventListener(){}};
for(const id of ['agro-parcela','form-agronomia']){const a=new Elem();a.id=id}
context.Option=function(t,v){this.textContent=t;this.value=v};
context.matchMedia=()=>({matches:true});context.addEventListener=()=>{};context.devicePixelRatio=1;context.performance={now:()=>0};
let callback,frame=0;context.requestAnimationFrame=fn=>{callback=fn;return ++frame};context.cancelAnimationFrame=()=>{};context.setTimeout=()=>1;context.clearTimeout=()=>{};
vm.createContext(context);function load(p){vm.runInContext(fs.readFileSync(p,'utf8'),context,{filename:p})}
load('geo-campo.js');load('territorio.js');load('finca-motor.js');load('finca-paisaje.js');
const T=context.Territorio,M=context.IslaCampo,G=context.GeoCampo;
const lim=[{lat:10,lng:-70},{lat:10,lng:-69.99},{lat:10.01,lng:-69.99},{lat:10.01,lng:-70}];
const pts=[{lat:10.001,lng:-69.999},{lat:10.009,lng:-69.991}],outside=[{lat:10.001,lng:-70.001},{lat:10.009,lng:-69.991}],raw={id:'a',tipo:'camino',nombre:'Camino',puntos:pts,ancho:5};
assert.equal(T.validarInfra(raw,[]).nombre,'Camino');assert(T.validarInfra({...raw,puntos:outside},lim));assert.throws(()=>T.validarInfra({...raw,puntos:outside},lim,true),/maqueta/);
for(const data of [{...raw,puntos:[pts[0],{lat:91,lng:-70}]},{...raw,ancho:100},{...raw,puntos:[pts[0],pts[0]]},{...raw,tipo:'corral'},{...raw,tipo:'__proto__'}])assert.throws(()=>T.validarInfra(data,[]));
const poly=[{lat:10.001,lng:-69.999},{lat:10.003,lng:-69.999},{lat:10.003,lng:-69.996},{lat:10.001,lng:-69.996}];
const farm={name:'Agua Clara',limite:[],items:[{id:'p',name:'Potrero 1',use:'pasto',points:poly,cows:[],area:G.ha(poly),state:'Disponible'}],refs:[],infra:[],roster:[],revision:0};
for(const [tipo,t] of Object.entries(T.infraTipos))farm.infra.push(T.validarInfra({...raw,id:tipo,tipo,ancho:t.ancho||5,puntos:t.geo==='line'?outside:t.geo==='polygon'?poly:[pts[0]]},[]));
const plan=M.fromFarm(farm),roundtrip=plan.toGeo(plan.infra[0].ps[0]);assert(Math.abs(roundtrip.lat-outside[0].lat)<1e-10);assert(Math.abs(roundtrip.lng-outside[0].lng)<1e-10);
assert.equal(plan.workspace.length,4);assert(!plan.limite.length);assert.equal(M.world(plan).infra.length,Object.keys(T.infraTipos).length);
assert(M.world(M.fromFarm({...farm,items:[],infra:[farm.infra[0]]})).objects.length);
const anchor=M.fromFarm({...farm,items:[],infra:[],anchor:pts[0]});assert(anchor.anchorOnly);assert(M.world(anchor).objects.length);
const demo=M.sample();demo.infra=[{tipo:'corral',ps:[[-5,-5],[0,-5],[0,0],[-5,0]]},{tipo:'electrica',ps:[[-15,-5],[0,0]]}];assert(M.world(demo).objects.length);
console.log('PASS geometry and real meshes: no perimeter, outside-reference infrastructure, road-only and GPS/map anchor, roundtrip, demo unchanged.');
(async()=>{
 let config={version:0,referencias:[{id:'original',lat:10.005,lng:-69.995}]},plots=new Map(),plotWrites=0;
 context.__GC_FB={db:{},doc:(_,col,id)=>({col,id}),query:()=>({}),collection:()=>({}),where:()=>({}),getDoc:async()=>({data:()=>config}),getDocs:async()=>({docs:[...plots].map(([id,row])=>({id,data:()=>row}))}),runTransaction:async(_,fn)=>fn({get:async r=>({data:()=>r.col==='configuracion'?config:plots.get(r.id)}),set(ref,d){if(ref.col==='configuracion')config={...config,...d};else{plotWrites++;plots.set(ref.id,d)}},update(ref,d){plotWrites++;plots.set(ref.id,{...plots.get(ref.id),...d})}})};
 context.nominaCampo={hoy:()=> '2026-12-24'};context.registroDeFinca=()=>true;const session={farm:'Agua Clara',activa:()=>true};
 await T.commit(session,'Agua Clara',[{id:'plot',patch:{nombre:'Potrero',uso:'pasto',puntos:poly}}]);assert.equal(plotWrites,1);
 await T.commit(session,'Agua Clara',[],{infra:{...raw,puntos:outside},revision:0});assert.equal(config.infraestructuraPlano[0].revision,1);
 await T.commit(session,'Agua Clara',[],{limite:lim,revision:config.version});
 await T.commit(session,'Agua Clara',[],{infra:{...raw,nombre:'Camino editado'},edit:true,baseRevision:1});assert.equal(config.infraestructuraPlano[0].revision,2);
 await assert.rejects(()=>T.commit(session,'Agua Clara',[],{infra:raw,edit:true,baseRevision:1}),/cambió/);
 await T.commit(session,'Agua Clara',[],{infra:raw,edit:true,remove:true,baseRevision:2});assert.equal(config.infraestructuraPlano.length,0);assert.equal(config.referencias[0].id,'original');assert.equal(plotWrites,1);
 await assert.rejects(()=>T.commit(session,'El Sur',[],{infra:raw}),/seleccionar/);
 console.log('PASS mocked transactions: first potrero, road outside perimeter, later perimeter, per-item revision, delete without plot changes.');
 // A DOM simulation runs the actual 3D gesture handlers and form against real scene geometry,
 // but does not use a WebGL display or authenticated database.
 M.webGL=()=>({lite:false,render(){},empty(){}});let lastCamera;const camera=M.camera;M.camera=(...args)=>(lastCamera=camera(...args));
 load('finca-rutas.js');load('finca-servicios.js');load('finca-3d.js');
 const actual={...farm,infra:[],limite:[],revision:0},snap={farms:[actual]},ops=[];
 const by=id=>ids.get('f3-'+id);
 const find=(elem,fn)=>elem&&typeof elem==='object'?(fn(elem)?elem:(elem.children||[]).map(c=>find(c,fn)).find(Boolean)):undefined;
 const clickText=(t)=>{const b=find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent===t);assert(b,'button '+t);b.onclick()};
 const hit=(x,y)=>{const e={pointerId:1,clientX:x,clientY:y,type:'pointerup',preventDefault(){}};by('world').onpointerdown(e);by('world').onpointerup(e)};
 M.open(()=>snap,()=>{},false,async(f,data,opts)=>{ops.push({f,data,opts});const item={...T.validarInfra(data,[]),revision:1};actual.infra=opts.remove?actual.infra.filter(x=>x.id!==data.id):opts.edit?actual.infra.map(x=>x.id===data.id?item:x):[...actual.infra,item];actual.revision++});
 callback(1000);assert.equal(by('title').textContent,'Agua Clara');
 by('build').onclick();
 const road=find(by('body'),n=>n.attrs?.['aria-label']==='Dibujar Carretera / camino');assert(road);road.onclick();
 hit(630,402);hit(720,440);assert(!by('build-done').disabled,'two points enable review');
 by('build-done').onclick();clickText('Guardar en finca');await new Promise(r=>setImmediate(r));assert.equal(ops.length,1);assert.equal(ops[0].data.tipo,'camino');assert.equal(ops[0].data.puntos.length,2);assert.equal(actual.infra.length,1);
 console.log('PASS simulated 3D UI: choose road, tap two points, review and save without perimeter.');
 callback(2000);
 const existing=find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Carretera 1'));assert(existing);existing.onclick();
 clickText('Ajustar puntos');const p=M.fromFarm(actual).infra[0].ps[0],uv=lastCamera.project([p[0],.2,p[1]]);
 const x=(uv[0]+1)*640,y=(1-uv[1])*400;
 const pe=(x,y,type)=>({pointerId:2,clientX:x,clientY:y,type,preventDefault(){}});
 by('world').onpointerdown(pe(x,y,'pointerdown'));by('world').onpointermove(pe(x+24,y+12,'pointermove'));by('world').onpointerup(pe(x+24,y+12,'pointerup'));
 assert(!by('build-undo').disabled,'drag creates undo entry');by('build-done').onclick();clickText('Guardar en finca');await new Promise(r=>setImmediate(r));assert.equal(ops.length,2);assert.equal(ops[1].opts.baseRevision,1);assert.notDeepEqual(ops[1].data.puntos[0],ops[0].data.puntos[0]);
 callback(3000);find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Carretera 1')).onclick();clickText('Eliminar elemento');clickText('Confirmar eliminación');await new Promise(r=>setImmediate(r));assert.equal(actual.infra.length,0);assert.equal(actual.items.length,1);
 console.log('PASS simulated 3D UI: drag a saved road vertex, save new location, delete road without changing potrero.');
 

 M.close();plots.clear();
 const emptyFarm={...farm,items:[],infra:[],limite:[],anchor:pts[0],revision:0};
 const emptySnap={farms:[emptyFarm]},plotOps=[];
 M.open(()=>emptySnap,()=>{},false,async(f,data,opts)=>{emptyFarm.infra.push(data)},async(f,data,opts)=>{
   assert.equal(G.test(data.puntos),'');
   const result=await T.commit(session,f,[{id:data.id,base:opts.edit?{id:data.id,finca:f,revision:opts.baseRevision}:null,patch:{nombre:data.nombre,uso:data.uso,puntos:data.puntos}}]);
   const row=result[0];const item={id:row.id,revision:row.revision,name:row.nombre,use:row.uso,points:row.puntos,area:G.ha(row.puntos),cows:[],state:'Sin plan'};
   emptyFarm.items=[...emptyFarm.items.filter(x=>x.id!==row.id),item];plotOps.push({f,data,opts});
 });
 callback(4000);by('build').onclick();find(by('body'),n=>n.attrs?.['aria-label']==='Dibujar Potrero / terreno').onclick();
 hit(565,320);hit(725,320);hit(725,450);hit(565,450);
 console.log('draft:',by('build-count').textContent);assert.match(by('build-count').textContent,/4 puntos/);
 by('build-undo').onclick();hit(565,450);
 by('build-done').onclick();
 const name=find(by('body'),n=>n.tagName==='INPUT');name.value='Potrero nuevo 3D';name.oninput();
 clickText('Guardar terreno');await new Promise(r=>setImmediate(r));
 assert.equal(plotOps.length,1);assert.equal(emptyFarm.items[0].name,'Potrero nuevo 3D');assert(emptyFarm.items[0].area>0);
 callback(5000);
 find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Potrero nuevo 3D')).onclick();
 const field=find(by('body'),n=>n.tagName==='INPUT');field.value='Potrero editado 3D';field.oninput();
 clickText('Guardar terreno');await new Promise(r=>setImmediate(r));assert.equal(plotOps.length,2);assert.equal(plotOps[1].opts.baseRevision,1);
 callback(6000);
 find(by('body'),n=>n.attrs?.['aria-label']==='Dibujar Carretera / camino').onclick();
 clickText('Ampliar área de trabajo');clickText('Trazar arrastrando');
 by('world').onpointerdown(pe(770,320,'pointerdown'));
 for(let j=1;j<=12;j++)by('world').onpointermove(pe(770+j*7,320+j*5,'pointermove'));
 by('world').onpointerup(pe(854,380,'pointerup'));
 assert(!by('build-done').disabled);
 console.log('PASS editor 3D: creación sin perímetro, deshacer, guardado transaccional simulado, edición con revisión, ampliación y dibujo de camino arrastrando.');

 const scale=by('scale'),grid=by('grid'),planToggle=by('plan');
 callback(7000);assert.equal(scale.hidden,false);assert.match(by('scale-label').textContent,/m|km/);
 assert.match(by('grid-label').textContent,/Cuadrícula/);
 grid.onclick();callback(8000);assert.equal(by('grid-label').textContent,'');
 grid.onclick();callback(9000);assert.match(by('grid-label').textContent,/Cuadrícula/);
 planToggle.onclick();assert.equal(by('mapkey').hidden,true);planToggle.onclick();assert.equal(by('mapkey').hidden,false);
 M.close();M.open(()=>emptySnap,()=>{},false,async()=>{},async()=>{});
 callback(10000);by('build').onclick();
 assert.equal(by('toolstrip').hidden,false);
 assert(find(by('toolstrip'),n=>n.attrs?.['aria-label']==='Crear Potrero en el plano'));
 find(by('toolstrip'),n=>n.textContent==='Seleccionar').onclick();assert.equal(by('pop').hidden,true);
 assert.equal(by('pan').getAttribute('aria-pressed'),'true');
 by('aerial').onclick();callback(11000);assert.equal(by('scale').hidden,false);
 const metRoad={id:'metric',tipo:'camino',nombre:'Camino de 5 m',ancho:5,estado:'existente',puntos:[{lat:10,lng:-70},{lat:10,lng:-69.999}]};
 const metric=M.fromFarm({...emptyFarm,items:[],limite:[],infra:[metRoad]});
 const mesh=M.world(metric).objects[0].mesh,zs=[];
 for(let i=0;i<mesh.length;i+=10)if(mesh[i+9]===-5)zs.push(mesh[i+2]);
 assert(zs.length>0);assert(Math.abs((Math.max(...zs)-Math.min(...zs))/metric.scale-5)<.001);
 console.log('PASS: navegación aérea, barra rápida, selección, escala métrica, cuadrícula y capa de estado; ancho real de carretera 5 m.');

 // Satellite atlas has a bounded tile budget, exact local coordinates, and no persistent writes.
 const satPlan=M.satellitePlan(M.fromFarm({...emptyFarm,items:[],infra:[],limite:lim}));
 assert(satPlan.cols*satPlan.rows<=20);assert(satPlan.z<=18);assert(satPlan.nw.lat>satPlan.se.lat);
 assert.equal(M.satellitePlan(M.sample()),null);
 context.Image=class {set src(v){if(v){this._src=v;queueMicrotask(()=>this.onload?.())}}};
 const image=await M.satelliteAtlas(M.fromFarm({...emptyFarm,items:[],infra:[],limite:lim}),new AbortController().signal);
 assert.equal(image.key,satPlan.key);assert(image.canvas.width<=1536&&image.canvas.height<=1536);
 assert.equal(image.bounds.length,4);
 // Transactional corral graph: parent, divider, internal gate, water, and rejection of invalid edits.
 config={version:0,infraestructuraPlano:[]};
 const corral={id:'corr',tipo:'corral',nombre:'Corraleja prueba',puntos:[{lat:10,lng:-70},{lat:10,lng:-69.9997},{lat:10.0003,lng:-69.9997},{lat:10.0003,lng:-70}],estado:'proyectado'};
 const divider={id:'div',tipo:'cerca',nombre:'División 1',corralId:'corr',puntos:[{lat:10,lng:-69.99985},{lat:10.0003,lng:-69.99985}],estado:'proyectado'};
 const gate={id:'inner',tipo:'porton',nombre:'Portón interno',corralId:'corr',cercaId:'div',puntos:[{lat:10.00015,lng:-69.99985}],paso:3,estado:'proyectado'};
 const child={id:'water',tipo:'bebedero',nombre:'Agua',corralId:'corr',puntos:[{lat:10.00008,lng:-69.9999}],estado:'existente'};
 for(const infra of [corral,divider,gate,child])await T.commit(session,'Agua Clara',[],{infra});
 assert.equal(config.infraestructuraPlano.length,4);
 assert.equal(config.infraestructuraPlano.find(a=>a.id==='inner').cercaId,'div');
 await assert.rejects(()=>T.commit(session,'Agua Clara',[],{infra:corral,edit:true,remove:true,baseRevision:1}),/vinculadas/);
 await assert.rejects(()=>T.commit(session,'Agua Clara',[],{infra:divider,edit:true,remove:true,baseRevision:1}),/vinculado/);
 await assert.rejects(()=>T.commit(session,'Agua Clara',[],{infra:{...child,puntos:[{lat:10.01,lng:-70}]},edit:true,baseRevision:1}),/dentro/);
 await assert.rejects(()=>T.commit(session,'Agua Clara',[],{infra:{...gate,puntos:[{lat:10.00015,lng:-69.9998}]},edit:true,baseRevision:1}),/cerca/);
 const corrFarm={...emptyFarm,items:[],limite:[],infra:config.infraestructuraPlano,revision:config.version};
 M.close();M.open(()=>({farms:[corrFarm]}),()=>{},false,async(f,data,opts)=>{const next=await T.commit(session,f,[],{infra:data,...opts});corrFarm.infra=next.infraestructuraPlano;corrFarm.revision=next.version});
 callback(12000);by('build').onclick();find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Corraleja prueba')).onclick();
 clickText('Diseñar corraleja');
 assert(find(by('body'),n=>n.textContent==='Añadir portón interior'));
 clickText('Bebedero');assert.match(by('body').textContent,/Bebedero/);callback(13000);
 const cor= M.fromFarm(corrFarm).infra.find(a=>a.id==='corr');
 const cc=M.bounds(cor.ps),uv2=lastCamera.project([cc.cx-.7,0,cc.cz-.7]);hit((uv2[0]+1)*640,(1-uv2[1])*400);
 assert(!by('build-done').disabled);by('build-done').onclick();clickText('Guardar en finca');await new Promise(r=>setImmediate(r));
 assert.equal(corrFarm.infra.filter(a=>a.corralId==='corr'&&a.tipo==='bebedero').length,2);

 console.log('PASS: atlas satelital acotado (imágenes simuladas), relaciones de corraleja, portón interior y protección contra cambios inválidos.');

 // Connected network: closed gates, projected roads and unbridged fences must never permit a route.
 const oa={id:'a',name:'A',mid:[5,5],polygon:[[0,0],[10,0],[10,10],[0,10]]},ob={id:'b',name:'B',mid:[35,5],polygon:[[30,0],[40,0],[40,10],[30,10]]};
 const r1={id:'r1',tipo:'camino',estado:'existente',ancho:4,ps:[[10,5],[30,5]]};
 const g1={id:'g1',nombre:'G1',tipo:'porton',estado:'existente',abierto:true,paso:3,ps:[[10,5]]},g2={...g1,id:'g2',nombre:'G2',ps:[[30,5]]};
 const net={demo:false,scale:1,zones:[oa,ob],infra:[r1,g1,g2]};
 assert(M.routePlan(net,oa,ob).ok);assert.equal(Math.round(M.routePlan(net,oa,ob).meters),30);
 assert(!M.routePlan({...net,infra:[r1,g1,{...g2,abierto:false}]},oa,ob).ok);
 assert(!M.routePlan({...net,infra:[{...r1,estado:'proyectado'},g1,g2]},oa,ob).ok);
 const wall={id:'wall',tipo:'cerca',estado:'existente',ps:[[20,0],[20,10]]};
 assert(!M.routePlan({...net,infra:[...net.infra,wall]},oa,ob).ok);
 assert(M.routePlan({...net,infra:[...net.infra,wall,{...g1,id:'g3',nombre:'G3',ps:[[20,5]]}]},oa,ob).ok);
 const disconnected={...net,infra:[{...r1,ps:[[10,5],[18,5]]},{...r1,id:'r2',ps:[[22,5],[30,5]]},g1,g2]};
 assert(!M.routePlan(disconnected,oa,ob).ok);
 const junction={...net,infra:[{...r1,ps:[[10,5],[25,5]]},{...r1,id:'r2',ps:[[20,3],[20,8]]},{...r1,id:'r3',ps:[[20,7],[30,7]]},g1,{...g2,ps:[[30,7]]}]};
 assert(M.routePlan(junction,oa,ob).ok);
 const adjacent={...ob,mid:[15,5],polygon:[[10,0],[20,0],[20,10],[10,10]]};
 assert(M.routePlan({...net,zones:[oa,adjacent],infra:[g1]},oa,adjacent).ok);
 console.log('PASS: ruta conectada, cruces de caminos, portones cerrados, cerca intermedia, caminos proyectados, carretera discontinua, portón compartido.');
 // Split + merge preserve historical records and update gate ownership in the same transaction.
 plots.clear();config={version:0,infraestructuraPlano:[]};
 const [orig]=await T.commit(session,'Agua Clara',[{id:'A',patch:{nombre:'A',uso:'pasto',puntos:corral.puntos,capacidad:10}}]);
 const eastGate={id:'eg',tipo:'porton',nombre:'Lateral este',terrenoId:'A',puntos:[{lat:10.00015,lng:-69.9997}],paso:3,estado:'existente'};
 await T.commit(session,'Agua Clara',[],{infra:eastGate});
 const cut=[{lat:9.9999,lng:-69.99985},{lat:10.0004,lng:-69.99985}],halves=G.split(corral.puntos,...cut);
 let res=await T.commit(session,'Agua Clara',[{base:orig,patch:{nombre:'A',uso:'pasto',puntos:halves[0],capacidad:6}},{id:'B',patch:{nombre:'B',uso:'pasto',puntos:halves[1],capacidad:4}}],{reshape:{type:'split',keep:'A',other:'B'},checkPlan:true,revision:config.version});
 assert.equal(res.rows.length,2);assert.equal(plots.get('A').historiaPlano.length,1);
 assert.equal(config.infraestructuraPlano[0].terrenoId,'B');
 const internalGate={...eastGate,id:'ig',nombre:'Interno',terrenoId:'A',puntos:[{lat:10.00015,lng:-69.99985}]};
 await T.commit(session,'Agua Clara',[],{infra:internalGate});
 const [A,B]=res.rows;
 res=await T.commit(session,'Agua Clara',[{base:A,patch:{nombre:'A unido',uso:'pasto',puntos:G.join(A.puntos,B.puntos),capacidad:10}},{base:B,patch:{archivadoEn:'2026-12-24',fusionDestino:'A'}}],{reshape:{type:'join',keep:'A',other:'B'}});
 assert.equal(plots.get('B').fusionDestino,'A');assert.equal(plots.get('A').capacidad,10);
 assert.equal(config.infraestructuraPlano.find(g=>g.id==='eg').terrenoId,'A');
 assert.equal(config.infraestructuraPlano.find(g=>g.id==='ig').terrenoId,'');
 console.log('PASS: división y unión transaccional, capacidad conservada, historial, portón lateral reasignado e interior preservado.');

 M.close();
 const uiFarm={name:'Agua Clara',limite:[],refs:[],infra:[],roster:[],revision:1,items:[{id:'uiA',name:'Prueba A',use:'pasto',points:corral.puntos,area:G.ha(corral.puntos),cows:[],state:'Disponible',revision:1,reshapeAllowed:true,counts:{capacidad:10}}]};
 const uiOps=[];
 M.open(()=>({farms:[uiFarm]}),()=>{},false,async()=>{},async()=>{},async(f,d)=>{
   uiOps.push(d);const a=uiFarm.items.find(x=>x.id===d.id);
   if(d.type==='split'){const [A,B]=G.split(a.points,...d.cut);const item=(id,name,points,cap)=>({id,name,points,area:G.ha(points),use:'pasto',cows:[],state:'Disponible',revision:2,reshapeAllowed:true,counts:{capacidad:cap}});uiFarm.items=[item(a.id,d.nombre,A,10-d.allocations.capacidad),item(d.other,d.nombreB,B,d.allocations.capacidad)]}
   else {const b=uiFarm.items.find(x=>x.id===d.other);a.points=G.join(a.points,b.points);uiFarm.items=[a]}
   uiFarm.revision++;
 });
 callback(14000);by('build').onclick();find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Prueba A')).onclick();clickText('Dividir');callback(15000);
 const shape=M.fromFarm(uiFarm).zones[0].polygon,bx=M.bounds(shape);
 const mark=q=>{const v=lastCamera.project([q[0],0,q[1]]);hit((v[0]+1)*640,(1-v[1])*400)};
 mark([bx.cx,bx.z+bx.h*.2]);mark([bx.cx,bx.z+bx.h*.8]);
 assert(!by('build-done').disabled);by('build-done').onclick();assert.match(by('body').textContent,/Guardar división/);
 const alloc=find(by('body'),n=>n.tagName==='INPUT'&&n.type==='number');alloc.value=4;
 clickText('Guardar división');await new Promise(r=>setImmediate(r));assert.equal(uiOps.length,1);assert.equal(uiOps[0].allocations.capacidad,4);assert.equal(uiFarm.items.length,2);
 callback(16000);find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent.startsWith('Prueba A')).onclick();clickText('Unir');clickText('Unir y archivar');await new Promise(r=>setImmediate(r));assert.equal(uiOps[1].type,'join');assert.equal(uiFarm.items.length,1);
 {
 // Pure network cases: only terminal points connect without an explicit junction.
 const item=(id,tipo,ps,extra={})=>({id,tipo,nombre:id,ps,estado:'existente',...extra});
 const net={scale:1,infra:[
   item('well','pozo',[[0,0]]),item('pipe','tuberia',[[0,0],[20,0]]),
   item('cross','tuberia',[[10,-10],[10,10]]),item('drink','bebedero',[[10,10]]),
   item('next','tuberia',[[20,0],[30,0]],{estado:'proyectado'}),item('drink2','bebedero',[[30,0]])
 ]};
 const water=(projected=false)=>M.serviceNetwork(net,'agua',projected);
 assert.equal(water().status.get('drink'),'pending');assert.equal(water().status.get('drink2'),'isolated');
 net.infra.push(item('junction','conexion_agua',[[10,0]]));
 assert.equal(water().status.get('drink'),'connected');assert.equal(water(true).status.get('drink2'),'connected');assert.equal(water(true).length,50);
 const power={scale:1,infra:[
   item('s','fuente_electrica',[[0,0]]),item('p','electrica',[[0,0],[20,0]]),
   item('e','energizador',[[20,0]],{alimentacion:'red'}),item('f','cerca_electrica',[[20,0],[30,0]])
 ]};
 assert.equal(M.serviceNetwork(power,'cerca').status.get('f'),'connected');
 power.infra.shift();assert.equal(M.serviceNetwork(power,'cerca').status.get('f'),'pending');
 power.infra.find(a=>a.id==='e').alimentacion='autonoma';assert.equal(M.serviceNetwork(power,'cerca').status.get('f'),'connected');
 assert.equal(T.validarInfra({...raw,tipo:'tanque',puntos:[pts[0]],capacidadLitros:'5000'}).capacidadLitros,5000);
 assert.throws(()=>T.validarInfra({...raw,tipo:'tuberia',diametroMm:-2}),/diametroMm/);
 assert.equal(T.validarInfra({...raw,tipo:'energizador',puntos:[pts[0]],alimentacion:'red'}).alimentacion,'red');
 by('build').onclick();if(!find(by('body'),n=>n.tagName==='BUTTON'&&n.textContent==='Redes de agua y electricidad'))by('build').onclick();clickText('Redes de agua y electricidad');assert.match(by('body').textContent,/Solo existentes/);
 clickText('Incluir proyectados');clickText('Electricidad');assert.match(by('body').textContent,/Fuente eléctrica/);clickText('Cerca eléctrica');
 assert.match(by('body').textContent,/Energizador de cerca/);
 console.log('PASS: redes de agua, cruce sin unión, unión explícita, previsto/existente, red eléctrica, energizador autónomo y panel de edición.');
 }
 console.log('PASS: interacción de dividir mediante 2 puntos, revisión de dos superficies, distribución de capacidad y unión desde el editor 3D.');
})().catch(e=>{console.error(e);process.exit(1)});
