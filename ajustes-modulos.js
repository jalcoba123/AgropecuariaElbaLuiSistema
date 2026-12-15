(()=> {
const schemas={
dashboard:[['kpis','KPIs prioritarios'],['alertas','Alertas prioritarias'],['partos','Anticipación de partos (días)','number'],['vencimientos','Anticipación de vencimientos (días)','number'],['cobros','Anticipación de cobros y nóminas (días)','number']],
hato:[['categorias','Categorías de animales'],['conteo','Presentación del conteo']],
lecheria:[['turnos','Turnos de ordeño'],['compradores','Compradores'],['vigencia','Fecha de vigencia del precio','date'],['racion','Parámetros de ración']],
alimentacion:[['ingredientes','Ingredientes'],['unidades','Unidades de compra y consumo'],['saco','Kilogramos por saco','number'],['mezclas','Fórmulas por lote']],
palma:[['sectores','Sectores'],['unidades','Unidades'],['labores','Tipos de labor'],['recordatorios','Labores y frecuencia de recordatorios']],
potreros:[['descanso','Días de descanso sugeridos','number'],['gps','Margen de error GPS (metros)','number'],['lat','Latitud inicial','decimal'],['lng','Longitud inicial','decimal'],['zoom','Zoom inicial (1–19)','number']],
operaciones:[['ordenes','Tipos de orden'],['responsables','Responsables'],['mantenimiento','Reglas de mantenimiento por fecha, horas o kilómetros']],
finanzas:[['ingresos','Categorías de ingresos'],['gastos','Categorías de gastos'],['inversiones','Categorías de inversiones'],['pagos','Formas de pago'],['capital','Grupos de Working Capital'],['dashboard','Correspondencia de categorías con renglones del dashboard'],['cargos','Cargos de trabajadores'],['liquidacion','Frecuencia de liquidación'],['factura','Datos de factura de nómina']],
documentos:[['categorias','Categorías documentales'],['vencen','Categorías con vencimiento'],['aviso','Anticipación del aviso (días)','number']],
bitacora:[['eventos','Eventos preferidos'],['periodo','Período inicial']]
};
const cache=new Map(), key=(m,f=window.fincaActual)=>JSON.stringify([window.__GC_FB?.auth.currentUser?.uid,f,m]);
window.gcModuleSettings=(m)=>cache.get(key(m))||{};
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e};
const personal=m=>m==='dashboard'||m==='bitacora';
function ref(m,f){const b=window.__GC_FB;return b.doc(b.db,'configuracion','ajustes_modulo_'+m+'_'+f+(personal(m)?'_'+b.auth.currentUser.uid:''))}
async function load(m,f){const b=window.__GC_FB;if(!b?.auth.currentUser||!f||f==='Global')return {};const k=key(m,f);const snap=await b.getDoc(ref(m,f));const data=snap.exists()?snap.data():{};cache.set(k,data);return data}
function panel(m){const box=el('section','campo-panel');box.append(el('h3','','Ajustes · '+(m==='finanzas'?'Finanzas y trabajadores':m)),el('p','campo-note',m==='potreros'?'Los valores se aplican a nuevos ciclos y avisos GPS.':'Configuración guardada por finca. Los catálogos y reglas adicionales requieren integración con los registros existentes.'));
const form=el('form','erp-form-grid'), fields=el('fieldset','erp-form-grid'), status=el('p','campo-note');status.setAttribute('role','status');fields.disabled=true;const inputs={};
for(const [id,label,type] of schemas[m]){const l=el('label','',label),i=el(type?'input':'textarea');i.name=id;if(type){i.type=type==='decimal'?'number':type;if(type==='number'){i.min='0';i.step='1'}if(type==='decimal')i.step='any';if(id==='lat'){i.min='-85';i.max='85'}if(id==='lng'){i.min='-180';i.max='180'}if(id==='zoom'){i.min='1';i.max='19'}}else{i.rows=3;i.maxLength=4000}l.append(i);fields.append(l);inputs[id]=i}
const save=el('button','erp-btn-primary','Guardar ajustes');save.type='submit';fields.append(save);form.append(fields);box.append(form,status);
let version=0;async function refresh(){const v=++version,f=window.fincaActual;fields.disabled=true;form.reset();status.textContent=f==='Global'?'Selecciona una finca.':'Finca: '+f;if(f==='Global'||!window.__GC_FB?.auth.currentUser)return;try{const data=await load(m,f);if(v!==version||f!==window.fincaActual)return;for(const id in inputs)inputs[id].value=data[id]??'';fields.disabled=false}catch{if(v===version)status.textContent='No se pudieron cargar los ajustes.'}}
form.onsubmit=async e=>{e.preventDefault();const f=window.fincaActual,v=version,b=window.__GC_FB;if(fields.disabled||!b?.auth.currentUser||f==='Global')return;const data={};for(const id in inputs)data[id]=inputs[id].value===''?null:inputs[id].type==='number'?Number(inputs[id].value):inputs[id].value;fields.disabled=true;try{await b.setDoc(ref(m,f),data,{merge:true});cache.set(key(m,f),data);if(v===version)status.textContent='Ajustes guardados · '+f}catch{if(v===version)status.textContent='No se pudieron guardar los ajustes.'}finally{if(v===version)fields.disabled=false}};
box.refresh=refresh;return box}
function init(){for(const m of Object.keys(schemas)){const root=document.getElementById('tab-'+m);if(!root)continue;const box=panel(m);
if(m==='lecheria'){document.getElementById('lech-subtab-ajustes').append(box);continue}
if(m==='finanzas'){box.id='fin-ajustes';box.hidden=true;const nav=root.querySelector('.fin-nav'),btn=el('button','lech-subtab-btn','⚙ Ajustes');btn.type='button';btn.dataset.finTab='ajustes';nav.append(btn);nav.after(box);continue}
if(m==='potreros'){const nav=root.querySelector('.fin-nav'),btn=el('button','lech-subtab-btn','⚙ Ajustes');btn.type='button';btn.id='pot-ajustes-tab';box.hidden=true;nav.append(btn);nav.after(box);btn.onclick=()=>{if(document.getElementById('pot-rotation-tab').disabled)return;for(const id of ['pot-map-panel','pot-rotation-panel'])document.getElementById(id).hidden=true;for(const b of nav.querySelectorAll('button')){b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn))}box.hidden=false;box.refresh()};nav.addEventListener('click',e=>{if(e.target.id==='pot-map-tab'||e.target.id==='pot-rotation-tab'){box.hidden=true;btn.classList.remove('active');btn.setAttribute('aria-pressed','false')}});continue}
const nav=el('nav','lech-subtabs'),work=el('button','lech-subtab-btn active','Vista de trabajo'),btn=el('button','lech-subtab-btn','⚙ Ajustes');work.type=btn.type='button';const original=Array.from(root.children);nav.append(work,btn);root.prepend(nav);root.append(box);box.hidden=true;const previous=new Map();btn.onclick=()=>{if(!box.hidden)return;for(const node of original){previous.set(node,node.style.display);node.style.display='none'}box.hidden=false;work.classList.remove('active');btn.classList.add('active');box.refresh()};work.onclick=()=>{if(box.hidden)return;for(const node of original)node.style.display=previous.get(node)||'';box.hidden=true;work.classList.add('active');btn.classList.remove('active')};
}
let last='';function sync(){const b=window.__GC_FB, f=window.fincaActual,k=JSON.stringify([b?.auth.currentUser?.uid,f]);if(k===last)return;last=k;cache.clear();for(const box of document.querySelectorAll('.campo-panel'))if(box.refresh)box.refresh();}setInterval(sync,800);sync();
}
init();
})();