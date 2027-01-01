(()=>{
'use strict';
const $=id=>document.getElementById(id),DAY=86400000;
const str=x=>String(x??'').trim(),key=x=>str(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const date=x=>{const s=str(x);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?s:''};
const diff=(a,b)=>date(a)&&date(b)?Math.round((Date.parse(b)-Date.parse(a))/DAY):null;
const add=(d,n)=>new Date(Date.parse(d)+n*DAY).toISOString().slice(0,10);
const num=x=>Number.isFinite(Number(x))&&Number(x)>0?Number(x):null;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const farm=a=>str(a.finca)||'Agua Clara',lot=a=>str(a.lote)||'General',cat=a=>str(a.categoria)||'Sin categoría';
const active=a=>!key(a.estado).includes('baja');
const female=a=>/^(vaca|novilla)(\b|$)/.test(key(a.categoria))||/^(vacia|gestante|prenada)$/.test(key(a.estado))&&/^(mauta|hembra)(\b|$)/.test(key(a.categoria));
const preg=a=>/gestante|prenada/.test(key(a.estado)),empty=a=>/^vacia\b/.test(key(a.estado));
const sale=a=>a.tipoSalida?key(a.tipoSalida).startsWith('venta'):key(a.estado).includes('vendido')&&!key(a.estado).includes('muerto');
const death=a=>a.tipoSalida?key(a.tipoSalida)==='muerte':(/\b(muerte|muerto|muerta)\b/.test(key(a.estado))&&!/vendido\s*\/\s*muerto/.test(key(a.estado)))||/\bmuerte\b/.test(key(a.motivoBaja));
const type=e=>{const t=key(e.tipo);if(t==='parto')return 'parto';if(t==='aborto')return 'aborto';if(t==='servicio'||t==='inseminacion')return 'servicio';if(t.includes('palpacion')&&(t.includes('+')||t.includes('prenada')))return 'positiva';if(t.includes('palpacion')&&(t.includes('-')||t.includes('vacia')))return 'negativa';if(t==='destete')return 'destete';return ''};
function history(a,today){
 const seen=new Set();return (Array.isArray(a.eventosRepro)?a.eventosRepro:[]).map((e,i)=>({...e,d:date(e.fecha),t:type(e),i})).filter(e=>{
  if(!e.d||e.d>today||!e.t)return false;
  // Una única parición, aborto o diagnóstico del mismo tipo por animal y día; servicios con distinto toro sí se conservan.
  const k=[e.d,e.t,e.t==='servicio'?key(e.toro||e.detalle):''].join('|');if(seen.has(k))return false;seen.add(k);return true;
 }).sort((a,b)=>a.d.localeCompare(b.d)||a.i-b.i);
}
function weights(a,today){
 const byDate=new Map();for(const p of Array.isArray(a.pesajes)?a.pesajes:[]){const d=date(p.fecha),w=num(p.peso);if(d&&d<=today&&w!==null)byDate.set(d,w)}
 return [...byDate].sort(([a],[b])=>a.localeCompare(b)).map(([d,w])=>({d,w}));
}
const birth=a=>a.origenAlta==='Nacimiento en finca'||(!a.origenAlta&&(a.madre||a.madreId));
const buy=a=>a.origenAlta==='Compra'||!!a.compraGanadoId;
const buyDate=a=>date(a.fechaCompra)||date(a.fechaIngreso);
function analyze(rows,from,to,today,limits={}){
 const inRange=d=>!!d&&d>=from&&d<=to, records=rows.map(a=>({a,h:history(a,today),w:weights(a,today)}));
 const census=rows.filter(active),vientres=census.filter(female),gestantes=vientres.filter(preg),vacias=vientres.filter(empty);
 const metrics={records,census,vientres,gestantes,vacias,unknown:vientres.filter(a=>!preg(a)&&!empty(a)),partos:[],abortos:[],positive:[],negative:[],services:[],intervals:[],open:[],next:[],overdue:[],noDue:[],mothers:[],growth:[],weights:[],destetes:[],births:[],buys:[],sales:[],deaths:[],transfers:[],otherOut:[],stillbirths:[],birthOutcomesKnown:0,outNoDate:[],birthNoDate:[],buyNoDate:[],weanNoDate:[],bulls:[],movements:[]};
 const bullMap=new Map(),bullInventories=limits.bullInventory||rows;
 const bullId=a=>'id:'+a.id;
 const bullLabel=a=>'#'+(str(a.arete)||str(a.chipRfid)||a.id);
 const bullEntry=(k,label,f,a=null)=>{if(!bullMap.has(k))bullMap.set(k,{k,label,f,a,served:new Set(),service:0,pos:0,neg:0,undetermined:0,partos:0,abortos:0,shared:0});return bullMap.get(k)};
 for(const a of rows.filter(x=>active(x)&&/^toro\b/.test(key(x.categoria)))){
  bullEntry(bullId(a),bullLabel(a),farm(a),a);
 }
 function resolveBull(a,e){
  let s=str(e.toro);
  if(!s&&/^servicio\s*[·:\-]/i.test(str(e.detalle)))s=str(e.detalle).replace(/^servicio\s*[·:\-]\s*/i,'');
  if(!s)return bullEntry('unknown:'+farm(a),'Sin identificación',farm(a));
  const n=key(s).replace(/^#\s*/,'');
  const matching=bullInventories.filter(x=>farm(x)===farm(a)&&/^toro\b/.test(key(x.categoria))&&[x.arete,x.chipRfid].some(v=>str(v)&&key(v).replace(/^#\s*/,'')===n));
  if(matching.length===1){const x=matching[0];return bullEntry(bullId(x),bullLabel(x),farm(a),x);}
  return bullEntry('text:'+JSON.stringify([farm(a),key(s)]),s+(matching.length>1?' (identificación ambigua)':''),farm(a));
 }
 function movement(d,t,a){if(inRange(d)){metrics.movements.push({d,t,a});}}
 for(const {a,h,w} of records){
  const p=h.filter(e=>e.t==='parto'),abort=h.filter(e=>e.t==='aborto'),last=p.at(-1),previous=p.at(-2);
  const period=h.filter(e=>inRange(e.d)),periodP=period.filter(e=>e.t==='parto'),periodA=period.filter(e=>e.t==='aborto');
  for(const e of period){
   if(e.t==='parto'){
    metrics.partos.push({a,e});
    const outcomes=(Array.isArray(e.resultados)?e.resultados:e.resultadoCria?[e.resultadoCria]:[]).filter(v=>/^(viva|vivo|nacida muerta|nacido muerto|muerta|muerto)$/.test(key(v)));
    if(outcomes.length){metrics.birthOutcomesKnown++;for(const v of outcomes)if(/muert/.test(key(v)))metrics.stillbirths.push({a,e});}
   }
   if(e.t==='aborto')metrics.abortos.push({a,e});
   if(e.t==='positiva')metrics.positive.push({a,e});
   if(e.t==='negativa')metrics.negative.push({a,e});
   if(e.t==='servicio')metrics.services.push({a,e});
  }
  for(let i=1;i<p.length;i++)if(inRange(p[i].d)){const d=diff(p[i-1].d,p[i].d);if(d>0)metrics.intervals.push({a,d,fecha:p[i].d});}
  let days=null;
  if(active(a)&&female(a)){
   if(empty(a)&&last){days=diff(last.d,today);if(days>=0)metrics.open.push({a,d:days,fecha:last.d});}
   if(preg(a)){const due=date(a.partoPrevisto);
    if(!due)metrics.noDue.push(a);else if(due<today)metrics.overdue.push({a,d:due});else if(due<=add(today,30))metrics.next.push({a,d:due});
   }
  }
  if((active(a)&&female(a))||periodP.length||periodA.length||period.some(e=>['servicio','positiva','negativa'].includes(e.t))){
   const due=active(a)&&preg(a)?date(a.partoPrevisto):'';
   metrics.mothers.push({a,partos:periodP.length,abortos:periodA.length,servicios:period.filter(e=>e.t==='servicio').length,last:last?.d||'',interval:last&&previous?diff(previous.d,last.d):null,days,due,status:active(a)?preg(a)?'Gestante':empty(a)?'Vacía':'Sin diagnóstico':'Baja'});
  }
  const ww=w.filter(x=>inRange(x.d));
  if(ww.length){const first=ww[0],lastW=ww.at(-1);metrics.weights.push({a,peso:lastW.w,fecha:lastW.d});const d=diff(first.d,lastW.d);if(d>0)metrics.growth.push({a,first,last:lastW,d,gdp:(lastW.w-first.w)/d});}
  const de=date(a.fechaDestete)||h.find(e=>e.t==='destete')?.d||'';
  if(inRange(de))metrics.destetes.push({a,d:de,peso:num(a.pesoDestete)||w.find(x=>x.d===de)?.w||null});
  else if(!de&&num(a.pesoDestete))metrics.weanNoDate.push(a);
  if(birth(a)){
   const d=date(a.nacimiento);if(inRange(d)){metrics.births.push({a,d});movement(d,'Nacimiento',a)}else if(!d)metrics.birthNoDate.push(a);
  }
  if(buy(a)){const d=buyDate(a);if(inRange(d)){metrics.buys.push({a,d});movement(d,'Compra',a)}else if(!d)metrics.buyNoDate.push(a);}
  if(!active(a)){
   const d=date(a.fechaSalida);
   if(!d)metrics.outNoDate.push(a);
   if(inRange(d)){
    if(death(a)){metrics.deaths.push({a,d});movement(d,'Muerte',a)}
    else if(sale(a)){metrics.sales.push({a,d});movement(d,'Venta',a)}
    else if(key(a.tipoSalida)==='traslado'){metrics.transfers.push({a,d});movement(d,'Traslado',a)}
    else{metrics.otherOut.push({a,d});movement(d,'Otra baja',a)}
   }
  }
  // Se sigue el último servicio documentado antes del primer diagnóstico.
  // Un servicio nuevo vuelve indeterminado el anterior: no se atribuye paternidad por compartir lote.
  let lastService=null,confirmed=null;
  for(const e of h.filter(e=>e.d<=to)){
   if(e.t==='servicio'){
    if(lastService?.b)lastService.b.undetermined++;
    const b=inRange(e.d)?resolveBull(a,e):null;
    if(b){b.service++;b.served.add(a.id);}
    lastService={b,e};confirmed=null;
   }else if(e.t==='positiva'||e.t==='negativa'){
    if(lastService){const b=lastService.b;if(b){if(e.t==='positiva')b.pos++;else b.neg++;}confirmed=e.t==='positiva'?lastService:null;lastService=null;}
    else if(e.t==='negativa')confirmed=null;
   }else if(e.t==='parto'||e.t==='aborto'){
    if(lastService?.b)lastService.b.undetermined++;
    if(confirmed?.b&&inRange(e.d)){if(e.t==='parto')confirmed.b.partos++;else confirmed.b.abortos++;}
    lastService=null;confirmed=null;
   }
  }
  if(lastService?.b)lastService.b.undetermined++;
 }
 for(const b of bullMap.values())if(b.a&&active(b.a))b.shared=bullInventories.filter(v=>active(v)&&female(v)&&farm(v)===farm(b.a)&&lot(v)===lot(b.a)).length;
 metrics.bulls=[...bullMap.values()].sort((a,b)=>b.service-a.service||a.label.localeCompare(b.label,'es',{numeric:true}));
 metrics.openAlert=metrics.open.filter(r=>r.d>=(limits.openDays||90));
 metrics.balance=metrics.births.length+metrics.buys.length-metrics.sales.length-metrics.deaths.length-metrics.transfers.length-metrics.otherOut.length;
 metrics.avgGDP=mean(metrics.growth.map(x=>x.gdp));metrics.avgWeight=mean(metrics.weights.map(x=>x.peso));metrics.avgInterval=mean(metrics.intervals.map(x=>x.d));metrics.avgWean=mean(metrics.destetes.map(x=>x.peso).filter(x=>x!=null));
 metrics.confirmedPct=vientres.length?gestantes.length/vientres.length*100:null;
 metrics.positivePct=metrics.positive.length+metrics.negative.length?metrics.positive.length/(metrics.positive.length+metrics.negative.length)*100:null;
 // Los periodos pueden incluir movimientos de fincas/lotes previos no registrados: se reporta saldo documentado, no población histórica reconstruida.
 metrics.groups=groupBy(census,a=>[farm(a),lot(a),cat(a)]);
 metrics.movements.sort((x,y)=>y.d.localeCompare(x.d)||x.t.localeCompare(y.t));
 return metrics;
}
function groupBy(rows,fn){const groups=new Map();for(const a of rows){const values=fn(a),id=JSON.stringify(values);if(!groups.has(id))groups.set(id,{values,rows:[]});groups.get(id).rows.push(a)}return [...groups.values()].sort((a,b)=>a.values.join(' ').localeCompare(b.values.join(' '),'es',{numeric:true}));}
function buckets(m,from,to){
 const span=(Number(to.slice(0,4))-Number(from.slice(0,4)))*12+Number(to.slice(5,7))-Number(from.slice(5,7)),yearly=span>=24;
 const k=d=>d.slice(0,yearly?4:7),map=new Map();let c=k(from),last=k(to);let count=0;
 while(c<=last&&count++<600){map.set(c,{period:c,partos:0,abortos:0,nacimientos:0,destetes:0,compras:0,ventas:0,muertes:0,traslados:0,otras:0});if(yearly)c=String(Number(c)+1).padStart(4,'0');else{let y=Number(c.slice(0,4)),mo=Number(c.slice(5))+1;if(mo>12){y++;mo=1;}c=String(y).padStart(4,'0')+'-'+String(mo).padStart(2,'0')}}
 const put=(arr,n,getDate)=>{for(const r of arr){const b=map.get(k(getDate(r)));if(b)b[n]++;}};
 put(m.partos,'partos',r=>r.e.d);put(m.abortos,'abortos',r=>r.e.d);
 for(const [list,n] of [['births','nacimientos'],['destetes','destetes'],['buys','compras'],['sales','ventas'],['deaths','muertes'],['transfers','traslados'],['otherOut','otras']])put(m[list],n,r=>r.d);
 return [...map.values()];
}
const fmt=(n,d=0)=>n==null?'—':Number(n).toLocaleString('es-VE',{minimumFractionDigits:0,maximumFractionDigits:d});
const pct=(n,d)=>n==null?'—':fmt(n,d??1)+'%';
const plus=n=>n>0?'+'+fmt(n):fmt(n);
const qty=(n,s,d=0)=>n==null?'—':fmt(n,d)+' '+s;
const el=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x};
const btn=(text,fn,cls='fin-secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
const animalCell=a=>btn('#'+(str(a.arete)||'Sin arete'),()=>window.abrirFichaAnimal(a.id),'rh-animal');
const idCell=a=>[animalCell(a),farm(a),lot(a),cat(a)];
const names=['Resumen','Reproducción','Productividad','Toros','Mortalidad','Movimientos'];
let view='Resumen',filterScope='',lastUID='',pageState={},initialized=false;
const rules=()=>({openDays:Number(window.gcModuleSettings?.('hato')?.diasAbierta)||90});
function selectedRange(today,preset){
 if(preset==='mes')return [today.slice(0,7)+'-01',today];
 if(preset==='ano')return [today.slice(0,4)+'-01-01',today];
 if(preset==='90')return [add(today,-89),today];
 return [add(today,-364),today];
}
function options(id,values,all,preferred){
 const s=$(id),prev=preferred??s.value;s.replaceChildren(new Option(all,''),...values.map(v=>new Option(v.label??v,v.value??v)));s.value=[...s.options].some(x=>x.value===prev)?prev:'';
}
function controls(rows,today){
 const scope=window.fincaActual,uid=window.__GC_FB?.auth?.currentUser?.uid||'',changed=scope!==filterScope||uid!==lastUID;
 if(changed){filterScope=scope;lastUID=uid;pageState={};$('rh-search').value='';}
 const estates=scope==='Global'?['Agua Clara','El Sur']:[scope];
 options('rh-finca',estates,'Todas las fincas',changed?(scope==='Global'?'':scope):undefined);
 $('rh-finca').disabled=scope!=='Global';if(scope!=='Global')$('rh-finca').value=scope;
 const chosen=$('rh-finca').value,byFarm=rows.filter(a=>!chosen||farm(a)===chosen);
 options('rh-lote',[...new Set(byFarm.map(lot))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true})),'Todos los lotes',changed?'':undefined);
 const byLot=byFarm.filter(a=>!$('rh-lote').value||lot(a)===$('rh-lote').value);
 options('rh-cat',[...new Set(byLot.map(cat))].sort((a,b)=>a.localeCompare(b,'es')),'Todas las categorías',changed?'':undefined);
 const period=$('rh-periodo').value,custom=period==='custom';$('rh-from').disabled=$('rh-to').disabled=!custom;
 $('rh-from').max=$('rh-to').max=today;
 if(!custom){const [a,b]=selectedRange(today,period);$('rh-from').value=a;$('rh-to').value=b;}
 return byLot.filter(a=>!$('rh-cat').value||cat(a)===$('rh-cat').value);
}
function card(label,value,sub,tone=''){
 const d=el('article',undefined,'rh-card '+tone);d.append(el('small',label),el('strong',value),el('small',sub));return d;
}
function panel(title,note){
 const p=el('section',undefined,'hv rh-panel');p.append(el('h3',title));if(note)p.append(el('p',note,'rh-note'));return p;
}
function cards(root,list){const grid=el('div',undefined,'rh-kpis');for(const args of list)grid.append(card(...args));root.append(grid);}
function appendTable(root,id,title,cols,rows,note=''){
 const p=panel(title,note),table=el('table',undefined,'rh-table'),head=table.createTHead().insertRow();cols.forEach(t=>head.append(el('th',t)));
 const body=table.createTBody(),wrap=el('div',undefined,'rh-scroll');wrap.append(table);p.append(wrap);
 const q=key($('rh-search').value);
 const displayed=rows.filter(r=>!q||key(r.flatMap(x=>typeof x==='object'&&x?.nodeType?x.textContent:x).join(' ')).includes(q));
 let page=Math.max(0,Math.min(pageState[id]||0,Math.ceil(displayed.length/20)-1));
 for(const row of displayed.slice(page*20,page*20+20)){
  const tr=body.insertRow();for(const v of row){const td=tr.insertCell();if(v&&typeof v==='object'&&v.nodeType)td.append(v);else td.textContent=v??'—';}
 }
 if(!displayed.length){const td=body.insertRow().insertCell();td.colSpan=cols.length;td.textContent='Sin registros para esta selección.'}
 const footer=el('div',undefined,'hh rh-pages'),label=el('small',displayed.length+' registros · Página '+(page+1)+' de '+Math.max(1,Math.ceil(displayed.length/20)));
 const back=btn('Anterior',()=>{pageState[id]=page-1;render()}),next=btn('Siguiente',()=>{pageState[id]=page+1;render()});back.disabled=page===0;next.disabled=(page+1)*20>=displayed.length;
 const exportBtn=btn('Exportar CSV',()=>exportCSV(title,cols,displayed));exportBtn.disabled=!displayed.length;
 footer.append(back,label,next,exportBtn);p.append(footer);root.append(p);
}
function exportCSV(title,cols,rows){
 const cell=x=>{const v=x?.nodeType?x.textContent:str(x);return '"'+(/^[=+\-@\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"'};
 const data=[cols,...rows].map(r=>r.map(cell).join(';')).join('\r\n');
 const a=el('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8;'}));a.download='ElbaLui-'+title.replace(/[^\p{L}\p{N}]+/gu,'-')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function chart(root,title,series,data,note){
 const p=panel(title,note),leg=el('div',undefined,'rh-legend');for(const [k,label] of series){const l=el('span',label,'rh-series-'+k);leg.append(l);}p.append(leg);
 const max=Math.max(1,...data.flatMap(r=>series.map(([k])=>r[k])));
 const sc=el('div',undefined,'rh-chart-scroll'),plot=el('div',undefined,'rh-chart');plot.style.setProperty('--rh-cols',Math.max(data.length,1));plot.style.setProperty('--rh-group-min',Math.max(65,series.length*24)+'px');
 for(const r of data){const group=el('div',undefined,'rh-group'),bars=el('div',undefined,'rh-bars');for(const [k,label] of series){const v=r[k],item=el('div',undefined,'rh-bar-slot'),bar=el('div',undefined,'rh-bar rh-series-'+k);bar.style.height=(v/max*100)+'%';bar.title=r.period+' · '+label+': '+v;bar.setAttribute('aria-label',bar.title);if(v)item.append(el('span',fmt(v),'rh-bar-value'));item.append(bar);bars.append(item);}group.append(bars,el('small',r.period));plot.append(group)}
 sc.append(plot);p.append(sc);
 const details=el('details');details.append(el('summary','Ver datos exactos del gráfico'));const w=el('div',undefined,'rh-scroll'),t=el('table',undefined,'rh-table');let tr=t.createTHead().insertRow();['Período',...series.map(s=>s[1])].forEach(s=>tr.append(el('th',s)));const tb=t.createTBody();for(const r of data){tr=tb.insertRow();[r.period,...series.map(([k])=>fmt(r[k]))].forEach(s=>tr.insertCell().textContent=s)}w.append(t);details.append(w);p.append(details);root.append(p);
}
function overview(root,m,trend){
 root.append(el('h4','Situación actual','rh-subhead'));
 cards(root,[['Animales activos',fmt(m.census.length),'Censo actual de la selección'],['Vientres gestantes',fmt(m.gestantes.length),fmt(m.vientres.length)+' vientres · '+fmt(m.unknown.length)+' sin estado reproductivo'],['Preñez registrada',pct(m.confirmedPct),'Gestantes / vientres actuales'],['Partos en próximos 30 días',fmt(m.next.length),fmt(m.overdue.length)+' fechas vencidas · '+fmt(m.noDue.length)+' sin fecha prevista',m.overdue.length?'warn':'']]);
 root.append(el('h4','Actividad del período seleccionado','rh-subhead'));
 cards(root,[['Partos registrados',fmt(m.partos.length),'Eventos de las madres · no crías'],['Abortos registrados',fmt(m.abortos.length),'Eventos documentados',m.abortos.length?'warn':''],['Nacimientos registrados',fmt(m.births.length),'Fichas de crías nacidas en finca'],['Destetes',fmt(m.destetes.length),'Animales con fecha registrada'],['Ganancia diaria media',qty(m.avgGDP,'kg/día',3),fmt(m.growth.length)+' animales con 2 o más pesajes'],['Muertes registradas',fmt(m.deaths.length),'Salidas fechadas como muerte',m.deaths.length?'warn':''],['Compras registradas',fmt(m.buys.length),'Animales comprados'],['Saldo de movimientos',plus(m.balance),'Altas por nacimiento/compra menos bajas · no censo histórico']]);
 chart(root,'Partos y abortos',[['partos','Partos'],['abortos','Abortos']],trend,'Eventos por período calendario, según la fecha registrada.');
 appendTable(root,'censo','Composición actual del hato',['Finca','Lote','Categoría','Activos'],m.groups.map(g=>[...g.values,fmt(g.rows.length)]));
 appendTable(root,'sexo','Composición por sexo según categoría',['Finca','Sexo estimado por categoría','Activos'],groupBy(m.census,a=>[farm(a),/^(maute|becerro|toro)\b/.test(key(cat(a)))?'Machos':/^(mauta|becerra|novilla|vaca)\b/.test(key(cat(a)))?'Hembras':'Sin determinar']).map(g=>[...g.values,fmt(g.rows.length)]));
}
function reproduction(root,m,trend){
 cards(root,[['Preñez registrada',pct(m.confirmedPct),fmt(m.gestantes.length)+' de '+fmt(m.vientres.length)+' vientres actuales · '+fmt(m.unknown.length)+' sin diagnóstico'],['Palpaciones positivas',pct(m.positivePct),fmt(m.positive.length)+' positivas / '+fmt(m.positive.length+m.negative.length)+' exámenes del período'],['Partos',fmt(m.partos.length),'Pariciones por madre y día'],['Abortos',fmt(m.abortos.length),'Eventos · no equivale a tasa de gestaciones',m.abortos.length?'warn':''],['Abortos entre desenlaces',pct(m.partos.length+m.abortos.length?100*m.abortos.length/(m.partos.length+m.abortos.length):null),fmt(m.abortos.length)+' / '+fmt(m.partos.length+m.abortos.length)+' partos + abortos registrados'],['Intervalo medio entre partos',qty(m.avgInterval,'días',1),fmt(m.intervals.length)+' intervalos cuyo último parto fue en el período'],['Vientres vacíos por revisar',fmt(m.openAlert.length),'Desde último parto ≥ '+rules().openDays+' días · estado Vacía',m.openAlert.length?'warn':''],['Crías nacidas muertas',m.birthOutcomesKnown?fmt(m.stillbirths.length):'—',fmt(m.birthOutcomesKnown)+' de '+fmt(m.partos.length)+' partos con resultado anotado'],['Partos vencidos o sin fecha',fmt(m.overdue.length+m.noDue.length),fmt(m.overdue.length)+' vencidos · '+fmt(m.noDue.length)+' sin fecha',m.overdue.length?'warn':'']]);
 chart(root,'Actividad reproductiva',[['partos','Partos'],['abortos','Abortos'],['nacimientos','Nacimientos registrados']],trend,'Una parición puede producir más de una cría. Nacimientos se cuentan desde las fichas.');
 const follow=[...m.overdue.map(r=>({a:r.a,v:r.d,t:'Fecha vencida'})),...m.next.map(r=>({a:r.a,v:r.d,t:'Próximos 30 días'})),...m.noDue.map(a=>({a,v:'—',t:'Falta fecha prevista'})),...m.openAlert.map(r=>({a:r.a,v:r.d+' días',t:'Vientre vacío · revisar'}))];
 appendTable(root,'seguimiento','Seguimiento reproductivo actual',['Arete','Finca','Lote','Categoría','Seguimiento','Fecha / días'],follow.map(r=>[...idCell(r.a),r.t,r.v]),'Alertas de seguimiento; no sustituyen una revisión veterinaria.');
 appendTable(root,'vientres','Rendimiento por vientre',['Arete','Finca','Lote','Categoría','Estado actual','Partos (período)','Abortos (período)','Servicios (período)','Último parto','Último intervalo (días)','Días desde parto, si vacía','Parto previsto'],m.mothers.sort((a,b)=>(b.partos+b.abortos)-(a.partos+a.abortos)||Number(b.days||0)-Number(a.days||0)).map(r=>[...idCell(r.a),r.status,r.partos,r.abortos,r.servicios,r.last||'—',fmt(r.interval),fmt(r.days),r.due||'—']),'Los días abiertos solo se muestran con último parto fechado y estado Vacía; no se estiman fechas de concepción.');
 const e=[...m.partos,...m.abortos,...m.positive,...m.negative,...m.services].sort((a,b)=>b.e.d.localeCompare(a.e.d));
 appendTable(root,'eventos','Historial reproductivo del período',['Fecha','Arete','Finca','Lote','Categoría','Evento','Detalle'],e.map(r=>[r.e.d,...idCell(r.a),r.e.tipo,r.e.detalle||'—']));
}
function productivity(root,m,trend){
 cards(root,[['Ganancia diaria media',qty(m.avgGDP,'kg/día',3),fmt(m.growth.length)+' animales con mediciones comparables'],['Peso medio registrado',qty(m.avgWeight,'kg',1),'Último pesaje del período de '+fmt(m.weights.length)+' animales'],['Animales con pérdida de peso',fmt(m.growth.filter(x=>x.gdp<0).length),'Según primer y último pesaje del período'],['Peso medio al destete',qty(m.avgWean,'kg',1),fmt(m.destetes.filter(x=>x.peso!=null).length)+' de '+fmt(m.destetes.length)+' destetes con peso']]);
 chart(root,'Nacimientos y destetes',[['nacimientos','Nacimientos'],['destetes','Destetes']],trend,'Conteos por fecha registrada; los destetes no necesariamente pertenecen a las crías nacidas en el mismo período.');
 appendTable(root,'gdplot','Ganancia diaria por finca y lote',['Finca','Lote','Animales pesados 2+ días','Ganancia media (kg/día)'],groupBy(m.growth,r=>[farm(r.a),lot(r.a)]).map(g=>[...g.values,g.rows.length,fmt(mean(g.rows.map(r=>r.gdp)),3)]));
 appendTable(root,'gdp','Ganancia diaria por animal',['Arete','Finca','Lote','Categoría','Primer pesaje','Kg inicial','Último pesaje','Kg final','Días','kg/día'],m.growth.sort((a,b)=>b.gdp-a.gdp).map(r=>[...idCell(r.a),r.first.d,fmt(r.first.w,1),r.last.d,fmt(r.last.w,1),r.d,fmt(r.gdp,3)]),'Se calcula (último peso − primer peso) / días transcurridos. Sin 2 fechas distintas no se estima ganancia.');
 appendTable(root,'wean','Destetes del período',['Arete','Finca','Lote','Categoría','Fecha','Peso (kg)'],m.destetes.sort((a,b)=>b.d.localeCompare(a.d)).map(r=>[...idCell(r.a),r.d,fmt(r.peso,1)]));
}
function bulls(root,m){
 cards(root,[['Toros activos',fmt(m.census.filter(a=>/^toro\b/.test(key(a.categoria))).length),'Según categoría en la selección'],['Servicios registrados',fmt(m.services.length),'Servicios e inseminaciones del período'],['Servicios con diagnóstico vinculado',fmt(m.bulls.reduce((s,b)=>s+b.pos+b.neg,0)),'Primera palpación posterior al servicio'],['Servicios sin diagnóstico vinculado',fmt(m.bulls.reduce((s,b)=>s+b.undetermined,0)),'Servicios sin diagnóstico vinculado al cierre del período']]);
 const rows=m.bulls.map(b=>[b.a?btn(b.label,()=>window.abrirFichaAnimal(b.a.id),'rh-animal'):b.label,b.f,b.a?lot(b.a):'—',b.a&&active(b.a)?b.shared:'—',b.served.size,b.service,b.pos,b.neg,b.undetermined,pct(b.pos+b.neg?100*b.pos/(b.pos+b.neg):null),b.partos,b.abortos]);
 appendTable(root,'toros','Rendimiento de toros y semen',['Toro / identificación','Finca','Lote actual','Vientres en el mismo lote','Hembras servidas','Servicios','Positivos','Negativos','Sin diagnóstico','Positivos / evaluados','Partos vinculados','Abortos vinculados'],rows,'Los vientres en el mismo lote no son asignaciones confirmadas. Se vincula el último servicio registrado a la primera palpación posterior y, si es positiva, al desenlace documentado sin un servicio nuevo. No prueba paternidad. Solo servicios dentro del período y resultados hasta su fin.');
}
function mortality(root,m,trend){
 cards(root,[['Muertes registradas',fmt(m.deaths.length),'Bajas fechadas como Muerte',m.deaths.length?'warn':''],['Crías nacidas muertas',m.birthOutcomesKnown?fmt(m.stillbirths.length):'—','Resultados del parto · separados de bajas'],['Bajas sin fecha',fmt(m.outNoDate.length),'No se incluyen en conteos del período'],['Tasa de mortalidad','—','Requiere censo histórico/exposición fiable']]);
 chart(root,'Muertes por período',[['muertes','Muertes registradas']],trend,'No se utiliza el censo actual para calcular tasas históricas.');
 appendTable(root,'muertescat','Muertes por finca, lote y categoría',['Finca','Lote','Categoría','Muertes'],groupBy(m.deaths,r=>[farm(r.a),lot(r.a),cat(r.a)]).map(g=>[...g.values,g.rows.length]));
 appendTable(root,'muertes','Registro de mortalidad',['Fecha','Arete','Finca','Lote','Categoría','Motivo / observaciones'],m.deaths.sort((a,b)=>b.d.localeCompare(a.d)).map(r=>[r.d,...idCell(r.a),r.a.motivoBaja||'Sin motivo documentado']));
}
function movements(root,m,trend){
 cards(root,[['Nacimientos',fmt(m.births.length),'Fichas con origen de nacimiento'],['Compras',fmt(m.buys.length),'Fecha de compra si está registrada'],['Ventas',fmt(m.sales.length),'Salidas vendidas'],['Muertes',fmt(m.deaths.length),'Salidas por muerte'],['Traslados / otras bajas',fmt(m.transfers.length+m.otherOut.length),fmt(m.transfers.length)+' traslados · '+fmt(m.otherOut.length)+' otras'],['Saldo documentado',plus(m.balance),'Nacimientos + compras − salidas']]);
 chart(root,'Altas y bajas registradas',[['nacimientos','Nacimientos'],['compras','Compras'],['ventas','Ventas'],['muertes','Muertes'],['traslados','Traslados'],['otras','Otras bajas']],trend,'No representa el crecimiento histórico completo si faltan movimientos o traslados internos.');
 appendTable(root,'mov','Movimientos de animales',['Fecha','Movimiento','Arete','Finca','Lote','Categoría','Detalle'],m.movements.map(r=>[r.d,r.t,...idCell(r.a),r.t==='Compra'&&r.a.compraGanadoId?'Compra vinculada':r.a.motivoBaja||'—']));
}
function render(){
 const root=$('rh-content');if(!root||$('h-rend').style.display==='none'||!$('tab-hato').classList.contains('active'))return;
 if(window.hatoRendSnapshot==='error'){root.replaceChildren(panel('No se pudo consultar el hato','Comprueba la conexión o los permisos de lectura.'));$('rh-status').textContent='Datos no disponibles';return}
 if(!window.__GC_FB?.auth?.currentUser||!window.hatoRendSnapshot){root.replaceChildren(panel('Consultando el hato','Esperando los registros de inventario.'));$('rh-status').textContent='Cargando datos…';return}
 const today=window.hoyISO(),source=(window.inventarioCache||[]).filter(a=>window.registroDeFinca(a));
 const rows=controls(source,today),from=date($('rh-from').value),to=date($('rh-to').value);
 if(!from||!to||from>to||to>today){root.replaceChildren(panel('Revisa las fechas','La fecha inicial debe ser anterior o igual a la final y esta no puede superar hoy.'));$('rh-status').textContent='Período no válido';return}
 const m=analyze(rows,from,to,today,{...rules(),bullInventory:source}),trend=buckets(m,from,to);
 root.replaceChildren();
 $('rh-status').textContent=fmt(rows.length)+' fichas · '+from+' a '+to+' · Situación actual al '+today+(window.hatoRendSnapshot==='cache'?' · Datos locales':'');
 const noDate=m.outNoDate.length+m.birthNoDate.length+m.buyNoDate.length+m.weanNoDate.length;
 const notes=['Finca, lote y categoría corresponden a la ficha actual, no a una reconstrucción histórica.'];
 if(noDate)notes.push('Registros sin fecha válida: '+m.outNoDate.length+' bajas, '+m.birthNoDate.length+' nacimientos, '+m.buyNoDate.length+' compras y '+m.weanNoDate.length+' destetes; excluidos del período.');
 notes.push('Las ausencias de registro no prueban que no hayan ocurrido eventos. Las tasas sin denominador verificable se dejan sin dato.');
 $('rh-quality').textContent=notes.join(' ');
 ({Resumen:overview,Reproducción:reproduction,Productividad:productivity,Toros:bulls,Mortalidad:mortality,Movimientos:movements}[view]||overview)(root,m,trend);
}
function init(){
 if(initialized||!$('rh-nav'))return;initialized=true;
 for(const name of names){const b=btn(name,()=>{view=name;pageState={};$('rh-search').value='';for(const e of $('rh-nav').children)e.setAttribute('aria-pressed',String(e.textContent===name));render();});b.setAttribute('aria-pressed',String(name===view));$('rh-nav').append(b);}
 for(const id of ['rh-finca','rh-lote','rh-cat','rh-periodo','rh-from','rh-to'])$(id).onchange=()=>{pageState={};if(id==='rh-finca'){$('rh-lote').value='';$('rh-cat').value='';}if(id==='rh-lote')$('rh-cat').value='';render();};
 $('rh-search').oninput=()=>{pageState={};render();};
 $('rh-reset').onclick=()=>{$('rh-lote').value='';$('rh-cat').value='';$('rh-finca').value=window.fincaActual==='Global'?'':window.fincaActual;$('rh-periodo').value='365';$('rh-search').value='';pageState={};render();};
}
window.RendimientoHato={analyze,buckets,history,weights,selectedRange,refresh(){init();render();}};
if($('rh-nav'))init();else document.addEventListener('DOMContentLoaded',init,{once:true});
})();
