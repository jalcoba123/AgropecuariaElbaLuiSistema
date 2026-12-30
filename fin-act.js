(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const money = n => n<0?'−'+window.formatearMoneda(Math.abs(n)):window.formatearMoneda(n);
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
    const filasPorPagina = 25;
    let pagina = 0, contextoMovimiento = null;
    const tipoTexto = tipo => tipo === 'Egreso' ? 'Gasto' : tipo;
    const fechaLegible = fecha => /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.split('-').reverse().join('/') : fecha || '—';
    function accionEditar(tr, labels, detalle, abrir) {
        const cell = tr.insertCell();
        const btn = document.createElement('button');
        btn.type='button';btn.className='fin-edit';btn.textContent='Editar';
        btn.setAttribute('aria-label','Editar '+detalle);btn.onclick=abrir;cell.append(btn);
        Array.from(tr.cells).forEach((td,i)=>{if(labels[i])td.dataset.label=labels[i];});
    }
    function detalle(rows){
        visibles=[...rows].sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||'')) || (a.filaExcel||0)-(b.filaExcel||0));
        pintarPagina();
    }
    function pintarPagina(){
        const body=$('tbody-finanzas'), consulta=normal($('fin-buscar').value);
        const filas=consulta?visibles.filter(r=>normal([r.fecha,fechaLegible(r.fecha),label(farm(r)),tipoTexto(r.tipo),category(r),r.subcategoria,originales.get(r)?.categoria,originales.get(r)?.subcategoria,r.concepto,r.monto,money(r.monto)].join(' ')).includes(consulta)):visibles;
        const total=filas.length;
        pagina=Math.min(pagina,Math.max(0,Math.ceil(total/filasPorPagina)-1));
        const desde=pagina*filasPorPagina,hasta=Math.min(desde+filasPorPagina,total);
        body.replaceChildren();
        for(const r of filas.slice(desde,hasta)){
            const tr=row(body,[...fechas(r),label(farm(r)),tipoTexto(r.tipo),category(r),r.subcategoria||'—',r.concepto||'—',money(r.monto)]);
            const raw=originales.get(r);
            if(raw)for(const [i,k] of [[6,'categoria'],[7,'subcategoria']])if(raw[k]&&raw[k]!==r[k])tr.cells[i].title='Original: '+raw[k];
            tr.cells[0].textContent=fechaLegible(r.fecha);tr.cells[9].className='fin-amount';
            const badge=document.createElement('span');badge.className='fin-kind '+({Ingreso:'fin-income',Egreso:'fin-cost','Inversión':'fin-invest'}[r.tipo]||'');
            badge.textContent=tipoTexto(r.tipo);tr.cells[5].replaceChildren(badge);
            if(r.origen==='RRHH'||r.compraGanadoId){
                const celda=tr.insertCell(),btn=document.createElement('button');
                btn.type='button';btn.className='fin-edit';btn.textContent=r.compraGanadoId?'Ver compra':'Ver en RRHH';btn.onclick=()=>r.compraGanadoId?window.ComprasGanado.abrirDesdeFinanzas(r.compraGanadoId):window.switchTab('personal');celda.append(btn);
                celda.title=r.compraGanadoId?'Pago vinculado a una compra de ganado. Corrígelo desde la factura.':'Movimiento vinculado a una entrega de nómina. Se gestiona desde Recursos Humanos.';
                const labels=['Fecha','','','','Finca','Tipo','Categoría','Subcategoría','Descripción','Monto'];
                Array.from(tr.cells).forEach((td,i)=>{if(labels[i])td.dataset.label=labels[i];});
                if(r.metodoPago)tr.cells[8].append(document.createTextNode(' · '+r.metodoPago));
            }else accionEditar(tr,['Fecha','','','','Finca','Tipo','Categoría','Subcategoría','Descripción','Monto'],r.concepto||category(r),()=>abrirMovimiento(r));
            if(!r.facturaLecheId&&r.origen!=='RRHH'&&!r.compraGanadoId){
                const borrar=document.createElement('button');
                borrar.type='button';borrar.className='erp-btn-del';borrar.textContent='Eliminar';
                borrar.onclick=async()=>{
                    if(!belongs(r))return;
                    try{await window.borrarDocColeccion('finanzas_movimientos',r.id,window.cargarFinanzas);}
                    catch{window.mostrarToast('No se pudo eliminar el movimiento. Revisa tu conexión y tus permisos.','warning');}
                };
                tr.lastElementChild.append(borrar);
            }
        }
        if(!total)row(body,['Sin movimientos para esta selección.']).cells[0].colSpan=11;
        $('fin-pagina-info').textContent=total?(desde+1)+'–'+hasta+' de '+total+' movimientos':'0 movimientos';
        $('fin-prev').disabled=pagina===0;$('fin-next').disabled=hasta>=total;
    }
    $('fin-prev').onclick=()=>{if(pagina>0)pagina--;pintarPagina();};
    $('fin-next').onclick=()=>{pagina++;pintarPagina();};
    $('fin-buscar').oninput=()=>{pagina=0;pintarPagina();};
    $('fin-ver-filtros').onclick=()=>{
        const box=$('fin-filtros');box.hidden=!box.hidden;
        $('fin-ver-filtros').setAttribute('aria-expanded',String(!box.hidden));
    };
    function contarFiltros(){
        const activos=Array.from($('fin-filtros').querySelectorAll('select')).filter(el=>el.selectedIndex>0).length;
        $('fin-ver-filtros').textContent=activos?'Filtros ('+activos+')':'Filtros';
    }
    $('fin-filtros').addEventListener('change',()=>{pagina=0;contarFiltros();});
    $('fin-limpiar').onclick=()=>{
        for(const el of $('fin-filtros').querySelectorAll('select'))el.selectedIndex=0;
        $('fin-buscar').value='';pagina=0;contarFiltros();window.cargarFinanzas();
    };
    function seleccionar(id,valor,texto=valor){
        const el=$(id),v=valor??'';
        if(v && !Array.from(el.options).some(o=>o.value===v))el.add(new Option(texto||v,v));
        el.value=v;
    }
    function contexto(fila){
        return {fila,scope:window.fincaActual,uid:window.__GC_FB.auth.currentUser?.uid};
    }
    function validarContexto(ctx){
        if(!ctx?.uid||ctx.uid!==window.__GC_FB.auth.currentUser?.uid||ctx.scope!==window.fincaActual)
            throw Error('Cambió la sesión o la finca. Vuelve a abrir la ficha.');
    }
    async function guardarEdicion(coleccion,ctx,cambios,dependencias=[]){
        validarContexto(ctx);
        const fb=window.__GC_FB,anterior=ctx.fila,ref=fb.doc(fb.db,coleccion,anterior.id);
        const claves=Object.keys(cambios).filter(key=>cambios[key]!==anterior[key]);
        if(!claves.length)return;
        const patch=Object.fromEntries(claves.map(key=>[key,cambios[key]]));
        if(coleccion==='finanzas_movimientos')patch.editadoEnERP=true;
        else {
            patch.fechaValor=window.hoyISO();
            if(claves.includes('cantidadCapital')||claves.includes('unitarioCapital')){
                patch.cantidadCapital=cambios.cantidadCapital;patch.unitarioCapital=cambios.unitarioCapital;
                patch.valorActivo=valorPartida(cambios);
            }
        }
        if(!navigator.onLine){await fb.updateDoc(ref,patch);return;}
        await fb.runTransaction(fb.db,async tx=>{
            validarContexto(ctx);
            const snap=await tx.get(ref),actual=snap.exists()?snap.data():null;
            if(!actual||!belongs(actual,ctx.scope))throw Error('La ficha ya no está disponible en esta vista.');
            if([...claves,...dependencias].some(k=>(actual[k]??null)!==(anterior[k]??null)))
                throw Error('Otra persona modificó la ficha. Ciérrala y vuelve a abrirla para ver los cambios.');
            tx.update(ref,patch);
        });
    }
    async function abrirMovimiento(r=null){
        if(r&&(!belongs(r)||r.origen==='RRHH'||r.compraGanadoId))return;
        const ctx=contexto(r);contextoMovimiento=ctx;
        if(usaCatalogo){
            try{
                const data=await leerCatalogo(ctx);if(ctx!==contextoMovimiento)return;
                ctx.revision=data.revision;
                llenarCatalogo(data.groups,r);
            }catch{window.mostrarToast('No se pudo cargar el catálogo. Revisa la conexión.','warning');return;}
        }
        const form=$('form-finanzas');form.reset();$('fin-form-msg').textContent='';
        $('fin-form-titulo').textContent=r?'Editar movimiento':'Nuevo movimiento';
        form.querySelector('[type=submit]').textContent=r?'Guardar cambios':'Guardar movimiento';
        const fincasEdicion=ctx.scope==='Global'?fincas:ctx.scope==='Pruebas'?['Pruebas',...fincas]:[ctx.scope];
        options($('fin-finca-reg'),fincasEdicion.map(f=>[f,label(f)]),'Selecciona una finca');
        seleccionar('fin-finca-reg',r?farm(r):(ctx.scope==='Global'?'':ctx.scope));
        const fincaTerreno=()=>ctx.scope==='Pruebas'?'Pruebas':$('fin-finca-reg').value; window.Territorio.finanzas(fincaTerreno(),r); $('fin-finca-reg').onchange=()=>window.Territorio.finanzas(fincaTerreno(),null);
        $('fin-fecha').value=r?.fecha||window.hoyISO();$('fin-semana').value=r?numberWeek(r):week($('fin-fecha').value);
        seleccionar('fin-tipo',r?.tipo||'Ingreso');seleccionar('fin-centro',r?.centro||'');
        $('fin-categoria').value=r?.categoria||'';$('fin-subcategoria').value=r?.subcategoria||'';
        $('fin-concepto').value=r?.concepto||'';$('fin-monto').value=r?.monto??'';
        $('fin-categoria').required=!r||!!r.categoria;$('fin-concepto').required=!r;
        seleccionar('fin-activo',r?.activoId||'',r?.activoNombre);
        $('fin-quitar').hidden=!r||!!r.facturaLecheId;
        if(r?.facturaLecheId)$('fin-form-msg').textContent='Ingreso de la factura '+r.facturaLecheId+'. Para eliminarla, abre Facturas de leche.';
        $('fin-ficha').showModal();
    }
    $('fin-nuevo').onclick=()=>abrirMovimiento();
    $('atajo-movimiento').onclick=()=>{
        window.switchTab('finanzas');
        abrirHoja('registro');
        abrirMovimiento();
    };
    $('fin-fecha').onchange=()=>{$('fin-semana').value=week($('fin-fecha').value);};
    $('fin-quitar').onclick=()=>{
        const ctx=contextoMovimiento;
        if(!ctx?.fila||ctx.fila.origen==='RRHH'||ctx.fila.compraGanadoId)return;
        validarContexto(ctx);$('fin-ficha').close();
        window.borrarDocColeccion('finanzas_movimientos',ctx.fila.id,window.cargarFinanzas);
    };
    $('form-finanzas').onsubmit=async e=>{
        e.preventDefault();
        const ctx=contextoMovimiento,btn=e.currentTarget.querySelector('[type=submit]'),msg=$('fin-form-msg');
        if(!ctx||btn.disabled||ctx.fila?.origen==='RRHH'||ctx.fila?.compraGanadoId)return;
        const r=ctx.fila,fb=window.__GC_FB,origen=$('fin-finca-reg').value;
        const datos={fecha:$('fin-fecha').value,semanaRegistro:week($('fin-fecha').value),tipo:$('fin-tipo').value,
            monto:$('fin-monto').valueAsNumber,categoria:$('fin-categoria').value.trim(),subcategoria:$('fin-subcategoria').value.trim(),
            concepto:$('fin-concepto').value.trim(),centro:$('fin-centro').value,activoId:$('fin-activo').value||null};
        if(!origen||!Number.isFinite(datos.monto)||datos.monto<=0||!datos.fecha||!Number.isInteger(datos.semanaRegistro)||datos.semanaRegistro<1||datos.semanaRegistro>54)return;
        if(!r||($('fin-terreno').value||null)!==(r.terrenoId||null))datos.terrenoId=$('fin-terreno').value||null;
        if(!r||datos.activoId!==(r.activoId??null))datos.activoNombre=datos.activoId?$('fin-activo').selectedOptions[0].textContent:null;
        if(!r||origen!==farm(r)){
            datos.finca=ctx.scope==='Pruebas'?'Pruebas':origen;
            if(ctx.scope==='Pruebas')datos.fincaOrigen=origen;
        }
        btn.disabled=true;msg.textContent='Guardando…';
        try{
            validarContexto(ctx);
            if(r){
                // Conservar los valores opcionales ausentes de los registros anteriores.
                for(const k of Object.keys(datos))if(r[k]==null&&(datos[k]===''||datos[k]===null))delete datos[k];
                if(r.semanaRegistro==null&&datos.fecha===r.fecha&&datos.semanaRegistro===numberWeek(r))delete datos.semanaRegistro;
                const original=originales.get(r)||r;
                for(const k of ['categoria','subcategoria'])if(datos[k]===r[k])delete datos[k];
                await guardarEdicion('finanzas_movimientos',{...ctx,fila:original},datos);
            }else{
                await fb.addDoc(fb.collection(fb.db,'finanzas_movimientos'),{...datos,isTest:ctx.scope==='Pruebas',creadoEn:fb.serverTimestamp()});
            }
            if(contextoMovimiento===ctx&&$('fin-ficha').open)$('fin-ficha').close();
            await window.cargarFinanzas();window.mostrarToast(r?'Movimiento actualizado.':'Movimiento guardado.');
        }catch(error){msg.textContent=error.code?'No se pudo guardar. Revisa tu conexión o tus permisos.':error.message;}
        finally{btn.disabled=false;}
    };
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
    let lecturaProductiva=0;
    async function productivo(){
        const root=$('fin-productivo'),fb=window.__GC_FB,scope=window.fincaActual,uid=fb?.auth.currentUser?.uid,seq=++lecturaProductiva;if(!uid)return;
        root.replaceChildren();const note=document.createElement('p');note.textContent='Consultando registros de producción y nómina…';root.append(note);
        const vigente=()=>seq===lecturaProductiva&&scope===window.fincaActual&&uid===fb.auth.currentUser?.uid;
        const data=await Promise.allSettled(['personal_finca','potreros_rotacion','agronomia_labores'].map(async k=>(await fb.getDocs(fb.collection(fb.db,k))).docs.map(d=>({id:d.id,...d.data()})).filter(r=>belongs(r,scope))));
        if(!vigente())return;root.replaceChildren();
        const table=(title,heads,lines)=>{const h=document.createElement('h4');h.textContent=title;const wrap=document.createElement('div');wrap.className='erp-table-wrap';const t=document.createElement('table');t.className='erp-table';const tr=t.createTHead().insertRow();heads.forEach(x=>{const th=document.createElement('th');th.textContent=x;tr.append(th)});const b=t.createTBody();lines.forEach(x=>row(b,x));wrap.append(t);root.append(h,wrap);};
        const status=i=>data[i].status==='fulfilled'?data[i].value:null;
        const ledger=movimientos.filter(r=>belongs(r,scope));
        const centros=['Lechería','Ganadería / Hato','Potreros','Palma & Cultivos','Sanidad','Alimentación','Operaciones','Gastos generales','Nómina fija','Sin asignar'];
        const clas=r=>r.centro==='Maquinaria & Nómina'?'Histórico sin separar':centros.includes(r.centro)?r.centro:'Sin asignar';
        table('Movimientos registrados · todo el historial',['Centro','Ingresos','Gastos','Diferencia'],grupos(ledger,clas).map(([k,a])=>{const t=totales(a);return [k,money(t.Ingreso/100),money(t.Egreso/100),money((t.Ingreso-t.Egreso)/100)]}));
        const workers=status(0),nom=window.nominaCampo;
        if(workers&&nom){const g=new Map();let incomplete=0;for(const r of workers){const c=nom.calcular(r);if(!c.listo){incomplete++;continue;}const k=farm(r)+' · '+(r.moneda||'USD'),v=g.get(k)||[0,0,0,0];v[0]+=c.bruto;v[1]+=c.entregado;v[2]+=Math.max(0,c.saldo);v[3]+=Math.max(0,-c.saldo);g.set(k,v);}table('Nómina fija · acumulada desde ingreso (informativa)',['Finca / moneda','Devengado','Entregado','Pendiente','Anticipos'],[...g].map(([k,v])=>[k,...v.map(x=>nom.dinero(x,k.split(' · ').at(-1)))]));if(incomplete){const p=document.createElement('p');p.textContent=incomplete+' fichas sin datos suficientes.';root.append(p);}}
        const pots=status(1);if(pots)table('Potreros · rotación registrada',['Finca','Potrero','Lote','Entrada','Salida','Descanso (días)'],pots.filter(r=>!r.archivadoEn&&(!r.uso||r.uso==="pasto")).map(r=>[farm(r),r.nombre,r.lote||'—',r.entrada||'—',r.salida||'—',r.descanso??'—']));
        const palm=status(2);if(palm)table('Palma · cosechas registradas',['Finca','Fecha','Lote','Cantidad','Unidad'],palm.filter(r=>String(r.labor||'').startsWith('Cosecha')).map(r=>[farm(r),r.fecha,r.lote,r.cantidad??'—',r.unidad||'—']));
        const p=document.createElement('p');p.className='campo-note';p.textContent='Vista informativa de todo el historial. Las nuevas entregas de nómina se registran como gastos en el libro; los saldos y acumulados se muestran aparte para no duplicarlos. Las entregas anteriores requieren conciliación antes de incorporarse.'+(data.some(x=>x.status==='rejected')?' Algunas fuentes no pudieron consultarse.':'');root.append(p);
    }
    $('fin-productivo-refresh').onclick=productivo;
    function resumen(rows){
        const cash=c=>money(c/100),t=totales(rows),sem=r=>r.fecha?.slice(0,4)+' · Semana '+numberWeek(r);
        const ultimo=[...rows].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0];
        $('fin-libro-inv').textContent=cash(t.Inversión);
        $('fin-saldo-operativo').textContent=cash(t.Ingreso-t.Egreso);
        contarFiltros();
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
        const tabla=[['Fecha','Semana','Mes','Año','Finca','Tipo','Categoría','Subcategoría','Descripción','Monto'],...[...visibles].sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))||(a.filaExcel||0)-(b.filaExcel||0)).map(r=>[...fechas(r),label(farm(r)),r.tipo==='Egreso'?'Gasto':r.tipo,category(r),r.subcategoria||'',r.concepto,r.monto])];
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
        $('fin-scope').textContent=window.fincaActual==='Global'?'Consolidado':label(window.fincaActual);
        contextoMovimiento=null;pagina=0;$('fin-buscar').value='';$('fin-prop-filtro').value='';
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
        movimientos=rows;if(!$('fin-productividad').hidden)productivo();const categorias=[...new Set(rows.filter(r=>belongs(r)).map(category))].sort();
        options($('fin-filtro-categoria'),categorias.map(c=>[c,c]),'Todas las categorías');
        const subcategorias=[...new Set(rows.filter(r=>belongs(r)).map(r=>r.subcategoria).filter(Boolean))].sort();
        options($('fin-filtro-subcategoria'),subcategorias.map(c=>[c,c]),'Todas las subcategorías');
        $('fin-subcats')?.replaceChildren(...subcategorias.map(c=>new Option(c,c)));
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
            btn.classList.toggle('active',current);btn.setAttribute('aria-pressed',String(current));$('fin-'+btn.dataset.finTab).hidden=!current;
        }
        const secondary=name==='productividad'||name==='activos'||name==='trabajadores'||name==='ajustes';
        if($('tab-finanzas').classList.contains('active'))window.abrirCampoModulo?.(name==='trabajadores'?'personal':'finanzas');
        $('fin-fechas').hidden=secondary;
        $('fin-filtros').hidden=secondary||$('fin-ver-filtros').getAttribute('aria-expanded')!=='true';
        $('fin-estado').hidden=secondary;
        if(name==='productividad')productivo();if(name==='activos')cargarActivos();if(name==='ajustes')$('fin-ajustes').refresh?.();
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
            const btn=document.createElement('button');btn.type='button';btn.textContent='Editar';btn.className='fin-edit';btn.setAttribute('aria-label','Editar valoración de '+a.nombre);tr.insertCell().append(btn);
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
        if(!body.rows.length)row(body,['Sin activos en esta finca. Puedes registrarlos en Operaciones y Activos.']).cells[0].colSpan=7;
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
    const esTerreno = a => a.terrenoCapital ?? (normal(a.nombre)==='terreno' && normal(a.unidadCapital)==='ha');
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
        const porFinca=datos.filter(a=>belongs(a));
        const props=[...new Set(porFinca.map(a=>a.propiedadCapital))];
        options($('fin-prop-filtro'),props.map(n=>[n,n]),'Todas las propiedades');
        const filtro=$('fin-prop-filtro').value;
        const visibles=porFinca.filter(a=>!filtro||a.propiedadCapital===filtro);
        const cantidades=new Intl.NumberFormat('es-VE',{maximumFractionDigits:4});
        for(const a of visibles){
            const g=grupos.get(a.grupoCapital),total=valorPartida(a);
            const tr=row(body,[a.propiedadCapital,a.nombre,a.cantidadCapital==null?'Pendiente':cantidades.format(a.cantidadCapital),a.unidadCapital,
                money(a.unitarioCapital),total==null?'Pendiente':money(total),g.hectareas&&total!=null?money(total/g.hectareas):'—']);
            tr.cells[5].className='fin-amount';
            accionEditar(tr,['Propiedad','Activo','Cantidad','Unidad','Valor unitario','Valor total','Valor / ha'],a.nombre,()=>editarPartida(a,porFinca));
        }
        if(!visibles.length)row(body,['Sin partidas de capital en esta vista.']).cells[0].colSpan=8;
        const resumen=$('fin-capital-totales');resumen.replaceChildren();
        for(const [id,g] of grupos){
            const parte=visibles.filter(a=>a.grupoCapital===id);if(!parte.length)continue;
            const suma=parte.reduce((n,a)=>n+Math.round((valorPartida(a)||0)*100),0)/100;
            const card=document.createElement('article'),titulo=document.createElement('span'),valor=document.createElement('strong'),nota=document.createElement('small');
            titulo.textContent=[...new Set(parte.map(a=>a.propiedadCapital))].join(' + ');
            valor.textContent=money(suma);
            nota.textContent=(g.hectareas?cantidades.format(g.hectareas)+' ha de referencia · '+money(suma/g.hectareas)+'/ha':'Hectáreas de terreno pendientes')+(parte.some(a=>valorPartida(a)==null)?' · Valor parcial':'');
            card.append(titulo,valor,nota);resumen.append(card);
        }
    }
    $('fin-prop-filtro').onchange=verCapital;
    function editarPartida(a,disponibles) {
        const ctx=contexto(a), form=$('fin-capital-editar'), msg=$('fin-cap-msg');
        const props=new Map(disponibles.map(v=>[v.propiedadCapital,v]));
        options($('fin-capital-propiedad'),[...props.keys()].map(n=>[n,n]),'Selecciona una propiedad');
        seleccionar('fin-capital-propiedad',a.propiedadCapital);
        $('fin-capital-nombre').value=a.nombre;
        $('fin-capital-unidad').value=a.unidadCapital;
        // La superficie de referencia del libro se expresa en hectáreas.
        $('fin-capital-unidad').readOnly=esTerreno(a);
        const cantidad=$('fin-capital-cantidad'),precio=$('fin-capital-precio');
        cantidad.value=a.cantidadCapital??'';precio.value=a.unitarioCapital;
        const lectura=()=>({cantidadCapital:cantidad.value===''?null:cantidad.valueAsNumber,unitarioCapital:precio.valueAsNumber});
        const vista=()=>{const importe=valorPartida(lectura());$('fin-capital-previa').textContent=Number.isFinite(importe)?money(importe):'Pendiente';};
        form.oninput=vista;vista();msg.textContent='';
        form.onsubmit=async e=>{
            e.preventDefault();
            const btn=form.querySelector('button[type=submit]');if(btn.disabled)return;
            const {cantidadCapital,unitarioCapital}=lectura();
            const nombre=$('fin-capital-nombre').value.trim(),unidadCapital=$('fin-capital-unidad').value.trim();
            const propiedadCapital=$('fin-capital-propiedad').value;
            if(!nombre||!unidadCapital||!props.has(propiedadCapital)){msg.textContent='Completa el nombre, la unidad y la propiedad.';return;}
            if((cantidadCapital!=null&&(!Number.isFinite(cantidadCapital)||cantidadCapital<0))||!Number.isFinite(unitarioCapital)||unitarioCapital<0)return;
            if(disponibles.some(v=>v.id!==a.id && v.propiedadCapital===propiedadCapital && normal(v.nombre)===normal(nombre))){msg.textContent='Ya existe un activo con ese nombre en la propiedad.';return;}
            const cambios={nombre,unidadCapital,cantidadCapital,unitarioCapital,valorActivo:valorPartida({cantidadCapital,unitarioCapital})};
            if(nombre!==a.nombre||unidadCapital!==a.unidadCapital)cambios.terrenoCapital=esTerreno(a);
            if(propiedadCapital!==a.propiedadCapital){
                const destino=props.get(propiedadCapital);
                cambios.propiedadCapital=propiedadCapital;cambios.grupoCapital=destino.grupoCapital;
                cambios.finca=ctx.scope==='Pruebas'?'Pruebas':farm(destino);
                if(ctx.scope==='Pruebas')cambios.fincaOrigen=farm(destino);
            }
            btn.disabled=true;msg.textContent='Guardando…';
            try{
                await guardarEdicion('activos_fisicos',ctx,cambios,['cantidadCapital','unitarioCapital','propiedadCapital','grupoCapital']);
                if($('fin-capital-dialog').open)$('fin-capital-dialog').close();
                await cargarActivos();window.mostrarToast('Activo actualizado.');
            }catch(error){msg.textContent=error.code?'No se pudo guardar. Revisa tu conexión o tus permisos.':error.message;}
            finally{btn.disabled=false;}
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
            if(r.editadoEnERP)manuales.add(simpleKey(r));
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
                if(prueba||a.r.editadoEnERP||!conSubcategoria||(!cambiosRegistro(a.r,r)&&a.r.versionRegistro===2)){existing++;continue;}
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
                            if(prev.exists()&&job.scope==='Global'&&!prev.data().editadoEnERP&&!window.esRegistroPrueba(prev.data())&&firmaGuardada(prev.data())===item.anterior){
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

    // Cada fila conserva los nombres anteriores para clasificar sin reescribir el libro.
    const bases=[
        [
            'Venta de leche',
            'Venta de animales|Venta de Mautes|Venta de Carne|Venta de Res',
            'Compra de ganado|Compra de animales',
            'Otros ingresos|Alquiler tractor|Alquiler',
            'Personal|Trabajador|Nómina',
            'Alimentación|Mercado|Alimento de Animales|Mercado adicional',
            'Combustible|Gasolina|Diésel',
            'Mantenimiento|Reparación|Soldador|Mantenimiento finca',
            'Insumos|Insumo|Insumo Palma|Insumo Agrícola|Ferretería|Salero|Saleros|Palma|Piscicultura',
            'Sanidad|Medicina Veterinaria|Farmacia|Insumo veterinario',
            'Transporte y logística|Transporte|Pasaje|Logística|Envío|Grúa Tractor Palma|Carro de Bombero y riego Palma',
            'Administración|Trámite|Diplomado Jose Daniel|Curso Jose Daniel|Recarga|Aval Sanitario|Colaboración|Oficina|Local',
            'Infraestructura y equipos|Infraestructura|Equipo|Equipos|Sistema de Riego|Construcción Oficina|Tanque Enfriamiento|Tanque de Enfriamiento|Cerco Eléctrico|Máquina|Maquinaria|Compra de Palma'
        ],
        [
            'Ordeño|Factura de leche|Venta de Leche','Ganadería','Palma','Cochinos','Piscicultura|Peces',
            'Maquinaria','Vehículos|Vehículo|Peaje','Personal|Personal/Eventual','Infraestructura|Local',
            'General|Trámites|Insumos Varios|Aceite y Lubricantes|Mantenimiento|Herramiemtas|Herramientas|Envío|Ferretería|Trasporte|Transporte|Colaboración|Ingreso'
        ]
    ];
    const originales=new WeakMap();
    const nuevoCatalogo=()=>bases.map(group=>group.map(line=>{
        const [nombre,...alias]=line.split('|');return {nombre,alias,activo:true};
    }));
    const coincide=(item,v)=>[item.nombre,...item.alias].some(x=>normal(x)===normal(v));
    function clasificar(rows,groups){
        const indices=groups.map(group=>new Map(group.flatMap(item=>[item.nombre,...item.alias].map(x=>[normal(x),item.nombre]))));
        return rows.map(r=>{
            const fila={...r,categoria:indices[0].get(normal(r.categoria))||r.categoria,
                subcategoria:indices[1].get(normal(r.subcategoria))||r.subcategoria};
            originales.set(fila,r);return fila;
        });
    }
    const configRef=(fb,scope)=>fb.doc(fb.db,'configuracion',scope==='Pruebas'?'fin_catalogo_test':'fin_catalogo');
    async function leerCatalogo(ctx){
        validarContexto(ctx);
        const fb=window.__GC_FB,snap=await fb.getDoc(configRef(fb,ctx.scope));
        validarContexto(ctx);
        const d=snap.data()||{};
        return {groups:d.categorias?[d.categorias,d.subcategorias]:nuevoCatalogo(),revision:d.revision||0};
    }
    async function libroClasificado(rows){
        const ctx=contexto(null),{groups}=await leerCatalogo(ctx);
        return clasificar(rows,groups);
    }
    function llenarCatalogo(groups,r){
        ['fin-categoria','fin-subcategoria'].forEach((id,i)=>{
            const sel=$(id),actual=r?.[i?'subcategoria':'categoria']||'';
            sel.replaceChildren(new Option(i?'Selecciona un área':'Selecciona una categoría',''));
            for(const item of groups[i])if(item.activo)sel.add(new Option(item.nombre,item.nombre));
            if(actual&&![...sel.options].some(o=>o.value===actual))sel.add(new Option(actual+' (histórico)',actual));
            sel.value=actual;sel.required=!r||!!actual;
        });
    }
    function instalarCatalogo(){
        const panel=$('fin-ajustes');if(!panel)return;
        const node=(tag,t='',cls='')=>{const e=document.createElement(tag);e.textContent=t;e.className=cls;return e};
        const form=node('form'),grid=node('fieldset'),msg=node('p','','campo-note'),save=node('button','Guardar catálogo','erp-btn-primary');
        msg.setAttribute('role','status');
        form.append(node('h3','Categorías y subcategorías'),msg,grid,save);
        panel.prepend(form);
        let current;
        const refresh=panel.refresh;
        panel.refresh=async()=>{
            refresh?.();
            const ctx=current=contexto(null);
            grid.replaceChildren();save.disabled=true;msg.textContent='Cargando catálogo…';
            try{
                const data=await leerCatalogo(ctx);if(ctx!==current)return;
                const {groups}=data;
                const scope=ctx.scope==='Pruebas'?'Solo Pruebas':'Agua Clara y El Sur';
                msg.textContent=scope+' · Renombrar actualiza los informes. Archivar oculta la opción en nuevos movimientos y conserva el historial.';
                groups.forEach((items,i)=>{
                    const box=node('div','','ajustes-lista'),list=node('div'),entry=node('input'),line=node('div','','ajustes-add');
                    box.style.alignContent='start';
                    const title=i?'Subcategorías':'Categorías';
                    function button(text,fn){const b=node('button',text,'fin-secondary');b.type='button';b.onclick=fn;return b}
                    function valid(v,except){
                        if(!v||v.length>100||items.some(x=>x!==except&&coincide(x,v))){
                            msg.textContent='Usa un nombre de 1 a 100 caracteres que no exista en esta lista ni en sus nombres anteriores.';return false
                        }
                        msg.textContent=scope+' · Cambios sin guardar';return true;
                    }
                    function render(){
                        list.replaceChildren();
                        for(const item of items){
                            const row=node('div','','ajustes-item'),label=node('span',item.nombre+(item.activo?'':' (archivada)'));
                            row.style.cssText='flex-wrap:wrap;margin:6px 0';label.style.flex='1 1 100px';
                            row.append(label,button('Editar',()=>{
                                const v=prompt('Nuevo nombre',item.nombre)?.trim();
                                if(v==null||v===item.nombre||!valid(v,item))return;
                                item.alias=[...new Set([...item.alias,item.nombre])].filter(x=>normal(x)!==normal(v));
                                item.nombre=v;render();
                            }),button(item.activo?'Archivar':'Activar',()=>{
                                if(item.activo&&items.filter(x=>x.activo).length===1){msg.textContent='Debe quedar una opción activa.';return}
                                item.activo=!item.activo;msg.textContent=scope+' · Cambios sin guardar';render();
                            }));
                            list.append(row);
                        }
                    }
                    entry.maxLength=100;entry.placeholder=i?'Nueva subcategoría':'Nueva categoría';
                    const add=button('Agregar',()=>{
                        const nombre=entry.value.trim();if(!valid(nombre))return;
                        items.push({nombre,alias:[],activo:true});entry.value='';render();
                    });
                    entry.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add.click()}};
                    line.append(entry,add);box.append(node('strong',title),line,list);grid.append(box);render();
                });
                grid.disabled=save.disabled=false;
                form.onsubmit=async e=>{
                    e.preventDefault();if(save.disabled||current!==ctx)return;
                    if([...grid.querySelectorAll('input')].some(x=>x.value.trim())){msg.textContent='Pulsa Agregar o vacía el campo antes de guardar.';return}
                    grid.disabled=save.disabled=true;
                    try{
                        validarContexto(ctx);
                        const fb=window.__GC_FB,ref=configRef(fb,ctx.scope);
                        await fb.runTransaction(fb.db,async tx=>{
                            const snap=await tx.get(ref);validarContexto(ctx);
                            if((snap.data()?.revision||0)!==data.revision)throw Error('revision');
                            tx.set(ref,{categorias:groups[0],subcategorias:groups[1],revision:data.revision+1});
                        });
                        if(ctx!==current)return;
                        data.revision++;msg.textContent='Catálogo guardado · '+scope;
                        $('fin-filtro-categoria').value='';$('fin-filtro-subcategoria').value='';
                        window.cargarFinanzas();
                    }catch(err){if(ctx===current)msg.textContent=err.message==='revision'?'Otra persona modificó el catálogo. Vuelve a abrir Ajustes.':'No se pudo guardar. Revisa conexión y permisos.'}
                    finally{if(ctx===current)grid.disabled=save.disabled=false}
                };
            }catch{if(ctx===current)msg.textContent='No se pudo leer el catálogo. Vuelve a abrir Ajustes.'}
        };
        if(!panel.hidden)panel.refresh();
    }
    const usaCatalogo=$('fin-categoria').tagName==='SELECT';
    if(usaCatalogo)instalarCatalogo();
    window.finLibro={libroClasificado,moneda:money,fincaRegistro:r=>label(farm(r)),fincaEquipo(){return activos.find(a=>a.id===$('op-activo').value)?.finca;},exportar,usos(rows){operaciones=rows;mostrarActivo();},week,belongs,filtros,recibir,detalle,resumen,cargarActivos,syncScope};
})();
