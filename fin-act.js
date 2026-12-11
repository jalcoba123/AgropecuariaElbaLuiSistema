(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const money = n => window.formatearMoneda(n);
    const farm = r => r.finca === 'Del Sur' ? 'El Sur' : r.finca || 'Agua Clara';
    const label = f => f === 'El Sur' ? 'Del Sur' : f;
    const fincas = ['Agua Clara','El Sur','AC/Del Sur','Tipuro'];
    const belongs = (r,scope=window.fincaActual) => window.esRegistroPrueba(r) ? scope==='Pruebas' : scope==='Global' || farm(r)===scope;
    const week = date => {
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
        const d=new Date(date+'T00:00:00Z'),start=new Date(Date.UTC(d.getUTCFullYear(),0,1));
        return Math.floor(((d-start)/86400000+start.getUTCDay())/7)+1;
    };
    const numberWeek = r => r.semanaRegistro || week(r.fecha);
    const category = r => r.categoria || 'Sin categoría';
    function options(el,values,first){
        const prev=el.value;
        el.replaceChildren(new Option(first,''),...values.map(([id,n])=>new Option(n,id)));
        if(values.some(([id])=>id===prev))el.value=prev;
    }
    function row(body,fields){
        const tr=body.insertRow();
        for(const v of fields)tr.insertCell().textContent=v ?? '';
        return tr;
    }
    let visibles=[],operaciones=[],movimientos=[],activos=[],ultimoUsuario='',version=0;
    function fechas(r){return [r.fecha,numberWeek(r),r.fecha?.slice(5,7),r.fecha?.slice(0,4)];}
    function detalle(rows){
        visibles=rows;const body=$('tbody-finanzas');body.replaceChildren();
        for(const r of rows){
            const tr=row(body,[...fechas(r),label(farm(r)),r.tipo==='Egreso'?'Gasto':r.tipo,category(r),r.concepto,money(r.monto),r.centro,r.activoNombre||'—']);
            const button=document.createElement('button');button.type='button';button.className='erp-btn-del';button.textContent='Borrar';
            button.onclick=()=>window.borrarDocColeccion('finanzas_movimientos',r.id,window.cargarFinanzas);
            tr.insertCell().append(button);
        }
        if(!rows.length)row(body,['Sin movimientos para estos filtros.']).cells[0].colSpan=12;
    }
    function resumen(rows){
        const mode=$('fin-agrupar').value, groups=new Map();
        for(const r of rows){
            const sem='Semana '+String(numberWeek(r)).padStart(2,'0');
            const key=mode==='semana'?sem:mode==='finca'?label(farm(r)):mode==='categoria'?category(r):sem+' · '+label(farm(r));
            const total=groups.get(key)||[0,0];total[r.tipo==='Ingreso'?0:1]+=Math.round(Number(r.monto)*100);groups.set(key,total);
        }
        const body=$('fin-resumen-cuerpo');body.replaceChildren();
        for(const [key,[a,b]] of [...groups].sort(([a],[b])=>a.localeCompare(b,'es',{numeric:true})))row(body,[key,money(a/100),money(b/100),money((a-b)/100)]);
        if(!groups.size)row(body,['Sin movimientos.']).cells[0].colSpan=4;
    }
    function filtros(r){
        return (!$('fin-filtro-finca').value || farm(r)===$('fin-filtro-finca').value) &&
            (!$('fin-filtro-categoria').value || category(r)===$('fin-filtro-categoria').value);
    }
    function exportar(){
        const tabla=[['Fecha','Semana','Mes','Año','Finca','Tipo','Categoría','Descripción','Monto','Centro de costo','Activo'],...visibles.map(r=>[...fechas(r),label(farm(r)),r.tipo==='Egreso'?'Gasto':r.tipo,category(r),r.concepto,r.monto,r.centro,r.activoNombre||''])];
        if(window.XLSX){
            const libro=XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(libro,XLSX.utils.aoa_to_sheet(tabla),'Registro');
            XLSX.writeFile(libro,'Registro_'+$('fin-periodo').value+'.xlsx');return;
        }
        const csv=tabla.map(fila=>fila.map(v=>{
            const t=String(v??'');return '"'+(/^[=+@-]/.test(t)?"'":'')+t.replaceAll('"','""')+'"';
        }).join(',')).join('\r\n');
        const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
        const enlace=document.createElement('a');enlace.href=url;enlace.download='Registro_'+$('fin-periodo').value+'.csv';enlace.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }
    function mostrarActivo(){
        const a=activos.find(x=>x.id===$('activo-consulta').value), body=$('activo-historial');body.replaceChildren();
        if(!a){$('activo-datos').textContent='Selecciona un activo para consultar su ficha.';return;}
        const registros=operaciones.filter(r=>r.activoId===a.id&&belongs(r));
        const horas=registros.reduce((n,r)=>n+Math.max(0,Number(r.horoFin)-Number(r.horoIni)||0),0);
        const gastos=movimientos.filter(r=>r.tipo==='Egreso'&&r.activoId===a.id&&belongs(r));
        $('activo-datos').textContent=[a.codigo,a.nombre,a.clase,label(farm(a)),a.serie,'Uso vinculado: '+horas.toFixed(1)+' h','Gastos registrados: '+money(gastos.reduce((n,r)=>n+Number(r.monto),0))].filter(Boolean).join(' · ');
        for(const r of gastos)row(body,[r.fecha,category(r),r.concepto,money(r.monto)]);
        if(!gastos.length)row(body,['Sin gastos vinculados en la vista actual.']).cells[0].colSpan=4;
    }
    function selectorActivos(){
        const disponibles=activos.filter(a=>belongs(a) || (!window.modoTestActivo && farm(a)==='AC/Del Sur' && ['Agua Clara','El Sur'].includes(window.fincaActual)));
        const pares=disponibles.map(a=>[a.id,a.codigo+' · '+a.nombre+' · '+label(farm(a))]);
        options($('activo-consulta'),pares,'Selecciona un activo');
        options($('op-activo'),pares,'Equipo por nombre');
        options($('fin-activo'),pares,'Sin activo específico');
        mostrarActivo();
    }
    function syncScope(){
        const values=(window.fincaActual==='Pruebas'?['Pruebas']:window.fincaActual==='Global'?fincas:[window.fincaActual]).map(f=>[f,label(f)]);
        for(const id of ['fin-finca-reg','activo-finca']){
            const el=$(id);options(el,values,'Selecciona una finca');if(values.length===1)el.value=values[0][0];
        }
        options($('fin-filtro-finca'),values,'Todas las fincas de esta vista');
        const user=window.__GC_FB?.auth.currentUser?.uid||'';
        if(ultimoUsuario!==user){activos=[];movimientos=[];operaciones=[];visibles=[];ultimoUsuario=user;}
        selectorActivos();
    }
    async function cargarActivos(){
        const current=++version,fb=window.__GC_FB,uid=fb.auth.currentUser?.uid;
        try{
            const snap=await fb.getDocs(fb.collection(fb.db,'activos_fisicos'));
            if(current!==version||uid!==fb.auth.currentUser?.uid)return;
            activos=snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
            selectorActivos();$('activo-estado').textContent='';
        }catch{if(current===version)$('activo-estado').textContent='No se pudo leer el catálogo de activos con esta sesión.';}
    }
    function recibir(rows){
        movimientos=rows;const categorias=[...new Set(rows.filter(r=>belongs(r)).map(category))].sort();
        options($('fin-filtro-categoria'),categorias.map(c=>[c,c]),'Todas las categorías');
        mostrarActivo();
    }
    $('activo-alta').onsubmit=async e=>{
        e.preventDefault();const fb=window.__GC_FB, form=e.currentTarget, btn=form.querySelector('button');
        const val=id=>$(id).value.trim(),finca=val('activo-finca'),codigo=val('activo-codigo'),nombre=val('activo-nombre');
        if(!codigo||!nombre||!finca)return;
        btn.disabled=true;
        try {
            await fb.addDoc(fb.collection(fb.db,'activos_fisicos'),{codigo,nombre,finca,clase:val('activo-clase'),serie:val('activo-serie'),isTest:window.modoTestActivo,creadoEn:fb.serverTimestamp()});
            form.reset();syncScope();await cargarActivos();window.mostrarToast('Activo registrado.');
        }catch{window.mostrarToast('No se pudo guardar el activo. Revisa la conexión o los permisos.','warning');}finally{btn.disabled=false;}
    };
    $('op-activo').onchange=()=>{
        const a=activos.find(x=>x.id===$('op-activo').value);if(a)$('op-equipo').value=a.nombre;
    };
    $('op-equipo').addEventListener('input',()=>{const a=activos.find(x=>x.id===$('op-activo').value);if(a&&$('op-equipo').value!==a.nombre)$('op-activo').value='';});
    $('activo-consulta').onchange=mostrarActivo;
    window.finLibro={fincaEquipo(){return activos.find(a=>a.id===$('op-activo').value)?.finca;},exportar,usos(rows){operaciones=rows;mostrarActivo();},week,belongs,filtros,recibir,detalle,resumen,cargarActivos,syncScope};
})();
