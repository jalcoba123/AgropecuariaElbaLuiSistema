(() => {
'use strict';
const $=id=>document.getElementById(id), per=$('per-form'), pot=$('pot-form'), locate=$('pot-locate'), contract=$('per-contract');
const formData=form=>Object.fromEntries(new FormData(form));
const fb=()=>window.__GC_FB;
let session=null, stop=null, records=[], editing=null, contractRow=null, map, layers, handles, outline, points=[], drawing=false, leaflet;
function button(label, action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;}
function message(text){if(session)$(session.prefix+'-msg').textContent=text;}
let payRow=null;
function reset(){
    if($('pay-dialog').open)$('pay-dialog').close();payRow=null;
    editing=null;per.reset();pot.reset();drawing=false;points=[];draw();
    if($('per-dialog').open)$('per-dialog').close();
    contractRow=null;
}
function active(s){return session===s && s.uid===fb().auth.currentUser?.uid && s.farm===window.fincaActual;}
async function save(row,patch){
    const s=session;
    if(!s||!active(s)||s.farm==='Global')throw Error('Selecciona una finca.');
    const api=fb(), col=api.collection(api.db,s.table);
    if(!row){await api.addDoc(col,{...patch,finca:s.farm,isTest:s.farm==='Pruebas',revision:1});return;}
    await api.runTransaction(api.db,async tx=>{
        const ref=api.doc(col,row.id), snap=await tx.get(ref);
        if(!active(s)||!snap.exists()||snap.data().finca!==s.farm||snap.data().revision!==row.revision)throw Error('La ficha cambió. Vuelve a abrirla.');
        tx.update(ref,{...patch,revision:row.revision+1});
    });
}
function bind(form,fn){
    form.onsubmit=async e=>{
        e.preventDefault();const s=session,b=form.querySelector('button:not([type=button])');if(b.disabled)return;b.disabled=true;
        try{await fn(s);}catch(err){if(session===s){const text=err.code?'No se pudo guardar. Revisa la conexión y los permisos.':err.message;message(text);if($('per-dialog').open||$('pay-dialog').open)window.mostrarToast(text,'warning');}}
        finally{b.disabled=false;}
    };
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const day=d=>Date.parse(d+'T00:00:00Z')/86400000;
const cents=n=>Math.round(Number(n)*100);
function nomina(r){
    const end=day(r.fin&&r.fin<today()?r.fin:today())+1;
    const rates=r.tarifas||[];
    let gross=0;
    rates.forEach((rate,i)=>{gross+=Math.max(0,Math.min(end,i+1<rates.length?day(rates[i+1].fecha):end)-day(rate.fecha))*rate.centavos;});
    const entries=r.importes||[];
    const paid=entries.filter(x=>x.tipo==='Entregado').reduce((a,x)=>a+x.centavos,0);
    const pending=entries.filter(x=>x.tipo==='Solicitado').reduce((a,x)=>a+x.centavos,0);
    return {gross,paid,pending,saldo:gross-paid};
}
window.saldoTrabajador=r=>nomina(r).saldo;
function balance(r){
    const {gross,paid,pending}=nomina(r);
    const fmt=x=>(x/100).toLocaleString('es-VE',{minimumFractionDigits:2})+' '+r.moneda;
    return 'Acumulado '+fmt(gross)+' · Entregado '+fmt(paid)+' · Disponible '+fmt(gross-paid)+' · Solicitado pendiente '+fmt(pending);
}
function showPay(r){
    payRow=r;$('pay-settle').hidden=nomina(r).saldo<=0;$('pay-name').textContent=r.nombre;$('pay-total').textContent=balance(r);
    const history=$('pay-history');history.replaceChildren();
    for(const [i,x] of (r.importes||[]).entries()){
        const line=document.createElement('p');line.textContent=x.fecha+' · '+x.tipo+' · '+(x.centavos/100).toFixed(2)+' '+r.moneda+' '+(x.nota||'');
        if(x.metodo)line.append(' · Entregado '+(x.fechaEntrega||x.fecha)+' · '+x.metodo);
        if(x.tipo==='Solicitado')line.append(button('Marcar entregado',async e=>{
            e.currentTarget.disabled=true;
            try{const pago=await window.datosPago('Entrega a '+r.nombre,x.centavos/100,r.moneda);if(!pago){e.target.disabled=false;return;}const items=r.importes.map((v,j)=>i===j?{...v,tipo:'Entregado',fechaEntrega:pago.fecha,metodo:pago.metodo}:v);await save(r,{importes:items});$('pay-dialog').close();}catch{window.mostrarToast('Reabre la ficha para verificar el importe antes de reintentar.','warning');}
        }));
        history.append(line);
    }
    $('pay-form').reset();$('pay-form').elements.fecha.value=today();
    $('pay-form').elements.fecha.max=today();$('pay-form').elements.fecha.min=r.inicio;
    $('pay-dialog').showModal();
}
$('pay-settle').onclick=async()=>{
    const r=payRow,s=session;
    if(!r||!active(s))return;
    const saldo=nomina(r).saldo;if(saldo<=0)return;
    const p=await window.datosPago('Pagar saldo de '+r.nombre,saldo/100,r.moneda,today(),today());
    if(!p||!active(s)||payRow!==r)return;
    let restante=saldo;const items=[];
    for(const x of r.importes||[]){
        if(x.tipo!=='Solicitado'||!restante){items.push(x);continue;}
        const abono=Math.min(restante,x.centavos);
        items.push({...x,centavos:abono,tipo:'Entregado',fechaEntrega:p.fecha,metodo:p.metodo});
        if(abono<x.centavos)items.push({...x,centavos:x.centavos-abono});
        restante-=abono;
    }
    if(restante)items.push({tipo:'Entregado',centavos:restante,fecha:p.fecha,nota:'Pago de saldo',metodo:p.metodo});
    try{await save(r,{importes:items});$('pay-dialog').close();message('Pago registrado.');}
    catch{window.mostrarToast('No se pudo registrar. Reabre la ficha para comprobar el saldo.','warning');}
};
bind($('pay-form'),async s=>{
    const v=formData($('pay-form')), r=payRow;
    const pago=v.tipo==='Entregado'?await window.datosPago('Entrega a '+r.nombre,Number(v.importe),r.moneda,v.fecha):null;
    if(v.tipo==='Entregado'&&!pago)return;
    await save(r,{importes:[...(r.importes||[]),{...(pago?{metodo:pago.metodo,fechaEntrega:pago.fecha}:{}),tipo:v.tipo,fecha:v.fecha,nota:v.nota,centavos:cents(v.importe)}]});
    if(active(s)){$('pay-dialog').close();message('Importe registrado.');}
});
bind(per,async s=>{
    const v=formData(per),r=editing;
    if(v.fin&&v.fin<v.inicio)throw Error('La baja debe ser posterior o igual al ingreso.');
    if(r?.inicio&&(r.inicio!==v.inicio||r.moneda!==v.moneda))throw Error('La fecha inicial y la moneda se conservan desde el primer cálculo.');
    const rates=[...(r?.tarifas||[])];
    if(!rates.length)rates.push({fecha:v.inicio,centavos:cents(v.paga)});
    else if(rates.at(-1).centavos!==cents(v.paga)){
        const fecha=today()<v.inicio?v.inicio:today();
        if(rates.at(-1).fecha===fecha)rates.pop();
        rates.push({fecha,centavos:cents(v.paga)});
    }
    await save(r,{...v,periodo:'Diario',tarifas:rates});
    if(active(s)){reset();message('Ficha guardada.');}
});
$('per-nuevo').onclick=reset;
function edit(row){
    reset();editing=row;
    const form=session.prefix==='per'?per:pot;
    for(const [k,v] of Object.entries(row))if(form.elements.namedItem(k))form.elements.namedItem(k).value=v??'';
    if(form===per&&!row.inicio)form.elements.paga.value='';
    if(form===pot){points=row.puntos.map(p=>({...p}));drawing=true;draw();if(map&&outline)map.fitBounds(outline.getBounds(),{padding:[25,25],maxZoom:19});}
    form.elements.nombre.focus();
}
function openContract(row){
    contractRow=row;
    contract.querySelector('textarea').value=row.contrato??[
        'CONTRATO DE TRABAJO — BORRADOR','Empleador y representante: ____________________',
        'Trabajador: '+row.nombre+' · Cédula: '+row.cedula,'Lugar de trabajo: '+row.finca,'Cargo: '+row.cargo,
        'Remuneración acordada: '+row.paga+' '+row.moneda+' · '+row.periodo,
        'Fecha de inicio y duración: ____________________','Funciones, jornada y condiciones acordadas:',
        '','Lugar y fecha: ____________________','','Firma del empleador: ____________________','Firma del trabajador: ____________________'
    ].join('\n\n');$('per-dialog').showModal();
}
bind(contract,async s=>{await save(contractRow,{contrato:contract.querySelector('textarea').value});if(active(s)){$('per-dialog').close();message('Contrato guardado.');}});
$('per-close').onclick=()=>$('per-dialog').close();
$('per-print').onclick=()=>{const w=window.open('','_blank');if(!w)return window.mostrarToast('Permite la ventana de impresión.','warning');w.opener=null;w.document.title='Contrato de trabajo';const p=w.document.createElement('div');p.style.cssText='white-space:pre-wrap;font:12pt Georgia;margin:2cm';p.textContent=contract.querySelector('textarea').value;w.document.body.append(p);w.print();};
function nextDate(row){
    if(!row.salida||row.descanso==='')return '';
    const d=new Date(row.salida+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+Number(row.descanso));return d.toISOString().slice(0,10);
}
function render(){
    const s=session, list=$(s.prefix+'-list');list.replaceChildren();
    if(layers)layers.clearLayers();
    for(const row of records){
        const line=document.createElement('article'),name=document.createElement('span');
        const next=s.prefix==='pot'?nextDate(row):'';
        name.textContent=s.prefix==='per'?[row.nombre,row.cargo,row.paga+' '+row.moneda+' · '+row.periodo].join(' · '):
            [row.nombre,row.lote,row.entrada&&'Entrada '+row.entrada,row.salida&&'Salida '+row.salida,next&&'Disponible '+next].filter(Boolean).join(' · ');
        line.append(name,button('Editar',()=>edit(row)));if(s.prefix==='per'){
            if(row.inicio){const info=document.createElement('p');info.textContent='Ingreso '+row.inicio+' · '+balance(row);line.append(info,button('Solicitudes y entregas',()=>showPay(row)));}
            else name.textContent+=' · Completa la fecha de ingreso y la tarifa diaria.';
            line.append(button('Contrato',()=>openContract(row)));
        }
        else if(map && row.puntos?.length){const shape=L.polygon(row.puntos,{color:'#ffe266'}).addTo(layers);const title=document.createElement('span');title.textContent=row.nombre;shape.bindTooltip(title);shape.on('click',()=>{if(!drawing)edit(row);});}
        list.append(line);
    }
    if(!records.length)list.textContent='Sin registros en esta finca.';
}
function loadMap(){
    if(!leaflet)leaflet=new Promise((resolve,reject)=>{
        const css=document.createElement('link');css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';document.head.append(css);
        const js=document.createElement('script');js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';js.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';js.crossOrigin='anonymous';js.onload=resolve;js.onerror=()=>{leaflet=null;reject(Error('No se pudo cargar el mapa. Revisa la conexión.'));};document.head.append(js);
    });return leaflet;
}
function viewFarm(){if(!map)return;map.invalidateSize();const bounds=records.flatMap(r=>r.puntos||[]);if(bounds.length)map.fitBounds(L.latLngBounds(bounds),{padding:[30,30],maxZoom:19});else map.setView([8,-66],6);}
async function initMap(s){
    await loadMap();if(!active(s))return;
    if(!map){map=L.map('pot-map');L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community',maxZoom:20,maxNativeZoom:19}).addTo(map);
        layers=L.layerGroup().addTo(map);handles=L.layerGroup().addTo(map);
        map.on('click',e=>{if(drawing&&session?.prefix==='pot'){points.push({lat:e.latlng.lat,lng:e.latlng.lng});draw();}});
    }render();viewFarm();
}
function draw(){
    $('pot-draw').textContent=drawing?'Terminar dibujo':'Dibujar límites';
    if(!handles)return;handles.clearLayers();outline=null;
    if(points.length)outline=L.polygon(points,{color:'#4ade80',interactive:false}).addTo(handles);
    if(drawing)points.forEach((p,i)=>{const marker=L.marker(p,{draggable:true,icon:L.divIcon({className:'pot-vertex',iconSize:[18,18]})}).addTo(handles);
        marker.on('drag',()=>{const pos=marker.getLatLng();points[i]={lat:pos.lat,lng:pos.lng};outline.setLatLngs(points);});});
}
locate.onsubmit=e=>{e.preventDefault();if(map)map.setView([Number(locate.lat.value),Number(locate.lng.value)],17);};
$('pot-draw').onclick=()=>{drawing=!drawing;draw();};
$('pot-new').onclick=reset;$('pot-undo').onclick=()=>{points.pop();draw();};
bind(pot,async s=>{const values=formData(pot);
    if(new Set(points.map(p=>p.lat+','+p.lng)).size<3)throw Error('Marca al menos tres esquinas distintas.');
    if(values.entrada&&values.salida&&values.salida<values.entrada)throw Error('La salida debe ser igual o posterior a la entrada.');
    await save(editing,{...values,puntos:points.map(p=>({...p}))});if(active(s)){reset();message('Potrero guardado.');}
});
setInterval(()=>{if(session?.prefix==='per'&&!document.hidden)render();},60000);
window.abrirCampoModulo=name=>{
    const prefix=name==='personal'?'per':name==='potreros'?'pot':'', uid=fb()?.auth.currentUser?.uid,farm=window.fincaActual;
    if(session && session.prefix===prefix && session.farm===farm && session.uid===uid)return;
    if(stop)stop();stop=null;session=null;records=[];reset();locate.reset();
    $('per-list').replaceChildren();$('pot-list').replaceChildren();if(layers)layers.clearLayers();
    if(!prefix||!uid)return;
    const s=session={prefix,farm,uid,table:prefix==='per'?'personal_finca':'potreros_rotacion'};
    const form=prefix==='per'?per:pot;form.hidden=farm==='Global';locate.hidden=farm==='Global';$('pot-map').hidden=farm==='Global';
    $(prefix+'-scope').textContent=farm==='Global'?'Selecciona una finca para trabajar en este módulo.':farm;
    message('');if(farm==='Global')return;
    const api=fb();let first=true;
    stop=api.onSnapshot(api.query(api.collection(api.db,s.table),api.where('finca','==',farm)),snap=>{
        if(!active(s))return;records=snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));render();if(first&&map&&prefix==='pot')viewFarm();first=false;
    },()=>{if(active(s))message('No se pudieron leer los registros. Revisa los permisos y la conexión.');});
    if(prefix==='pot')initMap(s).catch(err=>{if(active(s))message(err.message);});
};
})();
(()=>{
    const el=id=>document.getElementById(id),form=el('calc-form');
    el('calc-open').onclick=()=>el('calc-dialog').showModal();
    form.onsubmit=e=>{
        e.preventDefault();
        const a=form.elements.a.valueAsNumber,b=form.elements.b.valueAsNumber;
        const results={'+':a+b,'−':a-b,'×':a*b,'÷':a/b},n=results[form.elements.op.value];
        el('calc-result').textContent=Number.isFinite(n)?n.toLocaleString('es-VE',{maximumFractionDigits:10}):'Resultado indefinido.';
    };
    const label=q=>q.name+' · '+(q.value?q.value.toLocaleString('es-VE',{maximumFractionDigits:5})+' Bs · '+new Date(q.date).toLocaleString('es-VE',{timeZone:'America/Caracas'}):'Sin cotización disponible')+' · '+q.source;
    window.consultarTasas=async()=>{
        const res=await fetch('/api/tasas',{signal:AbortSignal.timeout(10000)});
        if(!res.ok)throw Error();return res.json();
    };
    window.textoTasas=label;
    el('calc-rates').onclick=async e=>{
        const btn=e.currentTarget,box=el('calc-quotes');btn.disabled=true;box.textContent='Consultando…';
        try{const quotes=await window.consultarTasas();box.replaceChildren();
            for(const q of quotes){const p=document.createElement('p');p.textContent=label(q);if(q.value){
                const usar=document.createElement('button');usar.textContent='Usar tasa';usar.onclick=()=>{form.elements.b.value=q.value;form.elements.op.value='×';form.elements.a.focus();};p.append(usar);
            }box.append(p);}
        }catch{box.textContent='No se pudo consultar. Revisa la conexión.';}finally{btn.disabled=false;}
    };
})();