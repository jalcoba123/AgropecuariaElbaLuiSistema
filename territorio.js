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
        if(limite.length&&!G.contains(limite,p))throw Error(a.nombre+' queda fuera del perímetro de la finca.');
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
        if((before.referencias||[]).some(p=>G.inside(meta.limite,p)<0))throw Error('El perímetro dejaría referencias fuera de la finca. Revisa los puntos.');
        if((meta.revision||0)!==(before.version||0))throw Error(stale);
        const err=G.test(meta.limite);if(err)throw Error(err);
        changed.add('limite');next.limite=meta.limite;
    }
    const limite=next.limite||before.limite||[];
    if(meta.poi){
        const pts=before.referencias||[];
        if(meta.remove&&!pts.some(x=>x.id===meta.poi.id))throw Error(stale);
        if(!meta.remove&&limite.length&&G.inside(limite,meta.poi)<0)throw Error('El punto está fuera del perímetro.');
        next.referencias=meta.remove?pts.filter(x=>x.id!==meta.poi.id):[...pts,meta.poi];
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
    return edits.map(x=>x.result);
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
window.Territorio={scope,esPasto,esActivo,conf,commit,vistaFecha,enFecha,finanzas,palma,
    parcela:()=>agroRows.find(x=>x.id===$('agro-parcela').value&&window.registroDeFinca(x))};
})();
