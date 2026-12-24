(() => {
    'use strict';
    const $=id=>document.getElementById(id),nom=window.nominaCampo,fb=()=>window.__GC_FB;
    const per=$('per-form'),pay=$('pay-form'),contract=$('per-contract');
    let sesion=null,stop,rows=[],listo=false,editing=null,payRow=null,contractRow=null,pagando=false,confirmando=false,fechaVista='';
    const msg=(id,texto)=>{$(id).textContent=texto;};
    const error=e=>e.code?'No se pudo guardar. Revisa la conexión y los permisos.':e.message;
    const normal=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
    function boton(label,fn,cls='fin-edit'){const b=nom.nodo('button',label,cls);b.type='button';b.onclick=fn;return b;}
    function celda(tr,label,value,cl){const td=tr.insertCell();td.dataset.label=label;if(value!=null)td.textContent=value;if(cl)td.className=cl;return td;}
    function vacia(t,num,text){const td=t.insertRow().insertCell();td.colSpan=num;td.className='campo-empty';td.textContent=text;}
    function destino(form,s,r){
        const el=form.elements.finca;el.parentElement.hidden=s.farm!=='Global';el.disabled=s.farm!=='Global'||!!r;el.required=!el.disabled;el.value=r?.finca||(s.farm==='Global'?'':s.farm);
    }
    const rrhh=document.createElement('fieldset');rrhh.className='fin-fields';rrhh.innerHTML='<legend>Remuneración mensual · Venezuela</legend><label><input type="checkbox" id="rrhh-plan"> Usar esquema mensual en USD</label><label>Base mensual Bs.<input id="rrhh-base" type="number" min="0" step=".01" value="130"></label><label>Alimentación USD<input id="rrhh-food" type="number" min="0" step=".01" value="0"></label><label>Bonos salariales USD<input id="rrhh-bonus" type="number" min="0" step=".01" value="0"></label><label>Otros complementos USD<input id="rrhh-other" type="number" min="0" step=".01" value="0"></label><label>Objetivo mensual USD<input id="rrhh-target" type="number" min="0" step=".01" value="240"></label><label>Tasa BCV de referencia<input id="rrhh-rate" type="number" min=".000001" step="any"></label><button type="button" id="rrhh-quote">Consultar BCV</button><p id="rrhh-preview" role="status"></p>';per.querySelector('.fin-fields').after(rrhh);
    const fields=['base','food','bonus','other','target','rate'];
    function esquema(){return Object.fromEntries(fields.map(k=>[k,Number($('rrhh-'+k).value)]));}
    function preview(){const v=esquema(),total=v.rate>0?v.base/v.rate+v.food+v.bonus+v.other:0;$('rrhh-preview').textContent=v.rate>0?'Total mensual: '+total.toFixed(2)+' USD · '+(total>=v.target?'Alcanza objetivo':'Por debajo del objetivo')+' · Referencia diaria: '+(total/30).toFixed(2)+' USD':'Indica tasa BCV para calcular.';return total;}
    rrhh.addEventListener('input',preview);
    $('rrhh-quote').onclick=async()=>{try{const q=(await window.consultarTasas()).find(x=>x.name==='USD BCV');if(!q?.value)throw Error();$('rrhh-rate').value=q.value;preview();}catch{$('rrhh-preview').textContent='No se pudo consultar BCV.';}};
    function cargarEsquema(r){$('rrhh-plan').checked=!!r?.remuneracionVE;const v=r?.remuneracionVE||{base:130,food:0,bonus:0,other:0,target:240,rate:0};for(const k of fields)$('rrhh-'+k).value=v[k]||'';preview();}
    function ordenar(){rows.sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||''),'es',{numeric:true}));}
    function nuevaSesion(prefix,uid,farm){
        const s={prefix,uid,farm,tabla:prefix==='per'?'personal_finca':'potreros_rotacion'};
        s.activa=()=>sesion===s && fb()?.auth.currentUser?.uid===uid && window.fincaActual===farm;
        s.guardar=async(r,patch,movimiento=null)=>{
            if(!s.activa())throw Error('Cambió la finca activa.');
            const api=fb(), col=api.collection(api.db,s.tabla),finca=r?.finca||(farm==='Global'?patch.finca:farm);
            if(!finca||!window.registroDeFinca({finca,isTest:finca==='Pruebas'},farm))throw Error('Selecciona una finca válida.');
            let result;
            if(!r){
                const data={...patch,finca,isTest:finca==='Pruebas',revision:1};
                const ref=await api.addDoc(col,data);result={...data,id:ref.id};
            }else{
                const ref=api.doc(col,r.id);
                result=await api.runTransaction(api.db,async tx=>{
                    const snap=await tx.get(ref), actual=snap.exists()?snap.data():null;
                    if(!s.activa()||!actual||actual.finca!==finca||!window.registroDeFinca(actual,farm)||(actual.revision||0)!==(r.revision||0))
                        throw Error('La ficha cambió. Vuelve a abrirla para revisar los datos.');
                    const edit={...patch,finca,revision:(actual.revision||0)+1};
                    if(movimiento){
                        const destino=api.doc(api.db,'finanzas_movimientos',movimiento.id);
                        const anterior=await tx.get(destino);
                        if(!s.activa())throw Error('Cambió la finca activa.');
                        if(movimiento.nuevo){
                            if(anterior.exists())throw Error('Esta entrega ya tiene un movimiento financiero.');
                            tx.set(destino,{...movimiento.datos,finca,isTest:!!actual.isTest||finca==='Pruebas',trabajadorId:r.id,origen:'RRHH',creadoEn:api.serverTimestamp()});
                        }else{
                            const ingreso=anterior.exists()?anterior.data():null;
                            if(!ingreso||ingreso.origen!=='RRHH'||ingreso.trabajadorId!==r.id||ingreso.finca!==finca||ingreso.entregaNominaId!==movimiento.entregaId)
                                throw Error('No se pudo verificar el movimiento asociado en Finanzas.');
                            tx.update(destino,{concepto:movimiento.concepto});
                        }
                    }
                    tx.update(ref,edit);return {...actual,...edit,id:r.id};
                });
            }
            if(s.activa()){
                const previo=rows.find(x=>x.id===result.id);
                if(!previo||(previo.revision||0)<=result.revision){rows=rows.filter(x=>x.id!==result.id).concat(result);ordenar();render();}
            }
            if(movimiento)window.cargarFinanzas?.();
            return result;
        };
        return s;
    }
    const pastos=window.crearPotreros({boton,celda,vacia,destino,normal,error});
    const filtroPersonal=document.createElement('select');filtroPersonal.setAttribute('aria-label','Estado laboral');for(const [v,t] of [['todos','Todos'],['activo','Activos'],['retirado','Retirados'],['pendiente','Saldo pendiente']])filtroPersonal.add(new Option(t,v));$('per-search').after(filtroPersonal);filtroPersonal.onchange=()=>tabla();
    function tabla(){
        const body=$('per-list'),q=normal($('per-search').value),grupos=new Map();body.replaceChildren();
        for(const r of rows){
            const c=nom.calcular(r),moneda=r.moneda||'USD',m=x=>nom.dinero(x,moneda);
            if(c.listo){const g=grupos.get(moneda)||{bruto:0,entregado:0,saldo:0};for(const k of Object.keys(g))g[k]+=c[k];grupos.set(moneda,g);}
            if(filtroPersonal.value==='activo'&&r.fin&&r.fin<=nom.hoy()||filtroPersonal.value==='retirado'&&(!r.fin||r.fin>nom.hoy())||filtroPersonal.value==='pendiente'&&(!c.listo||c.saldo<=0))continue;
            if(q&&!normal([r.nombre,r.cedula,r.cargo,r.finca].join(' ')).includes(q))continue;
            const tr=body.insertRow(),nombre=celda(tr,'Trabajador',null,'campo-ident');
            nombre.append(nom.nodo('strong',r.nombre),nom.nodo('small',r.fin?(r.fin<=nom.hoy()?'Retirado':'Salida programada'):'Activo'),nom.nodo('small',[r.cedula,r.cargo,r.finca].filter(Boolean).join(' · ')));
            if(r.periodosLaborales?.length)nombre.append(nom.nodo('small','Períodos anteriores: '+r.periodosLaborales.map(p=>nom.fecha(p.inicio)+' – '+nom.fecha(p.fin)).join(' · ')));if(!c.listo)nombre.append(nom.nodo('small','Completa la tarifa diaria y la fecha de ingreso.'));
            const hoy=nom.hoy(),tarifa=nom.tarifas(r).filter(t=>t.fecha<=hoy).at(-1)||nom.tarifas(r)[0];
            celda(tr,'Por día',c.listo&&tarifa?m(tarifa.centavos):'—','campo-money');
            celda(tr,'Acumulado',c.listo?m(c.bruto):'—','campo-money');celda(tr,'Entregado',c.listo?m(c.entregado):'—','campo-money');
            const saldo=celda(tr,'Saldo',c.listo?m(c.saldo):'—','campo-money campo-saldo');if(c.saldo<0)saldo.append(nom.nodo('small','Anticipo'));
            const a=celda(tr,'Acciones',null,'campo-acciones');a.append(boton('Editar',()=>ficha(r)));
            if(c.listo&&!r.fin)a.append(boton('Finalizar',()=>finalizar(r)));if(c.listo&&r.fin&&r.fin<=nom.hoy())a.append(boton('Reactivar',()=>reactivar(r)));if(c.listo)a.append(boton('Entregas',()=>abrirCuenta(r),'fin-edit campo-destacado'),boton('Factura',()=>nom.abrir(r,sesion)));
        }
        if(!body.rows.length)vacia(body,6,!listo?'Cargando trabajadores…':q?'Sin coincidencias.':'Sin trabajadores registrados en esta finca.');
        for(const [id,k] of [['per-gross','bruto'],['per-paid','entregado'],['per-net','saldo']])msg(id,[...grupos].sort(([a],[b])=>a.localeCompare(b)).map(([m,v])=>nom.dinero(v[k],m)).join('\n')||'—');
        msg('per-scope','Nómina al '+nom.fecha(nom.hoy()));
    }
    async function finalizar(r){
        const s=sesion;if(!s?.activa())return;
        const fin=window.prompt('Último día trabajado (AAAA-MM-DD)',nom.hoy());
        if(!fin)return;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(fin)||!Number.isFinite(Date.parse(fin))||fin<r.inicio||fin>nom.hoy()||(r.reingreso&&fin<r.reingreso)){msg('per-msg','Fecha de salida inválida.');return;}
        const c=nom.calcular({...r,fin});
        if(!window.confirm('Finalizar período de '+r.nombre+' al '+fin+'? Saldo: '+nom.dinero(c.saldo,r.moneda||'USD')+'. El saldo pendiente se conserva.'))return;
        try{const actualizado=await s.guardar(r,{fin});if(s.activa()){msg('per-msg','Período finalizado. No se acumulará más salario.');if(c.saldo>0)abrirCuenta(actualizado);}}catch(e){if(s.activa())msg('per-msg',error(e));}
    }
    async function reactivar(r){
        const s=sesion;if(!s?.activa()||!r.fin)return;
        const inicio=window.prompt('Fecha de reingreso (AAAA-MM-DD)',nom.hoy());if(!inicio)return;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(inicio)||!Number.isFinite(Date.parse(inicio))||inicio<=r.fin||inicio>nom.hoy()){msg('per-msg','El reingreso debe ser posterior a la salida y no futuro.');return;}
        const ts=nom.tarifas(r),ultima=ts.filter(t=>t.fecha<=r.fin).at(-1);if(!ultima)return;
        const valor=window.prompt('Tarifa diaria ('+(r.moneda||'USD')+')',String(ultima.centavos/100));if(valor===null)return;
        const centavos=Math.round(Number(valor)*100);if(!valor.trim()||!Number.isSafeInteger(centavos)||centavos<0){msg('per-msg','Tarifa inválida.');return;}
        const siguiente=new Date(Date.parse(r.fin+'T00:00:00Z')+86400000).toISOString().slice(0,10);
        const tarifas=ts.filter(t=>t.fecha<=r.fin);if(siguiente<inicio)tarifas.push({fecha:siguiente,centavos:0});tarifas.push({fecha:inicio,centavos});
        const periodos=[...(r.periodosLaborales||[]),{inicio:r.reingreso||r.inicio,fin:r.fin}];
        try{await s.guardar(r,{fin:'',reingreso:inicio,periodosLaborales:periodos,tarifas,paga:String(centavos/100)});if(s.activa())msg('per-msg','Trabajador reactivado sin acumular salario durante su ausencia.');}catch(e){if(s.activa())msg('per-msg',error(e));}
    }
    function estadoLaboral(){const ended=$('per-employment-status').value==='ended';$('per-end-field').hidden=!ended;per.elements.fin.disabled=!ended;per.elements.fin.required=ended;}
    $('per-employment-status').onchange=estadoLaboral;
    function ficha(r=null){
        if(!sesion?.activa())return;
        editing=r;per.reset();msg('per-edit-title',r?'Editar trabajador':'Nuevo trabajador');
        if(r)for(const [k,v] of Object.entries(r)){const input=per.elements.namedItem(k);if(input)input.value=v??'';}
        if(r&&!r.inicio)per.elements.paga.value='';
        per.elements.inicio.readOnly=!!r?.inicio;per.elements.moneda.disabled=!!r?.inicio;destino(per,sesion,r);
        $('per-contract-open').hidden=!r;msg('per-edit-msg','');
        msg('per-note',r&&!r.inicio?'Pago anterior: '+(r.paga??'—')+' '+(r.moneda||'')+' · '+(r.periodo||'').trim():r?.inicio?'Los cambios de tarifa se aplican desde hoy.':'La paga se acumula por día calendario desde el ingreso.');
        $('per-employment-status').value=r?.fin?'ended':'active';estadoLaboral();
        cargarEsquema(r);$('per-editor').showModal();per.elements.nombre.focus();
    }
    $('per-nuevo').onclick=()=>ficha();$('per-search').oninput=tabla;
    per.onsubmit=async e=>{
        e.preventDefault();
        const s=sesion,r=editing,btn=e.submitter||per.querySelector('[type=submit]');if(!s?.activa()||btn.disabled)return;
        const v=Object.fromEntries(new FormData(per));v.nombre=v.nombre.trim();v.cedula=v.cedula.trim();v.cargo=v.cargo.trim();
        if(!v.nombre||!v.cedula||!v.cargo){msg('per-edit-msg','Completa el nombre, la cédula y el cargo.');return;}
        if(r?.inicio){v.inicio=r.inicio;v.moneda=r.moneda;}
        v.fin=$('per-employment-status').value==='ended'?v.fin:'';
        if(r?.fin&&!v.fin){msg('per-edit-msg','Usa Reactivar desde la tabla para registrar el reingreso sin acumular salario durante la ausencia.');return;}
        if(v.fin&&v.fin<(r?.reingreso||v.inicio)){msg('per-edit-msg','La salida debe ser igual o posterior al ingreso.');return;}
        let remuneracionVE=r?.remuneracionVE||null;
        if($('rrhh-plan').checked){const plan=esquema();if((r?.inicio&&r.moneda!=='USD')||!(plan.rate>0)||fields.some(k=>!Number.isFinite(plan[k])||plan[k]<0)){msg('per-edit-msg','El esquema requiere cuenta USD y tasa válida.');return;}const total=preview();if(!window.confirm('Aplicar remuneración de '+total.toFixed(2)+' USD mensuales como tarifa diaria de referencia desde la fecha de vigencia?'))return;v.moneda='USD';v.paga=(total/30).toFixed(2);remuneracionVE={...plan,total,fecha:nom.hoy()};}
        const tarifas=r?nom.tarifas(r):[],centavos=Math.round(Number(v.paga)*100);
        if(!Number.isSafeInteger(centavos)||centavos<0){msg('per-edit-msg','Revisa la tarifa diaria.');return;}
        if(!tarifas.length)tarifas.push({fecha:v.inicio,centavos});
        else if(tarifas.at(-1).centavos!==centavos){
            const f=v.inicio>nom.hoy()?v.inicio:nom.hoy();if(tarifas.at(-1).fecha===f)tarifas.pop();tarifas.push({fecha:f,centavos});
        }
        btn.disabled=true;
        try{await s.guardar(r,{...v,periodo:'Diario',tarifas,remuneracionVE});if(s.activa()&&editing===r){$('per-editor').close();msg('per-msg','Ficha guardada.');}}
        catch(err){if(s.activa())msg('per-edit-msg',error(err));}finally{btn.disabled=false;}
    };
    function modoPago(){
        const entrega=pay.elements.tipo.value==='Entregado';$('pay-method').hidden=!entrega;pay.elements.metodo.required=entrega;
        $('pay-save').disabled=pagando;$('pay-save').textContent=entrega?'Registrar entrega':'Registrar solicitud';$('pay-settle').disabled=pagando;
        msg('pay-hint',entrega?(payRow&&nom.calcular(payRow).pendiente?'La entrega cubre primero las solicitudes pendientes hasta su fecha.':'La entrega se descuenta del saldo y se registra como gasto en Finanzas al guardar.'):'La solicitud queda pendiente y no genera gastos hasta la entrega.');
    }
    pay.elements.tipo.onchange=modoPago;
    function cuenta(r){
        payRow=r;const c=nom.calcular(r),m=x=>nom.dinero(x,r.moneda||'USD');
        msg('pay-name',r.nombre+' · '+r.finca);msg('pay-label','Importe ('+(r.moneda||'USD')+')');
        const total=$('pay-total');total.replaceChildren();
        for(const [k,v] of [['Acumulado',c.bruto],['Entregado',c.entregado],['Saldo',c.saldo],['Solicitado pendiente',c.pendiente]])nom.par(total,k,m(v));
        $('pay-settle').hidden=c.saldo<=0;
        const list=c.entregas.map(p=>({...p,tipo:'Entregado'}));
        (r.importes||[]).forEach((x,i)=>{if(x.tipo==='Entregado')list.push({fecha:x.fechaEntrega||x.fecha,tipo:'Detalle de entrega',concepto:x.notaEntrega||x.nota||'Entrega',importe:x.centavos,i});});
        (r.importes||[]).forEach((x,i)=>{if(x.tipo==='Solicitado')list.push({fecha:x.fecha,tipo:x.tipo,concepto:x.nota||'Solicitud',importe:x.centavos,i});});
        const body=$('pay-history');body.replaceChildren();
        for(const x of list.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))){
            const tr=body.insertRow();celda(tr,'Fecha',nom.fecha(x.fecha));celda(tr,'Movimiento',[x.tipo,x.metodo].filter(Boolean).join(' · '));celda(tr,'Concepto',x.concepto);
            const td=celda(tr,'Importe',(x.tipo==='Entregado'?'−':'')+m(x.importe),'campo-money');
            if(x.tipo==='Solicitado')td.append(boton('Entregar',()=>confirmar(r,x)),boton('Editar',()=>editarSolicitud(r,x.i)),boton('Anular',()=>editarSolicitud(r,x.i,true)));
            if(x.tipo==='Detalle de entrega')td.append(boton('Editar concepto',()=>editarEntrega(r,x.i)));
        }
        if(!body.rows.length)vacia(body,4,'Todavía no hay solicitudes ni entregas.');
        modoPago();
    }
    function conceptoNomina(r,items){
        const notas=[...new Set(items.map(x=>x.notaEntrega||x.nota||'Entrega'))].join(' · ');
        return 'Nómina · '+r.nombre+' · '+notas;
    }
    async function editarEntrega(r,i){
        const s=sesion,x=r.importes?.[i];if(!s?.activa()||x?.tipo!=='Entregado')return;
        const nota=window.prompt('Concepto de la entrega',x.notaEntrega||x.nota||'');if(nota===null)return;
        const items=[...r.importes];items[i]={...x,notaEntrega:nota};
        const movimiento=x.movimientoNominaId?{id:x.movimientoNominaId,entregaId:x.entregaId,concepto:conceptoNomina(r,items.filter(t=>t.movimientoNominaId===x.movimientoNominaId))}:null;
        await conPago(r,async()=>{const actualizado=await s.guardar(r,{importes:items},movimiento);if(misma(s,r))cuenta(actualizado);});
    }
    async function editarSolicitud(r,i,anular=false){
        const s=sesion,x=r.importes?.[i];if(!s?.activa()||x?.tipo!=='Solicitado')return;
        let items=[...r.importes];
        if(anular){if(!window.confirm('Anular esta solicitud pendiente?'))return;items.splice(i,1);}
        else{const valor=window.prompt('Importe solicitado',String(x.centavos/100));if(valor===null)return;const centavos=Math.round(Number(valor)*100);if(!Number.isSafeInteger(centavos)||centavos<=0)return;const nota=window.prompt('Concepto',x.nota||'');if(nota===null)return;items[i]={...x,centavos,nota};}
        await conPago(r,async()=>{const actualizado=await s.guardar(r,{importes:items});if(misma(s,r))cuenta(actualizado);});
    }
    function abrirCuenta(r){pay.reset();pay.elements.fecha.value=nom.hoy();pay.elements.fecha.min=r.inicio;pay.elements.fecha.max=nom.hoy();msg('pay-msg','');cuenta(r);$('pay-dialog').showModal();}
    function misma(s,r){return s.activa()&&$('pay-dialog').open&&payRow?.id===r.id;}
    async function conPago(r,fn){
        const s=sesion;if(!r||!s||!misma(s,r)||pagando)return;pagando=true;modoPago();msg('pay-msg','');
        try{await fn(s);}catch(err){if(misma(s,r))msg('pay-msg',error(err));}
        finally{if(s.activa()){pagando=false;if($('pay-dialog').open&&payRow)cuenta(payRow);}}
    }
    async function entregar(s,r,p,c,nota,indice=null){
        if(!misma(s,r))return;
        if((r.moneda||'USD')==='USD'){
            if(p.fecha!==nom.hoy())throw Error('Para pagos en bolívares registra la fecha de hoy; no se usa una tasa actual para fechas pasadas.');
            const q=(await window.consultarTasas()).find(x=>x.name==='USD BCV');if(!(q?.value>0)||!q.date)throw Error('Tasa BCV no disponible. No se registró el pago.');
            const bs=Math.round(c*q.value)/100;
            if(!window.confirm('Confirmar entrega de Bs. '+bs.toFixed(2)+' a tasa BCV '+q.value+' (cotización '+new Date(q.date).toLocaleDateString('es-VE',{timeZone:'America/Caracas'})+')?'))return;
            p={...p,tasaBCV:q.value,fechaTasa:q.date,fuenteTasa:q.source,monedaPago:'VES'};
        }
        // Finanzas lleva su libro en USD. Conservar importe y moneda de pago, sin sumar Bs. como dólares.
        const moneda=r.moneda||'USD';
        let tasa=p.tasaBCV||null,fechaTasa=p.fechaTasa||null,fuenteTasa=p.fuenteTasa||null,montoUSD=c;
        if(moneda==='VES'){
            if(p.fecha===nom.hoy()){
                const q=(await window.consultarTasas()).find(x=>x.name==='USD BCV');
                if(!(q?.value>0)||!q.date)throw Error('Tasa BCV no disponible. No se registró el pago.');
                tasa=q.value;fechaTasa=q.date;fuenteTasa=q.source||'BCV';
            }else{
                const valor=window.prompt('Tasa BCV histórica (Bs. por USD) del '+p.fecha+' para registrar el egreso en Finanzas');
                if(valor===null)return;
                tasa=Number(valor);fechaTasa=p.fecha;fuenteTasa='Tasa histórica ingresada';
                if(!Number.isFinite(tasa)||tasa<=0)throw Error('Indica una tasa histórica válida.');
            }
            montoUSD=Math.round(c/tasa);
            if(!Number.isSafeInteger(montoUSD)||montoUSD<=0)throw Error('El importe convertido debe ser al menos 0,01 USD.');
            if(!window.confirm('Registrar egreso en Finanzas de '+nom.dinero(montoUSD,'USD')+' equivalente a '+nom.dinero(c,'VES')+' a tasa '+tasa+'?'))return;
        }
        if(!misma(s,r))return;
        const api=fb(),id=api.doc(api.collection(api.db,'personal_finca')).id,movimientoId='nomina-'+r.id+'-'+id;
        const items=nom.aplicarEntrega(r.importes||[],{...p,centavos:c,nota,id},indice).map(x=>x.entregaId===id?{...x,movimientoNominaId:movimientoId}:x);
        const datos={fecha:p.fecha,tipo:'Egreso',centro:'Nómina fija',categoria:'Personal',subcategoria:'Nómina',
            concepto:conceptoNomina(r,items.filter(x=>x.entregaId===id)),monto:montoUSD/100,moneda:'USD',metodoPago:p.metodo,
            entregaNominaId:id,monedaCuenta:moneda,importeCuenta:c/100,monedaPago:moneda==='VES'||p.tasaBCV?'VES':moneda,
            importePago:moneda==='USD'&&p.tasaBCV?Math.round(c*p.tasaBCV)/100:c/100,
            ...(tasa?{tasaBCV:tasa,fechaTasa,fuenteTasa:fuenteTasa||'BCV'}:{})};
        await s.guardar(r,{importes:items},{id:movimientoId,nuevo:true,datos});
        if(misma(s,r)){pay.elements.importe.value='';pay.elements.nota.value='';msg('pay-msg','Entrega de '+nom.dinero(c,r.moneda||'USD')+' descontada del saldo y registrada en Finanzas.');}
    }
    function confirmar(r,x=null){
        conPago(r,async s=>{
            const c=x?x.importe:nom.calcular(r).saldo;if(c<=0)return;
            confirmando=true;let p;
            try{p=await window.datosPago((x?'Entregar solicitud · ':'Pagar saldo · ')+r.nombre,c/100,r.moneda,nom.hoy(),x?x.fecha:nom.hoy());}finally{confirmando=false;}
            if(p)await entregar(s,r,p,c,x?x.concepto:'Pago de saldo',x?x.i:null);
        });
    }
    $('pay-settle').onclick=()=>confirmar(payRow);$('pay-invoice').onclick=()=>{if(payRow)nom.abrir(payRow,sesion);};
    pay.onsubmit=e=>{
        e.preventDefault();const r=payRow;
        conPago(r,async s=>{
            const v=Object.fromEntries(new FormData(pay)),c=Math.round(Number(v.importe)*100),nota=v.nota.trim();
            if(!Number.isSafeInteger(c)||c<=0||v.fecha<r.inicio||v.fecha>nom.hoy())throw Error('Revisa el importe y la fecha.');
            if(v.tipo==='Entregado'){if(!v.metodo)throw Error('Selecciona la forma de entrega.');await entregar(s,r,{fecha:v.fecha,metodo:v.metodo},c,nota);}
            else{await s.guardar(r,{importes:[...(r.importes||[]),{tipo:'Solicitado',fecha:v.fecha,centavos:c,nota}]});if(misma(s,r)){pay.elements.importe.value='';pay.elements.nota.value='';msg('pay-msg','Solicitud registrada.');}}
        });
    };
    $('pay-dialog').addEventListener('close',()=>{if(!$('pay-dialog').open)payRow=null;});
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
    $('per-contract-open').onclick=()=>{if(editing){msg('per-contract-msg','');openContract(editing);}};
    contract.onsubmit=async e=>{
        e.preventDefault();const s=sesion,r=contractRow,b=e.submitter||contract.querySelector('[type=submit]');if(!s?.activa()||!r||b.disabled)return;b.disabled=true;
        try{const result=await s.guardar(r,{contrato:contract.querySelector('textarea').value});if(s.activa()&&editing?.id===r.id){editing=result;$('per-dialog').close();msg('per-edit-msg','Contrato guardado.');}}
        catch(err){if(s.activa())msg('per-contract-msg',error(err));}finally{b.disabled=false;}
    };
    function render(){
        if(sesion?.prefix==='pot'){pastos.actualizar(rows,listo);return;}if(sesion?.prefix!=='per')return;
        tabla();if(payRow&&$('pay-dialog').open){const r=rows.find(x=>x.id===payRow.id);if(r)cuenta(r);else $('pay-dialog').close();}nom.actualizar(rows);
    }
    function cerrar(){
        if(stop)stop();stop=null;sesion=null;rows=[];listo=false;pastos.cerrar();
        if(confirmando&&$('pago-dialog').open)$('pago-dialog').close();confirmando=false;pagando=false;
        for(const id of ['per-dialog','nom-dialog','pay-dialog','per-editor'])if($(id).open)$(id).close();
        [per,pay,contract].forEach(f=>f.reset());editing=null;payRow=null;contractRow=null;msg('per-msg','');
        $('per-search').value='';['per-list','pay-total','pay-history'].forEach(id=>$(id).replaceChildren());
        ['per-gross','per-paid','per-net'].forEach(id=>msg(id,'—'));
    }
    document.querySelectorAll('[data-campo-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
    window.abrirCampoModulo=name=>{
        const prefix=name==='personal'?'per':name==='potreros'?'pot':'',uid=fb()?.auth.currentUser?.uid,farm=window.fincaActual;
        if((!sesion&&!prefix)||(sesion?.prefix===prefix&&sesion.uid===uid&&sesion.farm===farm))return;
        cerrar();if(!prefix||!uid)return;
        const s=sesion=nuevaSesion(prefix,uid,farm),api=fb();
        if(prefix==='pot')pastos.abrir(s);render();fechaVista=nom.hoy();
        const filtro=farm==='Global'?api.where('finca','in',['Agua Clara','El Sur']):api.where('finca','==',farm);
        stop=api.onSnapshot(api.query(api.collection(api.db,s.tabla),filtro),snap=>{
            if(!s.activa())return;rows=snap.docs.map(d=>({...d.data(),id:d.id})).filter(r=>window.registroDeFinca(r,s.farm));listo=true;ordenar();render();
        },()=>{if(s.activa()){rows=[];listo=true;render();msg(prefix+'-msg','No se pudieron leer los registros. Revisa la conexión y los permisos.');}});
    };
    setInterval(()=>{if(sesion && !document.hidden && fechaVista!==nom.hoy()){fechaVista=nom.hoy();render();}},30000);
$('per-print').onclick=()=>{const w=window.open('','_blank');if(!w)return window.mostrarToast('Permite la ventana de impresión.','warning');w.opener=null;w.document.title='Contrato de trabajo';const p=w.document.createElement('div');p.style.cssText='white-space:pre-wrap;font:12pt Georgia;margin:2cm';p.textContent=contract.querySelector('textarea').value;w.document.body.append(p);w.print();};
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