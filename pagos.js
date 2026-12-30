(()=>{
'use strict';
const $=id=>document.getElementById(id);
const hoy=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fuenteVenta=r=>String(r.tipoSalida||'').startsWith('Venta') && Number(r.montoVenta)>0;
const importe=(n,m)=>Number(n).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+m;
// El traste es un ingreso adicional, no un costo ni un segundo asiento.
const dineroCentavos=v=>{
    if(v===''||v==null)return 0;
    const n=Number(v);
    return Number.isFinite(n)&&n>=0&&n<=1e9?Math.round((n+Number.EPSILON)*100):null;
};
function calcularVenta(base,traste){
    const b=dineroCentavos(base),t=dineroCentavos(traste);
    if(b===null||t===null||!Number.isSafeInteger(b+t))return null;
    return {montoVentaBase:b/100,valorTraste:t/100,montoVenta:(b+t)/100};
}
function detalleVenta(r){
    const t=Number(r.valorTraste)||0;
    return r.tipoSalida+' #'+r.arete+' · '+(r.chipRfid||'sin chip')+(t>0?' · Traste $'+t.toFixed(2):'');
}
window.VentasTraste={calcular:calcularVenta,detalle:detalleVenta};

// Los asientos antiguos de leche se creaban al emitir la factura.
window.movimientosDeCaja=async rows=>{
    if(!rows.some(r=>r.facturaLecheId))return rows;
    const fb=window.__GC_FB, facturas=new Map();
    const snap=await fb.getDocs(fb.collection(fb.db,'invoices_leche'));
    snap.forEach(d=>facturas.set(d.id,d.data()));
    return rows.flatMap(r=>{
        if(!r.facturaLecheId)return [r];
        const f=facturas.get(r.facturaLecheId);
        if(!f||f.estadoPago!=='Pagado'||(f.movimientoId&&f.movimientoId!==r.id))return [];
        return [{...r,fecha:f.fechaPago||r.fecha}];
    });
};
window.datosPago=(titulo,monto,moneda,fecha=hoy(),min='')=>{
    const modal=$('pago-dialog');if(modal.open)return Promise.resolve(null);
    modal.querySelector('form').reset();modal.returnValue='';
    $('pago-titulo').textContent=titulo;$('pago-monto').textContent=importe(monto,moneda);
    $('pago-fecha').value=fecha;$('pago-fecha').max=hoy();$('pago-fecha').min=min;
    return new Promise(resolve=>{modal.addEventListener('close',()=>resolve(modal.returnValue==='ok'?{fecha:$('pago-fecha').value,metodo:$('pago-metodo').value}:null),{once:true});modal.showModal();});
};
window.controlCobro=(container,table,row,refresh)=>{
    const leche=table==='invoices_leche',nombre=leche?'Factura '+row.numero:'Venta #'+row.arete;
    const monto=Number(leche?row.total:row.montoVenta);
    const label=document.createElement('span');
    label.textContent=row.estadoPago==='Pagado'?'Cobrado · '+(row.fechaPago||'')+' · '+(row.metodoPago||''):row.estadoPago||'Por verificar';
    container.append(label);if(row.estadoPago==='Pagado'||!(monto>0))return;
    function accion(texto,estado){
        const btn=document.createElement('button');btn.type='button';btn.textContent=texto;container.append(btn);
        btn.onclick=async()=>{
            const api=window.__GC_FB,uid=api.auth.currentUser?.uid,scope=window.fincaActual;
            const context=()=>uid&&uid===api.auth.currentUser?.uid&&scope===window.fincaActual;
            btn.disabled=true;
            try{
                const p=estado==='Pagado'?await window.datosPago('Registrar cobro · '+nombre,monto,'USD',hoy(),leche?row.fecha:row.fechaSalida):null;
                if(estado==='Pagado'&&!p||!context())return;
                if(!leche&&p&&row.cajaAlCobrar!==true&&!confirm('Esta venta anterior puede tener un ingreso registrado. Solo se actualizará el estado de cobro. Revisa Finanzas para conciliarla. ¿Continuar?'))return;
                await api.runTransaction(api.db,async tx=>{
                    const ref=api.doc(api.db,table,row.id),snap=await tx.get(ref),r=snap.data();
                    if(!r||!context()||!window.registroDeFinca(r)||r.estadoPago!==row.estadoPago||(!leche&&!fuenteVenta(r))||Number(leche?r.total:r.montoVenta)!==monto)throw Error();
                    let vinculo={};
                if(!leche&&p&&r.cajaAlCobrar===true){
                    if(r.fechaSalida!==row.fechaSalida||r.movimientoVentaId||r.finca!==row.finca)throw Error();
                    const ingreso=api.doc(api.db,'finanzas_movimientos','venta-'+row.id);
                    if((await tx.get(ingreso)).exists()||!context())throw Error();
                    tx.set(ingreso,{fecha:p.fecha,metodoPago:p.metodo,tipo:'Ingreso',centro:'Ganadería / Hato',
                        categoria:'Venta de animales',subcategoria:'Ganadería',animalVentaId:row.id,
                        concepto:detalleVenta(r),monto:Number(r.montoVenta),
                        ...(r.montoVentaBase!=null?{montoVentaBase:Number(r.montoVentaBase),valorTraste:Number(r.valorTraste)||0}:{}),
                        finca:r.finca||'Agua Clara',isTest:!!r.isTest,creadoEn:api.serverTimestamp()});
                    vinculo={movimientoVentaId:ingreso.id};
                }
                if(leche&&p){
                    const movimientoId=r.movimientoId||'leche-'+row.id;
                    const ingreso=api.doc(api.db,'finanzas_movimientos',movimientoId);
                    const previo=(await tx.get(ingreso)).data();
                    if(!context()||r.fecha!==row.fecha||r.finca!==row.finca||
                       (previo&&(previo.facturaLecheId!==row.id||previo.finca!==r.finca||!!previo.isTest!==!!r.isTest)))throw Error();
                    const cobro={fecha:p.fecha,metodoPago:p.metodo,monto:Number(r.total)};
                    if(previo)tx.update(ingreso,cobro);
                    else tx.set(ingreso,{...cobro,finca:r.finca||'Agua Clara',isTest:!!r.isTest,tipo:'Ingreso',centro:'Lechería',
                        categoria:'Venta de Leche',subcategoria:'Factura de leche',facturaLecheId:row.id,
                        concepto:'Factura '+(r.numero||row.id)+' - '+(r.cliente||'')+' ('+Number(r.litros||0).toFixed(1)+' L)',
                        creadoEn:api.serverTimestamp()});
                    vinculo={movimientoId};
                }
                tx.update(ref,{...vinculo,estadoPago:estado,...(p?{fechaPago:p.fecha,metodoPago:p.metodo}:{}),pagoActualizadoPor:uid,pagoActualizadoEn:api.serverTimestamp()});
                });if(context()){refresh();window.cargarFinanzas?.();window.mostrarToast('Estado actualizado.');}
            }catch{window.mostrarToast('No se pudo actualizar. Revisa la conexión y vuelve a abrir el registro.','warning');}
            finally{btn.disabled=false;}
        };
    }
    accion('Marcar cobrado','Pagado');if(!row.estadoPago)accion('Marcar pendiente','Pendiente');
};
let current='',stops=[],timer;
window.alertasPagos=enabled=>{
    const api=window.__GC_FB,uid=api?.auth.currentUser?.uid,scope=window.fincaActual;
    const key=enabled&&uid?uid+'|'+scope:'';
    if(key===current)return;
    current=key;stops.forEach(stop=>stop());stops=[];clearInterval(timer);
    const box=$('control-pagos');box.replaceChildren();if(!key)return;
    const tables=['invoices_leche','animales','personal_finca','compras_ganado'],rows={},errors=new Set();
    function render(){
        if(current!==key)return;box.replaceChildren();let pending=0,unknown=0;
        const line=t=>{const p=document.createElement('p');p.textContent=t;box.append(p);};
        for(const table of tables){
            if(!rows[table])continue;
            for(const r of rows[table]){
                if(!window.registroDeFinca(r,scope))continue;
                if(table==='compras_ganado'){
                    const saldo=window.ComprasGanado?.outstanding(r)||0;
                    if(saldo>0){pending++;line('Compra de ganado · '+r.numero+' · '+(r.finca||'Agua Clara')+' · Por pagar '+importe(saldo/100,'USD'));}continue;
                }
                if(table==='personal_finca'){
                    if(!r.inicio)continue;
                    const saldo=window.saldoTrabajador?.(r);
                    if(saldo>0){pending++;line('Nómina por pagar · '+r.nombre+' · '+importe(saldo/100,r.moneda));}continue;
                }
                const leche=table==='invoices_leche';
                if((!leche&&!fuenteVenta(r))||r.estadoPago==='Pagado')continue;
                if(!r.estadoPago){unknown++;continue;}
                if(r.estadoPago==='Pendiente'){
                    pending++;line((leche?'Leche · '+r.numero:'Venta animal · #'+r.arete)+' · '+(r.finca||'Agua Clara')+' · Por cobrar '+importe(leche?r.total:r.montoVenta,'USD'));
                }
            }
        }
        if(errors.size)line('No se pudieron verificar todos los pendientes. Revisa la conexión o los permisos.');
        else if(tables.some(t=>!rows[t]))line('Consultando pendientes…');
        else if(!pending)line('Sin cobros, nómina ni compras de ganado pendientes.');
        if(unknown)line(unknown+' ventas anteriores por verificar en Lechería o Hato.');
    }
    render();
    for(const table of tables){
        let q=api.collection(api.db,table);
        if(table==='personal_finca')q=scope==='Global'?api.query(q,api.where('finca','in',['Agua Clara','El Sur'])):api.query(q,api.where('finca','==',scope));
        stops.push(api.onSnapshot(q,snap=>{if(current!==key)return;rows[table]=snap.docs.map(d=>d.data());errors.delete(table);render();},()=>{if(current===key){errors.add(table);delete rows[table];render();}}));
    }
    timer=setInterval(render,60000);
};
})();