(() => {
    'use strict';
    const $=id=>document.getElementById(id),hoy=()=>window.nominaCampo.hoy(),fecha=d=>window.nominaCampo.fecha(d);
    const estados={pastoreo:'En pastoreo',descanso:'En descanso',disponible:'Disponible',programado:'Programado',sinplan:'Sin plan'};
    const color={pastoreo:'#28cc65',descanso:'#ffad33',disponible:'#45dcca',programado:'#63b5ff',sinplan:'#ced9e3'};
    const haFmt=new Intl.NumberFormat('es-VE',{maximumFractionDigits:2});
    function libre(c){
        if(!c.salida||c.descanso==null||c.descanso==='')return '';
        const t=Date.parse(c.salida+'T00:00:00Z'),n=Number(c.descanso);
        return Number.isFinite(t)&&Number.isInteger(n)&&n>=0?new Date(t+n*86400000).toISOString().slice(0,10):'';
    }
    function estado(c,d){
        if(c.entrada && c.entrada>d)return 'programado';
        if(c.salida&&c.salida<=d){const f=libre(c);return f?(d<f?'descanso':'disponible'):'sinplan';}
        return c.entrada?'pastoreo':'sinplan';
    }
    function plan(r){
        const d=hoy(),e=estado(r,d);
        if(e==='programado'){
            const c=[...(r.historialRotaciones||[])].reverse().find(c=>c.entrada && c.entrada<=d);
            if(c&&['pastoreo','descanso'].includes(estado(c,d)))return {c,e:estado(c,d),siguiente:r.entrada};
        }
        return {c:r,e,siguiente:''};
    }
    function ciclo(r){return {lote:r?.lote||'',entrada:r?.entrada||'',salida:r?.salida||'',descanso:r?.descanso??''};}
    function puntos(r){return (Array.isArray(r?.puntos)?r.puntos:[]).filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=85&&Math.abs(p.lng)<=180).map(p=>({lat:p.lat,lng:p.lng}));}
    let leaflet;
    function cargar(){
        if(window.L)return Promise.resolve(window.L);
        if(!leaflet)leaflet=new Promise((resolve,reject)=>{
            if(!$('pot-leaflet-css')){const css=document.createElement('link');css.id='pot-leaflet-css';css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';document.head.append(css);}
            const js=document.createElement('script');js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';js.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';js.crossOrigin='anonymous';
            js.onload=()=>resolve(window.L);js.onerror=()=>{leaflet=null;js.remove();reject(Error('No se pudo cargar el mapa. Revisa la conexión.'));};document.head.append(js);
        });
        return leaflet;
    }
    window.crearPotreros=({boton,celda,vacia,destino,normal,error})=>{
        const nom=window.nominaCampo,form=$('pot-form'),rot=$('pot-rotate-form'),modal=$('pot-rotate'),select=$('pot-select');
        const msg=(id,t)=>{$(id).textContent=t;};
        let s=null,rows=[],cargado=false,sel='',editor=null,rotando=null,primera=true,enRotacion=false;
        let map,guardados,edicion,sinImagen=false,falla='';
const elegido=()=>visible().find(r=>r.id===sel);
const area=ps=>ps.length>=3?haFmt.format(window.GeoCampo.ha(ps))+' ha':'— ha';

const G=window.GeoCampo,T=window.Territorio,el=nom.nodo;
const infraTipos=T.infraTipos;
const usos={pasto:'Pastoreo',palma:'Palma',corte:'Pasto de corte',cultivo:'Cultivo',infra:'Infraestructura',reserva:'Reserva',otro:'Sin asignar'};
const tint={pastoreo:'#258bff',descanso:'#ffce47',disponible:'#2bc982',programado:'#9c8bfa',sinplan:'#aacbb3',
    alerta:'#f44b54',palma:'#ff9139',corte:'#bcd746',cultivo:'#c98e62',infra:'#abb8ce',reserva:'#12855e',otro:'#c9d0d5'};
const names={...estados,...usos,alerta:'Alerta o mantenimiento'};
const icons={
    add:'M4 7l13-4 4 13-11 5-6-14M4 7h.1M17 3h.1M21 16h.1M10 21h.1',
    pencil:'M15 5l4 4M4 16L17 3l4 4L8 20l-5 1z',
    walk:'M5 18C-2 7 23 18 17 6M7 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0M20 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    track:'M3 10L21 3l-7 18-3-8z',
    ruler:'M3 15L15 3l6 6L9 21zM6 12l3 3M9 9l2 2M12 6l3 3',
    pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    base:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    labels:'M3 4h13l6 8-6 8H3zM7 12h.1',expand:'M3 9V3h6M15 3h6v6M3 15v6h6M21 15v6h-6'
};
function icon(id){
    const b=$('pt-'+id);
    b.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>');
}
Object.keys(icons).forEach(icon);
const fi=form.elements,shell=$('pt-shell'),stage=$('pt-stage'),info=$('pt-info'),tools=$('pt-commands'),modalMap=$('pt-modal');
const btn=(t,fn,prime=false)=>boton(t,fn,prime?'erp-btn-primary':'fin-secondary');
const opt=(t,v)=>new Option(t,v);
const fmt=n=>n==null||!Number.isFinite(n)?'—':haFmt.format(n);
const distance=m=>m>=1000?fmt(m/1000)+' km':fmt(m)+' m';
const days=(a,b)=>a&&b?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
const fechaMapa=()=> $('pt-dia').value||hoy();
const pasado=()=>fechaMapa()!==hoy();
const fincas=()=>s?T.scope(s.farm):[];
const settings=()=>window.gcModuleSettings?.('potreros')||{};
const activa=()=>!!s?.activa();
const fb=()=>window.__GC_FB;
const mano=$('pt-overlay');
const optionsUso=()=>Object.entries(usos).map(([k,v])=>opt(v,k));
fi.uso.replaceChildren(...optionsUso());
$('pt-filtrar').replaceChildren(opt('Todos los usos',''),...optionsUso());
let all=[],config={},unsubs=[],labores=[],gastos=[],modo='',ruta=[],lineas,seleccionOr,view='map',labelOn=true,watch=null;
let editLayer,freeStroke=null,ignoreClick=0,pendingSelection='',baseLayers,baseKey='sat';
let workDate='',editingPointer=null,calidad='';
const limite=f=>config[f]?.limite||[];
function farm(){
    if(!activa())return '';
    if(s.farm==='Global'){help('Selecciona Agua Clara o El Sur para marcar el terreno.');return ''}
    return s.farm;
}
function help(t,actions=[]){
    msg('pt-help',t);
    tools.replaceChildren(...actions);
}
function notice(t){
    msg('pot-msg',t);
    window.mostrarToast?.(t,'success');
}
function problem(t){
    msg('pot-msg',t);
    window.mostrarToast?.(t,'warning');
}

function card(title,value){
    const x=el('div',null,'pt-stat');
    x.append(el('small',title),el('strong',String(value??'—')));return x;
}
function group(items){
    const wrap=el('div',null,'pt-stats');for(const [k,v] of items)wrap.append(card(k,v));return wrap;
}
function header(title,kicker){
    const wrap=el('div',null,'pt-title');
    wrap.append(el('small',kicker),el('h3',title));return wrap;
}
function note(t){return el('p',t,'campo-note')}
function label(text,node){
    const l=el('label',text);l.append(node);return l;
}
function field(type='text',value='',required=true){
    const item=el('input');item.type=type;item.value=value;item.required=required;item.maxLength=100;
    if(type==='number'){item.min='0';item.step='1'}return item;
}
function selectOf(entries,value){
    const sel=el('select');sel.replaceChildren(...entries.map(([k,v])=>opt(v,k)));sel.required=true;if(value!=null)sel.value=value;return sel;
}
function ask(title,nodes,save,action='Confirmar'){
    if(!activa()||modalMap.open)return;
    const start=s,formDialog=$('pt-modal-form'),sub=formDialog.querySelector('[type=submit]'),cancel=formDialog.querySelector('[type=button]');
    formDialog.querySelector('h3').textContent=title;sub.textContent=action;
    $('pt-modal-body').replaceChildren(...nodes);msg('pt-modal-msg','');
    cancel.disabled=sub.disabled=false;
    cancel.onclick=()=>modalMap.close();
    modalMap.oncancel=e=>{if(sub.disabled)e.preventDefault()};
    formDialog.onsubmit=async e=>{
        e.preventDefault();if(!start.activa()||sub.disabled)return;
        sub.disabled=cancel.disabled=true;
        try{await save(start);if(start.activa())modalMap.close()}
        catch(err){if(start.activa())msg('pt-modal-msg',error(err))}
        finally{if(start.activa())sub.disabled=cancel.disabled=false}
    };
    modalMap.showModal();
}
function visible(){
    const d=fechaMapa();
    return pasado()?all.map(r=>T.vistaFecha(r,d)).filter(Boolean):rows;
}
function historic(r){
    if(!pasado())return plan(r);
    const c=T.enFecha(r,fechaMapa());return {c,e:estado(c,fechaMapa())};
}
function herd(r,c){
    if(!c.lote||pasado())return [];
    return (window.inventarioCache||[]).filter(a=>window.registroDeFinca(a,r.finca)&&normal(a.lote)===normal(c.lote)&&!String(a.estado||'').includes('Baja'));
}
const linked=(a,r)=>a.finca===r.finca&&a.terrenoId===r.id&&a.fecha<=fechaMapa();
function stats(r){
    const {c,e,siguiente}=historic(r),g=T.esPasto(r),size=G.ha(puntos(r));
    const cows=g&&e==='pastoreo'?herd(r,c):[],n=cows.length;
    const kilos=cows.filter(a=>Number(a.pesoActual)>0).map(a=>Number(a.pesoActual));
    const kg=kilos.length?kilos.reduce((t,v)=>t+v,0):null;
    const at=labores.filter(x=>linked(x,r)).sort((a,b)=>b.fecha.localeCompare(a.fecha));
    const costs=gastos.filter(x=>linked(x,r)&&['Egreso','Inversión'].includes(x.tipo));
    const cosecha=at.filter(x=>/^Cosecha/.test(x.labor)&&['kg','t'].includes(x.unidad)&&x.fecha.slice(0,4)===fechaMapa().slice(0,4));
    const completa=!at.some(x=>/^Cosecha/.test(x.labor)&&x.fecha.slice(0,4)===fechaMapa().slice(0,4)&&!['kg','t'].includes(x.unidad));
    const ton=cosecha.length&&completa?cosecha.reduce((n,x)=>n+Number(x.cantidad||0)/(x.unidad==='kg'?1000:1),0):null;
    const total=costs.length?costs.reduce((n,x)=>n+Number(x.monto||0),0):null;
    const inversion=costs.filter(x=>x.tipo==='Inversión');
    const inv=inversion.length?inversion.reduce((n,x)=>n+Number(x.monto||0),0):null;
    const lastByType=new Map();
    for(const a of at)if(!lastByType.has(a.labor))lastByType.set(a.labor,a);
    const proxima=[...lastByType.values()].filter(a=>a.proximaLabor).sort((a,b)=>a.proximaLabor.localeCompare(b.proximaLabor))[0];
    const alarm=g&&(!pasado()&&r.mantenimiento||r.capacidad>0&&n>r.capacidad);
    const key=alarm?'alerta':g?e:r.uso;
    const ratio=x=>size&&x!=null?x/size:null;
    const metric={peso:ratio(kg!=null&&kilos.length===n?kg:null),costo:ratio(total),rend:ratio(ton)}[$('pt-layer').value];
    return {c,e,siguiente,g,size,n,kg,weighed:kilos.length,ton,total,inv,at,proxima,key,ratio,metric};
}
function estadoCorto(r,z){
    return z.key==='alerta'?(r.mantenimiento?'Mantenimiento':'Sobre capacidad'):names[z.key]||'Sin plan';
}
function borrarTerreno(r){
    if(!activa()||pasado()||editor||modo||!r||r.archivadoEn)return;
    const z=plan(r);
    if(T.esPasto(r)&&z.e==='pastoreo'&&z.c.lote){problem('Traslada el lote o cierra la rotación antes de eliminar el potrero.');return;}
    ask('Eliminar terreno',[note(r.nombre+' · '+r.finca+' · '+area(puntos(r))),note('Se quitará del mapa y de los inventarios actuales. Se conservarán las rotaciones, labores, gastos y el historial anterior. No se eliminarán animales.')],async start=>{
        const out=await T.commit(start,r.finca,[{base:r,patch:{archivadoEn:hoy(),bitacoraMapa:linea(r,'Terreno eliminado del plano activo')}}]);
        if(start.activa()){aplicar(out);seleccionar('',false);notice('Terreno eliminado del mapa activo.');}
    },'Eliminar terreno');
}
function detalle(){
    const r=elegido(),acts=$('pt-secondary');
    info.replaceChildren();acts.replaceChildren();$('pot-selection').hidden=true;
    $('pt-main-actions').hidden=!r||pasado();
    if(!s)return;
    if(!r){
        const f=s.farm,lim=limite(f),rs=visible();
        info.append(header(f==='Global'?'Todas las fincas':f,'Vista territorial'));
        if(!pasado()&&f!=='Global'&&lim.length)info.append(group([['Perímetro de finca',area(lim)],['Longitud',distance(G.length(lim,true))]]));
        if(!pasado()&&f!=='Global'){
            const wrap=el('div',null,'pt-stack');
            if(!rs.length&&!lim.length)wrap.append(note('Empieza ubicando la finca y dibuja cada potrero o camino directamente. El contorno exterior es opcional.'));
            wrap.append(btn('Nuevo terreno',()=>editar(null),true),btn('Construir infraestructura',nuevaInfra),btn(lim.length?'Editar perímetro de referencia':'Marcar perímetro (opcional)',()=>editarLimite()));
            if(lim.length){
                wrap.append(btn('Ver perímetro',()=>enfocar(lim)));
                if(!rs.length)wrap.append(btn('Dividir finca',()=>empezarCorte(null),true));
            }

            info.append(wrap);
        }else if(f==='Global')info.append(note('Para editar el plano, elige una finca en el encabezado.'));
        for(const x of rs){
            const b=btn(x.nombre,()=>seleccionar(x.id,true));b.classList.add('pt-row');
            b.append(el('small',area(puntos(x))));acts.append(b);
        }
        if(!pasado())for(const finca of fincas())for(const a of config[finca]?.infraestructuraPlano||[]){
            const b=btn(infraTipos[a.tipo].label+' · '+a.nombre,()=>{enfocar(a.puntos);verInfra(finca,a)});
            b.classList.add('pt-row');b.append(el('small',a.estado==='existente'?'Existente':'Proyectado'));acts.append(b);
        }
        if(!pasado())for(const finca of fincas())for(const p of config[finca]?.referencias||[]){
            const b=btn(p.tipo+' · '+p.nombre,()=>{map?.setView(p,18);verPunto(finca,p)});b.classList.add('pt-row');acts.append(b);
        }
        return;
    }
    const z=stats(r),{c,e,g,size,n,kg,at,proxima,ratio}=z;
    info.append(header(r.nombre,r.finca+' · '+estadoCorto(r,z)));
    if(!pasado()&&limite(r.finca).length&&!G.contains(limite(r.finca),puntos(r)))info.append(note('Parte del terreno está fuera del perímetro de referencia. El trazo se conserva.'));
    const metrics=[['Superficie',area(puntos(r))],['Perímetro',distance(G.length(puntos(r),true))]];
    if(g){
        metrics.push(['Lote',c.lote||'—'],['Entrada',fecha(c.entrada)],['Salida',fecha(c.salida)],['Disponible desde',fecha(libre(c))]);
        if(e==='pastoreo')metrics.push(['Ocupación',days(c.entrada,fechaMapa())+' días']);
        if(e==='descanso')metrics.push(['Descanso',days(c.salida,fechaMapa())+' de '+c.descanso+' días']);
        if(z.siguiente)metrics.push(['Próxima entrada',fecha(z.siguiente)]);
        if(!pasado()){
            metrics.push(['En pastoreo',n+' animales'],['Capacidad',r.capacidad??'—'],['Animales/ha',fmt(ratio(n))],
                ['Peso vivo · '+z.weighed+'/'+n,kg==null?'—':fmt(kg)+' kg'],['kg/ha',fmt(z.weighed===n?ratio(kg):null)],
                ['Agua',r.agua||'—'],['Pasto',r.pasto||'—'],['Condición',r.condicion||'—']);
        }
    }
    if(r.uso==='palma'&&!pasado())metrics.push(['Variedad',r.variedad||'—'],['Siembra',fecha(r.siembra)],['Palmas vivas',r.vivas??'—'],['Muertas',r.muertas??'—'],['Resembradas',r.resiembras??'—']);
    if(!g||at.length){
        metrics.push(['Fertilización',fecha(at.find(x=>/Fertiliz/i.test(x.labor))?.fecha)],['Próxima labor',proxima?proxima.labor+' · '+fecha(proxima.proximaLabor):'—'],['Cosecha anual t/ha',fmt(ratio(z.ton))]);
    }
    metrics.push(['Inversión USD',fmt(z.inv)],['Costos e inversión $/ha',fmt(ratio(z.total))]);
    info.append(group(metrics));
    if(r.infraestructura&&!pasado())info.append(note(r.infraestructura));
    if(!pasado()){
        if(g){
            if(r.lote&&estado(r,hoy())==='pastoreo')acts.append(btn('Mover ganado',()=>inicioMover(r),true));
            acts.append(btn('Registrar mantenimiento',()=>mantenimiento(r)));
        }
        if(['palma','cultivo','corte'].includes(r.uso))acts.append(btn('Registrar labor',()=>{
            window.agroDestino={finca:s.farm,id:r.id};
            window.switchTab('palma');
            document.querySelector('#tab-palma > nav button')?.click();
        },true));
        if(s.farm!=='Global')acts.append(btn('Dividir terreno',()=>empezarCorte(r)),btn('Unir con vecino',()=>empezarUnion(r)));acts.append(btn('Eliminar terreno',()=>borrarTerreno(r)));
    }
    const h=el('details',null,'fin-extra');h.append(el('summary','Historial y labores'));
    const events=[...(r.historialRotaciones||[]),c].filter(x=>x.entrada&&x.entrada<=fechaMapa()).map(x=>[x.entrada,'Pastoreo · '+(x.lote||'Sin lote')+' · salida '+fecha(x.salida)]);
    for(const x of at)events.push([x.fecha,x.labor+' · '+x.cantidad+' '+(x.unidad||'')]);
    for(const x of r.bitacoraMapa||[])if(x.fecha<=fechaMapa())events.push([x.fecha,x.nota]);
    const seen=new Set();
    for(const [d,t] of events.sort((a,b)=>b[0].localeCompare(a[0]))){if(!seen.has(d+t))h.append(note(fecha(d)+' · '+t));seen.add(d+t)}
    if(!events.length)h.append(note('Sin actividades vinculadas.'));
    acts.append(h,note('Solo se incluyen labores y movimientos vinculados al terreno. Los guiones indican que faltan datos.'),btn('Cerrar ficha',()=>seleccionar('',false)));
}
        const botonGPS=boton('Usar mi ubicación',ubicar,'fin-secondary');
        const agregarGPS=boton('Añadir como esquina',agregarEsquinaGPS,'fin-secondary');
        botonGPS.id='pot-gps';agregarGPS.id='pot-gps-add';agregarGPS.hidden=true;
        const avisoGPS=nom.nodo('p',null,'campo-note');
        avisoGPS.id='pot-gps-msg';avisoGPS.setAttribute('role','status');avisoGPS.setAttribute('aria-atomic','true');
        const verTodos=$('pot-fit');
$('pt-locate-tools').append(botonGPS,agregarGPS);$('pt-foot').after(avisoGPS);
        let gps=null, capaGPS=null;

        function controlesGPS(){
            botonGPS.disabled=watch!=null||!!editor?.guardando || !!(gps && !gps.punto);
            agregarGPS.hidden=watch!=null||!editor || !gps?.punto;
            agregarGPS.disabled=!!editor?.guardando;
        }
        function limpiarGPS(){
            gps=null;
            capaGPS?.clearLayers();
            msg('pot-gps-msg','');controlesGPS();
        }
        function mostrarGPS(){
            if(!capaGPS || !gps?.punto)return;
            capaGPS.clearLayers();
            const opciones={pane:'potGPS',interactive:false};
            const radio=L.circle(gps.punto,{...opciones,radius:gps.precision,color:'#2563eb',weight:1,
                fillColor:'#60a5fa',fillOpacity:.18,className:'pot-gps-radio'}).addTo(capaGPS);
            L.circleMarker(gps.punto,{...opciones,radius:7,color:'#fff',weight:3,
                fillColor:'#1261bc',fillOpacity:1,className:'pot-gps-punto'}).addTo(capaGPS);
            map.invalidateSize();
            if(watch!=null)map.setView(gps.punto,Math.max(17,map.getZoom()),{animate:false});else map.fitBounds(radio.getBounds(),{padding:[24,24],maxZoom:17,animate:false});
        }
        function ubicar(){
            const sesionGPS=s;
            if(!sesionGPS?.activa() || enRotacion || editor?.guardando || (gps && !gps.punto))return;
            limpiarGPS();
            const lectura=gps={punto:null};
            const vigente=()=>gps===lectura && sesionGPS.activa() && !enRotacion;
            function fallo(texto){
                if(!vigente())return;
                limpiarGPS();msg('pot-gps-msg',texto);
            }
            function recibir({coords,timestamp}){
                if(!vigente())return;
                const {latitude:lat,longitude:lng,accuracy}=coords;
                if(!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(accuracy)||accuracy<0||Math.abs(lat)>85||Math.abs(lng)>180){
                    fallo('No se obtuvo una ubicación válida para el mapa. Vuelve a intentarlo o usa las coordenadas.');return;
                }
                lectura.punto={lat,lng};lectura.precision=accuracy;
                primera=false;$('pot-position').open=false;
                const hora=Number.isFinite(timestamp)?new Date(timestamp).toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'}):'';
                msg('pot-gps-msg',(hora?'Ubicación a las '+hora:'Ubicación obtenida')+' · Precisión estimada ±'+Math.ceil(accuracy).toLocaleString('es-VE')+' m · '+lat.toFixed(5)+', '+lng.toFixed(5));
                controlesGPS();
                if(map)mostrarGPS();
                else if(falla)init(sesionGPS);
            }
            function rechazada(e){
                const mensajes={
                    1:'El acceso a la ubicación está desactivado. Permítelo para este sitio en tu navegador o usa las coordenadas.',
                    2:'El dispositivo no pudo determinar tu ubicación. Revisa que la ubicación esté activada o usa las coordenadas.',
                    3:'Se agotó el tiempo de espera. Vuelve a tocar «Usar mi ubicación» o usa las coordenadas.'
                };
                fallo(mensajes[e.code] || 'No se pudo obtener tu ubicación. Reintenta o usa las coordenadas.');
            }
            msg('pot-gps-msg','Buscando tu ubicación…');controlesGPS();
            try{
                if(!window.isSecureContext){fallo('Abre el enlace principal con HTTPS para usar tu ubicación. También puedes escribir las coordenadas.');return;}
                if(!navigator.geolocation){fallo('Este navegador no ofrece ubicación. Puedes escribir las coordenadas de la finca.');return;}
                navigator.geolocation.getCurrentPosition(recibir,rechazada,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
            }catch{fallo('No se pudo acceder a la ubicación. Revisa el permiso del navegador o usa las coordenadas.');}
        }
        function agregarEsquinaGPS(){
            if(!s?.activa() || !editor || editor.guardando || !gps?.punto)return;
            const limite=window.gcModuleSettings?.('potreros').gps;if(limite!=null&&gps.precision>limite&&!window.confirm('Precisión GPS ±'+Math.ceil(gps.precision)+' m. Supera el margen configurado. ¿Añadir de todos modos?'))return;
            const punto=gps.punto;
            if(editor.ps.some(p=>p.lat===punto.lat && p.lng===punto.lng)){
                limpiarGPS();msg('pot-gps-msg','Esa ubicación ya es una esquina. Mide la siguiente desde otro punto.');return;
            }
            agregarPunto(editor,punto);
            limpiarGPS();
            botonGPS.focus({preventScroll:true});
            msg('pot-gps-msg','Esquina '+editor.ps.length+' añadida. Toca «Usar mi ubicación» en la siguiente esquina.');
        }

// La imagen sin señal comparte el mapa y las herramientas de trazado. No se copia el callejero.
const sinRed=window.SateliteFinca?.create({
    getMap:()=>map,names:fincas,focus:enfocar,notify:notice,
    plan:f=>[limite(f),...rows.filter(r=>r.finca===f).map(puntos)].filter(p=>p.length>=3),
    network(on){
        if(!map||!baseLayers)return;
        const layer=baseLayers[baseKey];
        if(on&&!map.hasLayer(layer))layer.addTo(map);
        if(!on&&map.hasLayer(layer))map.removeLayer(layer);
        $('pt-base').classList.toggle('sat-unavailable',!on&&!navigator.onLine);
        $('pt-base').lastChild.textContent=on?(baseKey==='sat'?'Calles':'Satélite'):'En línea';
        sinImagen=false;alertaMapa();if(baseKey==='calles')poligonos();
    }
});
function alertaMapa(){msg('pot-map-msg',falla||(sinRed?.using()?'':sinImagen?'Sin imagen en línea. Puedes seguir con los límites o guardar la zona cuando tengas señal.':''))}
function enfocar(ps){if(map&&ps.length){primera=false;map.invalidateSize();map.fitBounds(L.latLngBounds(ps),{paddingTopLeft:[72,58],paddingBottomRight:[40,50],maxZoom:19,animate:false})}}
const infraPoints=f=>[...(config[f]?.referencias||[]),...(config[f]?.infraestructuraPlano||[]).flatMap(x=>x.puntos)];
const totalPoints=()=>[...visible().flatMap(puntos),...fincas().flatMap(limite),...(!pasado()?fincas().flatMap(infraPoints):[])];
function iniciarVista(){
    if(!map||!primera||!cargado||editor||view!=='map')return;
    const cfg=settings(),ps=totalPoints();
    if(elegido())enfocar(puntos(elegido()));
    else if(ps.length)enfocar(ps);
    else if(cfg.lat!=null&&cfg.lng!=null){map.setView([cfg.lat,cfg.lng],cfg.zoom??17,{animate:false});primera=false}
    else if(fincas().every(f=>config[f])){map.setView([8,-66],6,{animate:false});primera=false}
}

/* Lectura del día. Las coordenadas se proyectan en el visor y los ensayos no escriben en Firebase. */
let espera3D='',timer3D;
function plano3D(){
    if(!activa())return {farms:[]};
    return {farms:fincas().map(name=>{
        const roster=(window.inventarioCache||[]).filter(a=>window.registroDeFinca(a,name)&&!String(a.estado||'').includes('Baja'))
            .map(a=>({id:a.id,tag:String(a.arete??''),chip:String(a.chipRfid||''),kg:a.pesoActual||null,group:a.lote||'',alert:!!a.manipulacionPendiente?.activa}));
        const items=rows.filter(r=>r.finca===name&&puntos(r).length>=3).map(r=>{
            const z=stats(r),group=z.g&&z.e==='pastoreo'?z.c.lote:'';
            const cows=normal(group)?roster.filter(a=>normal(a.group)===normal(group)):[];
            return {id:r.id,revision:r.revision||0,name:r.nombre||'Terreno',use:r.uso||'pasto',state:estadoCorto(r,z),key:z.key,
                area:z.size,points:puntos(r),cap:r.capacidad??null,group,cows,available:z.g&&!bloqueado(r),reshapeAllowed:!bloqueado(r),counts:T.esPasto(r)?{capacidad:r.capacidad??null}:r.uso==='palma'?{vivas:r.vivas??null,muertas:r.muertas??null,resiembras:r.resiembras??null}:{},
                vivas:r.vivas??null,variedad:r.variedad||'',lab:z.proxima?.proximaLabor?fecha(z.proxima.proximaLabor):'',cost:z.total};
        });
        const center=name===s.farm&&map&&map.getZoom()>=14?map.getCenter().wrap():null;
        const anchor=!items.length&&!limite(name).length&&!infraPoints(name).length&&center&&G.valid(center)?{lat:center.lat,lng:center.lng}:null;
        return {name,items,limite:limite(name),refs:config[name]?.referencias||[],infra:config[name]?.infraestructuraPlano||[],anchor,revision:config[name]?.version||0,roster};
    })};
}
function mostrar3D(muestra=false){
    if(!activa()||editor||modo)return;
    if(!window.IslaCampo?.open){problem('No cargó la vista 3D. Vuelve a abrir el ERP con conexión.');return}
    if(window.IslaCampo.isOpen())return;
    const start=s;
    if(pasado())hoyMapa();
    if(watch!=null)parar();
    limpiarGPS();ampliar(false);
    window.IslaCampo.open(plano3D,(id,animal)=>{
        if(!start.activa())return;
        if(animal){window.switchTab('hato');window.abrirFichaAnimal?.(animal);return}
        vista('map');
        if(id&&elegido()?.id!==id)seleccionar(id,true);
        requestAnimationFrame(()=>{if(start.activa()){map?.invalidateSize();stage.scrollIntoView({block:'nearest'})}});
    },muestra,(f,data,opts)=>guardarInfra(start,f,data,opts),(f,data,opts)=>guardarTerreno3D(start,f,data,opts),(f,data)=>guardarRediseno3D(start,f,data));
}
function revisar3D(){
    window.IslaCampo?.refresh?.();
    if(!espera3D||!activa()||view!=='map'||editor||modo)return;
    if(espera3D!=='demo'&&(!cargado||!fincas().every(f=>config[f])))return;
    const demo=espera3D==='demo';espera3D='';clearTimeout(timer3D);mostrar3D(demo);
}
function solicitar3D(demo=false){
    if(!activa()||editor||modo)return;
    espera3D=demo?'demo':'plano';revisar3D();
    if(espera3D){
        msg('pot-msg','Cargando el plano para la vista 3D…');
        clearTimeout(timer3D);
        timer3D=setTimeout(()=>{
            if(!activa()||!espera3D)return;
            espera3D='';if(view==='map')mostrar3D();
        },2700);
    }
}
$('pot-3d').onclick=$('pt-3d').onclick=()=>solicitar3D();
window.abrirVueloCampo=(demo=false)=>{if(activa()&&!editor&&!modo){vista('map');solicitar3D(demo)}};

const tabs=['general','map','inv','rotation','ajustes'];
function vista(v){
    if(editor&&v!=='map')return;
    if(v!=='map'){espera3D='';clearTimeout(timer3D);parar();limpiarGPS();ampliar(false);if(pasado())hoyMapa()}
    view=v;enRotacion=v!=='map';
    for(const key of tabs){
        const button=$('pot-'+key+'-tab'),panel=$('pot-'+key+'-panel'),on=key===v;
        if(!button||!panel)continue;
        panel.hidden=!on;button.setAttribute('aria-pressed',String(on));button.classList.toggle('active',on);
        if(on&&key==='ajustes')panel.refresh?.();
    }
    $('pot-general-panel').querySelector('.campo-kpis').hidden=false;
    if(v==='map'&&s)requestAnimationFrame(()=>{map?.invalidateSize();iniciarVista()});
}
function ampliar(on){
    shell.classList.toggle('pt-full',on);document.body.classList.toggle('pt-lock',on);
    $('pt-expand').lastChild.textContent=on?'Reducir':'Ampliar';
    if(on)shell.scrollTop=0;
    requestAnimationFrame(()=>map?.invalidateSize());
}
$('pt-expand').onclick=()=>ampliar(!shell.classList.contains('pt-full'));
document.addEventListener('keydown',ev=>{
    if(sinRed?.isOpen()||window.IslaCampo?.isOpen?.()||!activa()||ev.key!=='Escape'||modalMap.open||modal.open)return;
    if(modo)parar();else if(shell.classList.contains('pt-full'))ampliar(false);
});
function controles(){
    controlesGPS();
    const r=elegido(),lock=!!editor||!!modo,read=pasado();
    form.inert=!!editor?.guardando;
    $('pot-edit').disabled=!r||lock||read;$('pot-cycle').hidden=!T.esPasto(r);$('pot-cycle').disabled=!r||lock||read;
    $('pot-fit').disabled=lock||!totalPoints().length;select.disabled=lock;
    for(const key of tabs)if($('pot-'+key+'-tab'))$('pot-'+key+'-tab').disabled=!!editor&&key!=='map';
    $('pot-new').disabled=lock||read;
    $('pt-3d').disabled=$('pot-3d').disabled=lock||read;
    $('pt-dia').disabled=$('pt-today').disabled=lock;
    $('pt-history').hidden=!read;
    msg('pt-history',read?'Consulta del '+fecha(fechaMapa())+' · Límites y rotaciones según el historial disponible. Vuelve a Hoy para editar.':'');
    $('pt-drawer').hidden=!!editor;form.hidden=!editor;
    $('pt-drawer').inert=!!modo;
    for(const id of ['add','walk','pencil','track','ruler','pin','infra']){
        const key='pt-'+id,on=modo===id||id==='add'&&editor&&!modo;
        $(key).setAttribute('aria-pressed',String(!!on));
        $(key).disabled=!!editor?.guardando||(read&&!['ruler','track'].includes(id))||!!(editor&&['pin','ruler','infra'].includes(id))||(modo!==id&&!!modo&&id!=='add');
    }
    $('pt-overlay').hidden=modo!=='pencil';
    $('pt-hud').hidden=!editor&&!['ruler','infra'].includes(modo);
    $('pt-stage').classList.toggle('pt-drawing',!!editor||['pin','ruler','cut','infra'].includes(modo));
    if(!editor)detalle();
    if(!s)return;
    guia();
}
function guia(){
    const stop=btn('Terminar',parar),cancel=btn('Cancelar',parar),reset=btn('Repetir',()=>{ruta=[];lineas?.clearLayers();guia()});
    if(modo==='ruler'){
        msg('pt-hud',distance(G.length(ruta))+(ruta.length>2?' · '+area(ruta):''));
        help('Toca los puntos a medir. La distancia sigue el recorrido.',[btn('Deshacer',()=>{ruta.pop();trazar();guia()}),stop]);return;
    }
    if(modo==='infra'){
        const d=seleccionOr,t=infraTipos[d.tipo],min={point:1,line:2,polygon:3}[t.geo];
        const measure=t.geo==='polygon'&&ruta.length>=3?area(ruta):t.geo==='point'?'Ubicación':distance(G.length(ruta));
        msg('pt-hud',t.label+' · '+ruta.length+' puntos · '+measure);$('pt-hud').hidden=false;
        const finish=btn('Revisar y guardar',()=>editarInfra(d.finca,{...d,puntos:ruta.slice()},d.edit),true);finish.disabled=ruta.length<min;
        const undo=btn('Deshacer',()=>{if(infraHistory.length){ruta=infraHistory.pop();trazar();guia()}});undo.disabled=!infraHistory.length;
        const resetPath=btn('Reiniciar',()=>{recordInfra();ruta=[];trazar();guia()});resetPath.disabled=!ruta.length;
        return help((t.geo==='point'?'Toca para colocar o arrastra el punto.':t.geo==='line'?'Haz clic para prolongar el camino. Arrastra los puntos para corregir.':'Marca las esquinas en orden. Arrastra los puntos para ajustar.')+' '+measure,
            [undo,resetPath,finish,cancel]);
    }
    if(modo==='pin')return help('Toca el lugar del pozo, portón o referencia.',[cancel]);
    if(modo==='move'||modo==='union')return help(modo==='move'?'Toca el potrero de destino para el lote '+seleccionOr.lote+'.':'Toca un terreno vecino que comparta una cerca.',[btn('Elegir de la lista',listaDestino),cancel]);
    if(modo==='cut'){
        if(ruta.length===2)return help('A en turquesa y B en naranja. Revisa la división.',[btn('Ver hectáreas',confirmarCorte,true),reset,cancel]);
        return help(ruta.length?'Toca el segundo punto del corte.':'Marca dos puntos. El corte se prolonga hasta los linderos.',[reset,cancel]);
    }
    if(modo==='track'||modo==='walk')return help((modo==='walk'?'Recorriendo el lindero':'Siguiendo tu ubicación')+' · '+(calidad||'Buscando GPS…')+' · Mantén abierta la pantalla.',[btn('Detener',parar,true)]);
    if(modo==='pencil')return help('Desliza el dedo sobre el lindero. Al soltar podrás ajustar las esquinas.',[cancel]);
    if(editor){
        const undo=btn('Deshacer',()=>$('pot-undo').click());undo.disabled=!editor.pasos.length;
        const list=[undo,btn('Revisar',()=>form.scrollIntoView({block:'nearest',behavior:'smooth'}),true)];
        return help(editor.ps.length<3?'Toca cada esquina. Usa dos dedos para acercarte.':'Arrastra una esquina para ajustarla o toca para añadir otra.',list);
    }
    if(pasado())return help('Vista histórica de solo lectura.',[btn('Volver a hoy',hoyMapa)]);
    if(s.farm!=='Global'&&!limite(s.farm).length&&!rows.length)return help('Crea tu primer potrero o camino. No necesitas marcar el perímetro.',[btn('Usar GPS',ubicar),btn('Nuevo terreno',()=>editar(null),true),btn('Construir',nuevaInfra)]);
    if(elegido())return help(elegido().nombre+' · '+area(puntos(elegido())),[btn('Ver ficha',()=>$('pt-drawer').scrollIntoView({behavior:'smooth',block:'nearest'})),btn('Cerrar',()=>seleccionar('',false))]);
    help('Toca un terreno o infraestructura para editar. Puedes construir alrededor de los potreros.',[btn('Ubicarme',ubicar),btn('Nuevo terreno',()=>editar(null)),btn('Construir',nuevaInfra,true)]);
}
const colors=['#59d9b7','#90cb66','#ffbf45','#ed7555','#dd475b'];
let soloFoto=false;
function verFoto(on){
    soloFoto=on;
    $('pt-foto').textContent=on?'Ver trazos':'Solo foto';
    $('pt-foto').setAttribute('aria-pressed',String(on));
    $('pt-foto').title=on?'Mostrar terrenos y referencias':'Ocultar los trazos guardados para inspeccionar el terreno';
}
$('pt-foto').onclick=()=>{verFoto(!soloFoto);poligonos()};
function poligonos(){
    if(!guardados||!s)return;
    guardados.clearLayers();
    const foto=(baseKey==='sat'||sinRed?.using())&&!['union','move'].includes(modo)
        &&(rows.some(r=>r.puntos?.length>=3)||fincas().some(f=>limite(f).length||config[f]?.referencias?.length||config[f]?.infraestructuraPlano?.length));
    $('pt-foto').hidden=!foto;
    if(!foto&&soloFoto)verFoto(false);
    // Sólo se ocultan elementos ya guardados. La regla, el GPS y el dibujo activo siguen visibles.
    if(soloFoto)return;
    const layer=$('pt-layer').value,rs=visible(),values=rs.map(stats),max=Math.max(0,...values.map(v=>v.metric||0));
    const legend=$('pt-legend'),chips=new Map(),occupied=[];
    legend.replaceChildren();
    const action=!editor&&['','union','move'].includes(modo);
    for(const f of fincas()){
        const lim=limite(f);
        if(lim.length&&!editor?.limite&&!pasado()){
            L.polygon(lim,{color:'#122d35',weight:6,opacity:.65,fill:false,interactive:false}).addTo(guardados);
            L.polygon(lim,{color:'#fff',weight:2.5,dashArray:'10 6',fill:false,interactive:false}).addTo(guardados);
        }
        if(!pasado())for(const p of config[f]?.referencias||[]){
            const marker=L.circleMarker(p,{radius:7,color:'#fff',fillColor:'#124658',weight:2,fillOpacity:1,interactive:action&&!modo,bubblingMouseEvents:false}).addTo(guardados);
            if(labelOn&&!editor&&!modo)marker.bindTooltip(el('span',p.nombre),{permanent:true,direction:'top',className:'pt-tip pt-poi'});
            marker.on('click',()=>verPunto(f,p));
        }
    }
    const order=rs.map((r,i)=>i).sort((a,b)=>Number(rs[b].id===sel)-Number(rs[a].id===sel));
    for(const i of order){
        const r=rs[i],ps=puntos(r),z=values[i],on=sel===r.id;
        if(ps.length<3||editor?.base?.id===r.id)continue;
        const color=layer==='uso'?(tint[z.key]||tint.otro):z.metric==null?'#b1c2cb':colors[max?Math.min(4,Math.floor(5*z.metric/max)):0];
        const desc=layer==='uso'?estadoCorto(r,z):z.metric==null?'Sin datos':fmt(z.metric)+' '+({peso:'kg/ha',rend:'t/ha',costo:'$/ha'})[layer];
        if(layer==='uso')chips.set(names[z.key]||'Otro',color);
        if(on)L.polygon(ps,{color:'#fff',weight:7,fill:false,interactive:false}).addTo(guardados);
        const poly=L.polygon(ps,{color,weight:on?4:2.5,fillColor:color,fillOpacity:on?.48:layer==='uso'?.28:.48,interactive:action,bubblingMouseEvents:false}).addTo(guardados);
        poly.on('click',()=>{if(editor)return;if(modo==='union'||modo==='move')destinoMapa(r);else if(!modo)seleccionar(r.id,false)});
        if(labelOn&&!editor&&(!modo||modo==='move'||modo==='union')){
            const center=map.latLngToContainerPoint(poly.getCenter()),bounds=poly.getBounds();
            const w=Math.abs(map.latLngToContainerPoint(bounds.getNorthWest()).x-map.latLngToContainerPoint(bounds.getNorthEast()).x);
            const big=on||w>120;
            const textEl=el('div');textEl.append(el('strong',r.nombre));if(big)textEl.append(el('small',fmt(z.size)+' ha · '+desc));
            const width=Math.min(big?188:120,Math.max(big?125:45,r.nombre.length*7+20));
            if(big&&!pasado()&&layer==='uso'&&z.g&&z.e==='pastoreo')textEl.append(el('small',z.n+' animales'+(z.c.lote?' · '+z.c.lote:'')));
            const show=on||w>40&&!occupied.some(p=>Math.abs(p.x-center.x)<(p.width+width)/2&&Math.abs(p.y-center.y)<(big?48:30));
            center.width=width;
            if(show)occupied.push(center);
            poly.bindTooltip(textEl,{direction:'center',permanent:show,className:'pt-tip',opacity:1,interactive:false});
        }
    }
    if(!pasado())for(const f of fincas())for(const a of config[f]?.infraestructuraPlano||[]){
        const t=infraTipos[a.tipo];if(!t||!a.puntos.length||modo==='infra'&&seleccionOr?.id===a.id)continue;
        const opts={color:t.color,weight:a.tipo==='camino'?6:3.5,opacity:1,fillColor:t.color,fillOpacity:.22,
            dashArray:a.estado==='existente'?null:'7 5',interactive:action&&!modo,bubblingMouseEvents:false};
        if(a.tipo==='porton')opts.fillColor=a.accionamiento==='electrico'?'#00aacb':'#eab265';
        const shape=(t.geo==='point'?L.circleMarker(a.puntos[0],{...opts,radius:8,color:'#fff',fillOpacity:1}):
            t.geo==='line'?L.polyline(a.puntos,opts):L.polygon(a.puntos,opts)).addTo(guardados);
        if(labelOn&&!editor&&!modo)shape.bindTooltip(el('span',a.nombre+(a.tipo==='porton'?' · '+(a.accionamiento==='electrico'?'Eléctrico':'Manual')+' · '+(a.abierto?'Abierto':'Cerrado'):'')),{permanent:false,direction:'top',className:'pt-tip pt-poi'});
        shape.on('click',()=>verInfra(f,a));
        chips.set(t.label,t.color);
    }
    if(!rs.length)chips.set('Perímetro','#94b7bd');
    if(layer!=='uso'&&rs.length){
        if(max)legend.append(el('span','Menor'),...colors.map(c=>dot(c)),el('span','Mayor · '+fmt(max)));
        chips.set('Sin datos','#b1c2cb');
    }
    for(const [k,c] of chips){const label=el('span');label.append(dot(c),document.createTextNode(k));legend.append(label)}
}
function dot(c){const x=el('i');x.style.backgroundColor=c;return x}
function seleccionar(id,centrar){
    if(editor||!s||modo)return;
    if(soloFoto)verFoto(false);
    sel=id;select.value=id;
    controles();if(centrar&&elegido())enfocar(puntos(elegido()));poligonos();
    $('pt-drawer').scrollTop=0;
}
function snap(p){
    const e=editor;
    if(!e||!fi.iman.checked||!map||e.limite)return p;
    const f=e.base?.finca||(s.farm==='Global'?fi.finca.value:s.farm);
    let best=p,limit=Math.min(6,Math.max(.2,G.meters(p,map.containerPointToLatLng(map.latLngToContainerPoint(p).add([10,0])))));
    const paths=[limite(f),...rows.filter(a=>a.finca===f&&a.id!==e.base?.id).map(puntos)];
    for(const path of paths)for(const q of path){const d=G.meters(q,p);if(d<limit){best=q;limit=d}}
    if(best===p)for(const path of paths)path.forEach((a,i)=>{
        const q=G.nearest(a,path[(i+1)%path.length],p),d=G.meters(p,q);
        if(d<limit){best=q;limit=d}
    });
    return {...best};
}
function agregarPunto(e,p){
    if(e.guardando||!G.valid(p))return;
    const x=snap({lat:p.lat,lng:p.lng});
    if(e.ps.some(q=>G.near(q,x))){msg('pot-edit-msg','Esa esquina ya está marcada. El cierre del polígono es automático.');return}
    if(e.ps.length>=600){problem('Límite de 600 esquinas. Simplifica el trazo.');return}
    anotar(e);e.ps.push(x);e.i=e.ps.length-1;dibujar();
}
function datos(){
    const e=editor;if(!e)return;
    const text=e.ps.length+' pts · '+area(e.ps)+' · '+distance(G.length(e.ps,true));
    const f=e.base?.finca||(s?.farm==='Global'?fi.finca.value:s?.farm);
    const outside=!e.limite&&e.ps.length>=3&&limite(f).length&& !G.test(e.ps)&&!G.contains(limite(f),e.ps);
    msg('pot-points',text+(e.i>=0?' · Punto '+(e.i+1)+' seleccionado':'')+(outside?' · Fuera del contorno de referencia (permitido)':''));
    $('pot-insert').disabled=e.i<0||e.ps.length<2;$('pot-remove').disabled=e.i<0;$('pot-undo').disabled=!e.pasos.length;
    msg('pt-hud',text);$('pt-hud').hidden=false;
    guia();programarBorrador();
}
        function anotar(e){e.pasos.push({ps:e.ps.map(p=>({...p})),i:e.i});if(e.pasos.length>100)e.pasos.shift();msg('pot-edit-msg','');}
        function dibujar(){
            datos();if(!edicion)return;edicion.clearLayers();const e=editor;if(!e)return;
            const l=L.polygon(e.ps,{color:'#fff',dashArray:'7 5',weight:3,fillColor:'#158477',fillOpacity:.45,interactive:false}).addTo(edicion);
            if(modo||e.guardando)return;
e.ps.forEach((p,i)=>{
                const mark=L.marker(p,{draggable:true,bubblingMouseEvents:false,title:'Punto '+(i+1),icon:L.divIcon({className:'pot-vertex'+(e.i===i?' selected':''),html:String(i+1),iconSize:[26,26],iconAnchor:[13,13]})}).addTo(edicion);
                mark.on('click',()=>{e.i=i;dibujar();});
                mark.on('dragstart',()=>{anotar(e);e.i=i;});
                mark.on('drag',()=>{const loc=mark.getLatLng().wrap();e.ps[i]={lat:Math.min(85,Math.max(-85,loc.lat)),lng:loc.lng};l.setLatLngs(e.ps);datos();});mark.on('dragend',()=>{e.ps[i]=snap(e.ps[i]);dibujar()});
            });
        }
        async function init(s0){
            try{
                const L=await cargar();if(s!==s0||!s0.activa())return;
                falla='';alertaMapa();
                if(!map){
                    map=L.map('pot-map',{scrollWheelZoom:true,zoomControl:false,doubleClickZoom:false,zoomSnap:.1,zoomDelta:1}).setView([8,-66],6);
                    const imagen=(window.DetalleMapa?.layer(L)||L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community',maxNativeZoom:17,maxZoom:20})).addTo(map);
                    const calles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxNativeZoom:19,maxZoom:20});
baseLayers={sat:imagen,calles};L.control.zoom({position:'bottomright'}).addTo(map);L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
                    const reintentar=L.control({position:'bottomleft'});
                    reintentar.onAdd=()=>{const b=L.DomUtil.create('button','fin-secondary');b.type='button';b.textContent='Recargar mapa';b.style.background='#fff';b.style.color='#17334a';L.DomEvent.disableClickPropagation(b);L.DomEvent.on(b,'click',()=>{if(!sinRed?.returnLive()){if(map.hasLayer(imagen))imagen.redraw();else calles.redraw();}});return b;};reintentar.addTo(map);
                    imagen.on('tileerror',()=>{if(s&&!sinRed?.using()&&map.hasLayer(imagen)){sinImagen=true;alertaMapa();sinRed?.tileError()}});
                    calles.on('tileerror',()=>{if(s&&map.hasLayer(calles))sinRed?.tileError()});imagen.on('tileload',()=>{if(s&&sinImagen){sinImagen=false;alertaMapa();}});
                    guardados=L.layerGroup().addTo(map);edicion=L.layerGroup().addTo(map);
                    const paneGPS=map.createPane('potGPS');
                    paneGPS.style.zIndex='450';paneGPS.style.pointerEvents='none';
                    capaGPS=L.layerGroup().addTo(map);
lineas=L.layerGroup().addTo(map);map.on('click',ev=>mapaClick(ev.latlng.wrap()));map.on('mousemove',ev=>previewInfra(ev.latlng.wrap()));map.on('mouseout',()=>infraGhost?.setLatLngs([]));map.on('zoomend',()=>{if(s&&guardados)poligonos()});
if(window.ResizeObserver)new ResizeObserver(()=>{if(s&&view==='map')map.invalidateSize()}).observe(stage);
                }
                if((settings().vista==='Mapa de referencia'?'calles':'sat')!==baseKey)$('pt-base').click();map.invalidateSize();poligonos();dibujar();iniciarVista();mostrarGPS();
                sinRed?.open(s0);
            }catch(e){if(s===s0&&s0.activa()){falla=e.message;alertaMapa();}}
        }

let infraHistory=[],infraGhost=null;
function recordInfra(){infraHistory.push(ruta.map(p=>({...p})));if(infraHistory.length>100)infraHistory.shift()}
function parar(){
    infraHistory=[];infraGhost=null;
    if(watch!=null)navigator.geolocation?.clearWatch(watch);
    watch=null;calidad='';modo='';ruta=[];freeStroke=null;seleccionOr=null;
    lineas?.clearLayers();mano.hidden=true;
    controles();poligonos();if(editor)dibujar();
}
function iniciar(key,origen=null){
    if(!s||editor?.guardando||modo||!map)return false;
    modo=key;seleccionOr=origen;ruta=key==='infra'&&origen?.puntos?origen.puntos.map(p=>({...p})):[];
    if(key==='infra'){infraHistory=[];if(soloFoto)verFoto(false)}
    controles();poligonos();if(editor)dibujar();if(key==='infra')trazar();return true;
}
function previewInfra(p){
    if(modo!=='infra'||!infraGhost||!ruta.length||!G.valid(p))return;
    const t=infraTipos[seleccionOr.tipo];
    if(t.geo==='point'){infraGhost.setLatLngs([]);return}
    infraGhost.setLatLngs(t.geo==='polygon'&&ruta.length>1?[ruta.at(-1),p,ruta[0]]:[ruta.at(-1),p]);
}
function trazar(){
    lineas?.clearLayers();infraGhost=null;
    if(!ruta.length||!map)return;
    if(modo==='infra'){
        const t=infraTipos[seleccionOr.tipo],style={color:t.color,weight:seleccionOr.tipo==='camino'?7:4,fillColor:t.color,fillOpacity:.28,interactive:false};
        const outline=L.polyline(ruta,{color:'#15333a',weight:style.weight+4,interactive:false}).addTo(lineas);
        const shape=(t.geo==='polygon'?L.polygon(ruta,style):L.polyline(ruta,style)).addTo(lineas);
        infraGhost=L.polyline([],{color:t.color,weight:3,dashArray:'6 6',interactive:false}).addTo(lineas);
        ruta.forEach((p,i)=>{
            const marker=L.marker(p,{draggable:true,bubblingMouseEvents:false,title:'Punto '+(i+1)+' · Arrastra para ajustar',icon:L.divIcon({className:'pot-vertex selected',html:String(i+1),iconSize:[26,26],iconAnchor:[13,13]})}).addTo(lineas);
            marker.on('dragstart',()=>{recordInfra();infraGhost?.setLatLngs([])});
            marker.on('drag',()=>{const loc=marker.getLatLng().wrap();ruta[i]={lat:Math.min(85,Math.max(-85,loc.lat)),lng:loc.lng};shape.setLatLngs(ruta);outline.setLatLngs(ruta);guia()});
            marker.on('dragend',()=>{ignoreClick=Date.now()+250;trazar();guia()});
        });
        return;
    }
    L.polyline(ruta,{color:'#112830',weight:6,interactive:false}).addTo(lineas);
    L.polyline(ruta,{color:'#fff',weight:3,dashArray:'6 6',interactive:false}).addTo(lineas);
    for(const p of ruta)L.circleMarker(p,{radius:5,weight:2,color:'#fff',fillColor:'#007568',fillOpacity:1,interactive:false}).addTo(lineas);
}
function mapaClick(p){
    if(!activa()||!G.valid(p)||Date.now()<ignoreClick||editor?.guardando)return;
    const q={lat:p.lat,lng:p.lng};
    if(modo==='infra'){
        const t=infraTipos[seleccionOr.tipo];
        if(t.geo==='point'){recordInfra();ruta=[q]}
        else if(ruta.length<200&&!ruta.some(x=>G.near(x,q))){recordInfra();ruta.push(q)}
        else{problem('Punto repetido o límite de 200 puntos.');return}
        trazar();guia();
    }else if(modo==='ruler'){ruta.push(q);trazar();guia()}
    else if(modo==='cut'){
        if(ruta.length===2)return;
        ruta.push(q);trazar();
        if(ruta.length===2)try{
            const parts=partes();
            parts.forEach((ps,i)=>{
                const shape=L.polygon(ps,{color:i?'#ff9f35':'#19ddc1',weight:3,fillOpacity:.6,interactive:false}).addTo(lineas);
                shape.bindTooltip(el('strong',(i?'B':'A')+' · '+area(ps)),{permanent:true,direction:'center',className:'pt-tip'});
            });
        }catch(err){problem(error(err));ruta=[];trazar()}
        guia();
    }else if(modo==='pin')nuevoPunto(q);
    else if(!modo&&editor)agregarPunto(editor,q);
    else if(!modo&&sel)seleccionar('',false);
}
$('pt-base').onclick=()=>{
    if(!map||sinRed?.returnLive())return;
    map.removeLayer(baseLayers[baseKey]);baseKey=baseKey==='sat'?'calles':'sat';
    baseLayers[baseKey].addTo(map);$('pt-base').lastChild.textContent=baseKey==='sat'?'Calles':'Satélite';sinImagen=false;alertaMapa();poligonos();
};
$('pt-base').lastChild.textContent='Calles';
$('pt-labels').onclick=()=>{if(soloFoto){verFoto(false);labelOn=true}else labelOn=!labelOn;$('pt-labels').setAttribute('aria-pressed',String(labelOn));poligonos()};
$('pt-layer').onchange=()=>{verFoto(false);poligonos()};
$('pt-ruler').onclick=()=>modo==='ruler'?parar():iniciar('ruler');
$('pt-pin').onclick=()=>{if(modo==='pin')parar();else if(farm())iniciar('pin')};
$('pt-infra').onclick=()=>{if(modo==='infra')parar();else nuevaInfra()};
$('pt-add').onclick=()=>{if(modo)parar();if(!editor)desdeMapa()};
function desdeMapa(){
    if(!s||pasado())return;
    editar(null);
}
// Ambos visores guardan el mismo documento transaccional de la finca.
async function guardarInfra(start,f,data,opts){
    if(!start.activa()||!config[f]||pasado())throw Error('Vuelve a abrir el plano de hoy.');
    const next=await T.commit(start,f,[],{infra:data,...opts});
    if(start.activa()&&(config[f]?.version||0)<=next.version){
        config[f]={...config[f],...next};actualizar();
    }
}
async function guardarTerreno3D(start,f,data,opts){
    if(!start.activa()||!config[f]||pasado())throw Error('Vuelve a abrir el plano de hoy.');
    const nombre=String(data.nombre||'').trim(),uso=data.uso;
    if(!nombre||nombre.length>100||!Object.hasOwn(usos,uso))throw Error('Revisa el nombre y uso del terreno.');
    const issue=G.test(data.puntos);if(issue)throw Error(issue);
    const old=opts.edit?all.find(r=>r.id===data.id&&r.finca===f&&T.esActivo(r)):null;
    if(opts.edit&&(!old||(old.revision||0)!==opts.baseRevision))throw Error('El terreno cambió. Abre de nuevo su ficha.');
    if(old&&uso!==(old.uso||'pasto')&&bloqueado(old))throw Error('Completa la actividad pendiente antes de cambiar el uso.');
    if(old&&JSON.stringify(puntos(old))!==JSON.stringify(data.puntos)){
        for(const gate of config[f].infraestructuraPlano||[]){
            if(gate.tipo!=='porton'||gate.terrenoId!==old.id)continue;
            const q=T.gateGeo(data.puntos,gate.puntos[0],gate.paso||4);
            if(G.meters(q,gate.puntos[0])>.25)throw Error('El nuevo contorno desplaza el portón '+gate.nombre+'. Reubícalo o desvincúlalo antes de editar esta cerca.');
        }
    }
    const patch={nombre,uso,puntos:data.puntos.map(p=>({...p}))};
    if(!old)Object.assign(patch,ciclo(),{infraestructura:''});
    const result=await T.commit(start,f,[{base:old?{id:old.id,finca:f,revision:opts.baseRevision}:null,id:data.id,patch}]);
    if(start.activa())aplicar(result);
}
function aplicarRediseno(start,f,out){
    if(!start.activa())return;
    if(out.config&&(config[f]?.version||0)<=out.config.version)config[f]={...config[f],...out.config};
    aplicar(out.rows||out);
}
async function guardarRediseno3D(start,f,d){
    if(!start.activa()||!config[f]||pasado())throw Error('Vuelve a abrir el plano de hoy.');
    const a=all.find(r=>r.id===d.id&&r.finca===f&&T.esActivo(r));
    if(!a||(a.revision||0)!==d.baseRevision||bloqueado(a))throw Error('El terreno cambió o tiene una actividad pendiente.');
    const nombre=String(d.nombre||'').trim();if(!nombre||nombre.length>100)throw Error('Revisa el nombre.');
    const uso=a.uso||'pasto',keys=T.esPasto(a)?['capacidad']:uso==='palma'?camposPalma:[];
    let changes,other;
    if(d.type==='split'){
        const nameB=String(d.nombreB||'').trim();if(!nameB||nameB.length>100)throw Error('Escribe el nombre de B.');
        if(!Array.isArray(d.cut)||d.cut.length!==2||!d.cut.every(G.valid))throw Error('Marca dos puntos del corte.');
        const [A,B]=G.split(puntos(a),...d.cut);other=d.other;
        const first={nombre,uso,puntos:A,bitacoraMapa:linea(a,'División 3D · '+nameB)};
        const second={nombre:nameB,uso,puntos:B,...ciclo(),bitacoraMapa:linea(null,'División 3D de '+a.nombre)};
        for(const k of keys)if(a[k]!=null&&a[k]!==''){
            const n=Number(d.allocations?.[k]??0),total=Number(a[k]);
            if(!Number.isInteger(n)||n<0||n>total)throw Error('Revisa la distribución de '+k+'.');
            first[k]=total-n;second[k]=n;
        }
        for(const k of T.esPasto(a)?['pasto']:uso==='palma'?['variedad','siembra']:[])if(a[k])second[k]=a[k];
        changes=[{base:a,patch:first},{id:other,base:null,patch:second}];
    }else if(d.type==='join'){
        const b=all.find(r=>r.id===d.other&&r.finca===f&&T.esActivo(r));
        if(!b||a.id===b.id||(b.revision||0)!==d.otherRevision||(b.uso||'pasto')!==uso||bloqueado(b))throw Error('El otro terreno cambió, tiene otro uso o no está libre.');
        other=b.id;
        const patch={nombre,uso,puntos:G.join(puntos(a),puntos(b)),bitacoraMapa:linea(a,'Unión 3D con '+b.nombre)};
        for(const k of keys)patch[k]=a[k]!=null&&a[k]!==''&&b[k]!=null&&b[k]!==''?Number(a[k])+Number(b[k]):null;
        changes=[{base:a,patch},{base:b,patch:{archivadoEn:hoy(),fusionDestino:a.id}}];
    }else throw Error('Rediseño no válido.');
    const out=await T.commit(start,f,changes,{revision:d.revision,checkPlan:true,reshape:{type:d.type,keep:a.id,other}});
    aplicarRediseno(start,f,out);
}
function nuevaInfra(){
    if(editor||modo||pasado())return;
    const f=farm();if(!f)return;
    if(!map||!config[f]){problem('Espera a que cargue el plano.');return}
    const begin=k=>{
        const count=(config[f]?.infraestructuraPlano||[]).filter(a=>a.tipo===k).length+1;
        iniciar('infra',{finca:f,id:crypto.randomUUID(),tipo:k,nombre:infraTipos[k].label.split(' / ')[0]+' '+count,
            estado:'proyectado',ancho:infraTipos[k].ancho||0,notas:'',planRevision:config[f]?.version||0,edit:false});
    };
    const shortcuts=el('div',null,'pt-stack');
    for(const k of ['camino','corral','bebedero','porton','electrica','cerca']){
        const b=btn(infraTipos[k].label,()=>{modalMap.close();begin(k)},k==='camino');
        b.type='button';shortcuts.append(b);
    }
    const tipo=selectOf(Object.entries(infraTipos).map(([k,t])=>[k,t.label]));
    ask('Construir en el satélite',[note('Elige un elemento y dibuja de inmediato, incluso fuera del contorno de referencia.'),shortcuts,label('Todos los tipos',tipo)],async start=>{
        if(start.activa())begin(tipo.value);
    },'Trazar');
}
function verInfra(f,a){
    if(editor||modo||pasado())return;
    if(s.farm==='Global'){problem('Selecciona '+f+' para editar esta infraestructura.');return}
    editarInfra(f,{...a,planRevision:config[f]?.version||0,baseRevision:a.revision||0},true);
}
function editarInfra(f,a,edit){
    const t=infraTipos[a.tipo],nombre=field('text',a.nombre),estado=selectOf([['proyectado','Proyectado'],['existente','Existente']],a.estado);
    const notas=field('text',a.notas||'',false);notas.maxLength=500;
    const ancho=field('number',a.ancho||t.ancho||5);ancho.min=t.min||1;ancho.max=t.max||40;ancho.step='.5';
    const summary=t.geo==='polygon'?area(a.puntos):t.geo==='line'?distance(G.length(a.puntos)):a.puntos[0].lat.toFixed(6)+', '+a.puntos[0].lng.toFixed(6);
    const fields=[note(f+' · '+t.label+' · '+summary),label('Nombre',nombre),label('Estado',estado),...(t.ancho?[label('Ancho (m)',ancho)]:[]),label('Notas',notas)];
    if(limite(f).length&&!T.infraDentro(limite(f),a.puntos,t.geo))fields.unshift(note('Parte del trazo está fuera del contorno de referencia. Puedes guardarlo igualmente.'));
    const gate=a.tipo==='porton',motor=selectOf([['manual','Manual'],['electrico','Eléctrico']],a.accionamiento||'manual');
    const apertura=selectOf([['cerrado','Cerrado'],['abierto','Abierto']],a.abierto?'abierto':'cerrado');
    const paso=field('number',a.paso||4);paso.min=1;paso.max=20;paso.step=.5;
    const owner=selectOf([['','Ubicación libre'],...rows.filter(r=>r.finca===f).map(r=>[r.id,r.nombre])],a.terrenoId||'');owner.required=false;
    if(a.corralId)fields.push(note('Instalación vinculada a una corraleja · Edita la conexión desde Construir en 3D.'));
    if(gate){fields.push(label('Accionamiento',motor),label('Estado en el plano',apertura),label('Ancho de paso (m)',paso));if(!a.corralId)fields.push(label('Ajustar a la cerca de',owner));}
    const meta={};
    const quantity=(key,title,min,max,step)=>{const input=field('number',a[key]??'',false);input.min=min;input.max=max;input.step=step;meta[key]=input;fields.push(label(title,input))};
    if(['tanque','bebedero'].includes(a.tipo))quantity('capacidadLitros','Capacidad (litros)',0,1000000000,.1);
    if(a.tipo==='tuberia')quantity('diametroMm','Diámetro registrado (mm)',1,2000,.1);
    if(a.tipo==='cerca_electrica')quantity('hilos','Número de hilos',1,30,1);
    if(a.tipo==='energizador'){meta.alimentacion=selectOf([['sin_definir','Sin definir'],['red','Red eléctrica'],['autonoma','Autónomo (solar / batería)']],a.alimentacion||'sin_definir');fields.push(label('Alimentación declarada',meta.alimentacion))}
    const data=()=>({...a,...Object.fromEntries(Object.entries(meta).map(([k,v])=>[k,v.value])),nombre:nombre.value.trim(),estado:estado.value,notas:notas.value.trim(),ancho:t.ancho?Number(ancho.value):0,
        ...(gate?{accionamiento:motor.value,abierto:apertura.value==='abierto',paso:Number(paso.value),terrenoId:a.corralId?'':owner.value}:{})});
    if(!modo&&edit){
        fields.push(btn('Ajustar trazado / mover',()=>{modalMap.close();iniciar('infra',{...data(),finca:f,edit:true});enfocar(a.puntos)}));
        fields.push(btn('Redibujar completo',()=>{modalMap.close();iniciar('infra',{...data(),puntos:[],finca:f,edit:true})}));
        fields.push(btn('Eliminar elemento',()=>{
            modalMap.close();
            ask('Eliminar '+a.nombre,[note('Solo se quitará esta infraestructura. Los terrenos y las rotaciones no se modificarán.')],async start=>{
                await guardarInfra(start,f,a,{edit:true,remove:true,revision:a.planRevision,baseRevision:a.baseRevision});
                if(start.activa())notice('Infraestructura eliminada.');
            },'Confirmar eliminación');
        }));
    }
    ask(edit?'Editar infraestructura':'Guardar infraestructura',fields,async start=>{
        const x=data();
        if(gate&&x.corralId){
            const parent=(config[f]?.infraestructuraPlano||[]).find(a=>a.id===(x.cercaId||x.corralId));
            if(!parent)throw Error('No está disponible la cerca vinculada. Revisa la corraleja.');
            x.puntos=[T.gateGeo(parent.puntos,x.puntos[0],x.paso,!x.cercaId)];
        }
        if(gate&&x.terrenoId){
            const r=rows.find(p=>p.finca===f&&p.id===x.terrenoId);
            if(!r)throw Error('Selecciona un terreno disponible.');
            x.puntos=[T.gateGeo(puntos(r),x.puntos[0],x.paso)];
        }
        await guardarInfra(start,f,x,{edit,revision:a.planRevision,...(edit?{baseRevision:a.baseRevision}: {})});
        if(start.activa()){if(modo==='infra')parar();notice('Infraestructura guardada.')}
    },'Guardar');
}
function nuevoPunto(p){
    const f=farm();if(!f)return;
    const tipo=selectOf(['Pozo','Portón','Bebedero','Cerca','Corral','Camino','Drenaje','Almacén','Otro'].map(k=>[k,k]));
    const nombre=field();
    ask('Nueva referencia',[label('Tipo',tipo),label('Nombre',nombre),note(p.lat.toFixed(6)+', '+p.lng.toFixed(6))],async start=>{
        if(!nombre.value.trim())throw Error('Indica el nombre de la referencia.');
        await T.commit(start,f,[],{poi:{...p,tipo:tipo.value,nombre:nombre.value.trim(),id:crypto.randomUUID()}});
        if(start.activa()){parar();notice('Referencia guardada.')}
    },'Guardar punto');
}
function verPunto(f,p){
    if(editor||modo)return;
    ask(p.nombre,[note(f+' · '+p.tipo+' · '+p.lat.toFixed(6)+', '+p.lng.toFixed(6)),note('Solo se quitará esta referencia del mapa.')],async start=>{
        await T.commit(start,f,[],{poi:p,remove:true});if(start.activa())notice('Referencia eliminada.');
    },'Quitar punto');
}
function startGPS(key){
    if(modo===key){parar();return}
    if(!navigator.geolocation||!window.isSecureContext){problem('Activa la ubicación y abre el ERP por HTTPS.');return}
    if(key==='walk'&&!editor){desdeMapa();if(!editor)return}
    if(!iniciar(key))return;
    limpiarGPS();
    const start=s,precision=Number(settings().gps)||15;
    try{
        const token=navigator.geolocation.watchPosition(pos=>{
            if(watch!==token||!start.activa()||modo!==key)return;
            const {latitude:lat,longitude:lng,accuracy}=pos.coords,p={lat,lng};
            if(!G.valid(p)||!Number.isFinite(accuracy)||accuracy<0)return;
            gps={punto:p,precision:accuracy};primera=false;mostrarGPS();controlesGPS();
            calidad='±'+Math.ceil(accuracy)+' m';
            if(key==='walk'&&editor){
                if(accuracy>precision)calidad+=' · En pausa, máximo '+precision+' m';
                else if(!editor.ps.length||G.meters(editor.ps.at(-1),p)>=Math.max(3,accuracy*.8)){
                    if(editor.ps.length>=600){parar();problem('Se alcanzaron 600 puntos. Revisa el recorrido.');return}
                    agregarPunto(editor,p);
                }
            }
            guia();
        },err=>{
            if(watch!==token||!start.activa())return;
            if(err.code===1){parar();problem('Permite el uso de la ubicación para recorrer el terreno.')}
            else{calidad='Esperando señal';guia()}
        },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
        watch=token;
    }catch{parar();problem('No se pudo iniciar el GPS.')}
}
$('pt-walk').onclick=()=>startGPS('walk');$('pt-track').onclick=()=>startGPS('track');
$('pt-pencil').onclick=()=>{
    if(modo==='pencil'){parar();return}
    if(!editor)desdeMapa();
    if(editor)iniciar('pencil');
};
function aMapa(ev){
    const q=map.mouseEventToLatLng(ev).wrap();return {lat:q.lat,lng:q.lng};
}
mano.onpointerdown=ev=>{
    if(!editor||modo!=='pencil'||freeStroke||!ev.isPrimary)return;
    ev.preventDefault();mano.setPointerCapture(ev.pointerId);editingPointer=ev.pointerId;
    freeStroke=[aMapa(ev)];editLayer=L.polyline(freeStroke,{weight:4,color:'#fff',interactive:false}).addTo(lineas);
};
mano.onpointermove=ev=>{
    if(!freeStroke||editingPointer!==ev.pointerId)return;
    const p=aMapa(ev);
    if(G.meters(p,freeStroke.at(-1))<.25||freeStroke.length>=6000)return;
    freeStroke.push(p);editLayer.addLatLng(p);
    msg('pt-hud',area(freeStroke)+' · '+distance(G.length(freeStroke)));
};
mano.onpointercancel=()=>{freeStroke=null;lineas?.clearLayers();datos()};
mano.onpointerup=ev=>{
    if(!freeStroke||editingPointer!==ev.pointerId||!editor)return;
    ignoreClick=Date.now()+450;
    const tolerance=Math.max(.3,G.meters(map.containerPointToLatLng([0,0]),map.containerPointToLatLng([2,0])));
    const path=G.simplify(freeStroke,tolerance).map(snap).filter((p,i,arr)=>!i||!G.near(p,arr[i-1]));
    if(path.length>2&&G.near(path[0],path.at(-1)))path.pop();
    if(path.length<2||path.length+editor.ps.length>600){problem('Repite el trazo con entre 2 y 600 esquinas.');parar();return}
    anotar(editor);editor.ps.push(...path);editor.i=editor.ps.length-1;parar();
};
function simplificar(){
    if(!editor||editor.ps.length<4)return;
    const ps=G.simplify(editor.ps,1.5);
    if(G.test(ps)||ps.length===editor.ps.length){msg('pot-edit-msg','No se puede simplificar más sin afectar el contorno.');return}
    anotar(editor);editor.ps=ps;editor.i=0;dibujar();
}
$('pot-undo').after(btn('Simplificar',simplificar));
function bloqueado(r){return r&&(r.mantenimiento||T.esPasto(r)&&(r.entrada>hoy()||['pastoreo','descanso'].includes(plan(r).e)))}
function empezarCorte(r){
    if(!farm()||editor||pasado()||!map)return;
    if(bloqueado(r)){problem('Termina el pastoreo, descanso, mantenimiento o planificación antes de dividir.');return}
    if(!r&&rows.length){problem('Elige el terreno que quieres dividir.');return}
    if(iniciar('cut',r))enfocar(r?puntos(r):limite(s.farm));
}
function partes(){return G.split(seleccionOr?puntos(seleccionOr):limite(s.farm),...ruta)}
const linea=(r,nota)=>[...(r?.bitacoraMapa||[]),{fecha:hoy(),nota}];
const camposPalma=['vivas','muertas','resiembras'];
function usosFinca(f){return Object.entries(usos).filter(([k])=>f!=='El Sur'||k!=='palma')}
function confirmarCorte(){
    if(modo!=='cut'||ruta.length!==2)return;
    const r=seleccionOr,f=s.farm,p=partes(),revision=config[f]?.version||0;
    const inputs=p.map((ps,i)=>({nombre:field('text',r?r.nombre+(i?' B':''):'Terreno '+(i?'B':'A')),uso:selectOf(usosFinca(f),r?.uso||'pasto')}));
    const nodes=[note('Perímetro original · '+area(r?puntos(r):limite(f)))];
    inputs.forEach((x,i)=>nodes.push(label((i?'B · Naranja':'A · Turquesa')+' · '+area(p[i]),x.nombre),label('Uso de '+(i?'B':'A'),x.uso)));
    const distribucion=[];
    if(r){
        inputs[0].uso.disabled=true;
        nodes.push(note('A conserva la ficha, los vínculos y el historial. B inicia una ficha nueva.'));
        const names={capacidad:'Capacidad',vivas:'Palmas vivas',muertas:'Palmas muertas',resiembras:'Resembradas'};
        for(const key of r.uso==='palma'?camposPalma:T.esPasto(r)?['capacidad']:[]){
            if(r[key]==null||r[key]==='')continue;
            const item=field('number','0');item.max=String(r[key]);
            const row=label(names[key]+' asignadas a B · total '+r[key],item);
            nodes.push(row);distribucion.push({row,item,key});
        }
        if(distribucion.length)nodes.push(note('El resto queda en A. Si cambia el uso de B, el total se conserva en A.'));
        inputs[1].uso.onchange=()=>{for(const {row,item} of distribucion)row.hidden=item.disabled=inputs[1].uso.value!==inputs[0].uso.value};
    }
    ask('Dividir en dos terrenos',nodes,async start=>{
        const changes=inputs.map((x,i)=>{
            const base=i?null:r,nombre=x.nombre.value.trim(),uso=x.uso.value;
            if(!nombre)throw Error('Escribe los dos nombres.');
            if(base&&uso!==(base.uso||'pasto'))throw Error('Conserva el uso de A. Podrás cambiarlo en su ficha.');
            const patch={nombre,uso,puntos:p[i],bitacoraMapa:linea(base,'División de '+(r?.nombre||f))};
            if(!base)Object.assign(patch,ciclo());
            return {base,id:base?.id||crypto.randomUUID(),patch};
        });
        if(r&&inputs[0].uso.value===inputs[1].uso.value){
            const first=changes[0].patch,second=changes[1].patch;
            for(const {item,key} of distribucion){second[key]=item.valueAsNumber;first[key]=Number(r[key])-second[key]}
            for(const key of T.esPasto(r)?['pasto']:r.uso==='palma'?['variedad','siembra']:[])if(r[key])second[key]=r[key];
        }
        const out=await T.commit(start,f,changes,{revision,checkPlan:true,...(r?{reshape:{type:'split',keep:r.id,other:changes[1].id}}:{})});
        if(start.activa()){parar();aplicarRediseno(start,f,out);seleccionar((out.rows||out)[0].id,false);notice('División guardada.')}
    },'Guardar división');
}
function empezarUnion(r){
    if(bloqueado(r)){problem('Termina las actividades del terreno antes de unirlo.');return}
    if(!rows.some(x=>x.id!==r.id&&x.finca===r.finca)){problem('Necesitas otro terreno en la misma finca.');return}
    if(iniciar('union',r))enfocar(totalPoints());
}
function listaDestino(){
    const r=seleccionOr;
    const opts=rows.filter(x=>x.finca===r.finca&&x.id!==r.id&&(modo!=='move'||T.esPasto(x)));
    const list=selectOf(opts.map(x=>[x.id,x.nombre+' · '+estadoCorto(x,stats(x))]));
    if(!opts.length){problem('No hay otro terreno disponible para esta acción.');return}
    ask('Elegir destino',[label('Terreno',list)],async start=>{
        const target=opts.find(x=>x.id===list.value);
        setTimeout(()=>{if(start.activa()&&seleccionOr===r)destinoMapa(target)},0);
    },'Continuar');
}
function destinoMapa(b){
    const a=seleccionOr;
    if(!b||!a||a.id===b.id||a.finca!==b.finca){problem('Elige otro terreno de la misma finca.');return}
    if(modo==='move'){confirmarMover(a,b);return}
    if(modo!=='union')return;
    if((a.uso||'pasto')!==(b.uso||'pasto')||bloqueado(b)){problem('Ambos terrenos deben tener el mismo uso y estar libres.');return}
    let ps;try{ps=G.join(puntos(a),puntos(b))}catch(e){problem(error(e));return}
    const nombre=field('text',a.nombre);
    lineas.clearLayers();L.polygon(ps,{color:'#fff',weight:4,interactive:false,dashArray:'8 6'}).addTo(lineas);
    ask('Unir terrenos',[note(a.nombre+' + '+b.nombre+' · '+area(ps)),label('Nombre del terreno unido',nombre),note('Se conserva la ficha de '+a.nombre+'. La ficha de '+b.nombre+' se archiva con sus registros y vínculos. Los movimientos anteriores siguen asociados a su parcela de origen.')],async start=>{
        if(!nombre.value.trim())throw Error('Escribe un nombre para el terreno.');
        const patch={nombre:nombre.value.trim(),puntos:ps,uso:a.uso||'pasto',bitacoraMapa:linea(a,'Unión con '+b.nombre)};
        for(const k of T.esPasto(a)?['capacidad']:a.uso==='palma'?camposPalma:[])patch[k]=a[k]!=null&&b[k]!=null?Number(a[k])+Number(b[k]):null;
        const out=await T.commit(start,a.finca,[{base:a,patch},{base:b,patch:{archivadoEn:hoy(),fusionDestino:a.id}}],{reshape:{type:'join',keep:a.id,other:b.id}});
        if(start.activa()){parar();aplicarRediseno(start,a.finca,out);seleccionar(a.id,true);notice('Terrenos unidos.')}
    },'Unir y archivar');
    modalMap.addEventListener('close',()=>{if(modo==='union')lineas.clearLayers()},{once:true});
}
function inicioMover(r){
    if(!r.lote||estado(r,hoy())!=='pastoreo'){problem('Se necesita una rotación activa con lote identificado. Revisa Gestionar rotación.');return}
    if(!rows.some(x=>x.id!==r.id&&x.finca===r.finca&&T.esPasto(x))){problem('Registra otro potrero en esta finca para poder trasladar el lote.');return}
    if(iniciar('move',r))enfocar(rows.filter(x=>x.finca===r.finca&&T.esPasto(x)).flatMap(puntos));
}
function confirmarMover(a,b){
    if(!T.esPasto(b)||bloqueado(b)){problem('El destino debe ser un potrero disponible, sin descanso, mantenimiento ni programación pendiente.');return}
    const n=herd(a,a).length,desc=field('number',a.descanso!==''&&a.descanso!=null?a.descanso:settings().descanso??'');
    desc.max='730';
    const out=field('date','',false);out.min=hoy();
    const nodes=[note(a.nombre+' → '+b.nombre+' · '+fecha(hoy())),group([['Lote',a.lote],['Animales identificados',n],['Capacidad',b.capacidad??'—'],['Superficie',area(puntos(b))]]),label('Días de descanso de '+a.nombre,desc),label('Salida prevista del destino (opcional)',out)];
    if(b.capacidad>0&&n>b.capacidad)nodes.push(note('Atención. El lote supera la capacidad estimada del destino.'));
    nodes.push(note('Se cerrará la rotación de origen y comenzará la del destino hoy. Los animales conservan su lote.'));
    ask('Mover lote completo',nodes,async start=>{
        if(out.value&&out.value<=hoy())throw Error('La salida debe ser posterior a hoy.');
        const patch={...ciclo(),lote:a.lote,entrada:hoy(),salida:out.value,descanso:settings().descanso??'',historialRotaciones:[...(b.historialRotaciones||[]),...(b.entrada?[ciclo(b)]:[])],bitacoraMapa:linea(b,'Entrada de '+a.lote+' desde '+a.nombre)};
        const result=await T.commit(start,a.finca,[{base:a,patch:{...ciclo(a),salida:hoy(),descanso:Number(desc.value),bitacoraMapa:linea(a,'Salida de '+a.lote+' hacia '+b.nombre)}},{base:b,patch}]);
        if(start.activa()){parar();aplicar(result);seleccionar(b.id,true);notice('Lote trasladado.')}
    },'Confirmar movimiento');
}
function mantenimiento(r){
    const texto=field(),estado=selectOf([['on','En mantenimiento'],['off','Finalizado']],r.mantenimiento?'off':'on');
    ask('Mantenimiento · '+r.nombre,[label('Trabajo realizado o pendiente',texto),label('Estado',estado)],async start=>{
        if(!texto.value.trim())throw Error('Describe el trabajo.');
        const flag=estado.value==='on';
        const out=await T.commit(start,r.finca,[{base:r,patch:{mantenimiento:flag,bitacoraMapa:linea(r,(flag?'Mantenimiento · ':'Finalizado · ')+texto.value.trim())}}]);
        if(start.activa()){aplicar(out);notice('Mantenimiento registrado.')}
    },'Guardar');
}

const fields=['nombre','uso','pasto','capacidad','condicion','agua','mantenimiento','variedad','siembra',...camposPalma,'infraestructura','iman','finca'];
function campos(){
    if(!editor)return;
    const f=editor.base?.finca||(s.farm==='Global'?fi.finca.value:s.farm);
    const lim=editor.limite;
    fi.uso.querySelector('[value=palma]').disabled=f==='El Sur';
    if(f==='El Sur'&&fi.uso.value==='palma')fi.uso.value='pasto';
    fi.nombre.parentNode.hidden=fi.uso.parentNode.hidden=$('pt-note-label').hidden=lim;
    fi.nombre.required=!lim;fi.iman.parentNode.hidden=lim;
    $('pt-grass').hidden=lim||fi.uso.value!=='pasto';$('pt-palm').hidden=lim||fi.uso.value!=='palma';
    for(const k of ['pt-palm','pt-grass'])for(const node of $(k).querySelectorAll('input,select'))node.disabled=$(k).hidden;
}
fi.uso.onchange=fi.finca.onchange=campos;
const keyLocal=(session,type)=>'gc.territorio.v1.'+session.uid+'.'+session.farm+'.'+type;
function readLocal(type,start=s){
    if(!start)return null;
    try{return JSON.parse(localStorage.getItem(keyLocal(start,type))||'null')}catch{return null}
}
function writeLocal(type,v,start=s){
    if(!start)return false;
    try{
        const key=keyLocal(start,type);
        if(v==null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(v));
        return true;
    }catch{msg('pot-edit-msg','Este dispositivo no permite guardar borradores. Conserva la pantalla abierta.');return false}
}
let draftTimer,queueError='',sending=null;
function programarBorrador(){
    clearTimeout(draftTimer);
    if(editor&&!editor.guardando)draftTimer=setTimeout(borrador,350);
}
function borrador(){
    clearTimeout(draftTimer);
    const e=editor;if(!e||!s||e.guardando)return;
    const values={};
    for(const k of fields)values[k]=fi[k].type==='checkbox'?fi[k].checked:fi[k].value;
    const data={values,ps:e.ps,limite:e.limite,id:e.id,revision:e.revision,base:e.base?{id:e.base.id,finca:e.base.finca,revision:e.base.revision||0}:null};
    if(writeLocal('draft',data)){msg('pt-storage','Borrador en este dispositivo');return true}
    return false;
}
form.addEventListener('input',programarBorrador);
function almacenamiento(){
    const box=$('pt-storage');box.replaceChildren();if(!s||editor)return;
    const draft=readLocal('draft'),queue=readLocal('queue')||[];
    if(!navigator.onLine)box.append(note('Sin conexión. El trazado queda en este dispositivo.'));
    if(draft)box.append(btn('Continuar borrador',()=>restaurar(draft)),btn('Descartar borrador',()=>{if(confirm('¿Descartar el borrador local de esta finca?')){writeLocal('draft',null);almacenamiento()}}));
    if(queue.length){
        box.append(note(queue.length+' guardados pendientes · '+(sending?'Sincronizando…':queueError||'Se enviarán con conexión al abrir este mapa.')));
        if(!sending){
            box.append(btn('Sincronizar',sync));
            if(!draft)box.append(btn('Revisar pendiente',()=>{
                const item=queue[0],change=item.changes[0],patch=change?.patch;
                if(!confirm('El guardado pendiente pasará a borrador. Revisa el trazo y vuelve a guardar.'))return;
                const base=change?.base?rows.find(x=>x.id===change.base.id):null;
                if(change?.base&&!base){problem('El terreno de origen ya no está disponible.');return}
                const data={limite:!!item.meta.limite,revision:config[item.f]?.version||0,base,id:change?.id,values:{...patch,finca:item.f},ps:patch?.puntos||item.meta.limite};
                if(writeLocal('draft',data)&&writeLocal('queue',queue.slice(1))){queueError='';restaurar(data)}
            }));
        }
    }
}
async function sync(){
    const start=s;if(!start?.activa()||!navigator.onLine||sending===start)return;
    if(!readLocal('queue')?.length){almacenamiento();return}
    sending=start;queueError='';almacenamiento();
    try{
        while(start.activa()&&navigator.onLine){
            const q=readLocal('queue',start)||[];if(!q.length)break;
            const item=q[0],out=await T.commit(start,item.f,item.changes,item.meta);
            const next=(readLocal('queue',start)||[]).filter(x=>x.token!==item.token);
            if(!writeLocal('queue',next,start))throw Error('No se pudo actualizar la cola local.');
            if(start.activa()){aplicar(out);notice('Trazo sincronizado.')}
        }
    }catch(err){if(start.activa())queueError=error(err)}
    finally{if(sending===start){sending=null;almacenamiento()}}
}
window.addEventListener('online',()=>{if(activa()){sync();if(!sinRed?.using())baseLayers?.[baseKey]?.redraw();if(!map)init(s)}});
window.addEventListener('offline',almacenamiento);
window.addEventListener('pagehide',()=>{borrador();if(watch!=null)parar()});
document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&s){borrador();if(watch!=null){parar();msg('pot-gps-msg','GPS detenido al salir de la pantalla. Retoma el recorrido cuando vuelvas.')}} 
});
function editarLimite(){if(farm())editar(null,true)}
function restaurar(data){
    if(!activa()||editor||pasado())return;
    const r=data.base?rows.find(x=>x.id===data.base.id):null;
    if(data.base&&(!r||(r.revision||0)!==(data.base.revision||0))){problem('Cambió la versión del terreno. Revisa la ficha actual antes de recuperar el borrador.');return}
    editar(r,!!data.limite,data);
}
function editar(r,isLimit=false,draft=null){
    if(editor||!activa()||modo)return;
    if(pasado())hoyMapa();
    if(!draft&&readLocal('draft')){
        vista('map');almacenamiento();problem('Hay un borrador en este dispositivo. Continúa o descártalo antes de trazar otro terreno.');
        $('pt-storage').scrollIntoView({block:'nearest'});return;
    }
    vista('map');primera=false;if(r)seleccionar(r.id,true);
    const ps=(draft?.ps||(isLimit?limite(s.farm):puntos(r))).map(q=>({...q}));
    editor={base:r,ps,i:ps.length?0:-1,pasos:[],guardando:false,limite:isLimit,revision:draft?.revision??config[s.farm]?.version??0,id:draft?.id||r?.id||crypto.randomUUID()};
    form.reset();destino(form,s,r);
    const source=draft?.values||r||{};
    for(const k of fields){
        if(source[k]==null)continue;
        if(fi[k].type==='checkbox')fi[k].checked=!!source[k];else fi[k].value=source[k];
    }
    if(!source.uso)fi.uso.value='pasto';
    campos();$('pot-workspace').classList.add('pot-editing');
    msg('pot-edit-title',isLimit?'Perímetro · '+s.farm:r?'Editar terreno':'Nuevo terreno');
    form.querySelector('[type=submit]').disabled=false;
    form.querySelector('[type=submit]').textContent=isLimit?'Guardar perímetro':'Guardar terreno';
    msg('pot-edit-msg','');msg('pot-msg','');msg('pt-storage','');
    controles();poligonos();dibujar();if(!map)init(s);
    requestAnimationFrame(()=>{map?.invalidateSize();if(ps.length)enfocar(ps);stage.scrollIntoView({block:'nearest'})});
}
function cancelar(keep=false){
    clearTimeout(draftTimer);
    if(editor&&!keep)writeLocal('draft',null);
    editor=null;parar();limpiarGPS();form.hidden=true;form.reset();$('pot-workspace').classList.remove('pot-editing');
    edicion?.clearLayers();almacenamiento();if(map)requestAnimationFrame(()=>map.invalidateSize());
}
$('pot-new').onclick=()=>editar(null);
$('pot-edit').onclick=()=>{if(elegido())editar(elegido())};
$('pot-cancel').onclick=()=>{
    if(!editor||editor.guardando)return;
    if(editor.pasos.length&&!confirm('¿Cancelar la edición y descartar el trazo de este borrador?'))return;
    cancelar();
};
$('pot-cancel').before(btn('Pausar',()=>{if(!editor?.guardando){if(borrador())cancelar(true)}}));
function numero(k){return fi[k].value===''?null:Number(fi[k].value)}
function makeChange(e){
    const nombre=fi.nombre.value.trim(),uso=fi.uso.value;
    if(!nombre)throw Error('Escribe el nombre del terreno.');
    if(e.base&&uso!==(e.base.uso||'pasto')&&bloqueado(e.base))throw Error('Completa la actividad pendiente antes de cambiar el uso del terreno.');
    const patch={nombre,uso,puntos:e.ps.map(p=>({...p})),infraestructura:fi.infraestructura.value.trim()};
    if(uso==='pasto')Object.assign(patch,{pasto:fi.pasto.value.trim(),capacidad:numero('capacidad'),condicion:fi.condicion.value,agua:fi.agua.value,mantenimiento:fi.mantenimiento.checked});
    if(uso==='palma')Object.assign(patch,{variedad:fi.variedad.value.trim(),siembra:fi.siembra.value,vivas:numero('vivas'),muertas:numero('muertas'),resiembras:numero('resiembras')});
    if(!e.base)Object.assign(patch,ciclo());
    return {base:e.base?{id:e.base.id,revision:e.base.revision||0,finca:e.base.finca}:null,id:e.id,patch};
}
form.onsubmit=async ev=>{
    ev.preventDefault();const e=editor,start=s;if(!e||e.guardando||!start?.activa())return;
    if(modo)parar();
    const issue=G.test(e.ps);if(issue){msg('pot-edit-msg',issue);return}
    const f=e.base?.finca||(start.farm==='Global'?fi.finca.value:start.farm);
    if(!f){msg('pot-edit-msg','Selecciona una finca.');return}
    const b=form.querySelector('[type=submit]');
    try{
        const changes=e.limite?[]:[makeChange(e)],meta=e.limite?{limite:e.ps,revision:e.revision}:{};
        borrador();e.guardando=true;b.disabled=true;controles();dibujar();
        const queue=()=>{
            const q=readLocal('queue',start)||[];
            if(!writeLocal('queue',[...q,{f,changes,meta,token:crypto.randomUUID()}],start))throw Error('Sin espacio para el guardado local.');
            if(start.activa()&&editor===e){cancelar();notice('Trazo local pendiente de validar y sincronizar.')}
        };
        if(!navigator.onLine){queue();return}
        let result;
        try{result=await T.commit(start,f,changes,meta)}catch(err){
            if(!navigator.onLine||err.code==='unavailable'){queue();return}
            throw err;
        }
        if(start.activa()&&e===editor){
            if(e.limite)config[f]={...config[f],limite:e.ps,version:e.revision+1};
            cancelar();aplicar(result);seleccionar(result[0]?.id||'',false);enfocar(e.ps);$('pot-position').open=false;
            notice(e.limite?'Perímetro de referencia guardado.':'Terreno guardado.');
        }
    }catch(err){if(start.activa())msg('pot-edit-msg',error(err))}
    finally{e.guardando=false;if(start.activa()){b.disabled=false;controles();if(editor)dibujar()}}
};
select.onchange=()=>seleccionar(select.value,true);
$('pot-fit').onclick=()=>{seleccionar('',false);enfocar(totalPoints())};
        $('pot-insert').onclick=()=>{const e=editor;if(!e||e.guardando||e.i<0||e.ps.length<2)return;anotar(e);const a=e.ps[e.i],b=e.ps[(e.i+1)%e.ps.length];e.ps.splice(++e.i,0,{lat:(a.lat+b.lat)/2,lng:(a.lng+b.lng)/2});dibujar();};
        $('pot-remove').onclick=()=>{const e=editor;if(!e||e.guardando||e.i<0)return;anotar(e);e.ps.splice(e.i,1);e.i=Math.min(e.i,e.ps.length-1);dibujar();};
        $('pot-undo').onclick=()=>{const e=editor;if(!e||e.guardando||!e.pasos.length)return;const u=e.pasos.pop();e.ps=u.ps;e.i=u.i;dibujar();};
        $('pot-locate').onsubmit=async e=>{e.preventDefault();const f=e.target,s0=s;if(!s0)return;limpiarGPS();if(!map)await init(s0);if(map&&s0.activa()){primera=false;map.invalidateSize();map.setView([Number(f.elements.lat.value),Number(f.elements.lng.value)],17);$('pot-position').open=false;}};
        function tabla(){
            const body=$('pot-list');body.replaceChildren();const q=normal($('pot-search').value),filter=$('pot-filter').value;let grazing=0,rest=0;const pastos=rows.filter(T.esPasto);
            for(const r of pastos){
                const {c,e,siguiente}=plan(r);if(e==='pastoreo')grazing++;if(e==='descanso')rest++;
                const etiqueta=r.mantenimiento?"Mantenimiento":estados[e];if((filter&&filter!==etiqueta)||(q&&!normal([r.nombre,r.finca,c.lote,r.lote].join(' ')).includes(q)))continue;
                const tr=body.insertRow(),name=celda(tr,'Potrero',null,'campo-ident');name.append(nom.nodo('strong',r.nombre),nom.nodo('small',[r.finca,area(puntos(r))].join(' · ')));
                const td=celda(tr,'Estado'),badge=nom.nodo('span',etiqueta,'pot-status');badge.dataset.estado=r.mantenimiento?"mantenimiento":e;td.append(badge);if(siguiente)td.append(nom.nodo('small','Próxima entrada '+fecha(siguiente)));
                celda(tr,'Lote',c.lote||'—');celda(tr,'Entrada',fecha(c.entrada));celda(tr,'Salida prevista',fecha(c.salida));celda(tr,'Disponible desde',fecha(libre(c)));
                celda(tr,'Acciones',null,'campo-acciones').append(boton('Rotación',()=>abrirRot(r),'fin-edit campo-destacado'),boton('Ver mapa',()=>{hoyMapa();vista('map');seleccionar(r.id,true);}),boton('Eliminar',()=>borrarTerreno(r)));
            }
            if(!body.rows.length)vacia(body,7,!cargado?'Cargando potreros…':pastos.length?'Sin coincidencias.':'Sin potreros registrados en esta finca.');
            for(const [id,v] of [['pot-count',pastos.length],['pot-grazing',grazing],['pot-rest',rest]])msg(id,cargado?String(v):'—');
        }
        $('pot-search').oninput=tabla;$('pot-filter').onchange=tabla;
        function rellenar(){
            if(!rotando)return;const c=ciclo(rot.elements.modo.value==='nuevo'?null:rotando);
            if(c.descanso==='')c.descanso=window.gcModuleSettings?.('potreros').descanso??'';
            for(const [k,v] of Object.entries(c))rot.elements[k].value=v;msg('pot-next-date',fecha(libre(c)));msg('pot-rotate-msg','');
        }
        function abrirRot(r){
            if(!r||!s||editor)return;rotando=r;rot.reset();rot.elements.modo.querySelector('[value=nuevo]').disabled=!Object.values(ciclo(r)).some(v=>v!==null&&v!=='');
            const input=rot.elements.lote;let dl=$('pot-lotes-finca');if(!dl){dl=document.createElement('datalist');dl.id='pot-lotes-finca';rot.append(dl);}dl.replaceChildren(...(window.lotesDeFinca?.(r.finca)||[]).map(l=>new Option(l,l)));input.setAttribute('list',dl.id);msg('pot-rotate-title','Rotación · '+r.nombre);rellenar();const box=$('pot-cycles');box.replaceChildren();
            for(const c of [...(r.historialRotaciones||[])].reverse())box.append(nom.nodo('p',[c.lote||'Sin lote',fecha(c.entrada)+' – '+fecha(c.salida),c.descanso!==''&&c.descanso!=null?c.descanso+' días de descanso':''].filter(Boolean).join(' · ')));
            if(!box.childNodes.length)box.textContent='Sin ciclos anteriores.';box.closest('details').open=false;modal.showModal();
        }
        $('pot-cycle').onclick=()=>abrirRot(elegido());rot.elements.modo.onchange=rellenar;rot.oninput=()=>msg('pot-next-date',fecha(libre({salida:rot.elements.salida.value,descanso:rot.elements.descanso.value})));
        rot.onsubmit=async ev=>{
            ev.preventDefault();const r=rotando,s0=s,b=ev.submitter||rot.querySelector('[type=submit]');if(!s0?.activa()||!r||b.disabled)return;
            const patch=ciclo(Object.fromEntries(new FormData(rot)));patch.lote=patch.lote.trim();const nuevo=rot.elements.modo.value==='nuevo';
            let aviso='';
            if(patch.salida&&(!patch.entrada||patch.salida<patch.entrada))aviso='Revisa las fechas de entrada y salida.';
            if(nuevo&&(!r.salida||!patch.entrada||patch.entrada<r.salida||(r.entrada&&patch.entrada<=r.entrada)))aviso='Completa la salida del ciclo actual y fija la siguiente entrada a partir de esa salida.';
            if(!nuevo&&patch.entrada&&r.historialRotaciones?.at(-1)?.salida>patch.entrada)aviso='La entrada coincide con un ciclo anterior.';
            if(r.mantenimiento&&patch.entrada&&(nuevo||patch.entrada!==r.entrada||patch.lote!==r.lote)&&(!patch.salida||patch.salida>hoy()))aviso='Finaliza el mantenimiento antes de programar pastoreo.';if(aviso){msg('pot-rotate-msg',aviso);return;}if(nuevo)patch.historialRotaciones=[...(r.historialRotaciones||[]),ciclo(r)];
            b.disabled=true;
            try{await T.commit(s0,r.finca,[{base:r,patch}]);if(s0.activa()&&rotando===r){modal.close();msg('pot-msg','Rotación guardada.');}}
            catch(err){if(s0.activa())msg('pot-rotate-msg',error(err));}finally{b.disabled=false;}
        };
        modal.addEventListener('close',()=>{if(!modal.open)rotando=null;});

function mostrarInventario(){
    const panel=$('pt-inventario'),q=normal($('pt-buscar').value),uso=$('pt-filtrar').value;
    panel.replaceChildren();
    for(const r of rows){
        const nombreUso=usos[r.uso||'pasto'];
        if((uso&&(r.uso||'pasto')!==uso)||(q&&!normal([r.nombre,nombreUso,r.finca,r.lote].join(' ')).includes(q)))continue;
        const z=stats(r),item=el('article',null,'pt-card');
        item.style.setProperty('--pt-color',tint[z.key]||tint.otro);
        const data=[['Área',area(puntos(r))],['Estado',estadoCorto(r,z)]];
        if(z.g)data.push(['Lote',z.c.lote||'—'],['Capacidad',r.capacidad??'—']);
        if(r.uso==='palma')data.push(['Vivas',r.vivas??'—'],['Siembra',fecha(r.siembra)]);
        item.append(header(r.nombre,r.finca+' · '+nombreUso),group(data),btn('Ver en mapa',()=>{hoyMapa();vista('map');seleccionar(r.id,true)}));
        panel.append(item);
    }
    if(!panel.childElementCount)panel.append(note(!cargado?'Cargando terrenos…':!rows.length?'Aún no hay terrenos registrados.':'Sin coincidencias.'));
    $('pt-export').disabled=!totalActual().length;
}
function resumen(){
    const panel=$('pt-resumen');panel.replaceChildren();
    for(const f of fincas()){
        const rs=rows.filter(x=>x.finca===f),base=G.ha(limite(f)),total=rs.reduce((n,x)=>n+G.ha(puntos(x)),0);
        const insideAll=!!base&&rs.every(r=>G.contains(limite(f),puntos(r)));
        const item=el('article',null,'pt-card'),data=[['Contorno de referencia',base?fmt(base)+' ha':'Opcional'],['Terrenos trazados',rs.length+' · '+fmt(total)+' ha']];
        if(insideAll)data.push(['Por delimitar',fmt(Math.max(0,base-total))+' ha']);
        data.push(['Disponibles',rs.filter(x=>T.esPasto(x)&&!x.mantenimiento&&plan(x).e==='disponible').length]);
        item.append(header(f,'Distribución del suelo'),group(data));
        const bar=el('div',null,'pt-bar'),key=el('div',null,'pt-key');
        for(const [k,v] of Object.entries(usos)){
            const sub=rs.filter(r=>(r.uso||'pasto')===k),n=sub.reduce((a,x)=>a+G.ha(puntos(x)),0);
            if(!sub.length)continue;
            const line=el('div'),c=k==='pasto'?tint.disponible:tint[k];
            const part=dot(c);part.style.width=(100*n/Math.max(insideAll?base:total,.000001))+'%';bar.append(part);
            line.append(dot(c),el('span',v),el('strong',fmt(n)+' ha'+(insideAll?' · '+fmt(n*100/base)+' %':'')));key.append(line);
        }
        if(total)item.append(bar,key);
        if(base&&!insideAll)item.append(note('Hay terrenos fuera del contorno de referencia. No se calcula cobertura hasta que coincidan.'));
        const focus=()=>{hoyMapa();vista('map');seleccionar('',false);enfocar([...limite(f),...rs.flatMap(puntos),...infraPoints(f)])};
        item.append(btn('Abrir mapa',focus,true));
        for(const r of rs){
            const z=stats(r);
            if(z.key==='alerta'||z.proxima?.proximaLabor<=hoy()){
                item.append(btn(r.nombre+' · '+(z.key==='alerta'?estadoCorto(r,z):z.proxima.labor+' pendiente'),()=>{focus();seleccionar(r.id,true)}));
            }
        }
        panel.append(item);
    }
    panel.append(note('Superficies estimadas en hectáreas. El contorno es opcional y no se suma a los terrenos. Solo se calcula cobertura si todos los terrenos quedan dentro.'));
}
function totalActual(){return [...rows.flatMap(puntos),...fincas().flatMap(limite),...fincas().flatMap(infraPoints)]}
$('pt-buscar').oninput=mostrarInventario;$('pt-filtrar').onchange=mostrarInventario;
$('pt-export').onclick=()=>{
    if(!activa())return;
    const features=[];
    function polygon(p,properties){
        if(p.length<3)return;
        features.push({type:'Feature',properties:{...properties,hectareas:G.ha(p)},geometry:{type:'Polygon',coordinates:[[...p,p[0]].map(x=>[x.lng,x.lat])]}});
    }
    for(const f of fincas()){
        polygon(limite(f),{finca:f,tipo:'perimetro'});
        for(const p of config[f]?.referencias||[])features.push({type:'Feature',properties:{finca:f,tipo:p.tipo,nombre:p.nombre},geometry:{type:'Point',coordinates:[p.lng,p.lat]}});
        for(const a of config[f]?.infraestructuraPlano||[]){
            const t=infraTipos[a.tipo],props={finca:f,tipo:a.tipo,nombre:a.nombre,estado:a.estado,ancho_m:a.ancho||0,id:a.id,...(a.corralId?{corralId:a.corralId}:{}),...(a.cercaId?{cercaId:a.cercaId}:{})};
            if(!t||!a.puntos?.length)continue;
            if(a.tipo==='porton')Object.assign(props,{accionamiento:a.accionamiento||'manual',abierto:!!a.abierto,ancho_m:a.paso||4,terrenoId:a.terrenoId||''});
            if(t.geo==='polygon'){polygon(a.puntos,props);continue}
            const coords=a.puntos.map(p=>[p.lng,p.lat]);
            features.push({type:'Feature',properties:props,geometry:{type:t.geo==='line'?'LineString':'Point',coordinates:t.geo==='line'?coords:coords[0]}});
        }
    }
    for(const r of rows)polygon(puntos(r),{finca:r.finca,nombre:r.nombre,uso:r.uso||'pasto',id:r.id});
    const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',features})],{type:'application/geo+json'}));
    a.download='Terrenos_'+s.farm+'_'+hoy()+'.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
function actualizar(){
    if(!activa())return;
    rows=all.filter(T.esActivo);const lista=visible();
    select.replaceChildren(opt('Toda la finca',''),...lista.map(r=>opt(r.nombre+(s.farm==='Global'?' · '+r.finca:''),r.id)));
    if(!elegido())sel='';select.value=sel;
    controles();tabla();poligonos();alertaMapa();mostrarInventario();resumen();iniciarVista();revisar3D();sinRed?.status();
}
function aplicar(result){
    if(!result.length){actualizar();return}
    const items=new Map(all.map(x=>[x.id,x]));for(const r of result)if((items.get(r.id)?.revision||0)<=(r.revision||0))items.set(r.id,r);
    all=[...items.values()];actualizar();
}
function hoyMapa(){if(!s||editor)return;$('pt-dia').value=hoy();actualizar()}
$('pt-dia').onchange=()=>{
    if(!fechaMapa()||fechaMapa()>hoy())return hoyMapa();
    actualizar();enfocar(totalPoints());
};
$('pt-today').onclick=hoyMapa;
function referencias(start){
    const b=fb();
    for(const f of fincas()){
        unsubs.push(b.onSnapshot(T.conf(b,f),snap=>{
            if(!start.activa())return;
            config[f]=snap.data()||{};actualizar();
        },()=>{if(start.activa()){config[f]={};problem('No se pudo leer el perímetro de '+f+'.')}}));
    }
}
let loadedLinks=false;
function vinculos(start){
    if(loadedLinks||!all.length)return;
    loadedLinks=true;
    const b=fb();
    for(const col of ['agronomia_labores','finanzas_movimientos']){
        const filter=start.farm==='Global'?b.where('finca','in',fincas()):b.where('finca','==',start.farm);
        const q=b.query(b.collection(b.db,col),filter);
        unsubs.push(b.onSnapshot(q,snap=>{
            if(!start.activa())return;
            const data=snap.docs.map(x=>x.data()).filter(a=>a.terrenoId&&window.registroDeFinca(a,start.farm));
            if(col==='agronomia_labores')labores=data;else gastos=data;
            actualizar();
        },()=>{if(start.activa())problem('No se pudieron cargar todos los datos vinculados.')}))
    }
}
window.actualizarMapaHato=()=>{if(activa())actualizar()};
return {
    abrir(s0){
        s=s0;primera=true;sinImagen=false;falla='';workDate=hoy();
        $('pt-dia').value=$('pt-dia').max=workDate;
        for(const key of tabs)if($('pot-'+key+'-tab'))$('pot-'+key+'-tab').onclick=()=>vista(key);
        msg('pot-scope',s.farm==='Global'?'Consolidado':s.farm);
        if(window.mapaDestino?.finca===s.farm)pendingSelection=window.mapaDestino.id;
        window.mapaDestino=null;
        verFoto(false);$('pt-foto').hidden=true;
        $('pt-labels').setAttribute('aria-pressed','true');labelOn=true;
        vista('map');init(s0);referencias(s0);almacenamiento();sync();
    },
    actualizar(lista,listo){
        if(!activa())return;
        all=lista;cargado=listo;
        if(hoy()!==workDate){if(fechaMapa()===workDate)$('pt-dia').value=hoy();workDate=$('pt-dia').max=hoy()}
        if(listo&&pendingSelection&&lista.some(x=>x.id===pendingSelection)){sel=pendingSelection;pendingSelection='';primera=true}
        actualizar();vinculos(s);
    },
    cerrar(){
        espera3D='';clearTimeout(timer3D);if(window.IslaCampo?.isOpen?.())window.IslaCampo.close();
        borrador();for(const fn of unsubs)fn();unsubs=[];loadedLinks=false;
        s=null;all=[];rows=[];config={};labores=[];gastos=[];cargado=false;sel='';rotando=null;pendingSelection='';sending=null;queueError='';
        cancelar(true);ampliar(false);guardados?.clearLayers();if(modal.open)modal.close();if(modalMap.open)modalMap.close();
        for(const id of ['pot-search','pot-filter','pt-buscar','pt-filtrar'])$(id).value='';
        $('pt-layer').value='uso';$('pot-locate').reset();$('pot-position').open=false;
        for(const id of ['pot-list','pot-select','pot-cycles','pt-inventario','pt-resumen','pt-commands','pt-modal-body','pt-legend'])$(id).replaceChildren();
        primera=true;if(map)map.setView([8,-66],6,{animate:false});sinRed?.close();
        ['pot-msg','pot-map-msg','pot-edit-msg','pot-selection','pt-help','pt-hud'].forEach(id=>msg(id,''));
    }
};
};
})();
