(()=>{
'use strict';
const COL='compras_ganado',MAX=100,$=id=>document.getElementById(id);
const api=()=>window.__GC_FB, today=()=>window.hoyISO(), farm=a=>a.finca||'Agua Clara';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const cents=v=>Math.round(Number(v)*100);
const number=(v,label,zero=false)=>{const n=Number(v);if(v===''||!Number.isFinite(n)||n<0||(!zero&&n===0)||n>1e8)throw Error('Revisa '+label+'.');return n};
const sum=(items,key)=>items.reduce((a,x)=>a+Number(x[key]||0),0);
const outstanding=r=>Math.max(0,r.totalCentavos-sum(r.pagos||[],'centavos'));
const active=a=>!String(a.estado||'').includes('Baja');
const belongs=(r,scope=window.fincaActual)=>window.registroDeFinca(r,scope);
const uid=()=>api()?.auth?.currentUser?.uid;
const context=()=>({scope:window.fincaActual,uid:uid()});
const check=c=>{if(!c.uid||c.uid!==uid()||c.scope!==window.fincaActual)throw Error('Cambió la finca o la sesión. Abre de nuevo la compra.')};
const norm=v=>String(v??'').trim();
const uuid=()=>crypto.randomUUID();
const categories=['Becerro','Becerra','Maute','Mauta','Novilla','Vaca Ordeño','Vaca Seca / Escampa','Toro Reproductor'];
const paymentMethods=['Sin especificar','Transferencia','Efectivo','Pago móvil','Zelle','Otro'];
const opciones=(arr,val)=>arr.map(x=>'<option'+(x===val?' selected':'')+'>'+esc(x)+'</option>').join('');
const formatDate=d=>d||'—';
function allocation(total,weights){
    const denominator=weights.reduce((a,b)=>a+b,0);if(!Number.isSafeInteger(total)||total<0||!denominator)throw Error('No se puede distribuir el importe.');
    const raw=weights.map(w=>w*total/denominator),out=raw.map(Math.floor);
    const order=raw.map((v,i)=>[v-out[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
    const left=total-out.reduce((a,b)=>a+b,0);for(let j=0;j<left;j++)out[order[j][1]]++;
    return out;
}
function calcular(rows,mode,price,extras){
    if(!rows.length||rows.length>MAX)throw Error('Selecciona de 1 a '+MAX+' animales.');
    const kilos=rows.map(r=>Number(r.pesoCompra||0));
    if(kilos.some(w=>!Number.isFinite(w)||w<0))throw Error('Revisa los pesos.');
    const val=number(price,'el precio');
    const extra=cents(number(extras===''?0:extras,'los gastos adicionales',true));
    let total,base;
    if(mode==='kg'){
        if(kilos.some(w=>!(w>0)))throw Error('Para comprar por kg registra el peso real de cada animal.');
        total=Math.round(kilos.reduce((a,b)=>a+b,0)*val*100);base=allocation(total,kilos);
    }else if(mode==='cabeza'){
        base=rows.map(()=>cents(val));total=base.reduce((a,b)=>a+b,0);
    }else{total=cents(val);base=allocation(total,rows.map(()=>1));}
    if(!Number.isSafeInteger(total)||total<1||total+extra>1e10)throw Error('El importe de la compra no es válido.');
    const added=allocation(extra,base);
    return {baseCentavos:total,gastosCentavos:extra,totalCentavos:total+extra,animales:rows.map((r,i)=>({...r,costoCentavos:base[i]+added[i]}))};
}
function suggestions(list){
    const available=list.filter(a=>active(a)&&belongs(a)&&!a.compraGanadoId&&/^Toro/i.test(a.categoria||''));
    const heifers=new Set(list.filter(a=>active(a)&&belongs(a)&&/Novilla/i.test(a.categoria||'')).map(a=>farm(a)+'|'+norm(a.lote).toLowerCase()));
    return available.map(a=>({...a,conNovillas:(norm(a.lote)&&norm(a.lote).toLowerCase()!=='general'&&heifers.has(farm(a)+'|'+norm(a.lote).toLowerCase()))||/novilla/i.test(a.lote||'')})).sort((a,b)=>Number(b.conNovillas)-Number(a.conNovillas)||norm(a.arete).localeCompare(norm(b.arete),undefined,{numeric:true}));
}
let rows=[],loadedKey='',watch=null,loadError='',draft=null,requestKey='';
const panel=()=>$('h-compras');
const visible=()=>panel()?.style.display!=='none'&&$('tab-hato')?.classList.contains('active');
function bindPanel(){
    if($('cg-list'))return;
    panel().innerHTML=`<div class="fin-shell cg-shell">
      <div class="fin-heading"><div><h2>Compras de ganado</h2><p class="fin-field-note">Adquisiciones, costos por animal y cuentas por pagar.</p></div><div class="fin-actions"><button type="button" class="fin-secondary" id="cg-historica">Vincular animales existentes</button><button type="button" class="erp-btn-primary" id="cg-nueva">+ Nueva compra</button></div></div>
      <div class="fin-cap-summary" id="cg-kpis"></div>
      <section class="cg-suggestion" id="cg-bulls"></section>
      <div class="fin-toolbar"><label>Buscar factura, proveedor o arete<input id="cg-search" type="search" placeholder="Buscar…"></label><label>Estado<select id="cg-filter"><option value="">Todos</option><option>Pendiente</option><option>Parcial</option><option>Pagado</option></select></label></div>
      <p role="status" id="cg-status"></p><div class="erp-table-wrap"><table class="fin-table"><thead><tr><th>Compra / fecha</th><th>Proveedor</th><th>Finca</th><th>Animales</th><th>Total USD</th><th>Saldo USD</th><th>Estado</th><th>Acciones</th></tr></thead><tbody id="cg-list"></tbody></table></div>
    </div>`;
    $('cg-nueva').onclick=()=>openEditor('nueva');
    $('cg-historica').onclick=()=>openEditor('historica');
    $('cg-search').oninput=render; $('cg-filter').onchange=render;
    const dialog=document.createElement('dialog');dialog.id='cg-dialog';dialog.className='fin-dialog cg-dialog';dialog.setAttribute('aria-labelledby','cg-title');
    dialog.innerHTML=`<form id="cg-form"><div class="fin-heading"><h3 id="cg-title"></h3><button type="button" class="fin-secondary" id="cg-close" aria-label="Cerrar">×</button></div>
    <p id="cg-editor-note" class="fin-field-note"></p><div class="fin-fields">
      <label>Finca<select name="finca" required></select></label><label>Fecha de compra<input type="date" name="fecha" required></label>
      <label>Proveedor<input name="proveedor" placeholder="Vendedor / proveedor"></label><label>Factura o referencia externa<input name="referencia" placeholder="Opcional"></label>
      <label>Modalidad<select name="modalidad"><option value="lote">Total por lote</option><option value="cabeza">Precio por cabeza</option><option value="kg">Precio por kg vivo</option></select></label>
      <label><span id="cg-price-label">Precio del lote (USD)</span><input name="precio" type="number" step="0.01" min="0.01" required></label>
      <label>Transporte y otros gastos (USD)<input name="gastos" type="number" step="0.01" min="0" placeholder="0"></label>
      <label>Observaciones<input name="notas" placeholder="Opcional"></label></div>
      <div id="cg-new-tools" class="fin-toolbar"><label>Lote de destino<select id="cg-lote"></select></label><label>Categoría inicial<select id="cg-cat"></select></label><label>Cantidad<input id="cg-count" type="number" min="1" max="100" step="1" value="1"></label><button type="button" class="fin-secondary" id="cg-add">Añadir animales</button></div>
      <div id="cg-existing-tools"><div class="fin-toolbar"><label>Buscar animal<input id="cg-find" type="search" placeholder="Arete, chip, lote, categoría"></label><button type="button" id="cg-select-bulls" class="fin-secondary">Seleccionar toros con novillas</button></div><div id="cg-pick" class="cg-pick"></div></div>
      <div class="fin-section-head"><h3>Animales de la compra</h3><span id="cg-num"></span></div>
      <p class="fin-field-note" id="cg-animals-note"></p><div class="erp-table-wrap"><table class="fin-table"><thead><tr id="cg-animal-head"></tr></thead><tbody id="cg-animal-body"></tbody></table></div>
      <div class="fin-preview cg-total"><span>Total de adquisición</span><output id="cg-total">—</output></div><p id="cg-calc-note" class="fin-field-note"></p>
      <div class="fin-section-head"><h3>Pagos</h3><div class="fin-actions"><button type="button" id="cg-pay-add" class="fin-secondary">+ Agregar pago</button><button type="button" id="cg-pay-full" class="fin-secondary">Pagar saldo completo</button></div></div>
      <p class="fin-field-note">Solo los pagos marcados para registrar en Finanzas crean una inversión de caja. Si ya fue contabilizado, conserva el pago sin crear otro asiento.</p>
      <div class="erp-table-wrap"><table class="fin-table"><thead><tr><th>Fecha real</th><th>USD</th><th>Método</th><th>Finanzas</th><th></th></tr></thead><tbody id="cg-pay-body"></tbody></table></div>
      <div class="fin-preview"><span>Saldo por pagar</span><output id="cg-balance">—</output></div><p id="cg-msg" role="status"></p><div class="fin-actions"><button type="button" class="fin-secondary" id="cg-cancel">Cancelar</button><button type="submit" class="erp-btn-primary" id="cg-save">Guardar compra</button></div>
    </form>`;
    document.body.append(dialog);
    $('cg-close').onclick=$('cg-cancel').onclick=()=>{if(!$('cg-save').disabled)dialog.close()};
    dialog.addEventListener('cancel',e=>{if($('cg-save').disabled)e.preventDefault()});
    const form=$('cg-form');
    form.elements.finca.onchange=()=>{draft.animales=[];setupLots();if(draft.mode==='nueva')addNew(1);drawPick();drawAnimals()};
    form.elements.modalidad.onchange=()=>{priceLabel();preview()};
    form.elements.precio.oninput=form.elements.gastos.oninput=preview;
    $('cg-add').onclick=()=>{const n=Number($('cg-count').value);if(!Number.isInteger(n)||n<1||draft.animales.length+n>MAX){msg('Puedes registrar hasta '+MAX+' animales por compra.');return}addNew(n);drawAnimals()};
    $('cg-find').oninput=drawPick;
    $('cg-select-bulls').onclick=()=>{const list=suggestions(window.inventarioCache||[]).filter(a=>a.conNovillas&&farm(a)===form.elements.finca.value);for(const a of list)selectExisting(a,true);drawPick();drawAnimals();if(!list.length)msg('No se encontraron toros en un lote compartido con novillas. Busca por arete o por lote.')};
    $('cg-pay-add').onclick=()=>{draft.pagos.push({id:uuid(),fecha:today(),centavos:0,metodo:'Sin especificar',contabilizar:true});drawPayments();preview()};
    $('cg-pay-full').onclick=()=>{try{const remaining=currentCalc().totalCentavos-sum(draft.pagos,'centavos');if(remaining<=0)throw Error('No hay saldo adicional.');draft.pagos.push({id:uuid(),fecha:today(),centavos:remaining,metodo:'Sin especificar',contabilizar:true});drawPayments();preview()}catch(e){msg(e.message)}};
    form.onsubmit=save;
}
function msg(t){$('cg-msg').textContent=t;}
function render(){
    if(!$('cg-list'))return;
    const list=rows.filter(r=>belongs(r)),paid=list.reduce((s,r)=>s+sum(r.pagos||[],'centavos'),0);
    $('cg-kpis').innerHTML=[['Compras registradas',list.length],['Animales adquiridos',list.reduce((s,r)=>s+(r.animales||[]).length,0)],['Valor de adquisición',money(sum(list,'totalCentavos'))],['Pagado',money(paid)],['Por pagar',money(list.reduce((s,r)=>s+outstanding(r),0))]].map(([k,v])=>'<article><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></article>').join('');
    const bulls=suggestions(window.inventarioCache||[]),shared=bulls.filter(a=>a.conNovillas);
    $('cg-bulls').innerHTML='<div class="fin-section-head"><h3>Toros reproductores sin compra vinculada</h3><span>'+bulls.length+' por revisar</span></div>';
    if(!bulls.length){$('cg-bulls').insertAdjacentHTML('beforeend','<p class="fin-field-note">No hay toros activos pendientes de vincular en esta vista.</p>')}
    else{
        const b=document.createElement('div');b.className='cg-bull-grid';
        for(const a of bulls){const card=document.createElement('button');card.type='button';card.className='fin-secondary cg-bull';card.innerHTML='<strong>#'+esc(a.arete)+'</strong><span>'+esc(farm(a))+' · '+esc(a.lote||'General')+'</span><small>'+ (a.conNovillas?'Con novillas · ':'')+'Vincular compra</small>';card.onclick=()=>openEditor('historica',[a.id]);b.append(card)}
        $('cg-bulls').append(b);
        if(shared.length){const f=document.createElement('div');f.className='fin-actions';for(const finca of new Set(shared.map(farm))){const btn=document.createElement('button');btn.type='button';btn.className='erp-btn-primary';btn.textContent='Vincular toros con novillas · '+finca;btn.onclick=()=>openEditor('historica',shared.filter(a=>farm(a)===finca).map(a=>a.id));f.append(btn)}$('cg-bulls').append(f)}
    }
    const query=norm($('cg-search').value).toLowerCase(),state=$('cg-filter').value,listBody=$('cg-list');listBody.replaceChildren();
    for(const r of list.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))){
        const status=outstanding(r)===0?'Pagado':sum(r.pagos||[],'centavos')?'Parcial':'Pendiente';
        if(state&&status!==state||query&&![r.numero,r.proveedor,r.referencia,r.finca,...(r.animales||[]).map(a=>a.arete)].join(' ').toLowerCase().includes(query))continue;
        const tr=listBody.insertRow();for(const v of [r.numero+' · '+formatDate(r.fecha),r.proveedor||'Sin especificar',r.finca,(r.animales||[]).length,money(r.totalCentavos),money(outstanding(r)),status])tr.insertCell().textContent=v;
        const td=tr.insertCell();td.className='cg-row-actions';
        for(const [label,action,cl] of [['Ver / PDF',()=>print(r),'fin-secondary'],['Editar / pagar',()=>openEditor('editar',[],r),'fin-secondary'],['Eliminar',()=>remove(r),'erp-btn-del']]){const b=document.createElement('button');b.type='button';b.className=cl;b.textContent=label;b.onclick=action;td.append(b)}
    }
    if(!listBody.rows.length){const td=listBody.insertRow().insertCell();td.colSpan=8;td.textContent='No hay compras que coincidan con esta selección.'}
    $('cg-status').textContent=loadError||(!loadedKey?'Consultando compras…':'');
}
function subscribe(){
    const c=context(),key=c.uid?c.uid+'|'+c.scope:'';
    if(key===requestKey&&watch)return;requestKey=key;
    watch?.();watch=null;rows=[];loadedKey='';loadError='';render();if(!key)return;
    const fb=api(),col=fb.collection(fb.db,COL);
    watch=fb.onSnapshot(col,snap=>{if(uid()!==c.uid||window.fincaActual!==c.scope)return;rows=snap.docs.map(d=>({...d.data(),id:d.id})).filter(r=>belongs(r,c.scope));loadedKey=key;loadError=snap.metadata?.fromCache?'Mostrando datos en caché; confirma la conexión antes de registrar.':'';render()},e=>{if(uid()!==c.uid||window.fincaActual!==c.scope)return;loadedKey=key;loadError='No se pudieron consultar las compras: '+e.message;render()});
}
function abrir(){bindPanel();subscribe();render()}
function scopeChanged(){if(!panel())return;if($('cg-dialog')?.open&&!$('cg-save').disabled)$('cg-dialog').close();if(visible())abrir();else{watch?.();watch=null;loadedKey='';requestKey='';rows=[]}}
function syncAnimals(){if(visible()&&$('cg-list'))render()}
function setupLots(){
    const finca=$('cg-form').elements.finca.value;
    $('cg-lote').innerHTML=opciones(window.lotesDeFinca?.(finca)||['General'],'General');
    $('cg-cat').innerHTML=opciones(categories,'Maute');
}
function addNew(n){for(let i=0;i<n;i++)draft.animales.push({id:uuid(),nuevo:true,arete:'',chipRfid:'',categoria:$('cg-cat').value,lote:$('cg-lote').value,pesoCompra:''})}
function selectExisting(a,on){
    if(on){if(draft.animales.some(x=>x.id===a.id)||draft.animales.length>=MAX)return;draft.animales.push({id:a.id,nuevo:false,arete:a.arete||'',chipRfid:a.chipRfid||'',categoria:a.categoria||'',lote:a.lote||'General',pesoCompra:'',origenAnterior:a.origenAlta??null})}
    else draft.animales=draft.animales.filter(x=>x.id!==a.id);
}
function openEditor(mode,ids=[],existing=null){
    bindPanel();const c=context();if(!c.uid)return window.mostrarToast('Inicia sesión para registrar compras.','warning');
    if($('cg-dialog').open)return;
    if(existing&&!belongs(existing))return;
    const animal=(window.inventarioCache||[]).find(a=>a.id===ids[0]);
    const scope=c.scope,finca=existing?.finca||animal&&farm(animal)||(scope==='Global'?'Agua Clara':scope);
    draft={ctx:c,mode,existing,animales:existing?structuredClone(existing.animales||[]):[],pagos:existing?structuredClone(existing.pagos||[]):[],id:existing?.id||uuid()};
    const f=$('cg-form').elements;f.finca.innerHTML=opciones(scope==='Global'?['Agua Clara','El Sur']:[scope],finca);f.finca.value=finca;f.finca.disabled=!!existing||scope!=='Global';
    f.fecha.value=existing?.fecha||today();f.fecha.max=today();f.proveedor.value=existing?.proveedor||'';f.referencia.value=existing?.referencia||'';f.modalidad.value=existing?.modalidad||'lote';
    f.precio.value=existing?.precio??'';f.gastos.value=existing?existing.gastosCentavos/100:'';f.notas.value=existing?.notas||'';
    $('cg-title').textContent=mode==='editar'?'Editar '+existing.numero:mode==='historica'?'Vincular compra histórica':'Nueva compra de ganado';
    $('cg-editor-note').textContent=mode==='historica'?'Selecciona animales que ya están en el inventario. No se crean fichas nuevas ni se cambia el lote, los pesajes o la reproducción.':mode==='editar'?'Corrige la factura o sus pagos. La identidad y el historial de los animales se mantienen; los datos de identificación se editan en cada ficha.':'Registra una adquisición y crea las fichas del inventario en una sola operación.';
    $('cg-new-tools').hidden=mode!=='nueva';$('cg-existing-tools').hidden=mode!=='historica';$('cg-find').value='';$('cg-count').value='1';
    $('cg-save').disabled=false;$('cg-save').textContent='Guardar compra';msg('');setupLots();
    if(mode==='nueva')addNew(1);
    if(mode==='historica'){for(const a of (window.inventarioCache||[]).filter(a=>ids.includes(a.id)&&farm(a)===finca&&!a.compraGanadoId))selectExisting(a,true);drawPick()}
    priceLabel();drawAnimals();drawPayments();preview();$('cg-dialog').showModal();
}
function drawPick(){
    if(!draft||draft.mode!=='historica')return;
    const field=$('cg-form').elements.finca.value,query=norm($('cg-find').value).toLowerCase(),all=window.inventarioCache||[],suggested=new Set(suggestions(all).filter(a=>a.conNovillas).map(a=>a.id));
    const list=all.filter(a=>farm(a)===field&&belongs(a)&&!a.compraGanadoId&&[a.arete,a.lote,a.categoria,a.chipRfid].join(' ').toLowerCase().includes(query)).sort((a,b)=>Number(suggested.has(b.id))-Number(suggested.has(a.id)));
    const root=$('cg-pick');root.replaceChildren();
    for(const a of list.slice(0,100)){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=draft.animales.some(x=>x.id===a.id);c.onchange=()=>{if(c.checked&&draft.animales.length>=MAX){c.checked=false;msg('Máximo '+MAX+' animales por compra.');return}selectExisting(a,c.checked);drawAnimals()};l.append(c,document.createTextNode('#'+a.arete+' · '+a.categoria+' · '+(a.lote||'General')+(suggested.has(a.id)?' · Con novillas':'')));root.append(l)}
    if(list.length>100)root.append(document.createTextNode('Mostrando 100 de '+list.length+'. Busca los demás por arete o lote.'));
    if(!list.length)root.textContent='Sin animales disponibles para esta búsqueda.';
}
function drawAnimals(){
    const editable=draft.mode==='nueva',removable=draft.mode!=='editar';$('cg-animal-head').innerHTML='<th>Arete</th><th>Chip RFID</th><th>Categoría</th><th>Lote</th><th>Peso compra kg</th><th>Costo USD</th>'+(removable?'<th></th>':'');
    $('cg-animals-note').textContent=editable?'Si faltan arete y chip, se genera un código provisional. Indica el peso de compra solo si fue medido.':'El peso histórico de compra es opcional; no se sustituye el peso actual ni se agrega un pesaje.';
    $('cg-num').textContent=draft.animales.length+' animales';const body=$('cg-animal-body');body.replaceChildren();
    draft.animales.forEach((a,i)=>{
        const tr=body.insertRow(),make=(key,kind,opts)=>{const td=tr.insertCell();if(!editable&&key!=='pesoCompra'){td.textContent=a[key]||'—';return}
            const e=document.createElement(kind);if(kind==='select')e.innerHTML=opciones(opts,a[key]);else{e.value=key==='pesoCompra'?(a[key]||''):(a[key]??'');if(key==='pesoCompra'){e.type='number';e.min='0.1';e.step='0.1';e.placeholder='—'}else e.placeholder=key==='arete'?'Sin arete':'Opcional'}
            e.setAttribute('aria-label',key+' animal '+(i+1));e.oninput=()=>{a[key]=e.value;preview()};td.append(e)};
        make('arete','input');make('chipRfid','input');make('categoria','select',categories);make('lote','select',window.lotesDeFinca?.($('cg-form').elements.finca.value)||['General']);make('pesoCompra','input');
        tr.insertCell().dataset.cost=String(i);
        if(removable){const td=tr.insertCell(),b=document.createElement('button');b.type='button';b.className='erp-btn-del';b.textContent='Quitar';b.onclick=()=>{draft.animales.splice(i,1);drawAnimals();drawPick()};td.append(b)}
    });preview();
}
function drawPayments(){
    const body=$('cg-pay-body');body.replaceChildren();draft.pagos.forEach((p,i)=>{
        const tr=body.insertRow();
        for(const [key,type,initial] of [['fecha','date',p.fecha],['centavos','number',p.centavos?p.centavos/100:'']]){
            const e=document.createElement('input');e.type=type;e.value=initial;e.required=true;if(type==='number'){e.min='0.01';e.step='0.01'}else e.max=today();
            e.setAttribute('aria-label',(type==='date'?'Fecha de pago ':'Monto USD ')+(i+1));e.oninput=()=>{p[key]=type==='number'?cents(e.value):e.value;preview()};tr.insertCell().append(e);
        }
        const sel=document.createElement('select');sel.innerHTML=opciones(paymentMethods,p.metodo);sel.setAttribute('aria-label','Método de pago '+(i+1));sel.onchange=()=>p.metodo=sel.value;tr.insertCell().append(sel);
        const account=document.createElement('select');account.innerHTML='<option value="true">Registrar en Finanzas</option><option value="false">Ya contabilizado / no duplicar</option>';account.value=String(p.contabilizar!==false);account.setAttribute('aria-label','Registro financiero del pago '+(i+1));account.onchange=()=>p.contabilizar=account.value==='true';tr.insertCell().append(account);
        const b=document.createElement('button');b.type='button';b.className='erp-btn-del';b.textContent='Quitar';b.onclick=()=>{draft.pagos.splice(i,1);drawPayments();preview()};tr.insertCell().append(b);
    });
}
function priceLabel(){
    $('cg-price-label').textContent=({lote:'Precio del lote (USD)',cabeza:'Precio por cabeza (USD)',kg:'Precio por kg vivo (USD)'})[$('cg-form').elements.modalidad.value];
}
function currentCalc(){const f=$('cg-form').elements;return calcular(draft.animales,f.modalidad.value,f.precio.value,f.gastos.value)}
function preview(){
    if(!draft||!$('cg-total'))return;
    try{const c=currentCalc();$('cg-total').textContent=money(c.totalCentavos);$('cg-balance').textContent=money(c.totalCentavos-sum(draft.pagos,'centavos'));$('cg-calc-note').textContent=c.animales.length+' animales · '+money(c.baseCentavos)+' precio + '+money(c.gastosCentavos)+' gastos. '+($('cg-form').elements.modalidad.value==='kg'?'Distribuido por peso.':'Distribuido por cabeza.');c.animales.forEach((a,i)=>{const td=$('cg-animal-body').querySelector('[data-cost="'+i+'"]');if(td)td.textContent=money(a.costoCentavos)})}catch(e){$('cg-total').textContent=$('cg-balance').textContent='—';$('cg-calc-note').textContent=e.message;document.querySelectorAll('#cg-animal-body [data-cost]').forEach(x=>x.textContent='—')}
}
function validateNew(rows,inventory,finca){
    const ids=new Set(),knownChips=new Set(inventory.map(a=>norm(a.chipRfid)).filter(Boolean)),knownTags=new Set(inventory.filter(a=>farm(a)===finca).map(a=>norm(a.arete)).filter(Boolean));
    return rows.map(a=>{
        const chip=norm(a.chipRfid),tag=norm(a.arete),pending=!tag&&!chip,arete=tag||chip||'COMP-'+a.id.slice(0,12).toUpperCase();
        if(ids.has(a.id)||chip&&knownChips.has(chip))throw Error('Chip RFID duplicado: '+chip);
        if(knownTags.has(arete))throw Error('Arete duplicado: '+arete+'. Si ya existe, usa Vincular animales existentes.');
        if(!categories.includes(a.categoria))throw Error('Categoría inválida.');
        ids.add(a.id);if(chip)knownChips.add(chip);knownTags.add(arete);
        return {...a,arete,chipRfid:chip,pendienteIdentificacion:pending,pesoCompra:Number(a.pesoCompra)||0};
    });
}
const paymentRef=(fb,id,p)=>fb.doc(fb.db,'finanzas_movimientos','compra-'+id+'-'+p.id);
function movement(r,p,fb){return {fecha:p.fecha,metodoPago:p.metodo,tipo:'Inversión',centro:'Ganadería / Hato',categoria:'Compra de ganado',subcategoria:'Ganadería',concepto:'Compra '+r.numero+(r.proveedor?' · '+r.proveedor:'')+' · '+r.animales.length+' animales',monto:p.centavos/100,finca:r.finca,isTest:r.isTest,compraGanadoId:r.id,pagoCompraId:p.id,origen:'Compras de ganado',editadoEnERP:true,creadoEn:fb.serverTimestamp()}}
async function persist(record,previous,ctx,mode){
    check(ctx);if(!navigator.onLine)throw Error('Conéctate a internet para guardar de forma segura inventario y Finanzas.');
    const fb=api(),ref=fb.doc(fb.db,COL,record.id);
    if(mode==='nueva'){const snap=await fb.getDocs(fb.collection(fb.db,'animales'));check(ctx);record.animales=validateNew(record.animales,snap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>window.esRegistroPrueba(a)===record.isTest),record.finca)}
    await fb.runTransaction(fb.db,async tx=>{
        check(ctx);
        const snap=await tx.get(ref),old=snap.data();
        if(previous?(!old||old.revision!==previous.revision||!belongs(old,ctx.scope)):snap.exists())throw Error('La compra cambió o ya existe. Vuelve a abrirla.');
        const aRefs=record.animales.map(a=>fb.doc(fb.db,'animales',a.id)),aSnaps=await Promise.all(aRefs.map(x=>tx.get(x)));
        const oldPay=(old?.pagos||[]).filter(p=>p.contabilizar!==false),newPay=record.pagos.filter(p=>p.contabilizar!==false),all=new Map([...oldPay,...newPay].map(p=>[p.id,p]));
        const pRefs=[...all.values()].map(p=>paymentRef(fb,record.id,p)),pSnaps=await Promise.all(pRefs.map(x=>tx.get(x)));
        check(ctx);
        record.animales.forEach((a,i)=>{
            const actual=aSnaps[i].data();
            if(mode==='nueva'){if(actual)throw Error('Un animal nuevo ya existe.');return}
            if(!actual){if(previous)return;throw Error('El animal #'+a.arete+' ya no existe.')}
            if(window.esRegistroPrueba(actual)!==record.isTest)throw Error('El animal pertenece a otro entorno.');
            if(previous){if(actual.compraGanadoId!==record.id)throw Error('El vínculo del animal #'+a.arete+' cambió.')}
            else if(actual.compraGanadoId||farm(actual)!==record.finca||norm(actual.arete)!==norm(a.arete)||norm(actual.chipRfid)!==norm(a.chipRfid))throw Error('El animal #'+a.arete+' cambió, vuelve a seleccionarlo.');
        });
        pSnaps.forEach(s=>{const p=s.data();if(p&&p.compraGanadoId!==record.id)throw Error('Existe un movimiento financiero no relacionado con esta factura.')});
        record.animales.forEach((a,i)=>{
            const actual=aSnaps[i].data(),link={compraGanadoId:record.id,costoAdquisicion:a.costoCentavos/100,fechaCompra:record.fecha};
            if(mode==='nueva'){
                const peso=Number(a.pesoCompra)||0;
                tx.set(aRefs[i],{...link,arete:a.arete,finca:record.finca,lote:a.lote,chipRfid:a.chipRfid,categoria:a.categoria,color:'',nacimiento:'',pendienteIdentificacion:a.pendienteIdentificacion,codigoProvisional:a.pendienteIdentificacion?a.arete:'',raza:'',origenAlta:'Compra',fechaIngreso:record.fecha,pesoActual:peso,pesoNacimiento:null,pesajes:peso?[{fecha:record.fecha,peso}]:[],padre:'',madre:'',estado:'Activo/Creciendo',estadoSalud:'🟢 Sano',eventosRepro:[],isTest:record.isTest,creadoEn:fb.serverTimestamp()});
            }else if(actual){
                if(!previous)a.origenAnterior=actual.origenAlta??null;
                tx.update(aRefs[i],{...link,...(!previous?{origenAlta:'Compra'}:{})});
            }
        });
        [...all.values()].forEach((p,i)=>{const n=newPay.find(x=>x.id===p.id);if(n){const data=movement(record,n,fb);if(pSnaps[i].exists()){delete data.creadoEn;tx.update(pRefs[i],data)}else tx.set(pRefs[i],data)}else if(pSnaps[i].exists())tx.delete(pRefs[i])});
        const data={...record,revision:(old?.revision||0)+1,actualizadoEn:fb.serverTimestamp(),actualizadoPor:ctx.uid};delete data.id;
        if(!previous)data.creadoEn=fb.serverTimestamp();
        if(previous)tx.update(ref,data);else tx.set(ref,data);
    });
}
async function save(e){
    e.preventDefault();if(!draft||$('cg-save').disabled)return;
    const f=$('cg-form').elements,d=draft,btn=$('cg-save');msg('');
    try{
        check(d.ctx);if(!f.fecha.value||f.fecha.value>today())throw Error('Indica la fecha real de compra.');
        if(!belongs({finca:f.finca.value,isTest:d.ctx.scope==='Pruebas'},d.ctx.scope))throw Error('Finca inválida.');
        const calc=currentCalc(),pagos=d.pagos.map(p=>({...p,contabilizar:p.contabilizar!==false}));
        if(pagos.some(p=>!p.fecha||p.fecha>today()||!Number.isSafeInteger(p.centavos)||p.centavos<=0||!paymentMethods.includes(p.metodo)))throw Error('Revisa fecha, monto y método de cada pago.');
        if(sum(pagos,'centavos')>calc.totalCentavos)throw Error('Los pagos superan el total de la adquisición.');
        if(pagos.length>100)throw Error('Máximo 100 pagos por compra.');
        const record={...calc,id:d.id,numero:d.existing?.numero||'CG-'+f.fecha.value.replace(/-/g,'')+'-'+d.id.slice(0,6).toUpperCase(),finca:f.finca.value,fecha:f.fecha.value,proveedor:norm(f.proveedor.value),referencia:norm(f.referencia.value),modalidad:f.modalidad.value,precio:Number(f.precio.value),notas:norm(f.notas.value),pagos,isTest:d.ctx.scope==='Pruebas',animales:calc.animales.map(a=>({...a,pesoCompra:Number(a.pesoCompra)||0}))};
        const cash=sum(pagos.filter(p=>p.contabilizar),'centavos');
        if(!confirm((d.mode==='editar'?'Actualizar factura y pagos vinculados':'Registrar compra')+' · '+record.animales.length+' animales · '+money(record.totalCentavos)+'\nPagos contabilizados por esta compra: '+money(cash)+'\nSaldo: '+money(outstanding(record))+'\n¿Confirmar?'))return;
        btn.disabled=true;btn.textContent='Guardando…';
        await persist(record,d.existing,d.ctx,d.mode);$('cg-dialog').close();window.mostrarToast('Compra '+record.numero+' guardada.');window.cargarFinanzas?.();render();
    }catch(err){msg(err.message||'No se pudo guardar la compra.');console.warn('Compras de ganado',err)}
    finally{btn.disabled=false;btn.textContent='Guardar compra'}
}
async function remove(r){
    const ctx=context();try{
        check(ctx);if(!belongs(r)||!navigator.onLine)throw Error('Necesitas conexión para eliminar la factura.');
        if(!confirm('¿Eliminar '+r.numero+'? Se quitarán su costo vinculado y los asientos de pago creados por esta factura. Los animales, pesajes y registros históricos se conservarán. Los pagos contabilizados por separado no se tocarán.'))return;
        const fb=api(),ref=fb.doc(fb.db,COL,r.id);
        await fb.runTransaction(fb.db,async tx=>{
            check(ctx);const old=(await tx.get(ref)).data();if(!old||!belongs(old,ctx.scope)||old.revision!==r.revision)throw Error('La compra cambió. Vuelve a abrirla.');
            const aRefs=old.animales.map(a=>fb.doc(fb.db,'animales',a.id)),pRefs=old.pagos.filter(p=>p.contabilizar!==false).map(p=>paymentRef(fb,r.id,p));
            const aSnaps=await Promise.all(aRefs.map(a=>tx.get(a))),pSnaps=await Promise.all(pRefs.map(p=>tx.get(p)));
            check(ctx);
            pSnaps.forEach(s=>{if(s.exists()&&s.data().compraGanadoId!==r.id)throw Error('Movimiento financiero no relacionado.')});
            aSnaps.forEach((s,i)=>{const a=s.data(),original=old.animales[i];if(a?.compraGanadoId===r.id)tx.update(aRefs[i],{compraGanadoId:null,costoAdquisicion:null,fechaCompra:null,...(!original.nuevo&&a.origenAlta==='Compra'?{origenAlta:original.origenAnterior??'Inventario inicial'}:{})})});
            pSnaps.forEach((s,i)=>{if(s.exists())tx.delete(pRefs[i])});tx.delete(ref);
        });window.mostrarToast('Compra eliminada; animales conservados.');window.cargarFinanzas?.();
    }catch(e){window.mostrarToast(e.message||'No se pudo eliminar la compra.','warning')}
}
function print(r){
    const w=window.open('','_blank');if(!w)return window.mostrarToast('Permite ventanas emergentes para imprimir.','warning');
    w.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><title>'+esc(r.numero)+'</title><style>body{font:14px Arial,sans-serif;color:#142e28;padding:32px;max-width:900px;margin:auto}h1{font-size:23px}table{width:100%;border-collapse:collapse;margin:15px 0}td,th{border-bottom:1px solid #bbb;padding:8px;text-align:left}small{color:#555}@media print{body{padding:0}button{display:none}}</style><h1>Agropecuaria ElbaLui · Compra de ganado</h1><p><strong>'+esc(r.numero)+'</strong> · '+esc(r.fecha)+' · '+esc(r.finca)+'</p><p>Proveedor: '+esc(r.proveedor||'No especificado')+' · Referencia: '+esc(r.referencia||'—')+'</p><table><thead><tr><th>Arete</th><th>Categoría</th><th>Kg compra</th><th>Costo USD</th></tr></thead><tbody>'+r.animales.map(a=>'<tr><td>'+esc(a.arete)+'</td><td>'+esc(a.categoria)+'</td><td>'+esc(a.pesoCompra||'—')+'</td><td>'+money(a.costoCentavos)+'</td></tr>').join('')+'</tbody></table><p>Precio: '+money(r.baseCentavos)+' · Otros gastos: '+money(r.gastosCentavos)+'</p><h2>Total '+money(r.totalCentavos)+'</h2><p>Pagado: '+money(sum(r.pagos||[],'centavos'))+' · Pendiente: '+money(outstanding(r))+'</p><table><thead><tr><th>Fecha de pago</th><th>Método</th><th>USD</th><th>Contabilización</th></tr></thead><tbody>'+r.pagos.map(p=>'<tr><td>'+esc(p.fecha)+'</td><td>'+esc(p.metodo)+'</td><td>'+money(p.centavos)+'</td><td>'+(p.contabilizar!==false?'Finanzas ERP':'No generar asiento')+'</td></tr>').join('')+'</tbody></table><p>'+esc(r.notas)+'</p><small>Comprobante interno de adquisición; no sustituye factura fiscal del proveedor.</small><p><button onclick="window.print()">Imprimir / Guardar PDF</button></p></html>');w.document.close();w.focus();
}
async function abrirDesdeFinanzas(id){
    window.switchTab('hato');window.cambiarModuloHato(null,'h-compras');
    try{const c=context(),fb=api(),s=await fb.getDoc(fb.doc(fb.db,COL,id));check(c);if(!s.exists()||!belongs(s.data(),c.scope))throw Error('Compra no disponible en esta finca.');openEditor('editar',[],{...s.data(),id})}catch(e){window.mostrarToast(e.message,'warning')}
}
function enFicha(a,root){
    const line=document.createElement('div');line.style.marginTop='.5rem';
    if(a.compraGanadoId){
        line.textContent='Compra · '+(a.fechaCompra||'')+' · Costo de adquisición: '+money(cents(a.costoAdquisicion||0));
        if(String(a.tipoSalida||'').startsWith('Venta')&&Number(a.montoVenta)>0)line.append(document.createTextNode(' · Margen bruto de adquisición: '+money(cents(a.montoVenta)-cents(a.costoAdquisicion||0))+' (sin manutención ni otros costos posteriores)'));
        const b=document.createElement('button');b.type='button';b.className='fin-secondary';b.textContent='Ver compra';b.onclick=()=>{$('modal-ficha').style.display='none';abrirDesdeFinanzas(a.compraGanadoId)};line.append(b);
    }else{
        line.textContent='Compra no vinculada. ';const b=document.createElement('button');b.type='button';b.className='fin-secondary';b.textContent='Vincular compra';b.onclick=()=>{$('modal-ficha').style.display='none';window.switchTab('hato');window.cambiarModuloHato(null,'h-compras');openEditor('historica',[a.id])};line.append(b);
    }root.append(line);
}
window.ComprasGanado={abrir,scopeChanged,syncAnimals,abrirDesdeFinanzas,enFicha,calcular,suggestions,allocation,outstanding,validateNew,persist};
})();
