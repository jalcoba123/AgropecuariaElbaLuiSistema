(()=>{
'use strict';
const $=id=>document.getElementById(id),api=()=>window.__GC_FB,COL='agronomia_plantaciones';
const estates=['Agua Clara','El Sur'],statuses=['Planificada','En establecimiento','En producción','Finalizada'];
const norm=v=>String(v??'').trim(),key=v=>norm(v).toLocaleLowerCase('es'),farm=r=>r.finca||'Agua Clara';
const esc=v=>norm(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=0)=>Number(n).toLocaleString('es-VE',{maximumFractionDigits:d});
const current=()=>({scope:window.fincaActual,uid:api()?.auth?.currentUser?.uid});
const valid=c=>!!c.uid&&c.uid===api()?.auth?.currentUser?.uid&&c.scope===window.fincaActual;
const belongs=(r,scope=window.fincaActual)=>window.registroDeFinca(r,scope);
const farms=scope=>scope==='Global'?estates:[scope];
const isPalm=v=>key(v).startsWith('palma');
const cropLabel=r=>r.cultivo||[r.especie,r.variedad].filter(Boolean).join(' - ');
const live=r=>!r.archivadoEn;
const known=(v)=>v!==null&&v!==undefined&&v!=='';
const nval=(v,label,int=false,min=0)=>{if(!known(v))return null;const n=Number(v);if(!Number.isFinite(n)||n<min||n>1e8||(int&&!Number.isInteger(n)))throw Error('Revisa '+label+'.');return n};
const geoHa=r=>{try{return Number(window.GeoCampo.ha(r.puntos||[]))||0}catch{return 0}};
const statusOf=r=>r.estado||'En establecimiento';
const option=(v,label)=>new Option(label??v,v);
let plantings=[],lands=[],request=0,loaded=false,loadError='',editing=null,saving=false,scopeKey='',laborRows=[];
function validate(raw,scope,parcel){
    const nombre=norm(raw.nombre),finca=norm(raw.finca),especie=norm(raw.especie),variedad=norm(raw.variedad),estado=norm(raw.estado),fechaSiembra=norm(raw.fechaSiembra);
    if(!nombre||nombre.length>100||!especie||especie.length>100||variedad.length>100)throw Error('Indica el nombre y el cultivo de la plantación.');
    if(!farms(scope).includes(finca)||!statuses.includes(estado))throw Error('Revisa la finca y el estado.');
    const palma=isPalm(especie),terrenoId=norm(raw.terrenoId);
    if(palma&&finca==='El Sur')throw Error('La palma aceitera se registra en Agua Clara; El Sur está destinado a ganadería.');
    if(terrenoId&&(!parcel||parcel.id!==terrenoId||farm(parcel)!==finca))throw Error('Revisa el terreno seleccionado.');
    if(parcel&&((palma&&parcel.uso!=='palma')||(!palma&&parcel.uso==='palma')))throw Error('El uso del terreno no coincide con el cultivo.');
    if(fechaSiembra&&(!/^\d{4}-\d{2}-\d{2}$/.test(fechaSiembra)||estado!=='Planificada'&&fechaSiembra>window.hoyISO()))throw Error('La fecha futura corresponde solo a una plantación planificada.');
    const areaHa=nval(raw.areaHa,'las hectáreas',false,0.0001),plantas=nval(raw.plantas,'las plantas sembradas',true),vivas=nval(raw.vivas,'las plantas vivas',true),bajas=nval(raw.bajas,'las plantas perdidas',true);
    if(estado==='Planificada'&&(vivas!=null||bajas!=null))throw Error('Las plantas vivas y pérdidas se registran después de la siembra.');
    if(plantas!=null&&((vivas??0)+(bajas??0)>plantas))throw Error('Las plantas vivas y las pérdidas juntas no pueden superar las registradas. Actualiza el total si hubo resiembras.');
    const cultivo=palma?'Palma - '+(variedad||'Sin especificar'):[especie,variedad].filter(Boolean).join(' - ');
    return {nombre,finca,especie,variedad,cultivo,estado,fechaSiembra,terrenoId:terrenoId||null,terrenoNombre:parcel?.nombre||'',areaHa,plantas,vivas,bajas,notas:norm(raw.notas),isTest:scope==='Pruebas'};
}
function metrics(rows){
    const planted=rows.filter(r=>live(r)&&!['Planificada','Finalizada'].includes(statusOf(r))),planned=rows.filter(r=>live(r)&&statusOf(r)==='Planificada');
    const agg=(a,field)=>({known:a.filter(r=>known(r[field])).length,value:a.reduce((s,r)=>s+(known(r[field])?Number(r[field]):0),0)});
    return {planted,planned,area:agg(planted,'areaHa'),plants:agg(planted,'plantas'),living:agg(planted,'vivas'),loss:agg(planted,'bajas'),planArea:agg(planned,'areaHa')};
}
function age(r){if(!r.fechaSiembra)return 'Sin fecha';const a=r.fechaSiembra.split('-').map(Number),b=window.hoyISO().split('-').map(Number);let m=(b[0]-a[0])*12+b[1]-a[1]-(b[2]<a[2]?1:0);if(m<0)return 'Por sembrar';return m===0?'Menos de 1 mes':m+' '+(m===1?'mes':'meses')}
function valueText(v,unit='',dec=0){return known(v)?fmt(v,dec)+(unit?' '+unit:''):'Sin dato'}
function goto(view){
    for(const v of ['resumen','plantaciones','labores']){
        $('agro-vista-'+v).hidden=v!==view;
        $('agro-nav-'+v).setAttribute('aria-pressed',String(v===view));
    }
    if(view==='plantaciones')render();
}
function render(){
    const root=$('agro-vista-plantaciones');if(!root)return;
    const validRows=plantings.filter(r=>belongs(r)),m=metrics(validRows),kpis=$('agro-plant-kpis');
    const k=(label,n,unit,total,dec=0)=>'<article><small>'+esc(label)+'</small><strong>'+esc(n.known?fmt(n.value,dec)+(unit?' '+unit:''):'—')+'</strong><small>'+esc(total?(n.known+' de '+total+' plantaciones con dato'):'Sin plantaciones activas')+'</small></article>';
    if(!loaded||loadError){kpis.innerHTML='';$('agro-plant-overview').textContent=loadError||'Consultando plantaciones…';}
    else{
        kpis.innerHTML='<article><small>Plantaciones activas</small><strong>'+m.planted.length+'</strong><small>'+m.planned.length+' planificadas</small></article>'+k('Superficie sembrada',m.area,'ha',m.planted.length,2)+k('Plantas sembradas',m.plants,'',m.planted.length)+k('Plantas vivas',m.living,'',m.planted.length)+k('Plantas perdidas',m.loss,'',m.planted.length);
        $('agro-plant-overview').textContent=m.planted.length||m.planned.length?'Planificación: '+m.planned.length+' nuevas siembras'+(m.planArea.known?' · '+fmt(m.planArea.value,2)+' ha planificadas':''):'Registra tus plantaciones actuales o futuras para comenzar. Las parcelas del mapa y las labores anteriores se conservan.';
    }
    const query=key($('agro-plant-search').value),state=$('agro-plant-filter').value,list=$('agro-plant-list');
    const visible=validRows.filter(r=>(state==='Archivadas'? !live(r):live(r)&&(state==='Todas'||statusOf(r)===state))&&(!query||key([r.nombre,r.especie,r.variedad,r.finca,r.terrenoNombre].join(' ')).includes(query))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    $('agro-plant-status').textContent=loadError||(!loaded?'Consultando plantaciones…':visible.length+' plantaciones');
    list.replaceChildren();
    for(const r of visible){
        const tr=list.insertRow();
        for(const v of [r.nombre,cropLabel(r),r.finca,r.terrenoNombre||'Sin vincular',statusOf(r),r.fechaSiembra?(r.fechaSiembra+(statusOf(r)==='Planificada'?' · prevista':' · '+age(r))):'Sin fecha',valueText(r.areaHa,'ha',2),valueText(r.plantas),valueText(r.vivas),valueText(r.bajas)]){
            const td=tr.insertCell();td.textContent=v;
        }
        const cell=tr.insertCell();cell.className='agp-actions';
        const add=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='fin-secondary';b.textContent=label;b.onclick=fn;cell.append(b)};
        add('Ver / editar',()=>openEditor(r));
        if(live(r)&&statusOf(r)!=='Planificada'&&statusOf(r)!=='Finalizada')add('Registrar labor',()=>openLabor(r));
        if(r.terrenoId)add('Mapa',()=>openMap(r));
        add(live(r)?'Archivar':'Restaurar',()=>archive(r,live(r)));
    }
    if(!visible.length){const td=list.insertRow().insertCell();td.colSpan=11;td.textContent=loaded&&!loadError?'No hay plantaciones para esta selección. Pulsa Nueva plantación para agregar una.':'Consultando registros…';}
    renderLaborOptions();
}
function renderLaborOptions(){
    const sel=$('agro-plantacion'),previous=sel.value;
    sel.replaceChildren(option('','Sin vincular · labor general'));
    for(const r of plantings.filter(r=>live(r)&&belongs(r)&&!['Planificada','Finalizada'].includes(statusOf(r))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')))sel.add(option(r.id,r.nombre+' · '+r.finca+' · '+cropLabel(r)));
    if([...sel.options].some(o=>o.value===previous))sel.value=previous;
    else if(previous)setLaborFields();
}
async function refresh(){
    if(!$('tab-palma')?.classList.contains('active'))return;
    const c=current();if(!c.uid)return;
    const next=c.uid+'|'+c.scope,seq=++request;if(next!==scopeKey){scopeKey=next;plantings=[];lands=[];loaded=false;loadError='';$('agro-plantacion').value='';setLaborFields();if($('agp-dialog').open&&!saving&&(!editing||!valid(editing._ctx)))$('agp-dialog').close();render()}
    const fb=api();
    try{
        const [p,...l]=await Promise.all([fb.getDocs(fb.collection(fb.db,COL)),...farms(c.scope).map(f=>fb.getDocs(fb.query(fb.collection(fb.db,'potreros_rotacion'),fb.where('finca','==',f))))]);
        if(seq!==request||!valid(c))return;
        plantings=p.docs.map(d=>({...d.data(),id:d.id})).filter(r=>belongs(r,c.scope));
        lands=l.flatMap(s=>s.docs.map(d=>({...d.data(),id:d.id}))).filter(r=>belongs(r,c.scope)&&!r.archivadoEn);
        loaded=true;loadError='';render();
        if($('agp-dialog').open&&editing&&valid(editing._ctx)&&!saving)fillLands($('agp-form').elements.terrenoId.value);
    }catch(e){if(seq===request&&valid(c)){loadError='No se pudieron consultar plantaciones o terrenos. Revisa la conexión y los permisos.';render()}}
}
function openMap(r){if(!r.terrenoId||!belongs(r))return;if(window.fincaActual==='Global')window.setFinca(r.finca);window.mapaDestino={finca:r.finca,id:r.terrenoId};window.switchTab('potreros')}
function fillLands(previous=''){
    const f=$('agp-form').elements,sel=f.terrenoId,palma=isPalm(f.especie.value);
    const matches=lands.filter(r=>farm(r)===f.finca.value&&(palma?r.uso==='palma':r.uso!=='palma'));
    sel.replaceChildren(option('','Sin terreno trazado'));
    for(const r of matches)sel.add(option(r.id,r.nombre+' · '+fmt(geoHa(r),2)+' ha'));
    if(previous&&!matches.some(r=>r.id===previous)&&editing?.terrenoId===previous)sel.add(option(previous,(editing.terrenoNombre||'Terreno anterior')+' · no disponible'));
    if([...sel.options].some(o=>o.value===previous))sel.value=previous;
    else if(previous)setLaborFields();
    updateForm();
}
function updateForm(){
    const f=$('agp-form').elements,p=lands.find(r=>r.id===f.terrenoId.value);
    const h=p?geoHa(p):0;
    $('agp-geonote').textContent=p?'Área trazada: '+fmt(h,2)+' ha. Puedes registrar solo la superficie de esta siembra.':'Puedes guardar la plantación sin terreno vinculado y conectarlo luego.';
    $('agp-use-ha').disabled=!(h>0);
    const plan=f.estado.value==='Planificada';
    $('agp-date-label').textContent=plan?'Fecha prevista de siembra':'Fecha de siembra';
    $('agp-plants-label').textContent=plan?'Cantidad de plantas prevista':'Plantas sembradas / registradas';
    f.vivas.disabled=f.bajas.disabled=plan;
    $('agp-existing-counts').hidden=plan;
    f.fechaSiembra.max=plan?'':window.hoyISO();
    const area=Number(f.areaHa.value),count=Number(f.plantas.value);
    $('agp-density').textContent=area>0&&f.plantas.value!==''?fmt(count/area,1)+' plantas/ha':'—';
    const used=plantings.filter(r=>live(r)&&r.id!==editing?.id&&r.terrenoId===f.terrenoId.value&&!['Finalizada','Planificada'].includes(statusOf(r))).reduce((s,r)=>s+(Number(r.areaHa)||0),0);
    $('agp-area-note').textContent=h>0&&area>0&&used+area>h+0.001?'Aviso: la superficie de esta siembra más otras siembras activas supera las hectáreas trazadas. Verifica si corresponde a una subdivisión, resiembra o dato de área.':'';
}
function openEditor(r=null){
    if(saving||$('agp-dialog').open)return;
    const c=current();if(!c.uid)return window.mostrarToast('Inicia sesión.','warning');if(r&&!belongs(r))return;
    editing=r?{...r,_ctx:c}:{_ctx:c};
    const f=$('agp-form').elements,scope=c.scope,finca=r?.finca||(scope==='Global'?'Agua Clara':scope);
    $('agp-form').reset();
    f.finca.replaceChildren(...farms(scope).map(x=>option(x)));f.finca.value=finca;f.finca.disabled=scope!=='Global'||!!r;
    f.nombre.value=r?.nombre||'';f.especie.value=r?.especie||(finca==='El Sur'?'Forraje':'Palma aceitera');f.variedad.value=r?.variedad||'';
    f.estado.value=r?.estado||'Planificada';f.fechaSiembra.value=r?.fechaSiembra||'';f.areaHa.value=r?.areaHa??'';f.plantas.value=r?.plantas??'';f.vivas.value=r?.vivas??'';f.bajas.value=r?.bajas??'';f.notas.value=r?.notas||'';
    $('agp-title').textContent=r?'Editar plantación':'Nueva plantación';$('agp-msg').textContent='';$('agp-save').textContent=r?'Guardar cambios':'Crear plantación';
    fillLands(r?.terrenoId||'');$('agp-dialog').showModal();
}
async function persist(data,prev,c){
    if(!valid(c))throw Error('Cambió la finca o la sesión. Abre otra vez la ficha.');
    const fb=api();
    if(prev.id){
        if(!navigator.onLine)throw Error('Conéctate a internet para editar sin sobrescribir cambios de otra persona.');
        const ref=fb.doc(fb.db,COL,prev.id);
        await fb.runTransaction(fb.db,async tx=>{
            const old=(await tx.get(ref)).data();
            if(!valid(c)||!old||!belongs(old,c.scope)||old.revision!==prev.revision||!!old.archivadoEn!==!!prev.archivadoEn)throw Error('La ficha cambió; vuelve a abrirla.');
            tx.update(ref,{...data,revision:(old.revision||0)+1,actualizadoEn:fb.serverTimestamp(),actualizadoPor:c.uid});
        });
    }else{
        await fb.addDoc(fb.collection(fb.db,COL),{...data,revision:1,creadoEn:fb.serverTimestamp(),creadoPor:c.uid});
    }
}
async function save(e){
    e.preventDefault();if(!editing||saving)return;
    const p=editing,f=$('agp-form').elements,c=p._ctx,btn=$('agp-save');
    try{
        if(!valid(c))throw Error('Cambió la finca o la sesión.');
        const fields=Object.fromEntries(['nombre','finca','especie','variedad','estado','fechaSiembra','terrenoId','areaHa','plantas','vivas','bajas','notas'].map(k=>[k,f[k].disabled&&['vivas','bajas'].includes(k)?'':f[k].value]));
        let parcel=lands.find(r=>r.id===fields.terrenoId);
        if(!parcel&&p.terrenoId&&fields.terrenoId===p.terrenoId){parcel={id:p.terrenoId,nombre:p.terrenoNombre,finca:p.finca,uso:isPalm(p.especie)?'palma':'agricola'};if(p.especie!==fields.especie)throw Error('Vuelve a vincular el terreno si cambias el cultivo.')}
        const data=validate(fields,c.scope,parcel);
        if(p.id&&p.finca!==data.finca)throw Error('No se puede mover una ficha histórica de finca.');
        if(plantings.some(r=>r.id!==p.id&&live(r)&&r.finca===data.finca&&key(r.nombre)===key(data.nombre)))throw Error('Ya existe una plantación activa con ese nombre en esta finca.');
        if(p.id&&p.estado!=='Planificada'&&data.estado==='Planificada'&&!confirm('Volver a planificada limpiará el censo actual de vivas y pérdidas de esta ficha. ¿Continuar?'))return;
        saving=true;btn.disabled=true;btn.textContent='Guardando…';$('agp-msg').textContent='';
        await persist(data,p,c);
        $('agp-dialog').close();window.mostrarToast(navigator.onLine?'Plantación guardada.':'Plantación guardada localmente, pendiente de sincronización.');await refresh();goto('plantaciones');
    }catch(err){$('agp-msg').textContent=err.message||'No se pudo guardar.'}
    finally{saving=false;btn.disabled=false;btn.textContent=p.id?'Guardar cambios':'Crear plantación'}
}
async function archive(r,archivar){
    const c=current();if(!belongs(r)||!valid(c))return;
    if(!navigator.onLine)return window.mostrarToast('Necesitas internet para archivar o restaurar.','warning');
    if(!confirm((archivar?'Archivar ':'Restaurar ')+r.nombre+'? '+(archivar?'Las labores históricas y el terreno permanecerán guardados.':'La ficha volverá al listado activo.')))return;
    try{
        const fb=api(),ref=fb.doc(fb.db,COL,r.id);
        await fb.runTransaction(fb.db,async tx=>{
            const old=(await tx.get(ref)).data();
            if(!valid(c)||!old||!belongs(old,c.scope)||old.revision!==r.revision)throw Error('La ficha cambió.');
            tx.update(ref,{archivadoEn:archivar?window.hoyISO():null,revision:(old.revision||0)+1,actualizadoEn:fb.serverTimestamp(),actualizadoPor:c.uid});
        });window.mostrarToast(archivar?'Plantación archivada.':'Plantación restaurada.');await refresh();
    }catch(e){window.mostrarToast(e.message||'No se pudo actualizar.','warning')}
}
function selected(){const id=$('agro-plantacion')?.value;return plantings.find(r=>r.id===id&&live(r)&&belongs(r)&&!['Planificada','Finalizada'].includes(statusOf(r)))}
function setLaborFields(preserveArea=false){
    const p=selected(),select=$('agro-cultivo'),parcela=$('agro-parcela'),lote=$('agro-lote');
    if(!p){
        select.disabled=false;parcela.disabled=false;
        parcela.dispatchEvent(new Event('change'));
        $('agro-plant-info').textContent='';
        return;
    }
    const value=cropLabel(p);
    if(![...select.options].some(o=>o.value===value))select.add(option(value,value));
    select.value=value;
    if(p.terrenoId&&[...parcela.options].some(o=>o.value===p.terrenoId)){parcela.value=p.terrenoId;parcela.dispatchEvent(new Event('change'))}
    else{parcela.value='';parcela.dispatchEvent(new Event('change'));if(![...lote.options].some(o=>o.value===p.nombre))lote.add(option(p.nombre));lote.value=p.nombre}
    select.disabled=true;parcela.disabled=true;lote.disabled=true;lote.required=false;
    if(!preserveArea)$('agro-ha').value=p.areaHa??'';
    $('agro-plant-info').textContent=p.nombre+' · '+p.finca+(p.terrenoNombre?' · '+p.terrenoNombre:'')+' · La labor quedará vinculada a esta plantación.';
}
function openLabor(r){goto('labores');$('agro-plantacion').value=r.id;setLaborFields();$('form-agronomia').scrollIntoView({behavior:'smooth',block:'nearest'})}
function consumeLabors(items){laborRows=items;const section=$('campo-palma');if(!section)return;
    const today=window.hoyISO(),latest=new Map();
    for(const r of items){const k=[r.finca,r.plantacionId||r.terrenoId||r.lote,r.cultivo,r.labor].join('|');if(!latest.has(k)||String(latest.get(k).fecha)<String(r.fecha))latest.set(k,r)}
    const upcoming=[...latest.values()].filter(r=>r.proximaLabor).sort((a,b)=>a.proximaLabor.localeCompare(b.proximaLabor));
    section.replaceChildren();
    if(!upcoming.length){section.textContent='Sin próximas labores registradas.';return}
    const summary=document.createElement('p');summary.textContent=upcoming.filter(r=>r.proximaLabor<today).length+' vencidas · '+upcoming.filter(r=>r.proximaLabor>=today).length+' programadas';section.append(summary);
    for(const r of upcoming.slice(0,8)){const x=document.createElement('p');x.textContent=r.proximaLabor+' · '+r.labor+' · '+(r.plantacionNombre||r.lote||'Sin lote');section.append(x)}
}
function init(){
    for(const v of ['resumen','plantaciones','labores'])$('agro-nav-'+v).onclick=()=>goto(v);
    $('agro-plant-new').onclick=()=>openEditor();$('agro-plant-overview-new').onclick=()=>{goto('plantaciones');openEditor()};
    $('agro-plant-view').onclick=()=>goto('plantaciones');
    $('agro-plant-search').oninput=render;$('agro-plant-filter').onchange=render;
    const f=$('agp-form').elements;
    f.finca.onchange=()=>{if(f.finca.value==='El Sur'&&isPalm(f.especie.value))f.especie.value='Forraje';fillLands('')};
    f.especie.oninput=()=>fillLands(f.terrenoId.value);
    f.terrenoId.onchange=f.estado.onchange=f.areaHa.oninput=f.plantas.oninput=updateForm;
    $('agp-use-ha').onclick=()=>{const p=lands.find(r=>r.id===f.terrenoId.value);if(p){f.areaHa.value=geoHa(p).toFixed(4);updateForm()}};
    $('agp-cancel').onclick=$('agp-close').onclick=()=>{if(!saving)$('agp-dialog').close()};
    $('agp-dialog').addEventListener('cancel',e=>{if(saving)e.preventDefault()});
    $('agp-form').onsubmit=save;
    $('agro-plantacion').onchange=()=>setLaborFields();
    $('form-agronomia').addEventListener('reset',()=>queueMicrotask(()=>{$('agro-plantacion').value='';setLaborFields()}));
    goto('resumen');
}
if($('agp-form'))init();else document.addEventListener('DOMContentLoaded',init,{once:true});
window.Plantaciones={refresh,goto,selected,setLaborFields,consumeLabors,validate,metrics,persist};
})();
