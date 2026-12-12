(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const money = n => window.formatearMoneda(n);
    const farm = r => {
        const finca = window.esRegistroPrueba(r) && r.fincaOrigen ? r.fincaOrigen : r.finca;
        return finca === 'Del Sur' ? 'El Sur' : finca || 'Agua Clara';
    };
    function marcarImportacion(fila, scope) {
        return scope === 'Pruebas'
            ? {...fila, finca:'Pruebas', fincaOrigen:fila.finca, isTest:true}
            : {...fila, isTest:false};
    }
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
    function fechas(r){return [Number(r.fecha?.slice(8))||'',numberWeek(r),Number(r.fecha?.slice(5,7))||'',Number(r.fecha?.slice(0,4))||''];}
    function detalle(rows){
        visibles=[...rows].sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)) || (a.filaExcel||0)-(b.filaExcel||0));
        const body=$('tbody-finanzas');body.replaceChildren();
        for(const r of visibles){
            const tr=row(body,[...fechas(r),label(farm(r)),r.tipo==='Egreso'?'Gasto':r.tipo,category(r),r.subcategoria||'',r.concepto,money(r.monto)]);
            const button=document.createElement('button');button.type='button';button.textContent=r.concepto||'Ver detalle';tr.cells[8].replaceChildren(button);
            button.onclick=()=>{
                const d=$('fin-ficha');d.querySelector('p').textContent=[r.fecha,label(farm(r)),category(r),r.subcategoria,r.concepto,money(r.monto),r.centro,r.activoNombre].filter(Boolean).join(' · ');
                $('fin-quitar').onclick=()=>{d.close();window.borrarDocColeccion('finanzas_movimientos',r.id,window.cargarFinanzas);};d.showModal();
            };
        }
        if(!rows.length)row(body,['Sin movimientos para esta selección.']).cells[0].colSpan=10;
    }
    function totales(rows){
        const t={Ingreso:0,Egreso:0,'Inversión':0};
        for(const r of rows)if(Object.hasOwn(t,r.tipo))t[r.tipo]+=Math.round(Number(r.monto||0)*100);
        return t;
    }
    function grupos(rows,fn){
        const g=new Map();
        for(const r of rows){const key=fn(r);if(!g.has(key))g.set(key,[]);g.get(key).push(r);}
        return [...g].sort(([a],[b])=>a.localeCompare(b,'es',{numeric:true}));
    }
    function panel(title,headers,lines){
        const sec=document.createElement('section'),h=document.createElement('h4'),wrap=document.createElement('div'),tab=document.createElement('table');
        h.textContent=title;tab.className='erp-table';wrap.className='erp-table-wrap';
        const header=tab.createTHead().insertRow();for(const name of headers){const th=document.createElement('th');th.textContent=name;header.append(th);}
        const body=tab.createTBody();for(const line of lines)row(body,line);
        wrap.append(tab);sec.append(h,wrap);$('fin-tablas').append(sec);
    }
    function graficoSemanal(semanas){
        const root=$('fin-grafico');root.replaceChildren();
        if(!semanas.length)return;
        const serie=semanas.map(([nombre,filas])=>[nombre,totales(filas)]);
        const maximo=serie.reduce((m,[,t])=>Math.max(m,t.Ingreso,t.Egreso),1);
        const fig=document.createElement('figure'), titulo=document.createElement('figcaption');
        titulo.textContent='Ingresos y gastos por semana · Ingresos en verde, gastos en terracota';
        fig.append(titulo);
        for(const [nombre,t] of serie){
            const fila=document.createElement('div'), label=document.createElement('span'), barras=document.createElement('div');
            fila.className='fin-graf-fila';label.textContent=nombre;barras.className='fin-graf-barras';
            for(const tipo of ['Ingreso','Egreso']){
                const barra=document.createElement('span');
                barra.className=tipo==='Ingreso'?'fin-graf-ing':'fin-graf-gas';
                barra.style.width=(100*t[tipo]/maximo)+'%';
                barra.title=(tipo==='Ingreso'?'Ingresos ':'Gastos ')+money(t[tipo]/100);barras.append(barra);
            }
            fila.setAttribute('aria-label',nombre+', ingresos '+money(t.Ingreso/100)+', gastos '+money(t.Egreso/100));
            fila.append(label,barras);fig.append(fila);
        }
        root.append(fig);
    }
    function resumen(rows){
        const cash=c=>money(c/100),t=totales(rows),sem=r=>r.fecha?.slice(0,4)+' · Semana '+numberWeek(r);
        const ultimo=[...rows].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0];
        $('fin-libro-inv').textContent=cash(t.Inversión);
        $('fin-libro-sem').textContent=week(window.hoyISO());
        $('fin-libro-ult').textContent=ultimo?sem(ultimo):'—';
        $('fin-libro-mov').textContent=rows.length;
        const semanas=grupos(rows,sem);
        graficoSemanal(semanas);
        $('fin-tablas').replaceChildren();
        function linea(name,items){const v=totales(items);return [name,cash(v.Egreso),cash(v.Ingreso),cash(v.Inversión),cash(v.Egreso+v.Ingreso+v.Inversión)];}
        const heads=['Gasto','Ingreso','Inversión','Total de movimientos'];
        function bloque(title,name,groups){panel(title,[name,...heads],[...groups.map(([k,a])=>linea(k,a)),linea('Total general',rows)]);}
        bloque('Ingresos y gastos por semana','Año · Semana',semanas);
        bloque('Resumen por finca','Finca',grupos(rows,r=>label(farm(r))));
        for(const [tipo,title] of [['Egreso','Gastos'],['Ingreso','Ingresos'],['Inversión','Inversiones']]){
            const subset=rows.filter(r=>r.tipo===tipo);
            panel(title+' por categoría',['Categoría','Monto'],[...grupos(subset,category).map(([k,a])=>[k,cash(totales(a)[tipo])]),['Total',cash(t[tipo])]]);
        }
        const lines=[];
        for(const [f,a] of grupos(rows,r=>label(farm(r)))){lines.push(linea(f,a));for(const [k,b] of grupos(a,sem))lines.push(linea('↳ '+k,b));}
        panel('Resumen por finca · semanal',['Finca / semana',...heads],[...lines,linea('Total general',rows)]);
    }
    function filtros(r){
        return (!$('fin-filtro-finca').value || farm(r)===$('fin-filtro-finca').value) &&
            (!$('fin-filtro-categoria').value || category(r)===$('fin-filtro-categoria').value) &&
            (!$('fin-filtro-subcategoria').value || r.subcategoria===$('fin-filtro-subcategoria').value);
    }
    function exportar(){
        const tabla=[['Fecha','Semana','Mes','Año','Finca','Tipo','Categoría','Subcategoría','Descripción','Monto'],...visibles.map(r=>[...fechas(r),label(farm(r)),r.tipo==='Egreso'?'Gasto':r.tipo,category(r),r.subcategoria||'',r.concepto,r.monto])];
        const periodo=$('fin-alcance').value==='todos'?'completo':$('fin-periodo').value;
        if(window.XLSX){
            const libro=XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(libro,XLSX.utils.aoa_to_sheet(tabla),'Registro');
            const dashboard=[];
            for(const section of $('fin-tablas').children){
                dashboard.push([section.querySelector('h4').textContent]);
                for(const tr of section.querySelector('table').rows){
                    dashboard.push(Array.from(tr.cells,cell=>{
                        const v=cell.textContent;
                        return /^\$[\d,.]+$/.test(v)?Number(v.slice(1).replaceAll(',','')):v;
                    }));
                }
                dashboard.push([]);
            }
            XLSX.utils.book_append_sheet(libro,XLSX.utils.aoa_to_sheet(dashboard),'Dashboard Semanal');
            XLSX.writeFile(libro,'Finanzas_'+periodo+'.xlsx');return;
        }
        const csv=tabla.map(fila=>fila.map(v=>{
            const t=String(v??'');return '"'+(/^[=+@-]/.test(t)?"'":'')+t.replaceAll('"','""')+'"';
        }).join(',')).join('\r\n');
        const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
        const enlace=document.createElement('a');enlace.href=url;enlace.download='Registro_'+periodo+'.csv';enlace.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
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
        const disponibles=activos.filter(a=>belongs(a) || (!window.modoTestActivo && !window.esRegistroPrueba(a) && farm(a)==='AC/Del Sur' && ['Agua Clara','El Sur'].includes(window.fincaActual)));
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
        const filtroFincas = window.fincaActual==='Pruebas' ? [...values,...fincas.map(f=>[f,label(f)])] : values;
        options($('fin-filtro-finca'),filtroFincas,'Todas las fincas de esta vista');
        const user=window.__GC_FB?.auth.currentUser?.uid||'';
        if(ultimoUsuario!==user){activos=[];movimientos=[];operaciones=[];visibles=[];ultimoUsuario=user;}
        selectorActivos(); limpiarImportacion(); limpiarCapital(); valores();
        detalle([]);resumen([]);
        for(const id of ['kpi-fin-ingresos','kpi-fin-egresos','kpi-fin-balance','kpi-fin-margen','fin-ant','fin-centros'])$(id).textContent='—';
    }
    async function cargarActivos(){
        const current=++version,fb=window.__GC_FB,uid=fb.auth.currentUser?.uid;
        try{
            const snap=await fb.getDocs(fb.collection(fb.db,'activos_fisicos'));
            if(current!==version||uid!==fb.auth.currentUser?.uid)return;
            activos=snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
            selectorActivos();valores();$('activo-estado').textContent='';$('fin-estado-activos').textContent='';
        }catch{
            if(current!==version||uid!==fb.auth.currentUser?.uid)return;
            activos=[];selectorActivos();valores();$('fin-valores-body').replaceChildren();
            $('fin-estado-activos').textContent=$('activo-estado').textContent='No se pudo leer el catálogo de activos con esta sesión.';
        }
    }
    function recibir(rows){
        movimientos=rows;const categorias=[...new Set(rows.filter(r=>belongs(r)).map(category))].sort();
        options($('fin-filtro-categoria'),categorias.map(c=>[c,c]),'Todas las categorías');
        const subcategorias=[...new Set(rows.filter(r=>belongs(r)).map(r=>r.subcategoria).filter(Boolean))].sort();
        options($('fin-filtro-subcategoria'),subcategorias.map(c=>[c,c]),'Todas las subcategorías');
        $('fin-subcats').replaceChildren(...subcategorias.map(c=>new Option(c,c)));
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
    let staged=null,importing=false,loadId=0;
    function abrirHoja(name){
        for(const btn of document.querySelectorAll('[data-fin-tab]')){
            const current=btn.dataset.finTab===name;
            btn.setAttribute('aria-pressed',String(current));$('fin-'+btn.dataset.finTab).hidden=!current;
        }
        $('fin-fechas').hidden=name==='activos';
        $('fin-filtros').hidden=name==='activos';
        $('fin-estado').hidden=name==='activos';
        if(name==='activos')cargarActivos();
    }
    for(const btn of document.querySelectorAll('[data-fin-tab]'))btn.onclick=()=>abrirHoja(btn.dataset.finTab);
    abrirHoja('registro');
    $('fin-alcance').onchange=()=>{$('fin-periodo').hidden=$('fin-alcance').value==='todos';window.cargarFinanzas();};
    function valores(){
        verCapital();
        const body=$('fin-valores-body');body.replaceChildren();
        const sums=new Map();
        for(const a of activos.filter(x=>belongs(x)&&!esCapital(x))){
            const has=Number.isFinite(a.valorActivo),curr=a.monedaValor||'';
            const tr=row(body,[label(farm(a)),a.codigo,a.nombre,curr||'—',has?a.valorActivo.toLocaleString('es-VE',{minimumFractionDigits:2}):'Sin valorar',a.fechaValor||'—']);
            if(has && curr)sums.set(curr,(sums.get(curr)||0)+Math.round(a.valorActivo*100));
            const btn=document.createElement('button');btn.type='button';btn.textContent=tr.cells[4].textContent;tr.cells[4].replaceChildren(btn);
            btn.onclick=()=>{
                const scope=window.fincaActual,fb=window.__GC_FB,uid=fb.auth.currentUser?.uid;
                $('fin-valor-nombre').textContent=a.codigo+' · '+a.nombre;$('fin-moneda').value=curr||'';$('fin-valor').value=has?a.valorActivo:'';$('fin-valor-fecha').value=window.hoyISO();
                $('fin-editar-valor').onsubmit=async e=>{
                    e.preventDefault();if(scope!==window.fincaActual || uid!==fb.auth.currentUser?.uid)return;
                    const save=e.target.querySelector('button');save.disabled=true;
                    try{
                        const valorActivo=$('fin-valor').valueAsNumber,monedaValor=$('fin-moneda').value,fechaValor=$('fin-valor-fecha').value;
                        await fb.updateDoc(fb.doc(fb.db,'activos_fisicos',a.id),{valorActivo,monedaValor,fechaValor});
                        $('fin-valor-dialog').close();await cargarActivos();
                    }catch{window.mostrarToast('No se pudo actualizar la valoración.','warning');}finally{save.disabled=false;}
                };
                $('fin-valor-dialog').showModal();
            };
        }
        if(!body.rows.length)row(body,['Sin activos en esta finca. Puedes registrarlos en Operaciones y Activos.']).cells[0].colSpan=6;
        $('fin-valor-total').textContent=[...sums].map(([m,c])=>'Total '+m+' '+(c/100).toLocaleString('es-VE',{minimumFractionDigits:2})).join(' · ');
    }
    function limpiarImportacion(){
        loadId++;staged=null;$('fin-archivo').value='';$('fin-importar').hidden=true;$('fin-revision').textContent='';$('fin-incidencias').hidden=true;
        for(const id of ['fin-ficha','fin-valor-dialog','fin-capital-dialog'])if($(id).open)$(id).close();
    }
    const normal=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    function nombreHoja(libro, buscado) {
        const nombre = libro.SheetNames.find(n => normal(n) === normal(buscado));
        if (!nombre) throw Error('Falta la hoja '+buscado+' en el archivo.');
        return XLSX.utils.sheet_to_json(libro.Sheets[nombre], {header:1, blankrows:true, range:0});
    }
    const esCapital = a => a.origenCapital === 'Working Capital Activos';
    const valorPartida = a => a.cantidadCapital == null ? null : Math.round(a.cantidadCapital * a.unitarioCapital * 100) / 100;
    const esTerreno = a => normal(a.nombre)==='terreno' && normal(a.unidadCapital)==='ha';
    function parseCapital(cells) {
        const ready=[], propiedades=new Set(), claves=new Set();
        let propiedad='', grupo=0, cabecera=false;
        for(let i=0;i<cells.length;i++){
            const [nombreRaw,cantidad,unidad,unitario,total,porHa]=cells[i]||[];
            const nombre=String(nombreRaw??'').trim();
            if(!nombre && [cantidad,unidad,unitario,total,porHa].every(v=>v==null||v===''))continue;
            if(!nombre)throw Error('Falta el nombre en la fila '+(i+1)+' de activos.');
            if(normal(cantidad)==='cantidad' && normal(unidad)==='unidad' && normal(unitario).includes('unitario')){
                propiedad=nombre;propiedades.add(nombre);cabecera=true;continue;
            }
            if(!cabecera)throw Error('Revisa la cabecera de Working Capital Activos en la fila '+(i+1)+'.');
            if(normal(nombre).startsWith('total') && !unidad && unitario==null){grupo++;propiedad='';continue;}
            if([cantidad,unidad,unitario,total,porHa].every(v=>v==null||v==='')){
                propiedad=nombre;propiedades.add(nombre);continue;
            }
            if(!propiedad || !String(unidad??'').trim() || !Number.isFinite(unitario) || unitario<0 ||
                (cantidad!=null && (!Number.isFinite(cantidad)||cantidad<0)))throw Error('Revisa cantidad, unidad y valor unitario en la fila '+(i+1)+'.');
            const clave=JSON.stringify([normal(propiedad),normal(nombre)]);
            if(claves.has(clave))throw Error('Partida repetida en la fila '+(i+1)+'. Revisa su nombre y propiedad.');
            claves.add(clave);
            const finca=fincas.find(f=>normal(f)===normal(propiedad)||normal(label(f))===normal(propiedad))||propiedad;
            const r={nombre,finca,propiedadCapital:propiedad,grupoCapital:grupo,filaCapital:i+1,cantidadCapital:cantidad??null,
                unidadCapital:String(unidad).trim(),unitarioCapital:unitario,monedaValor:'USD',origenCapital:'Working Capital Activos'};
            r.valorActivo=valorPartida(r);ready.push({key:clave,r});
        }
        if(!ready.length)throw Error('No hay partidas en Working Capital Activos.');
        return ready;
    }
    function capitalGrupos(items) {
        const groups=new Map();
        for(const a of items){
            if(!groups.has(a.grupoCapital))groups.set(a.grupoCapital,{propiedades:new Set(),terrenos:[],suma:0});
            const group=groups.get(a.grupoCapital);group.propiedades.add(a.propiedadCapital);
            if(esTerreno(a))group.terrenos.push(a.cantidadCapital);
            group.suma+=Math.round((valorPartida(a)||0)*100);
        }
        for(const group of groups.values()){
            group.hectareas=group.terrenos.length && group.terrenos.every(v=>Number.isFinite(v)&&v>0)
                ? group.terrenos.reduce((sum,n)=>sum+n,0) : null;
        }
        return groups;
    }
    function verCapital() {
        const datos=activos.filter(a=>esCapital(a) && window.esRegistroPrueba(a)===window.modoTestActivo).sort((a,b)=>a.filaCapital-b.filaCapital);
        const grupos=capitalGrupos(datos), body=$('fin-capital-body');body.replaceChildren();
        const visibles=datos.filter(a=>belongs(a));
        const cantidades=new Intl.NumberFormat('es-VE',{maximumFractionDigits:4});
        for(const a of visibles){
            const g=grupos.get(a.grupoCapital),total=valorPartida(a);
            const tr=row(body,[a.propiedadCapital,a.nombre,a.cantidadCapital==null?'Pendiente':cantidades.format(a.cantidadCapital),a.unidadCapital,
                money(a.unitarioCapital),total==null?'Pendiente':money(total),g.hectareas&&total!=null?money(total/g.hectareas):'—']);
            const btn=document.createElement('button');btn.type='button';btn.textContent=a.nombre;
            btn.onclick=()=>editarPartida(a);tr.cells[1].replaceChildren(btn);
        }
        if(!visibles.length)row(body,['Sin partidas de capital en esta vista.']).cells[0].colSpan=7;
        const resumen=$('fin-capital-totales');resumen.replaceChildren();
        for(const [id,g] of grupos){
            const parte=visibles.filter(a=>a.grupoCapital===id);if(!parte.length)continue;
            const suma=parte.reduce((n,a)=>n+Math.round((valorPartida(a)||0)*100),0)/100;
            const p=document.createElement('p');
            p.textContent=[...new Set(parte.map(a=>a.propiedadCapital))].join(' + ')+' · '+money(suma)+(g.hectareas?' · '+cantidades.format(g.hectareas)+' ha de referencia · '+money(suma/g.hectareas)+'/ha':' · Hectáreas de terreno pendientes')+(parte.some(a=>valorPartida(a)==null)?' · Valor parcial':'');
            resumen.append(p);
        }
    }
    function editarPartida(a) {
        const fb=window.__GC_FB,uid=fb.auth.currentUser?.uid,scope=window.fincaActual;
        $('fin-capital-nombre').textContent=a.propiedadCapital+' · '+a.nombre+' ('+a.unidadCapital+')';
        $('fin-capital-cantidad').value=a.cantidadCapital??'';$('fin-capital-precio').value=a.unitarioCapital;
        const form=$('fin-capital-editar');form.onsubmit=async e=>{
            e.preventDefault();if(!uid||uid!==fb.auth.currentUser?.uid||scope!==window.fincaActual)return;
            const cant=$('fin-capital-cantidad'),cantidadCapital=cant.value===''?null:cant.valueAsNumber, unitarioCapital=$('fin-capital-precio').valueAsNumber;
            if((cantidadCapital!=null&&(!Number.isFinite(cantidadCapital)||cantidadCapital<0))||!Number.isFinite(unitarioCapital)||unitarioCapital<0)return;
            const save=form.querySelector('button');save.disabled=true;
            try{
                await fb.updateDoc(fb.doc(fb.db,'activos_fisicos',a.id),{cantidadCapital,unitarioCapital,valorActivo:valorPartida({cantidadCapital,unitarioCapital}),fechaValor:window.hoyISO()});
                $('fin-capital-dialog').close();await cargarActivos();
            }catch{window.mostrarToast('No se pudo guardar la valoración.','warning');}finally{save.disabled=false;}
        };
        $('fin-capital-dialog').showModal();
    }
    async function idImportado(prefijo,clave){
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(clave));
        return prefijo+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    }
    let capitalPendiente=null,capitalImportando=false,revisionCapital=0;
    function limpiarCapital(){
        revisionCapital++;capitalPendiente=null;$('fin-capital-file').value='';$('fin-capital-confirmar').hidden=true;$('fin-capital-revision').textContent='';
    }
    $('fin-capital-file').onchange=async e=>{
        const file=e.target.files[0];if(!file)return;
        const id=++revisionCapital,fb=window.__GC_FB,uid=fb?.auth.currentUser?.uid,scope=window.fincaActual;
        const prueba=scope==='Pruebas';
        capitalPendiente=null;$('fin-capital-confirmar').hidden=true;
        const msg=$('fin-capital-revision');msg.textContent='Revisando partidas…';
        try{
            if(!uid||(!prueba&&scope!=='Global'))throw Error('Abre Consolidado o Pruebas con tu sesión para cargar los activos.');
            if(!window.XLSX)throw Error('Conéctate para cargar el lector de Excel.');
            const candidatas=parseCapital(nombreHoja(XLSX.read(await file.arrayBuffer(),{type:'array'}),'Working Capital Activos'));
            const snap=await fb.getDocs(fb.collection(fb.db,'activos_fisicos'));
            if(snap.metadata?.fromCache)throw Error('Conéctate para comprobar los activos existentes.');
            const ids=new Set(snap.docs.map(d=>d.id));
            const manuales=new Set(snap.docs.map(d=>d.data()).filter(a=>(!esCapital(a)||prueba)&&window.esRegistroPrueba(a)===prueba).map(a=>JSON.stringify([normal(farm(a)),normal(a.nombre)])));
            const entries=[],conflictos=[];let existentes=0;
            for(const {key,r} of candidatas){
                const docId=await idImportado(prueba?'test_capital_':'capital_',key);
                if(ids.has(docId)){existentes++;continue;}
                if(manuales.has(JSON.stringify([normal(r.finca),normal(r.nombre)]))){conflictos.push(r.propiedadCapital+' · '+r.nombre);continue;}
                entries.push({docId,r});
            }
            if(id!==revisionCapital||fb.auth.currentUser?.uid!==uid||window.fincaActual!==scope)return;
            capitalPendiente={id,entries,uid,scope};
            msg.textContent=(prueba?'Pruebas · ':'Consolidado · ')+entries.length+' por cargar · '+existentes+' ya cargados'+(conflictos.length?' · Coincidencias en el catálogo por revisar: '+conflictos.join(', '):'')+'. Las valoraciones existentes se conservan.';
            $('fin-capital-confirmar').hidden=!entries.length;
        }catch(error){if(id===revisionCapital)msg.textContent=error.message;}
    };
    $('fin-capital-confirmar').onclick=async()=>{
        const job=capitalPendiente,fb=window.__GC_FB;
        if(!job||capitalImportando)return;
        const msg=$('fin-capital-revision'),btn=$('fin-capital-confirmar');
        if(!navigator.onLine){msg.textContent='Conéctate para cargar los activos.';return;}
        capitalImportando=true;btn.disabled=true;$('fin-capital-file').disabled=true;
        let done=0;
        try{
            for(let i=0;i<job.entries.length;i+=40){
                if(job.id!==revisionCapital||fb.auth.currentUser?.uid!==job.uid||window.fincaActual!==job.scope)throw Error();
                const lote=job.entries.slice(i,i+40);
                done+=await fb.runTransaction(fb.db,async tx=>{
                    const refs=lote.map(x=>fb.doc(fb.db,'activos_fisicos',x.docId));
                    const anteriores=await Promise.all(refs.map(ref=>tx.get(ref)));let n=0;
                    lote.forEach(({r,docId},j)=>{if(!anteriores[j].exists()){
                        tx.set(refs[j],{...marcarImportacion(r,job.scope),codigo:'WC-'+docId.replace(/^test_/,'').slice(8,18).toUpperCase(),clase:'Activo de finca',creadoEn:fb.serverTimestamp()});n++;
                    }});return n;
                });
            }
            if(job.id===revisionCapital){msg.textContent=done+' partidas cargadas.';btn.hidden=true;capitalPendiente=null;}
        }catch{if(job.id===revisionCapital)msg.textContent=done+' partidas confirmadas. Comprueba la conexión y los permisos para reintentar.';}
        finally{btn.disabled=false;$('fin-capital-file').disabled=false;capitalImportando=false;await cargarActivos();}
    };
    function parseRegistro(cells){
        const headers=(cells[0]||[]).map(v=>normal(v).replace(/\s/g,''));
        const conSubcategoria=['subcategoria','subcatergoria'].includes(headers[7]);
        const esperadas=['fecha','semana','mes','ano','finca','tipo','categoria',...(conSubcategoria?[headers[7]]:[]),'descripcion','monto'];
        if(!esperadas.every((h,i)=>h===headers[i]))throw Error('Revisa los nombres y el orden de las columnas de Registro.');
        const issues=[],ready=[],counts=new Map();
        for(let i=1;i<cells.length;i++){
            const data=(cells[i]||[]).slice(0,esperadas.length);if(data.every(v=>v==null||v===''))continue;
            const [dia,sem,mes,ano,origen,tipoRaw,cat]=data;
            const desc=data[conSubcategoria?8:7],raw=data[conSubcategoria?9:8];
            const tipos={ingreso:'Ingreso',gasto:'Egreso',egreso:'Egreso',inversion:'Inversión'};
            const finca=({'agua clara':'Agua Clara','del sur':'El Sur','el sur':'El Sur','ac/del sur':'AC/Del Sur','tipuro':'Tipuro'})[normal(origen)];
            const tipo=tipos[normal(tipoRaw)], fecha=[ano,String(mes).padStart(2,'0'),String(dia).padStart(2,'0')].join('-');
            const val=String(raw??'').trim().replace(/^\$\s*/,'');
            const monto=typeof raw==='number'?raw:/^\d+(?:[.,]\d{1,2})?$/.test(val)?Number(val.replace(',','.')):NaN;
            const validDate=/^\d{4}-\d{2}-\d{2}$/.test(fecha)&&Number.isFinite(Date.parse(fecha))&&new Date(fecha).toISOString().slice(0,10)===fecha;
            const reason=!validDate?'Fecha inválida':!(Number.isInteger(Number(sem))&&sem>=1&&sem<=54)?'Semana inválida':!finca?'Finca sin reconocer':!tipo?'Tipo sin reconocer':!Number.isFinite(monto)||monto<=0?'Monto ausente o inválido':!String(cat??'').trim()?'Falta categoría':'';
            if(reason){issues.push('Fila '+(i+1)+' · '+reason);continue;}
            const r={fecha,semanaRegistro:Number(sem),finca,tipo,categoria:String(cat).trim(),concepto:String(desc??'').trim(),monto:Math.round(monto*100)/100,filaExcel:i+1};
            if(conSubcategoria)r.subcategoria=String(data[7]??'').trim();
            const key=JSON.stringify([fecha,finca,tipo,r.categoria,r.concepto,r.monto]);
            const n=(counts.get(key)||0)+1;counts.set(key,n);ready.push({r,key:key+'#'+n});
        }
        return {issues,ready,conSubcategoria};
    }
    function simpleKey(r){return [r.fecha,farm(r),r.tipo,Math.round(r.monto*100)].join('|');}
    function cambiosRegistro(anterior,nuevo){
        return ['fecha','semanaRegistro','finca','tipo','categoria','subcategoria','concepto','monto','filaExcel'].some(k=>(anterior[k]??'')!==(nuevo[k]??''));
    }
    function comparable(r) {
        return JSON.stringify([r.fecha,normal(farm(r)),Math.round(r.monto*100),normal(r.concepto)]);
    }
    function firmaGuardada(r) {
        return JSON.stringify([r.fecha,r.semanaRegistro,farm(r),r.tipo,category(r),r.subcategoria??'',r.concepto,r.monto,r.filaExcel,r.claveRegistroActual??'']);
    }
    async function prepararRegistro(ready,issues,snap,conSubcategoria,scope){
        const prueba=scope==='Pruebas';
        const alias=new Map(),anteriores=[],manuales=new Set(),reservados=new Set(),entries=[];
        for(const d of snap.docs){
            const r=d.data();if(window.esRegistroPrueba(r)!==prueba)continue;
            if(r.origenRegistro){const a={r,id:d.id};anteriores.push(a);alias.set(d.id,a);if(r.claveRegistroActual)alias.set(r.claveRegistroActual,a);}
            else manuales.add(simpleKey(r));
        }
        const filas=[];
        for(const {r,key} of ready)filas.push({r,id:await idImportado(prueba?'test_registro_':'registro_',key)});
        for(const f of filas){f.match=alias.get(f.id);if(f.match)reservados.add(f.match.id);}
        const viejos=anteriores.filter(a=>!a.r.versionRegistro || a.r.versionRegistro<2);
        const ultimoViejo=viejos.reduce((fecha,a)=>a.r.fecha>fecha?a.r.fecha:fecha,'');
        let existing=0,actualizar=0;
        for(const f of filas){
            const {r,id}=f;
            let a=f.match;
            if(!a&&conSubcategoria&&!prueba){
                const candidatos=viejos.filter(v=>!reservados.has(v.id)&&comparable(v.r)===comparable(r));
                if(candidatos.length===1){a=candidatos[0];reservados.add(a.id);}
                else if(r.fecha<=ultimoViejo){
                    issues.push('Fila '+r.filaExcel+' · comparar con la importación anterior antes de agregar');continue;
                }
            }
            if(a){
                if(prueba||!conSubcategoria||(!cambiosRegistro(a.r,r)&&a.r.versionRegistro===2)){existing++;continue;}
                entries.push({docId:a.id,r,actualizar:true,anterior:firmaGuardada(a.r),clave:id});actualizar++;continue;
            }
            if(manuales.has(simpleKey(r))){issues.push('Fila '+r.filaExcel+' · posible coincidencia con un movimiento existente');continue;}
            entries.push({docId:id,r,clave:id,versionRegistro:conSubcategoria?2:1});
        }
        return {entries,existing,actualizar};
    }
    $('fin-archivo').onchange=async e=>{
        const file=e.target.files[0];if(!file)return;
        const id=++loadId,scope=window.fincaActual,fb=window.__GC_FB;
        staged=null;$('fin-importar').hidden=true;$('fin-incidencias').hidden=true;
        try{
            if(!fb?.auth.currentUser)throw Error('Inicia sesión para importar el registro.');
            if(!['Global','Pruebas'].includes(scope))throw Error('Elige Consolidado o Pruebas para revisar el libro completo.');
            if(!window.XLSX)throw Error('Abre Finanzas con conexión para cargar el lector de Excel.');
            $('fin-revision').textContent='Revisando Registro…';
            const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
            const {ready,issues,conSubcategoria}=parseRegistro(nombreHoja(wb,'Registro'));
            const snap=await fb.getDocs(fb.collection(fb.db,'finanzas_movimientos'));
            if(snap.metadata?.fromCache)throw Error('Conéctate para comprobar los movimientos existentes.');
            const {entries,existing,actualizar}=await prepararRegistro(ready,issues,snap,conSubcategoria,scope);
            if(loadId!==id || window.fincaActual!==scope)return;
            staged={entries,id,scope,uid:fb.auth.currentUser?.uid};
            const totals=totales(entries.map(x=>x.r));
            $('fin-revision').textContent=(scope==='Pruebas'?'Pruebas · ':'Consolidado · ')+(entries.length-actualizar)+' nuevos · '+actualizar+' por actualizar · '+existing+' ya cargados · '+issues.length+' por revisar. Ingresos '+money(totals.Ingreso/100)+' · Gastos '+money(totals.Egreso/100)+' · Inversiones '+money(totals.Inversión/100);
            $('fin-incidencias').hidden=!issues.length;
            $('fin-incidencias').querySelector('ul').replaceChildren(...issues.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
            $('fin-importar').hidden=!entries.length;
        }catch(error){if(loadId===id)$('fin-revision').textContent=error.message;}
    };
    $('fin-importar').onclick=async()=>{
        const job=staged,fb=window.__GC_FB;if(!job||importing)return;
        if(!navigator.onLine){$('fin-revision').textContent='Conéctate para importar.';return;}
        importing=true;$('fin-importar').disabled=true;$('fin-archivo').disabled=true;
        let done=0;
        try{
            for(let i=0;i<job.entries.length;i+=40){
                if(job.id!==loadId||window.fincaActual!==job.scope||fb.auth.currentUser?.uid!==job.uid)throw Error('Cambió la sesión o la finca.');
                const batch=job.entries.slice(i,i+40);
                const inserted=await fb.runTransaction(fb.db,async tx=>{
                    const refs=batch.map(x=>fb.doc(fb.db,'finanzas_movimientos',x.docId));
                    const before=await Promise.all(refs.map(ref=>tx.get(ref)));let n=0;
                    for(let j=0;j<batch.length;j++){
                        const item=batch[j],prev=before[j];
                        if(item.actualizar){
                            if(prev.exists()&&job.scope==='Global'&&!window.esRegistroPrueba(prev.data())&&firmaGuardada(prev.data())===item.anterior){
                                tx.update(refs[j],{...item.r,versionRegistro:2,claveRegistroActual:item.clave});n++;
                            }else if(!prev.exists()||cambiosRegistro(prev.data(),item.r))throw Error('El registro cambió. Vuelve a revisar el archivo.');
                        }else if(!prev.exists()){
                            tx.set(refs[j],{...marcarImportacion(item.r,job.scope),origenRegistro:'Excel · Registro',versionRegistro:item.versionRegistro,
                                claveRegistroActual:item.clave,creadoEn:fb.serverTimestamp()});n++;
                        }
                    }
                    return n;
                });done+=inserted;
            }
            if(job.id===loadId){$('fin-revision').textContent=done+' movimientos guardados. Las filas por revisar se conservaron en el Excel.';$('fin-importar').hidden=true;staged=null;}
        }catch{if(job.id===loadId)$('fin-revision').textContent='Importación interrumpida. '+done+' movimientos confirmados. Puedes reintentar.';}
        finally{importing=false;$('fin-importar').disabled=false;$('fin-archivo').disabled=false;window.cargarFinanzas();}
    };

    window.finLibro={fincaEquipo(){return activos.find(a=>a.id===$('op-activo').value)?.finca;},exportar,usos(rows){operaciones=rows;mostrarActivo();},week,belongs,filtros,recibir,detalle,resumen,cargarActivos,syncScope};
})();
