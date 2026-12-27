(() => {
    'use strict';
    const $=id=>document.getElementById(id);
    const calendario=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'});
    const hoy=()=>calendario.format(new Date());
    const decimal=new Intl.NumberFormat('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
    const dinero=(centavos,moneda)=>decimal.format(centavos/100)+' '+moneda;
    const fecha=f=>f?f.split('-').reverse().join('/'):'—';
    const dia=f=>Date.parse(f+'T00:00:00Z')/86400000;
    const iso=d=>new Date(d*86400000).toISOString().slice(0,10);
    function tarifas(r){
        if(Array.isArray(r.tarifas)&&r.tarifas.length)return [...r.tarifas].sort((a,b)=>a.fecha.localeCompare(b.fecha));
        if(r.inicio && ['Diario','Por jornada'].includes(r.periodo) && r.paga!=null && r.paga!=='')
            return [{fecha:r.inicio,centavos:Math.round(Number(r.paga)*100)}];
        return [];
    }
    function calcular(r,corte=hoy()){
        const ts=tarifas(r), ultimo=dia(r.fin && r.fin<corte?r.fin:corte),tramos=[],pagos=new Map();
        const listo=Number.isFinite(dia(r.inicio)) && ts.length>0 && ts.every(t=>Number.isFinite(dia(t.fecha)) && Number.isSafeInteger(t.centavos) && t.centavos>=0);
        let bruto=0,entregado=0,pendiente=0;
        if(listo)ts.forEach((t,i)=>{
            const desde=Math.max(dia(r.inicio),dia(t.fecha)),hasta=Math.min(ultimo,ts[i+1]?dia(ts[i+1].fecha)-1:ultimo);
            if(desde>hasta||!Number.isFinite(hasta))return;
            const dias=hasta-desde+1,plan=window.rrhhVE?.valid(t.planMensual)?t.planMensual:null;
            const desglose=plan?window.rrhhVE.split(plan,iso(desde),iso(hasta)):null;
            const importe=desglose?Object.values(desglose).reduce((a,b)=>a+b,0):dias*t.centavos;
            tramos.push({desde:iso(desde),hasta:iso(hasta),dias,tarifa:t.centavos,importe,...(plan?{desglose,planMensual:plan}: {})});bruto+=importe;
        });
        (r.importes||[]).forEach((x,i)=>{
            if(!Number.isSafeInteger(x.centavos)||x.centavos<=0)return;
            if(x.tipo==='Solicitado'&&x.fecha&&x.fecha<=corte)pendiente+=x.centavos;
            const f=x.fechaEntrega||x.fecha;
            if(x.tipo!=='Entregado'||!f||f>corte)return;
            const key=x.entregaId||'legado-'+i;
            if(!pagos.has(key))pagos.set(key,{fecha:f,metodo:x.metodo||'',conceptos:new Set(),importe:0,tasaBCV:x.tasaBCV||null,fechaTasa:x.fechaTasa||null,fuenteTasa:x.fuenteTasa||null});
            const p=pagos.get(key);p.conceptos.add(x.notaEntrega||x.nota||'Entrega');p.importe+=x.centavos;entregado+=x.centavos;
        });
        const entregas=[...pagos.values()].map(p=>({fecha:p.fecha,metodo:p.metodo,concepto:[...p.conceptos].join(' · ')+(p.tasaBCV?' · BCV '+p.tasaBCV+' · Bs. '+decimal.format(Math.round(p.importe*p.tasaBCV)/100):''),importe:p.importe})).sort((a,b)=>a.fecha.localeCompare(b.fecha));
        return {listo,bruto,entregado,pendiente,saldo:bruto-entregado,tramos,entregas};
    }
    function aplicarEntrega(items,p,indice=null){
        if(!Number.isSafeInteger(p.centavos)||p.centavos<=0)throw Error('Indica un importe mayor que cero.');
        const solicitudes=items.map((x,i)=>({x,i})).filter(({x,i})=>x.tipo==='Solicitado'&&x.fecha<=p.fecha&&Number.isSafeInteger(x.centavos)&&x.centavos>0&&(indice==null||i===indice)).sort((a,b)=>a.x.fecha.localeCompare(b.x.fecha)||a.i-b.i);
        if(indice!==null&&(solicitudes.length!==1||solicitudes[0].x.centavos!==p.centavos))throw Error('La solicitud cambió. Revisa el historial.');
        let resto=p.centavos;const partes=new Map(),nuevo=[];
        for(const {x,i} of solicitudes){if(!resto)break;const abono=Math.min(resto,x.centavos);partes.set(i,abono);resto-=abono;}
        const base={tipo:'Entregado',fechaEntrega:p.fecha,metodo:p.metodo,entregaId:p.id,notaEntrega:p.nota||'',...(p.tasaBCV?{tasaBCV:p.tasaBCV,fechaTasa:p.fechaTasa,fuenteTasa:p.fuenteTasa,monedaPago:'VES'}:{})};
        items.forEach((x,i)=>{
            const pagado=partes.get(i);if(!pagado){nuevo.push(x);return;}
            nuevo.push({...x,...base,centavos:pagado});
            if(x.centavos>pagado)nuevo.push({...x,centavos:x.centavos-pagado});
        });
        if(resto)nuevo.push({...base,centavos:resto,fecha:p.fecha,nota:p.nota||''});
        return nuevo;
    }
    function resumen(r,corte){
        const c=calcular(r,corte);
        const previo=corte<(r.reingreso||r.inicio)?(r.periodosLaborales||[]).find(p=>p.inicio<=corte&&p.fin>=corte):null;
        const extra=window.rrhhVE?.estimate(previo?{...r,reingreso:previo.inicio,fin:previo.fin}:r,corte,tarifas(r));
        const datosVE=extra?{beneficiosVE:{...extra,pagos:(r.pagosLaborales||[]).filter(p=>p.fecha<=corte)},referenciaVE:r.referenciaVE||null,alimentacionVE:r.alimentacionVE||'No registrada',motivoSalida:r.fin&&r.fin<=corte?r.motivoSalida||'Sin clasificar':''}:{};
        return {...datosVE,trabajadorId:r.id,nombre:r.nombre,cedula:r.cedula||'',cargo:r.cargo||'',finca:r.finca,moneda:r.moneda||'USD',inicio:r.inicio,corte,bruto:c.bruto,entregado:c.entregado,saldo:c.saldo,tramos:c.tramos,entregas:c.entregas};
    }
    function nodo(tag,text,cl){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cl)el.className=cl;return el;}
    function par(dl,k,v,cl){const d=nodo('div',null,cl);d.append(nodo('dt',k),nodo('dd',v));dl.append(d);}
    function detalle(titulo,columnas,filas){
        const sec=nodo('section');sec.append(nodo('h4',titulo));
        if(!filas.length){sec.append(nodo('p','Sin registros al corte.'));return sec;}
        const t=nodo('table'),h=t.createTHead().insertRow(),b=t.createTBody();
        for(const nombre of columnas){const th=nodo('th',nombre);th.scope='col';h.append(th);}
        for(const campos of filas){const tr=b.insertRow();for(const valor of campos)tr.insertCell().textContent=valor;}
        sec.append(t);return sec;
    }
    function papel(f,documento){
        const monto=c=>dinero(c,f.moneda);
        const a=nodo('article',null,'nom-paper'),cab=nodo('div',null,'nom-letterhead'),marca=nodo('div'),ref=nodo('div');
        marca.append(nodo('strong','Agropecuaria ElbaLui','nom-brand-name'),nodo('p',f.finca),nodo('p','Recursos Humanos · Nómina','nom-document-kind'));
        ref.append(nodo('strong',documento?.folio||'Vista previa'),nodo('p',documento?'Emitida el '+fecha(documento.emitida):'Al '+fecha(f.corte)));cab.append(marca,ref);
        const datos=nodo('dl',null,'nom-identity'),tot=nodo('dl',null,'nom-totals');
        for(const [k,v] of [['Trabajador',f.nombre],['Cédula',f.cedula],['Cargo',f.cargo],['Período',fecha(f.inicio)+' – '+fecha(f.corte)]])par(datos,k,v||'—');
        par(tot,'Total acumulado',monto(f.bruto));par(tot,'Menos entregas',monto(f.entregado));
        par(tot,f.saldo<0?'Anticipo por compensar':'Saldo por pagar',monto(Math.abs(f.saldo)),'nom-net');
        a.append(cab,nodo('h3','Factura de nómina'),datos,
            detalle('Pago acumulado',['Desde','Hasta','Días','Tarifa diaria','Subtotal'],f.tramos.map(t=>[fecha(t.desde),fecha(t.hasta),t.dias,monto(t.tarifa),monto(t.importe)])),
            detalle('Entregas descontadas',['Fecha','Forma de entrega','Concepto','Importe'],f.entregas.map(p=>[fecha(p.fecha),p.metodo||'—',p.concepto,monto(p.importe)])),tot);
        const ve=window.rrhhVE;
        if(f.tramos.some(t=>t.desglose)){
            const lines=f.tramos.flatMap(t=>t.desglose?ve.keys.filter(k=>t.desglose[k]).map(k=>[fecha(t.desde)+' – '+fecha(t.hasta),ve.labels[k],monto(t.desglose[k])]):[[fecha(t.desde)+' – '+fecha(t.hasta),'Tarifa histórica sin desglose',monto(t.importe)]]);
            tot.before(detalle('Desglose de remuneración salarial',['Período','Concepto','Importe'],lines));
            tot.before(nodo('p','Importes mensuales prorrateados por días calendario de cada mes. Los bonos habituales forman parte de la remuneración salarial.'));
        }
        if(f.beneficiosVE){
            const b=f.beneficiosVE;
            if(f.referenciaVE?.tasa)a.append(nodo('p','Tasa BCV de referencia: '+f.referenciaVE.tasa+' Bs/USD · '+fecha(f.referenciaVE.fecha)+' · salario mínimo de referencia: '+f.referenciaVE.minimoBs+' Bs.'));
            a.append(nodo('p','Alimentación: '+f.alimentacionVE+' · No descontada del salario.'),detalle('Pagos laborales separados del saldo de nómina',['Fecha','Concepto','Referencia','Importe'],b.pagos.map(p=>[fecha(p.fecha),p.tipo,(p.nota||'—')+(p.tasaBCV?' · BCV '+p.tasaBCV+' · '+p.importePago+' '+p.monedaPago:''),monto(p.centavos)])));
            a.append(nodo('p','Estimación laboral orientativa al corte; no constituye liquidación definitiva. No incluye intereses, utilidades reales ni condiciones especiales.'));
            a.append(detalle('Prestaciones y otros conceptos (referenciales)',['Concepto','Importe'],[['Garantía estimada',monto(b.garantia)],['Cálculo retroactivo estimado',monto(b.retro)],['Prestaciones estimadas (mayor valor)',monto(b.prestaciones)],['Pagos de prestaciones registrados',monto(b.acreditado)],['Prestaciones pendientes estimadas',monto(b.pendientePrestaciones)],['Utilidades mínimas ejercicio actual',monto(b.utilidades)],['Vacaciones estimadas',monto(b.vacaciones)],['Bono vacacional estimado',monto(b.bonoVacacional)],['Pago anual adicional de referencia',monto(b.anual)]]));
            if(f.motivoSalida){const ref=Math.max(0,f.saldo)+b.pendientePrestaciones+Math.max(0,b.utilidades-b.utilidadesPagadas)+Math.max(0,b.vacaciones-b.vacacionesPagadas)+Math.max(0,b.bonoVacacional-b.bonoPagado);a.append(nodo('p','Motivo de salida: '+f.motivoSalida+' · Liquidación orientativa: '+monto(ref)+' · Excluye intereses, indemnización y utilidades anteriores. Requiere revisión.'));}
        }
        return a;
    }
    const modal=$('nom-dialog'),corte=$('nom-cut'),hist=$('nom-history');
    let vista=null;
    const activa=v=>!!v && vista===v && modal.open && v.s.activa();
    function pintar(){
        if(!vista)return;
        const doc=vista.docs.get(hist.value);corte.disabled=!!doc;
        if(doc)corte.value=doc.resumen.corte;
        const ok=!!doc||corte.checkValidity()&&calcular(vista.r,corte.value).listo;
        $('nom-issue').hidden=!!doc;$('nom-issue').disabled=!ok||vista.guardando;$('nom-print').disabled=!ok;
        controles();
        $('nom-preview').replaceChildren(ok?papel(doc?doc.resumen:resumen(vista.r,corte.value),doc):nodo('p','Selecciona una fecha entre el ingreso y hoy.'));
    }
    function opciones(v,seleccion){
        hist.replaceChildren(new Option('Nuevo al corte',''));
        for(const doc of [...v.docs.values()].sort((a,b)=>b.resumen.corte.localeCompare(a.resumen.corte)||b.emitida.localeCompare(a.emitida)))hist.add(new Option(doc.folio+' · '+fecha(doc.resumen.corte),doc.id));
        hist.value=seleccion||'';
    }
    async function abrir(r,s){
        if(!s.activa()||!calcular(r).listo)return;
        const v=vista={r,s,docs:new Map(),guardando:false};
        corte.min=r.inicio;corte.max=hoy();corte.value=hoy();opciones(v);$('nom-msg').textContent='';pintar();modal.showModal();
        const fb=window.__GC_FB;
        try{
            const snap=await fb.getDocs(fb.query(fb.collection(fb.db,'nomina_facturas'),fb.where('trabajadorId','==',r.id),fb.where('finca','==',r.finca)));
            if(!activa(v))return;
            for(const d of snap.docs){const x=d.data();if(x.resumen&&x.finca===r.finca&&x.trabajadorId===r.id)v.docs.set(d.id,{...x,id:d.id});}
            opciones(v,hist.value);
        }catch{if(activa(v))$('nom-msg').textContent='No se pudo consultar el historial de facturas.';}
    }
    hist.onchange=corte.oninput=()=>{$('nom-msg').textContent='';pintar();};
    $('nom-issue').onclick=async()=>{
        const v=vista;if(!activa(v)||v.guardando||!corte.checkValidity()||hist.value)return;
        const f=resumen(v.r,corte.value),fb=window.__GC_FB;
        v.guardando=true;pintar();$('nom-msg').textContent='Emitiendo factura…';
        try{
            const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(f)));
            const id=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
            const ref=fb.doc(fb.db,'nomina_facturas',id);
            const emitida=await fb.runTransaction(fb.db,async tx=>{
                const [persona,antes]=await Promise.all([tx.get(fb.doc(fb.db,'personal_finca',f.trabajadorId)),tx.get(ref)]);
                if(!activa(v)||!persona.exists()||persona.data().finca!==f.finca)throw Error('Cambió la ficha.');
                if(antes.exists())return antes.data();
                if(JSON.stringify(resumen({...persona.data(),id:f.trabajadorId},f.corte))!==JSON.stringify(f))throw Error('Cambió el saldo. Revisa el desglose y vuelve a emitir.');
                const doc={folio:'NOM-'+f.corte.replaceAll('-','')+'-'+id.slice(0,10).toUpperCase(),emitida:hoy(),trabajadorId:f.trabajadorId,finca:f.finca,isTest:f.finca==='Pruebas',resumen:f};
                tx.set(ref,{...doc,creadoEn:fb.serverTimestamp()});return doc;
            });
            if(activa(v)){v.docs.set(id,{...emitida,id});opciones(v,id);$('nom-msg').textContent='Factura guardada. Puedes volver a imprimirla desde Comprobante.';}
        }catch(err){if(activa(v))$('nom-msg').textContent=err.code?'No se pudo emitir. Revisa la conexión y tus permisos.':err.message;}
        finally{v.guardando=false;if(activa(v))pintar();}
    };
    const editar=nodo('button','Editar factura','fin-secondary'), borrar=nodo('button','Eliminar factura','fin-secondary');
    for(const b of [editar,borrar]){b.type='button';b.hidden=true;$('nom-issue').parentElement.append(b);}
    function controles(){const d=vista?.docs.get(hist.value);for(const b of [editar,borrar]){b.hidden=!d;b.disabled=!!vista?.guardando;}}
    async function modificar(eliminar){
        const v=vista,d=v?.docs.get(hist.value);if(!activa(v)||!d||v.guardando)return;
        let nuevo=null;
        if(eliminar){if(!confirm('¿Eliminar '+d.folio+'? No se eliminarán los pagos reales del trabajador.'))return;}
        else{const f=prompt('Fecha de corte (AAAA-MM-DD)',d.resumen.corte);if(f===null)return;
            if(!/^\d{4}-\d{2}-\d{2}$/.test(f)||f<v.r.inicio||f>hoy()||!Number.isFinite(dia(f))||iso(dia(f))!==f){$('nom-msg').textContent='Fecha de corte inválida.';return;}
            nuevo=resumen(v.r,f);if(!confirm('Actualizar factura con saldo '+dinero(nuevo.saldo,nuevo.moneda)+'?'))return;}
        const fb=window.__GC_FB;v.guardando=true;pintar();
        try{await fb.runTransaction(fb.db,async tx=>{
            const ref=fb.doc(fb.db,'nomina_facturas',d.id),actual=await tx.get(ref);
            if(!activa(v)||!actual.exists()||actual.data().trabajadorId!==v.r.id||actual.data().finca!==v.r.finca||JSON.stringify(actual.data().resumen)!==JSON.stringify(d.resumen))throw Error('La factura cambió. Vuelve a abrirla.');
            if(eliminar)tx.delete(ref);else{const persona=await tx.get(fb.doc(fb.db,'personal_finca',v.r.id));if(!persona.exists()||JSON.stringify(resumen({...persona.data(),id:v.r.id},nuevo.corte))!==JSON.stringify(nuevo))throw Error('Cambió el saldo.');tx.update(ref,{resumen:nuevo,editadaEn:fb.serverTimestamp()});}
        });if(activa(v)){if(eliminar)v.docs.delete(d.id);else v.docs.set(d.id,{...d,resumen:nuevo});opciones(v,eliminar?'':d.id);$('nom-msg').textContent=eliminar?'Factura eliminada.':'Factura actualizada.';}}
        catch(e){if(activa(v))$('nom-msg').textContent=e.code?'No se pudo guardar. Revisa permisos y conexión.':e.message;}
        finally{v.guardando=false;if(activa(v))pintar();}
    }
    editar.onclick=()=>modificar(false);borrar.onclick=()=>modificar(true);
    $('nom-print').onclick=()=>{
        if(!activa(vista))return;
        const modelo=$('nom-preview').querySelector('.nom-paper');if(!modelo)return;
        const w=window.open('','_blank');if(!w){$('nom-msg').textContent='Permite la ventana de impresión para guardar el PDF.';return;}
        w.document.title=vista.docs.get(hist.value)?.folio||'Nómina-'+corte.value;w.document.documentElement.lang='es';
        const style=w.document.createElement('style');
        const hoja=document.querySelector('link[href*="campo-mod.css"]')?.sheet;
        try{style.textContent=[...hoja.cssRules].map(rule=>rule.cssText).join('\n');}catch{style.textContent='body{font:12pt system-ui}table{border-collapse:collapse;width:100%}td,th{padding:4px;text-align:left}tr{break-inside:avoid}';}
        w.document.head.append(style);w.document.body.className='nom-print';w.document.body.append(w.document.importNode(modelo,true));w.opener=null;w.focus();w.print();
    };
    modal.addEventListener('close',()=>{if(!modal.open){vista=null;$('nom-preview').replaceChildren();hist.replaceChildren();}});
    function actualizar(rows){
        if(!activa(vista))return;
        const r=rows.find(r=>r.id===vista.r.id);if(!r){modal.close();return;}
        vista.r=r;if(!hist.value&&!vista.guardando)pintar();
    }
    window.saldoTrabajador=r=>calcular(r).saldo;
    window.nominaCampo={hoy,fecha,dinero,tarifas,calcular,aplicarEntrega,abrir,actualizar,par,nodo,resumen};
})();
