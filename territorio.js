(() => {
'use strict';
const G=window.GeoCampo, fb=()=>window.__GC_FB, dia=()=>window.nominaCampo.hoy();
const $=id=>document.getElementById(id);
const scope=f=>f==='Global'?['Agua Clara','El Sur']:[f];
const esPasto=r=>!!r&&(!r.uso||r.uso==='pasto');
const esActivo=r=>!r.archivadoEn;
const conf=(b,f)=>b.doc(b.db,'configuracion','plano_'+f);
const collection=(b,f)=>b.query(b.collection(b.db,'potreros_rotacion'),b.where('finca','==',f));
function vistaFecha(r,d){
    if((r.creadoDia&&r.creadoDia>d)||(r.archivadoEn&&r.archivadoEn<=d))return null;
    const version=(r.historiaPlano||[]).find(h=>h.hasta>d);
    return version?{...r,...version}:r;
}
function enFecha(r,d){
    const ciclos=[...(r.historialRotaciones||[]),r];
    return ciclos.reverse().find(c=>c.entrada&&c.entrada<=d)||{};
}
function guardarVersion(r){
    return {hasta:dia(),puntos:r.puntos||[],nombre:r.nombre||'',uso:r.uso||'pasto',capacidad:r.capacidad??null};
}
const text=v=>String(v??'').trim().toLocaleLowerCase('es');
function control(rows,limite,validar){
    const usados=rows.filter(esActivo);
    for(const a of usados){
        if(!validar.has(a.id)&&!validar.has('limite'))continue;
        const p=a.puntos||[],error=G.test(p);
        if(error)throw Error(a.nombre+' · '+error);
        if(a.uso==='palma'&&a.finca==='El Sur')throw Error('La palma corresponde a Agua Clara.');
        for(const b of usados){
            if(a.id===b.id)continue;
            if(text(a.nombre)===text(b.nombre))throw Error('Ya existe un terreno llamado '+a.nombre+'.');
            if(G.overlap(p,b.puntos||[]))throw Error('Hay superposición entre '+a.nombre+' y '+b.nombre+'. Revisa los límites.');
        }
    }
}
function validarCiclos(rows,updates){
    const pastos=rows.filter(r=>esActivo(r)&&esPasto(r));
    const ciclos=r=>[...(r.historialRotaciones||[]),r].filter(c=>c.entrada);
    for(const a of pastos.filter(a=>updates.has(a.id))){
        const c=a;
        if(!c.entrada)continue;
        if(c.salida&&c.salida<c.entrada)throw Error('Revisa la fecha de salida.');
        for(const b of pastos){
            if(a.id===b.id||!c.lote)continue;
            if(ciclos(b).some(x=>text(x.lote)===text(c.lote)&&c.entrada<(x.salida||'9999')&&x.entrada<(c.salida||'9999')&&x.entrada!==x.salida&&c.entrada!==c.salida))
                throw Error('El lote '+c.lote+' ya tiene una rotación en '+b.nombre+' durante esas fechas.');
        }
    }
}
// Objetos de infraestructura georreferenciados; no alteran superficies ni rotaciones.
const infraTipos={
    camino:{label:'Carretera / camino',geo:'line',color:'#e6b972',ancho:5},
    corral:{label:'Corral / corraleja',geo:'polygon',color:'#eea65a'},
    porton:{label:'Entrada / portón',geo:'point',color:'#f6dd99'},
    bebedero:{label:'Bebedero',geo:'point',color:'#45d9ef'},
    electrica:{label:'Línea eléctrica (distribución)',geo:'line',color:'#e9d44e'},
    tuberia:{label:'Tubería de agua',geo:'line',color:'#45bdf7'},
    tanque:{label:'Tanque / depósito',geo:'point',color:'#66d5f7'},
    bomba:{label:'Bomba de agua',geo:'point',color:'#3ba2df'},
    conexion_agua:{label:'Unión de tuberías',geo:'point',color:'#a7e8ff'},
    fuente_electrica:{label:'Fuente eléctrica',geo:'point',color:'#ffe385'},
    conexion_electrica:{label:'Unión eléctrica',geo:'point',color:'#ffdc77'},
    energizador:{label:'Energizador de cerca',geo:'point',color:'#d2ed6d'},
    cerca_electrica:{label:'Cerca eléctrica',geo:'line',color:'#e0d85b'},
    conexion_cerca:{label:'Unión de cerca eléctrica',geo:'point',color:'#d8eb87'},
    cerca:{label:'Cerca / división',geo:'line',color:'#e7a943'},
    manga:{label:'Manga de manejo',geo:'line',color:'#caa9f8',ancho:1.5,min:1,max:4},
    embarcadero:{label:'Embarcadero / rampa',geo:'line',color:'#f5a595',ancho:3,min:1,max:8},
    drenaje:{label:'Drenaje / canal',geo:'line',color:'#4cb9fa'},
    pozo:{label:'Pozo',geo:'point',color:'#7ed8c2'},
    almacen:{label:'Galpón / almacén',geo:'point',color:'#e58c76'},
    otro:{label:'Otra referencia',geo:'point',color:'#c3c9df'}
};
function infraDentro(lim,pts,geo){
    if(!lim.length)return false;
    if(geo==='point')return G.inside(lim,pts[0])>=0;
    if(geo==='polygon')return G.contains(lim,pts);
    // Cada segmento puede comprobarse como anillo degenerado de dos puntos;
    // contains también comprueba cruces y puntos medios entre vértices del lindero.
    return pts.slice(1).every((p,i)=>G.contains(lim,[pts[i],p]));
}
// Proyecta el centro del portón sobre un tramo y deja espacio a ambos postes.
function gateOnEdge(poly,p,width,closed=true){
    let best=null;
    poly.forEach(([x,z],i)=>{
        if(!closed&&i===poly.length-1)return;
        const b=poly[(i+1)%poly.length],dx=b[0]-x,dz=b[1]-z,len=Math.hypot(dx,dz);
        if(!len||len+1e-8<width)return;
        const u=dx/len,v=dz/len,h=width/2;
        const t=Math.max(h,Math.min(len-h,(p[0]-x)*u+(p[1]-z)*v));
        const q=[x+t*u,z+t*v],dist=Math.hypot(q[0]-p[0],q[1]-p[1]);
        if(!best||dist<best.dist)best={q,dist,u,v,len,i,t};
    });
    return best;
}
function gateGeo(poly,p,width,closed=true){
    const k=111195*Math.cos(p.lat*Math.PI/180);
    const edge=gateOnEdge(poly.map(a=>[(a.lng-p.lng)*k,(p.lat-a.lat)*111195]),[0,0],width,closed);
    if(!edge)throw Error('Elige un tramo más largo o reduce el ancho del portón.');
    return {lat:p.lat-edge.q[1]/111195,lng:p.lng+edge.q[0]/k};
}
function validarInfra(raw,lim=[],strict=false){
    const t=Object.hasOwn(infraTipos,raw?.tipo)?infraTipos[raw.tipo]:null,nombre=String(raw?.nombre||'').trim(),
        pts=raw?.puntos,ancho=Number(raw?.ancho||t?.ancho||0);
    if(!t||!nombre||nombre.length>100)throw Error('Selecciona un tipo y escribe un nombre (máximo 100 caracteres).');
    if(!Array.isArray(pts)||pts.length>200||!pts.every(G.valid))throw Error('Revisa las coordenadas (máximo 200 puntos).');
    if(t.geo==='point'&&pts.length!==1||t.geo==='line'&&pts.length<2||t.geo==='polygon'&&pts.length<3)throw Error('Completa el trazo de la infraestructura.');
    if(t.geo==='polygon'){const err=G.test(pts);if(err)throw Error(err)}
    if(t.geo==='line'&&pts.some((p,i)=>i>0&&G.near(p,pts[i-1])))throw Error('Hay puntos repetidos en el recorrido.');
    // En fincas reales, el perímetro es una referencia opcional. En la maqueta sí se limita el ensayo.
    if(strict&&(!lim.length||!infraDentro(lim,pts,t.geo)))throw Error('Marca el trazo dentro de la maqueta de ejemplo.');
    if(t.ancho&&(!Number.isFinite(ancho)||ancho<(t.min||1)||ancho>(t.max||40)))throw Error('El ancho debe estar entre '+(t.min||1)+' y '+(t.max||40)+' metros.');
    const notas=String(raw.notas||'').trim();
    if(notas.length>500)throw Error('Las notas admiten hasta 500 caracteres.');
    const gate=raw.tipo==='porton'?{accionamiento:raw.accionamiento==='electrico'?'electrico':'manual',
        abierto:raw.abierto===true,terrenoId:String(raw.terrenoId||''),paso:Number(raw.paso??4)}:{};
    if(raw.tipo==='porton'&&(!Number.isFinite(gate.paso)||gate.paso<1||gate.paso>20))throw Error('El ancho de paso debe estar entre 1 y 20 m.');
    const corralId=String(raw.corralId||''),cercaId=String(raw.cercaId||'');
    if(corralId&&!['porton','cerca','bebedero','manga','embarcadero'].includes(raw.tipo)||cercaId&&(!corralId||raw.tipo!=='porton')||corralId&&gate.terrenoId)throw Error('Revisa el vínculo de la instalación.');
    const meta={};
    const number=(prop,max,min=0,integer=false)=>{
        if(raw[prop]==null||raw[prop]==='')return;
        const n=Number(raw[prop]);if(!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error('Revisa '+prop+'.');
        meta[prop]=n;
    };
    if(['tanque','bebedero'].includes(raw.tipo))number('capacidadLitros',1000000000);
    if(raw.tipo==='tuberia')number('diametroMm',2000,1);
    if(raw.tipo==='cerca_electrica')number('hilos',30,1,true);
    if(raw.tipo==='energizador')meta.alimentacion=['red','autonoma'].includes(raw.alimentacion)?raw.alimentacion:'sin_definir';
    return {...meta,...gate,...(corralId?{corralId}:{}),...(cercaId?{cercaId}:{}),id:String(raw.id||crypto.randomUUID()),tipo:raw.tipo,nombre,puntos:pts.map(p=>({lat:p.lat,lng:p.lng})),
        ancho:t.ancho?ancho:0,estado:raw.estado==='existente'?'existente':'proyectado',notas};
}
// Verificación del conjunto, también al mover/eliminar padres. Los hijos no son nuevos potreros.
function validarCorrales(items,affectedId){
    const byId=new Map(items.map(x=>[x.id,x]));
    for(const a of items.filter(x=>x.corralId&&(x.id===affectedId||x.corralId===affectedId||x.cercaId===affectedId))){
        const c=byId.get(a.corralId);
        if(!c||c.tipo!=='corral')throw Error('La corraleja tiene instalaciones vinculadas. Retíralas primero.');
        if(!infraDentro(c.puntos,a.puntos,infraTipos[a.tipo].geo))throw Error(a.nombre+' debe quedar dentro de '+c.nombre+'.');
        if(a.tipo==='porton'){
            const edge=a.cercaId?byId.get(a.cercaId):c;
            if(!edge||a.cercaId&&(edge.tipo!=='cerca'||edge.corralId!==c.id))throw Error('Hay un portón vinculado a esta división. Retíralo primero.');
            const q=gateGeo(edge.puntos,a.puntos[0],a.paso,!a.cercaId);
            if(G.meters(q,a.puntos[0])>.25)throw Error('Ajusta '+a.nombre+' sobre la cerca seleccionada.');
        }
    }
}
// El documento de configuración serializa las escrituras de cada finca, incluidas las altas simultáneas.
async function commit(s,f,changes=[],meta={}){
    const b=fb(),assert=()=>{if(!s?.activa()||!scope(s.farm).includes(f)||!['Pruebas','Agua Clara','El Sur'].includes(f))throw Error('Vuelve a seleccionar la finca.')};
    assert();
    const ref=conf(b,f),before=(await b.getDoc(ref)).data()||{},list=await b.getDocs(collection(b,f));
    const saved=new Map(list.docs.map(d=>[d.id,{...d.data(),id:d.id}]).filter(([,a])=>window.registroDeFinca(a,f)));
    if(meta.checkPlan&&(meta.revision||0)!==(before.version||0))throw Error('El plano cambió. Repite el corte.');
    const changed=new Set(),rot=new Set(),edits=[];
    const stale='El plano cambió. Vuelve a abrir el terreno para revisar los datos.';
    for(const {base,id=base?.id,patch} of changes){
        const key=id||crypto.randomUUID(),actual=saved.get(key),target=b.doc(b.db,'potreros_rotacion',key);
        if(!base&&actual&&actual.operacionPlano===key&&changes.length===1)return [actual];
        if(base?(!actual||actual.archivadoEn||base.finca!==f||(base.revision||0)!==(actual.revision||0)):!!actual)throw Error(stale);
        const data={...patch,finca:f,isTest:f==='Pruebas',revision:(actual?.revision||0)+1};
        if(!base){data.creadoDia=dia();data.operacionPlano=key}
        if(patch.puntos){
            changed.add(key);
            if(actual&&(actual.nombre!==patch.nombre||JSON.stringify(actual.puntos)!==JSON.stringify(patch.puntos)||(actual.uso||'pasto')!==patch.uso)){
                data.historiaPlano=[...(actual.historiaPlano||[]),guardarVersion(actual)];
            }
        }
        if(patch.entrada!==undefined)rot.add(key);
        const result={...actual,...data,id:key};
        saved.set(key,result);edits.push({target,base,data,result});
    }
    const next={version:(before.version||0)+1};
    if(meta.limite){
        if((meta.revision||0)!==(before.version||0))throw Error(stale);
        const err=G.test(meta.limite);if(err)throw Error(err);
        next.limite=meta.limite;
    }
    const limite=next.limite||before.limite||[];
    if(meta.poi){
        const pts=before.referencias||[];
        if(meta.remove&&!pts.some(x=>x.id===meta.poi.id))throw Error(stale);
        if(!meta.remove&&!G.valid(meta.poi))throw Error('Revisa las coordenadas del punto.');
        next.referencias=meta.remove?pts.filter(x=>x.id!==meta.poi.id):[...pts,meta.poi];
    }
    if(meta.infra){
        const pts=before.infraestructuraPlano||[],id=meta.infra.id;
        const old=pts.find(x=>x.id===id);
        if((meta.edit||meta.remove)&&(meta.baseRevision!==undefined?(old?.revision||0)!==meta.baseRevision:(meta.revision||0)!==(before.version||0)))throw Error('Este elemento cambió. Abre de nuevo su ficha para editarlo.');
        if((meta.remove||meta.edit)&&!old||!meta.remove&&!meta.edit&&old)throw Error(stale);
        if(meta.remove)next.infraestructuraPlano=pts.filter(x=>x.id!==id);
        else{
            const item={...validarInfra(meta.infra,limite),revision:(old?.revision||0)+1};
            if(item.tipo==='porton'&&item.terrenoId){
                const plot=saved.get(item.terrenoId);
                if(!plot||!esActivo(plot))throw Error('El terreno ya no está disponible. Selecciona otro o elige ubicación libre.');
                const q=gateGeo(plot.puntos,item.puntos[0],item.paso);
                if(G.meters(q,item.puntos[0])>0.25)throw Error('Ajusta el portón sobre la cerca del terreno seleccionado.');
                item.puntos=[q];
            }
            if(meta.legacyId){
                const refs=before.referencias||[];
                if(old||item.tipo!=='porton'||!refs.some(r=>r.tipo==='Portón'&&r.id===meta.legacyId&&r.id===id))throw Error(stale);
                next.referencias=refs.filter(r=>r.id!==id);
            }
            if(!old&&pts.length>=150)throw Error('La finca ya tiene 150 elementos de infraestructura.');
            next.infraestructuraPlano=old?pts.map(x=>x.id===id?item:x):[...pts,item];
        }
        validarCorrales(next.infraestructuraPlano,id);
        if(next.infraestructuraPlano.reduce((n,x)=>n+x.puntos.length,0)>4000)throw Error('Simplifica los trazos: máximo 4.000 vértices de infraestructura por finca.');
    }
    if(meta.reshape){
        const {type,keep,other}=meta.reshape,a=saved.get(keep),b=saved.get(other);
        if(!a||!esActivo(a)||!b||type==='split'&&!esActivo(b)||type==='join'&&esActivo(b)||!['split','join'].includes(type))throw Error('Revisa el rediseño territorial.');
        const pts=before.infraestructuraPlano||[];
        let touched=false;
        const snapGate=(gate,plot)=>{try{const q=gateGeo(plot.puntos,gate.puntos[0],gate.paso||4);return G.meters(q,gate.puntos[0])<=.25?q:null}catch{return null}};
        const mapped=pts.map(g=>{
            if(g.tipo!=='porton'||!([keep,other].includes(g.terrenoId)))return g;
            const qa=snapGate(g,a),qb=type==='split'?snapGate(g,b):null;
            if(!qa&&!qb&&type==='split')throw Error('El corte no deja espacio para el portón '+g.nombre+'. Ajusta el corte o el portón.');
            const owner=qa?keep:qb?other:'',q=qa||qb||g.puntos[0];
            if(owner===g.terrenoId&&G.meters(q,g.puntos[0])<.001)return g;
            touched=true;return {...g,terrenoId:owner,puntos:[q],revision:(g.revision||0)+1};
        });
        if(touched)next.infraestructuraPlano=mapped;
    }
    if(changed.size)control([...saved.values()],limite,changed);
    if(rot.size)validarCiclos([...saved.values()],rot);
    await b.runTransaction(b.db,async tx=>{
        assert();
        const cur=(await tx.get(ref)).data()||{};
        if((cur.version||0)!==(before.version||0))throw Error(stale);
        for(const {target,base} of edits){
            const old=(await tx.get(target)).data();
            if(base?(!old||old.finca!==f||(base.revision||0)!==(old.revision||0)):!!old)throw Error(stale);
        }
        assert();
        for(const e of edits){
            if(e.base)tx.update(e.target,e.data);else tx.set(e.target,e.data);
        }
        tx.set(ref,next,{merge:true});
    });
    return meta.infra?next:meta.reshape?{rows:edits.map(x=>x.result),config:next}:edits.map(x=>x.result);
}
async function lista(f){
    const b=fb();
    const docs=await Promise.all(scope(f).map(finca=>b.getDocs(collection(b,finca))));
    return docs.flatMap(x=>x.docs.map(d=>({...d.data(),id:d.id}))).filter(r=>window.registroDeFinca(r,f)&&esActivo(r));
}
let agroRows=[],lectura=0;
async function palma(){
    const b=fb(),uid=b?.auth.currentUser?.uid,scope=window.fincaActual,seq=++lectura;
    const input=$('agro-parcela'),panel=$('agro-territorio');
    if(!input||!uid)return;
    const val=input.value;
    const cultivo=$('agro-cultivo');
    for(const op of cultivo.options)if(op.value.includes('Palma'))op.disabled=scope==='El Sur';
    if(cultivo.selectedOptions[0]?.disabled)cultivo.value=[...cultivo.options].find(x=>!x.disabled)?.value||'';
    const ok=()=>seq===lectura&&scope===window.fincaActual&&uid===b.auth.currentUser?.uid;
    const clear=()=>{agroRows=[];input.replaceChildren(new Option('Sin vínculo · usar lote actual',''));panel.replaceChildren()};
    if(input.dataset.scope!==scope){clear();input.dataset.scope=scope}
    try{
        const rows=await lista(scope);
        if(!ok())return;
        clear();agroRows=rows;
        for(const r of rows)input.add(new Option(r.nombre+' · '+r.finca,r.id));
        const destino=window.agroDestino;
        const elegida=destino?.finca===scope&&rows.find(r=>r.id===destino.id);
        if(elegida){
            input.value=elegida.id;
            const matching=[...cultivo.options].filter(o=>elegida.uso==='palma'?o.value.includes('Palma'):!o.value.includes('Palma'));
            if(elegida.uso==='palma'){
                const variedad=elegida.variedad?.trim().toLowerCase();
                const op=variedad&&matching.find(o=>o.value.toLowerCase().includes(variedad));
                cultivo.value=op?.value||'';
                cultivo.required=true;
            }else if(elegida.uso==='corte'){
                cultivo.value=matching.find(o=>o.value.includes('Forraje'))?.value||'';
            }else{cultivo.value='';cultivo.required=true}
            window.agroDestino=null;
            $('form-agronomia').scrollIntoView({behavior:'smooth',block:'nearest'});
        }else if(rows.some(r=>r.id===val))input.value=val;
        const palmas=rows.filter(r=>r.uso==='palma');
        const button=document.createElement('button');button.type='button';button.className='fin-secondary';
        button.textContent='Abrir mapa';button.onclick=()=>window.switchTab('potreros');
        const total=palmas.reduce((a,r)=>a+G.ha(r.puntos||[]),0);
        const title=document.createElement('strong');title.textContent=palmas.length?palmas.length+' parcelas de palma · '+total.toFixed(2)+' ha trazadas':scope==='El Sur'?'Terrenos agrícolas y ganaderos':'Sin parcelas de palma trazadas';
        panel.append(title,button);
        for(const r of palmas){
            const x=document.createElement('button');x.className='fin-secondary';x.type='button';
            x.textContent=r.nombre+' · '+G.ha(r.puntos||[]).toFixed(2)+' ha';
            x.onclick=()=>{window.mapaDestino={finca:scope,id:r.id};window.switchTab('potreros')};
            panel.append(x);
        }
        opcionAgro();
    }catch{if(ok()){clear();panel.textContent='No se pudieron consultar los terrenos.';opcionAgro()}}
}
function opcionAgro(){
    const r=agroRows.find(r=>r.id===$('agro-parcela').value),lote=$('agro-lote');
    lote.required=!r;lote.disabled=!!r;
    $('agro-vinculo').textContent=r?'La labor se vinculará a '+r.nombre+' · '+r.finca+' · '+G.ha(r.puntos||[]).toFixed(2)+' ha trazadas.':'';
}
$('agro-parcela').onchange=opcionAgro;
$('form-agronomia').addEventListener('reset',()=>queueMicrotask(opcionAgro));
async function finanzas(f,r){
    const el=$('fin-terreno'),b=fb(),uid=b.auth.currentUser?.uid;
    const k=el.dataset.load=crypto.randomUUID();
    el.replaceChildren(new Option('Sin terreno específico',''));
    if(r?.terrenoId){el.add(new Option('Vínculo anterior',r.terrenoId));el.value=r.terrenoId}
    if(!['Agua Clara','El Sur','Pruebas'].includes(f))return;
    try{
        const terrenos=await lista(f);
        if(el.dataset.load!==k||uid!==b.auth.currentUser?.uid)return;
        for(const x of terrenos){
            if(x.id===r?.terrenoId)el.options[1].textContent=x.nombre;
            else el.add(new Option(x.nombre,x.id));
        }
    }catch{if(el.dataset.load===k)el.options[0].textContent='No se pudieron leer los terrenos'}
}
window.Territorio={gateGeo,gateOnEdge,validarCorrales,infraTipos,infraDentro,validarInfra,scope,esPasto,esActivo,conf,commit,vistaFecha,enFecha,finanzas,palma,
    parcela:()=>agroRows.find(x=>x.id===$('agro-parcela').value&&window.registroDeFinca(x))};
})();
