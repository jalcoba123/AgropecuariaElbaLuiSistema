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
    const ve=window.rrhhVE;
    const rrhh=document.createElement('fieldset');rrhh.className='fin-fields rrhh-form-section';
    rrhh.innerHTML='<legend>Remuneración mensual · Venezuela</legend><label class="rrhh-check fin-wide"><input type="checkbox" id="rrhh-plan"> Aplicar esquema mensual en USD</label><div class="fin-fields fin-wide" id="rrhh-plan-fields" hidden><label>Modelo<select id="rrhh-template"><option value="">Personalizado</option><option value="150">Trabajador · $150</option><option value="180">Encargado · $180</option></select></label>'+ve.keys.map(k=>'<label>'+ve.labels[k]+' (USD)<input id="rrhh-'+k+'" type="number" min="0" step=".01"></label>').join('')+'<label>Tasa BCV (Bs/USD)<input id="rrhh-rate" type="number" min=".000001" step="any"></label><label>Fecha de tasa<input id="rrhh-rate-date" type="date"></label><button type="button" id="rrhh-quote" class="fin-secondary">Consultar BCV</button><label>Salario mínimo de referencia (Bs)<input id="rrhh-min" type="number" min="0" step=".01" value="130"></label><p class="campo-muted fin-wide">Referencia editable; verifica decreto vigente. Los bonos habituales son salariales. Alimentación y prestaciones van aparte.</p><p id="rrhh-preview" class="fin-wide" role="status"></p></div><label class="fin-wide">Alimentación del trabajador<select id="rrhh-food-mode"><option>No registrada</option><option>Mercado/comedor colectivo de la finca (por verificar)</option><option>Beneficio individual (por verificar)</option></select></label><label class="fin-wide" id="rrhh-exit-wrap" hidden>Motivo de salida<select id="rrhh-exit"><option>Sin clasificar</option><option>Renuncia voluntaria</option><option>Abandono alegado / por verificar</option><option>Conflicto laboral / por verificar</option><option>Despido / por revisar</option><option>Mutuo acuerdo / por revisar</option><option>Otro</option></select></label>';per.querySelector('.rrhh-compensation').after(rrhh);
    function esquema(){return Object.fromEntries(ve.keys.map(k=>[k,ve.money($('rrhh-'+k).value)]));}
    function preview(){const plan=esquema(),total=ve.total(plan)/100,rate=Number($('rrhh-rate').value),min=Number($('rrhh-min').value);
        $('rrhh-preview').textContent='Total salarial mensual: $'+total.toFixed(2)+(rate>0?' · Bs. '+(total*rate).toFixed(2)+' · '+(total*rate>=min?'Supera referencia salarial':'Inferior a referencia salarial'):' · Tasa no indicada')+'. No acredita cumplimiento integral.';
        if($('rrhh-plan').checked)per.elements.paga.value=(total/30).toFixed(2);return total;}
    function mostrarPlan(){const activo=$('rrhh-plan').checked;$('rrhh-plan-fields').hidden=!activo;per.elements.paga.readOnly=activo;preview();}
    $('rrhh-template').onchange=()=>{const v=$('rrhh-template').value;if(!v)return;for(const [k,n] of Object.entries({base:100,productividad:30,asistencia:20,responsabilidad:v==='180'?30:0,otros:0}))$('rrhh-'+k).value=n;mostrarPlan();};
    rrhh.addEventListener('input',mostrarPlan);
    $('rrhh-quote').onclick=async()=>{try{const q=(await window.consultarTasas()).find(x=>x.name==='USD BCV');if(!q?.value||!q.date)throw Error();$('rrhh-rate').value=q.value;$('rrhh-rate-date').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date(q.date));preview();}catch{$('rrhh-preview').textContent='No se pudo consultar BCV.';}};
    function cargarEsquema(r){const t=r?nom.tarifas(r).at(-1):null,p=t?.planMensual;const encargado=/encargad/i.test(r?.cargo||'');$('rrhh-plan').checked=!!p||!r;$('rrhh-template').value=p?'':encargado?'180':'150';
        const v=p||{base:10000,productividad:3000,asistencia:2000,responsabilidad:encargado?3000:0,otros:0};for(const k of ve.keys)$('rrhh-'+k).value=v[k]/100;
        $('rrhh-rate').value=r?.referenciaVE?.tasa||'';$('rrhh-rate-date').value=r?.referenciaVE?.fecha||'';$('rrhh-min').value=r?.referenciaVE?.minimoBs??130;
        $('rrhh-food-mode').value=r?.alimentacionVE||'No registrada';$('rrhh-exit').value=r?.motivoSalida||'Sin clasificar';mostrarPlan();}
    const action=$('rrhh-action-dialog'),actionForm=$('rrhh-action-form');
    $('rrhh-action-cancel').onclick=()=>action.close('cancel');
    function preguntar(titulo,mensaje='',campos=[],aceptar='Confirmar'){
        if(action.open)return Promise.resolve(null);
        msg('rrhh-action-title',titulo);msg('rrhh-action-message',mensaje);msg('rrhh-action-ok',aceptar);
        const root=$('rrhh-action-fields');root.replaceChildren();action.returnValue='';
        for(const campo of campos){
            const label=nom.nodo('label',campo.label),input=document.createElement('input');
            input.name=campo.name;input.type=campo.type||'text';input.value=campo.value??'';input.required=campo.required!==false;
            for(const k of ['min','max','step','maxLength'])if(campo[k]!=null)input[k]=campo[k];
            label.append(input);root.append(label);
        }
        return new Promise(resolve=>{
            action.addEventListener('close',()=>resolve(action.returnValue==='ok'?Object.fromEntries(new FormData(actionForm)):null),{once:true});
            action.showModal();(root.querySelector('input')||$('rrhh-action-ok')).focus();
        });
    }
    const confirmarRRHH=async(titulo,mensaje,aceptar)=>!!await preguntar(titulo,mensaje,[],aceptar);
    function estadoBadge(texto,kind){const el=nom.nodo('span',texto,'rrhh-badge');el.dataset.kind=kind;return el;}
    function acciones(td){const div=nom.nodo('div',null,'rrhh-actions-wrap');td.append(div);return div;}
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
    const filtroPersonal=$('per-filter');filtroPersonal.onchange=()=>tabla();
    $('per-clear').onclick=()=>{$('per-search').value='';filtroPersonal.value='todos';tabla();};
    $('per-finance').onclick=()=>window.switchTab('finanzas');
    function tabla(){
        const body=$('per-list'),q=normal($('per-search').value),grupos=new Map(),hoy=nom.hoy();body.replaceChildren();let activos=0,retirados=0,visibles=0;
        for(const r of rows){
            const c=nom.calcular(r),moneda=r.moneda||'USD',m=x=>nom.dinero(x,moneda);
            if(r.fin&&r.fin<=hoy)retirados++;else activos++;
            if(c.listo){const g=grupos.get(moneda)||{bruto:0,entregado:0,saldo:0,pendiente:0};g.bruto+=c.bruto;g.entregado+=c.entregado;g.saldo+=c.saldo;g.pendiente+=Math.max(0,c.saldo);grupos.set(moneda,g);}
            if(filtroPersonal.value==='activo'&&r.fin&&r.fin<=nom.hoy()||filtroPersonal.value==='retirado'&&(!r.fin||r.fin>nom.hoy())||filtroPersonal.value==='pendiente'&&(!c.listo||c.saldo<=0))continue;
            if(q&&!normal([r.nombre,r.cedula,r.cargo,r.finca].join(' ')).includes(q))continue;
            visibles++;const tr=body.insertRow(),nombre=celda(tr,'Trabajador',null,'campo-ident');
            const estado=r.fin?(r.fin<=hoy?'retired':'scheduled'):'active';
            nombre.append(nom.nodo('strong',r.nombre),estadoBadge({retired:'Retirado',scheduled:'Salida programada',active:'Activo'}[estado],estado),nom.nodo('small',[r.cedula,r.cargo,r.finca==='El Sur'?'Del Sur':r.finca].filter(Boolean).join(' · ')));
            if(r.inicio)nombre.append(nom.nodo('small','Ingreso: '+nom.fecha(r.inicio)));
            if(r.periodosLaborales?.length)nombre.append(nom.nodo('small','Períodos anteriores: '+r.periodosLaborales.map(p=>nom.fecha(p.inicio)+' – '+nom.fecha(p.fin)).join(' · ')));if(!c.listo)nombre.append(nom.nodo('small','Completa la tarifa diaria y la fecha de ingreso.'));
            const tarifa=nom.tarifas(r).filter(t=>t.fecha<=hoy).at(-1)||nom.tarifas(r)[0];
            const tdTarifa=celda(tr,'Por día',c.listo&&tarifa?m(tarifa.centavos):'—','campo-money');if(tarifa?.planMensual)tdTarifa.append(nom.nodo('small',m(ve.total(tarifa.planMensual))+' / mes'));
            celda(tr,'Acumulado',c.listo?m(c.bruto):'—','campo-money');celda(tr,'Entregado',c.listo?m(c.entregado):'—','campo-money');
            const saldo=celda(tr,'Saldo',c.listo?m(c.saldo):'—','campo-money campo-saldo '+(c.saldo>0?'rrhh-amount-due':c.saldo===0?'rrhh-amount-paid':''));if(c.saldo<0)saldo.append(nom.nodo('small','Anticipo'));
            const a=acciones(celda(tr,'Acciones',null,'campo-acciones'));a.append(boton('Editar ficha',()=>ficha(r)));
            if(c.listo&&!r.fin)a.append(boton('Finalizar',()=>finalizar(r)));if(c.listo&&r.fin&&r.fin<=nom.hoy())a.append(boton('Reactivar',()=>reactivar(r)));if(c.listo)a.append(boton('Entregas',()=>abrirCuenta(r),'fin-edit campo-destacado'),boton('Factura',()=>nom.abrir(r,sesion)),boton('Prestaciones',()=>abrirBeneficios(r)));
        }
        if(!body.rows.length)vacia(body,6,!listo?'Cargando trabajadores…':q||filtroPersonal.value!=='todos'?'Sin coincidencias.':'Sin trabajadores registrados en esta finca.');
        for(const [id,k] of [['per-gross','bruto'],['per-paid','entregado'],['per-net','saldo'],['per-due','pendiente']]){
            const valor=[...grupos].sort(([a],[b])=>a.localeCompare(b)).map(([m,v])=>nom.dinero(v[k],m)).join('\n');
            msg(id,valor||'—');$(id).classList.toggle('kpi-lines',grupos.size>1);
        }
        msg('per-active',listo?String(activos):'—');msg('per-retired',listo?String(retirados):'—');
        msg('per-count',listo?visibles+' de '+rows.length+' trabajadores':'Consultando trabajadores…');
        const finca=sesion?.farm==='Global'?'Consolidado':sesion?.farm==='El Sur'?'Del Sur':sesion?.farm||'';
        msg('per-scope',[finca,'Nómina al '+nom.fecha(hoy)].filter(Boolean).join(' · '));
    }
    async function borrarTrabajador(r){
        const s=sesion;
        if(!s?.activa()||s.prefix!=='per'||s.borrando)return;
        const c=nom.calcular(r);
        const saldo=c.listo?nom.dinero(c.saldo,r.moneda||'USD'):'sin calcular';
        const identidad=[r.nombre,r.cedula,r.finca==='El Sur'?'Del Sur':r.finca].filter(Boolean).join(' · ');
        const respuesta=await preguntar('Borrar trabajador permanentemente',
            identidad+' · Saldo: '+saldo+'. Se eliminarán la ficha, el contrato y el historial de nómina, incluidas las solicitudes y facturas. Los gastos registrados en Finanzas se conservarán. Esta acción no se puede deshacer.',
            [{name:'confirmacion',label:'Escribe BORRAR para confirmar'}],'Borrar permanentemente');
        if(!respuesta||!s.activa()||s.borrando)return;
        if(respuesta.confirmacion.trim().toUpperCase()!=='BORRAR'){
            msg('per-msg','No se borró la ficha. Debes escribir BORRAR para confirmar.');return;
        }
        s.borrando=true;
        msg('per-msg','Borrando ficha…');
        try{
            const api=fb(),ref=api.doc(api.db,s.tabla,r.id);
            await api.runTransaction(api.db,async tx=>{
                const snap=await tx.get(ref),actual=snap.exists()?snap.data():null;
                if(!s.activa()||!actual||actual.finca!==r.finca||!window.registroDeFinca(actual,s.farm)||
                    actual.nombre!==r.nombre||(actual.revision||0)!==(r.revision||0))
                    throw Error('La ficha cambió o ya no existe. Revisa la lista antes de volver a intentarlo.');
                tx.delete(ref);
            });
            if(s.activa()){
                if(editing?.id===r.id){editing=null;if($('per-editor').open)$('per-editor').close();}
                rows=rows.filter(x=>x.id!==r.id);
                render();
                msg('per-msg','Ficha de '+r.nombre+' eliminada permanentemente.');
            }
        }catch(e){
            if(s.activa())msg('per-msg',e.code?'No se pudo borrar la ficha. Revisa la conexión y los permisos.':e.message);
        }finally{s.borrando=false;}
    }
    async function finalizar(r){
        const s=sesion;if(!s?.activa())return;
        const datos=await preguntar('Finalizar período laboral',r.nombre,[{label:'Último día trabajado',name:'fecha',type:'date',value:nom.hoy(),min:r.reingreso||r.inicio,max:nom.hoy()},{label:'Motivo (renuncia, conflicto, abandono alegado, despido u otro)',name:'motivo',maxLength:120}],'Continuar');
        const fin=datos?.fecha;if(!fin||!s.activa())return;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(fin)||!Number.isFinite(Date.parse(fin))||fin<r.inicio||fin>nom.hoy()||(r.reingreso&&fin<r.reingreso)){msg('per-msg','Fecha de salida inválida.');return;}
        const c=nom.calcular({...r,fin});
        if(!await confirmarRRHH('Confirmar salida',r.nombre+' · '+nom.fecha(fin)+'\nSaldo: '+nom.dinero(c.saldo,r.moneda||'USD')+'. El saldo pendiente se conserva.','Finalizar período')||!s.activa())return;
        try{const actualizado=await s.guardar(r,{fin,motivoSalida:datos.motivo});if(s.activa()){msg('per-msg','Período finalizado. No se acumulará más salario.');if(c.saldo>0)abrirCuenta(actualizado);}}catch(e){if(s.activa())msg('per-msg',error(e));}
    }
    async function reactivar(r){
        const s=sesion;if(!s?.activa()||!r.fin)return;
        const ts=nom.tarifas(r),ultima=ts.filter(t=>t.fecha<=r.fin).at(-1);if(!ultima)return;
        const datos=await preguntar('Reactivar trabajador',r.nombre+' · El saldo anterior se conserva sin acumular remuneración durante la ausencia.',[
            {label:'Fecha de reingreso',name:'inicio',type:'date',value:nom.hoy(),max:nom.hoy()},
            {label:'Tarifa diaria ('+(r.moneda||'USD')+')',name:'valor',type:'number',value:String(ultima.centavos/100),min:0,step:'.01'}
        ],'Reactivar');
        if(!datos||!s.activa())return;const {inicio,valor}=datos;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(inicio)||!Number.isFinite(Date.parse(inicio))||inicio<=r.fin||inicio>nom.hoy()){msg('per-msg','El reingreso debe ser posterior a la salida y no futuro.');return;}
        const centavos=Math.round(Number(valor)*100);if(!valor.trim()||!Number.isSafeInteger(centavos)||centavos<0){msg('per-msg','Tarifa inválida.');return;}
        const siguiente=new Date(Date.parse(r.fin+'T00:00:00Z')+86400000).toISOString().slice(0,10);
        const tarifas=ts.filter(t=>t.fecha<=r.fin);if(siguiente<inicio)tarifas.push({fecha:siguiente,centavos:0});tarifas.push({fecha:inicio,centavos,...(centavos===ultima.centavos&&ultima.planMensual?{planMensual:ultima.planMensual}:{})});
        const periodos=[...(r.periodosLaborales||[]),{inicio:r.reingreso||r.inicio,fin:r.fin,motivoSalida:r.motivoSalida||'Sin clasificar'}];
        try{await s.guardar(r,{fin:'',motivoSalida:'',reingreso:inicio,periodosLaborales:periodos,tarifas,paga:String(centavos/100)});if(s.activa())msg('per-msg','Trabajador reactivado sin acumular salario durante su ausencia.');}catch(e){if(s.activa())msg('per-msg',error(e));}
    }
    function estadoLaboral(){const ended=$('per-employment-status').value==='ended';$('rrhh-exit-wrap').hidden=!ended;$('per-end-field').hidden=!ended;per.elements.fin.disabled=!ended;per.elements.fin.required=ended;}
    $('per-employment-status').onchange=estadoLaboral;
    function ficha(r=null){
        if(!sesion?.activa())return;
        editing=r;per.reset();msg('per-edit-title',r?'Editar trabajador':'Nuevo trabajador');
        if(r)for(const [k,v] of Object.entries(r)){const input=per.elements.namedItem(k);if(input)input.value=v??'';}
        if(r&&!r.inicio)per.elements.paga.value='';
        per.elements.inicio.readOnly=!!r?.inicio;per.elements.moneda.disabled=!!r?.inicio;destino(per,sesion,r);
        $('per-contract-open').hidden=!r;$('per-delete').hidden=!r;msg('per-edit-msg','');
        msg('per-note',r&&!r.inicio?'Pago anterior: '+(r.paga??'—')+' '+(r.moneda||'')+' · '+(r.periodo||'').trim():r?.inicio?'Los cambios de tarifa se aplican desde hoy.':'La paga se acumula por día calendario desde el ingreso.');
        $('per-employment-status').value=r?.fin?'ended':'active';estadoLaboral();
        cargarEsquema(r);$('per-editor').showModal();per.elements.nombre.focus();
    }
    $('per-delete').onclick=()=>{if(editing)borrarTrabajador(editing);};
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
        const activo=$('rrhh-plan').checked,plan=activo?esquema():null;
        const tasa=Number($('rrhh-rate').value),fechaTasa=$('rrhh-rate-date').value,minimoBs=Number($('rrhh-min').value);
        if(activo&&(!ve.valid(plan)||ve.total(plan)<=0||v.moneda!=='USD'||(tasa>0&&!fechaTasa)||fechaTasa>nom.hoy()||!Number.isFinite(minimoBs)||minimoBs<0)){msg('per-edit-msg','Revisa los importes, moneda USD y fecha de tasa.');return;}
        if(activo)v.paga=(ve.total(plan)/3000).toFixed(2);
        const tarifas=r?nom.tarifas(r):[],centavos=Math.round(Number(v.paga)*100),ultima=tarifas.at(-1);
        if(!Number.isSafeInteger(centavos)||centavos<0){msg('per-edit-msg','Revisa la tarifa diaria.');return;}
        const cambio=!ultima||ultima.centavos!==centavos||(!!ultima.planMensual!==!!plan||!!plan&&ve.keys.some(k=>ultima.planMensual?.[k]!==plan[k]));
        if(cambio&&r?.fin){msg('per-edit-msg','No cambies la tarifa de un período finalizado. Usa Reactivar para un período nuevo.');return;}
        const f=!tarifas.length?v.inicio:v.inicio>nom.hoy()?v.inicio:nom.hoy();
        if(cambio&&activo&&!await confirmarRRHH('Aplicar remuneración mensual','Total salarial $'+(ve.total(plan)/100).toFixed(2)+' · Vigencia '+nom.fecha(f)+'. No se recalculan días anteriores a la vigencia.','Aplicar')||!s.activa())return;
        if(cambio){if(ultima?.fecha===f)tarifas.pop();tarifas.push({fecha:f,centavos,...(plan?{planMensual:plan}:{})});}
        const referenciaVE=activo?{tasa:tasa>0?tasa:null,fecha:fechaTasa||null,minimoBs}:r?.referenciaVE||null;
        const motivoSalida=v.fin?$('rrhh-exit').value:'',alimentacionVE=$('rrhh-food-mode').value;
        btn.disabled=true;
        try{await s.guardar(r,{...v,periodo:'Diario',tarifas,referenciaVE,motivoSalida,alimentacionVE});if(s.activa()&&editing===r){$('per-editor').close();msg('per-msg','Ficha guardada.');}}
        catch(err){if(s.activa())msg('per-edit-msg',error(err));}finally{btn.disabled=false;}
    };
    const ben=document.createElement('dialog');ben.className='fin-dialog campo-wide rrhh-modal';ben.id='rrhh-beneficios';
    ben.innerHTML='<div class="rrhh-modal-head"><div><small>Venezuela · LOTTT</small><h3>Prestaciones y beneficios</h3></div><button type="button" class="fin-secondary" id="ben-close">Cerrar</button></div><p id="ben-person"></p><div id="ben-summary"></div><p class="campo-muted">Estimaciones por período laboral con tarifas disponibles. Arts. 122, 131, 142–144, 190, 192, 196 LOTTT. No incluyen intereses, utilidad real, días disfrutados, incidencias ni regímenes especiales. Verificar antes de liquidar.</p><form id="ben-form" class="rrhh-panel"><h4>Registrar pago real / depósito</h4><div class="fin-fields"><label>Concepto<select name="tipo">'+ve.tipos.map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Período laboral<select name="periodo"></select></label><label>Importe en moneda de cuenta<input name="monto" type="number" min=".01" step=".01" required></label><label>Fecha de pago<input name="fecha" type="date" required></label><label>Ejercicio de utilidades / año<input name="ejercicio" type="number" min="1900" max="2100" required></label><label>Forma de pago<select name="metodo"><option>Transferencia</option><option>Efectivo</option><option>Pago móvil</option><option>Otro</option></select></label><label>Moneda pagada<select name="monedaPago"><option>USD</option><option>VES</option></select></label><label>BCV Bs/USD (si aplica)<input name="tasa" type="number" min=".000001" step="any"></label><label class="fin-wide">Referencia / soporte y observaciones<input name="nota" required maxlength="250"></label></div><p class="campo-muted">El pago anual adicional no reduce prestaciones. Clasifica como garantía, anticipo o liquidación solo con documentación válida; anticipos sujetos al art. 144. No registrar otra vez pagos ya incluidos en Finanzas.</p><button class="erp-btn-primary" type="submit">Registrar y contabilizar</button></form><h4>Historial laboral</h4><div id="ben-history"></div><p id="ben-msg" role="status"></p><button type="button" id="ben-receipt" class="fin-secondary">Ver recibo / PDF</button>';
    document.body.append(ben);
    let benRow=null;const bf=$('ben-form');$('ben-close').onclick=()=>ben.close();$('ben-receipt').onclick=()=>{if(benRow)nom.abrir(benRow,sesion);};
    function abrirBeneficios(r){benRow=r;bf.reset();bf.elements.fecha.value=nom.hoy();bf.elements.fecha.max=nom.hoy();bf.elements.ejercicio.value=nom.hoy().slice(0,4);bf.elements.monedaPago.value=r.moneda||'USD';bf.elements.periodo.replaceChildren(...[...(r.periodosLaborales||[]).map(p=>p.inicio),r.reingreso||r.inicio].filter(Boolean).map(p=>new Option(nom.fecha(p),p)));bf.elements.periodo.value=r.reingreso||r.inicio;msg('ben-msg','');pintarBeneficios(r);ben.showModal();}
    function pintarBeneficios(r){benRow=r;const periodo=bf.elements.periodo.value,anterior=(r.periodosLaborales||[]).find(p=>p.inicio===periodo),base=anterior?{...r,reingreso:anterior.inicio,fin:anterior.fin}:r;
        const b=ve.estimate(base,nom.hoy(),nom.tarifas(r)),m=x=>nom.dinero(x,r.moneda||'USD');msg('ben-person',r.nombre+' · '+r.finca+' · '+(base.motivoSalida||'Período laboral')+' · '+nom.fecha(periodo));
        const root=$('ben-summary');root.replaceChildren();if(b){const dl=nom.nodo('dl',null,'campo-balances rrhh-balances');for(const [k,v] of [['Salario mensual ref.',b.mensual],['Garantía estimada',b.garantia],['Retroactivo estimado',b.retro],['Prestaciones estimadas (mayor valor)',b.prestaciones],['Pagos documentados registrados',b.acreditado],['Pendiente estimado prestaciones',b.pendientePrestaciones],['Utilidades mínimas ejercicio actual',b.utilidades],['Utilidades pagadas del ejercicio',b.utilidadesPagadas],['Vacaciones estimadas',b.vacaciones],['Vacaciones pagadas',b.vacacionesPagadas],['Bono vacacional estimado',b.bonoVacacional],['Bono vacacional pagado',b.bonoPagado],['Mes adicional referencial',b.anual],['Pagos extra anuales registrados',b.anualPagado],['Saldo salarial (todos los períodos)',nom.calcular(r).saldo]])nom.par(dl,k,m(v));root.append(dl);if(base.fin&&base.fin<=nom.hoy()){const ref=Math.max(0,nom.calcular(r).saldo)+b.pendientePrestaciones+Math.max(0,b.utilidades-b.utilidadesPagadas)+Math.max(0,b.vacaciones-b.vacacionesPagadas)+Math.max(0,b.bonoVacacional-b.bonoPagado);root.append(nom.nodo('p','Liquidación orientativa (sin intereses, indemnización ni utilidades anteriores): '+m(ref)+' · No autoriza pago definitivo.'));}}
        const list=$('ben-history');list.replaceChildren();for(const p of [...(r.pagosLaborales||[])].sort((a,b)=>b.fecha.localeCompare(a.fecha)))list.append(nom.nodo('p',nom.fecha(p.fecha)+' · '+p.tipo+' · '+m(p.centavos)+' · '+nom.fecha(p.periodo)+' · '+p.nota));if(!list.children.length)list.append(nom.nodo('p','Sin pagos laborales separados.'));}
    bf.elements.periodo.onchange=()=>{if(benRow)pintarBeneficios(benRow);};
    bf.onsubmit=async e=>{e.preventDefault();const r=benRow,s=sesion,btn=e.submitter;if(!r||!s?.activa()||btn.disabled)return;const v=Object.fromEntries(new FormData(bf)),centavos=ve.money(v.monto),moneda=r.moneda||'USD';let tasa=Number(v.tasa),fuenteTasa='Tasa registrada por usuario',fechaTasa=v.fecha;
        if(!ve.tipos.includes(v.tipo)||!Number.isSafeInteger(centavos)||centavos<=0||v.fecha>nom.hoy()||v.fecha<v.periodo||!v.nota.trim())return msg('ben-msg','Revisa importe, fecha y soporte.');
        const requiereTasa=moneda==='VES'||v.monedaPago==='VES';btn.disabled=true;
        try{if(requiereTasa&&!(tasa>0)&&v.fecha===nom.hoy()){const q=(await window.consultarTasas()).find(x=>x.name==='USD BCV');if(q?.value&&q.date){tasa=q.value;fechaTasa=q.date;fuenteTasa=q.source||'BCV';}}
        if(requiereTasa&&(!Number.isFinite(tasa)||tasa<=0))throw Error('Indica tasa BCV para la fecha del pago.');
        const usd=moneda==='VES'?Math.round(centavos/tasa):centavos,importePago=v.monedaPago==='VES'?moneda==='VES'?centavos:Math.round(centavos*tasa):usd;if(!Number.isSafeInteger(usd)||usd<=0||!Number.isSafeInteger(importePago)||importePago<=0)throw Error('Conversión inválida.');
        if(!await confirmarRRHH('Registrar pago laboral',v.tipo+' · '+nom.dinero(centavos,moneda)+' · Pago '+nom.dinero(importePago,v.monedaPago)+' · Egreso USD '+(usd/100).toFixed(2)+'. No modifica el saldo salarial.','Registrar')||!s.activa())return;
        const api=fb(),id=api.doc(api.collection(api.db,'personal_finca')).id,mid='laboral-'+r.id+'-'+id;
        const p={id,tipo:v.tipo,centavos,fecha:v.fecha,periodo:v.periodo,ejercicio:v.ejercicio,metodo:v.metodo,nota:v.nota,monedaPago:v.monedaPago,importePago:importePago/100,movimientoId:mid,...(requiereTasa?{tasaBCV:tasa,fechaTasa,fuenteTasa}:{})};
        const datos={fecha:v.fecha,tipo:'Egreso',centro:'Nómina fija',categoria:'Personal',subcategoria:v.tipo,concepto:v.tipo+' · '+r.nombre+' · '+v.nota,monto:usd/100,moneda:'USD',metodoPago:v.metodo,monedaCuenta:moneda,importeCuenta:centavos/100,monedaPago:v.monedaPago,importePago:importePago/100,pagoLaboralId:id,...(requiereTasa?{tasaBCV:tasa,fechaTasa,fuenteTasa}:{})};
        const nuevo=await s.guardar(r,{pagosLaborales:[...(r.pagosLaborales||[]),p]},{id:mid,nuevo:true,datos});if(s.activa()&&ben.open){pintarBeneficios(nuevo);bf.elements.monto.value='';bf.elements.nota.value='';msg('ben-msg','Pago guardado y contabilizado.');}
        }catch(e){msg('ben-msg',error(e));}finally{btn.disabled=false;}
    };
    const foodBtn=boton('🍽️ Mercado de finca',()=>mercado(),'fin-secondary');$('per-finance').after(foodBtn);
    async function mercado(){const s=sesion;if(!s?.activa()||s.mercado)return;
        const v=await preguntar('Alimentación colectiva','Registra el costo real del mercado una sola vez por finca. No es salario ni acredita automáticamente el cestaticket.',[
            ...(s.farm==='Global'?[{name:'finca',label:'Finca (Agua Clara o El Sur)'}]:[]),
            {name:'fecha',label:'Fecha de compra',type:'date',value:nom.hoy(),max:nom.hoy()},
            {name:'monto',label:'Costo equivalente en USD',type:'number',min:'.01',step:'.01'},
            {name:'beneficiarios',label:'Número de trabajadores beneficiados',type:'number',min:1,step:1},
            {name:'metodo',label:'Forma de pago',value:'Transferencia'},
            {name:'nota',label:'Factura / referencia, período y detalle',maxLength:250}
        ],'Revisar');if(!v||!s.activa())return;
        const finca=s.farm==='Global'?v.finca.trim():s.farm,monto=Number(v.monto),cantidad=Number(v.beneficiarios);
        if(!['Agua Clara','El Sur','Pruebas'].includes(finca)||!window.registroDeFinca({finca,isTest:finca==='Pruebas'},s.farm)||!Number.isFinite(monto)||monto<=0||!Number.isSafeInteger(cantidad)||cantidad<1||v.fecha>nom.hoy())return msg('per-msg','Revisa datos del mercado.');
        s.mercado=true;try{if(!await confirmarRRHH('Contabilizar mercado',finca+' · $'+monto.toFixed(2)+' · '+cantidad+' trabajadores · No registrar nuevamente en Finanzas.','Registrar gasto')||!s.activa())return;
            const api=fb();await api.addDoc(api.collection(api.db,'finanzas_movimientos'),{fecha:v.fecha,tipo:'Egreso',centro:'Nómina fija',categoria:'Personal',subcategoria:'Alimentación colectiva',concepto:'Mercado de finca · '+v.nota,monto,moneda:'USD',metodoPago:v.metodo,finca,isTest:finca==='Pruebas',origen:'RRHH',beneficiarios:cantidad,referenciaPorPersona:monto/cantidad,creadoEn:api.serverTimestamp()});window.cargarFinanzas?.();msg('per-msg','Mercado registrado en Finanzas. Referencia por persona: $'+(monto/cantidad).toFixed(2)+'.');
        }catch(e){msg('per-msg',error(e));}finally{s.mercado=false;}
    }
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
        for(const [k,v,cl] of [['Acumulado',c.bruto,''],['Entregado',c.entregado,'rrhh-amount-paid'],['Saldo',c.saldo,c.saldo>0?'rrhh-amount-due':''],['Solicitado pendiente',c.pendiente,'rrhh-amount-due']])nom.par(total,k,m(v),cl);
        $('pay-settle').hidden=c.saldo<=0;
        const list=c.entregas.map(p=>({...p,tipo:'Entregado'}));
        (r.importes||[]).forEach((x,i)=>{if(x.tipo==='Entregado')list.push({fecha:x.fechaEntrega||x.fecha,tipo:'Detalle de entrega',concepto:x.notaEntrega||x.nota||'Entrega',importe:x.centavos,i,vinculado:!!x.movimientoNominaId});});
        (r.importes||[]).forEach((x,i)=>{if(x.tipo==='Solicitado')list.push({fecha:x.fecha,tipo:x.tipo,concepto:x.nota||'Solicitud',importe:x.centavos,i});});
        const body=$('pay-history');body.replaceChildren();
        for(const x of list.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))){
            const tr=body.insertRow();celda(tr,'Fecha',nom.fecha(x.fecha));
            const estado=celda(tr,'Movimiento');estado.append(estadoBadge(x.tipo,{Entregado:'delivered',Solicitado:'requested','Detalle de entrega':'detail'}[x.tipo]||'detail'));
            if(x.metodo)estado.append(nom.nodo('small',x.metodo));
            const concepto=celda(tr,'Concepto',x.concepto);
            if(x.tipo==='Detalle de entrega')concepto.append(nom.nodo('small',x.vinculado?'Vinculado a Finanzas':'Entrega anterior sin vínculo financiero'));
            celda(tr,'Importe',(x.tipo==='Entregado'?'−':'')+m(x.importe),'campo-money');
            const td=acciones(celda(tr,'Acciones',null,'campo-acciones'));
            if(x.tipo==='Solicitado')td.append(boton('Entregar',()=>confirmar(r,x)),boton('Editar',()=>editarSolicitud(r,x.i)),boton('Anular',()=>editarSolicitud(r,x.i,true)));
            if(x.tipo==='Detalle de entrega')td.append(boton('Editar concepto',()=>editarEntrega(r,x.i)));
        }
        if(!body.rows.length)vacia(body,5,'Todavía no hay solicitudes ni entregas.');
        modoPago();
    }
    function conceptoNomina(r,items){
        const notas=[...new Set(items.map(x=>x.notaEntrega||x.nota||'Entrega'))].join(' · ');
        return 'Nómina · '+r.nombre+' · '+notas;
    }
    async function editarEntrega(r,i){
        const s=sesion,x=r.importes?.[i];if(!s?.activa()||x?.tipo!=='Entregado')return;
        const datos=await preguntar('Editar concepto de entrega',r.nombre,[{label:'Concepto',name:'nota',value:x.notaEntrega||x.nota||'',required:false,maxLength:140}],'Guardar cambios');if(!datos||!misma(s,r))return;const nota=datos.nota;
        const items=[...r.importes];items[i]={...x,notaEntrega:nota};
        const movimiento=x.movimientoNominaId?{id:x.movimientoNominaId,entregaId:x.entregaId,concepto:conceptoNomina(r,items.filter(t=>t.movimientoNominaId===x.movimientoNominaId))}:null;
        await conPago(r,async()=>{const actualizado=await s.guardar(r,{importes:items},movimiento);if(misma(s,r))cuenta(actualizado);});
    }
    async function editarSolicitud(r,i,anular=false){
        const s=sesion,x=r.importes?.[i];if(!s?.activa()||x?.tipo!=='Solicitado')return;
        let items=[...r.importes];
        if(anular){if(!await confirmarRRHH('Anular solicitud',r.nombre+' · '+nom.dinero(x.centavos,r.moneda||'USD')+'\nEsta solicitud pendiente no genera un gasto.','Anular solicitud')||!misma(s,r))return;items.splice(i,1);}
        else{const datos=await preguntar('Editar solicitud',r.nombre,[{label:'Importe solicitado',name:'valor',type:'number',value:String(x.centavos/100),min:'.01',step:'.01'},{label:'Concepto',name:'nota',value:x.nota||'',required:false,maxLength:140}],'Guardar cambios');if(!datos||!misma(s,r))return;const centavos=Math.round(Number(datos.valor)*100);if(!Number.isSafeInteger(centavos)||centavos<=0)return;items[i]={...x,centavos,nota:datos.nota};}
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
            if(!await confirmarRRHH('Confirmar entrega en bolívares','Bs. '+bs.toFixed(2)+' · Tasa BCV '+q.value+' · Cotización '+new Date(q.date).toLocaleDateString('es-VE',{timeZone:'America/Caracas'})+'\nSe registrará el egreso en Finanzas.','Registrar entrega'))return;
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
                const datos=await preguntar('Tasa BCV histórica','Indica la tasa del '+nom.fecha(p.fecha)+' para registrar el egreso en Finanzas.',[{label:'Bolívares por USD',name:'valor',type:'number',min:'.000001',step:'any'}],'Continuar');
                if(!datos)return;
                tasa=Number(datos.valor);fechaTasa=p.fecha;fuenteTasa='Tasa histórica ingresada';
                if(!Number.isFinite(tasa)||tasa<=0)throw Error('Indica una tasa histórica válida.');
            }
            montoUSD=Math.round(c/tasa);
            if(!Number.isSafeInteger(montoUSD)||montoUSD<=0)throw Error('El importe convertido debe ser al menos 0,01 USD.');
            if(!await confirmarRRHH('Confirmar egreso en Finanzas',nom.dinero(montoUSD,'USD')+' · Equivalente a '+nom.dinero(c,'VES')+' · Tasa BCV '+tasa,'Registrar entrega'))return;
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
    msg('per-contract-info',[row.nombre,row.cedula?'Cédula '+row.cedula:'',row.cargo,row.finca].filter(Boolean).join(' · '));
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
        if(ben.open)ben.close();benRow=null;if(stop)stop();stop=null;sesion=null;rows=[];listo=false;pastos.cerrar();
        if(confirmando&&$('pago-dialog').open)$('pago-dialog').close();confirmando=false;pagando=false;
        for(const id of ['rrhh-action-dialog','per-dialog','nom-dialog','pay-dialog','per-editor'])if($(id).open)$(id).close('cancel');
        [per,pay,contract].forEach(f=>f.reset());editing=null;payRow=null;contractRow=null;msg('per-msg','');
        $('per-search').value='';filtroPersonal.value='todos';['per-list','pay-total','pay-history'].forEach(id=>$(id).replaceChildren());
        ['per-gross','per-paid','per-net','per-due','per-active','per-retired'].forEach(id=>msg(id,'—'));msg('per-count','');msg('per-scope','');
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
$('per-print').onclick=()=>{
        const w=window.open('','_blank');if(!w)return window.mostrarToast('Permite la ventana de impresión.','warning');
        w.opener=null;w.document.title='Contrato de trabajo';w.document.documentElement.lang='es';
        const doc=w.document,style=doc.createElement('style');style.textContent='body{margin:0;background:#fff;color:#172e42}article{max-width:48rem;margin:auto;padding:1.5rem;font:14px/1.5 system-ui,sans-serif}.brand{border-bottom:2px solid #166534;padding-bottom:.75rem;color:#14532d;display:flex;justify-content:space-between;gap:1rem}.brand strong{font-size:1.1rem}.brand span{font-size:.83rem;color:#506576}h2{font-size:1.25rem;margin:1rem 0 .4rem}.info{font-size:.9rem;color:#506576}.texto{white-space:pre-wrap;overflow-wrap:anywhere;font:12pt/1.65 Georgia,serif;margin-top:1.2rem}@media print{article{padding:0;max-width:none}.brand{break-inside:avoid}}';
        doc.head.append(style);
        const article=doc.createElement('article'),brand=doc.createElement('div'),nombre=doc.createElement('strong'),finca=doc.createElement('span'),titulo=doc.createElement('h2'),info=doc.createElement('p'),texto=doc.createElement('div');
        brand.className='brand';nombre.textContent='Agropecuaria ElbaLui';finca.textContent=contractRow?.finca||'';brand.append(nombre,finca);
        titulo.textContent='Contrato de trabajo';info.className='info';info.textContent=$('per-contract-info').textContent;
        texto.className='texto';texto.textContent=contract.querySelector('textarea').value;article.append(brand,titulo,info,texto);doc.body.append(article);w.focus();w.print();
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