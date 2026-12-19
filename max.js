(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const node = (tag,text) => { const el=document.createElement(tag); if(text!=null) el.textContent=text; return el; };
    const num = (n,d=1)=>Number(n).toLocaleString('es-VE',{maximumFractionDigits:d});
    const money = n=>window.formatearMoneda(n);
    const sum = (rows,fn)=>rows.reduce((n,r)=>n+(Number(fn(r))||0),0);
    const clean = s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const today = ()=>window.hoyISO();
    const farm = x=>x.finca||'Agua Clara';
    const groups = (rows,fn)=>{
        const map=new Map();
        for(const r of rows){const key=fn(r); if(!map.has(key))map.set(key,[]);map.get(key).push(r);}
        return [...map].sort(([a],[b])=>a.localeCompare(b,'es',{numeric:true}));
    };
    function table(parent,headers,rows,empty){
        if(!rows.length){parent.append(node('p',empty));return;}
        const t=node('table'),head=t.createTHead().insertRow(),body=t.createTBody();
        for(const label of headers){const th=node('th',label);th.scope='col';head.append(th);}
        for(const row of rows){const tr=body.insertRow();for(const val of row)tr.insertCell().textContent=val;}
        parent.append(t);
    }
    const milkWeek = rows=>Array.from({length:7},(_,i)=>{
        const fecha=window.fechaMasDias(today(),i-6),day=rows.filter(r=>r.fecha===fecha);
        return {fecha,count:day.length,litros:sum(day,r=>r.litros),turnos:[...new Set(day.map(r=>r.turno||'Sin turno'))].join(', ')};
    });
    function harvest(rows){
        return groups(rows.filter(r=>r.fecha?.startsWith(today().slice(0,7)) && r.cultivo?.includes('Palma') && r.labor?.startsWith('Cosecha')),r=>farm(r)+' · '+(r.lote||'General')).map(([lote,all])=>{
            const muestras=all.map(r=>r.muestraRacimos).filter(m=>m && m.evaluados>0 && m.maduros>=0 && m.maduros<=m.evaluados);
            const n=sum(muestras,m=>m.evaluados), ripe=sum(muestras,m=>m.maduros);
            return [lote,all.length,n||'Sin muestra',n?num(ripe/n*100)+'%':'—'];
        });
    }
    function assets(rows){
        return groups(rows,r=>farm(r)+' · '+(r.equipo||'Sin equipo')).map(([equipo,all])=>{
            const sorted=[...all].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)) || b.horoFin-a.horoFin);
            const report=sorted.filter(r=>r.fecha?.startsWith(today().slice(0,7)));
            const campo=report.filter(r=>r.superficieHa>0 && r.horoFin>r.horoIni);
            const superficie=sum(campo,r=>r.superficieHa), horas=sum(campo,r=>r.horoFin-r.horoIni);
            const plan=sorted.find(r=>r.servicio!=null && r.intervalo>0);
            const lectura=Math.max(...all.map(r=>Number(r.horoFin)||0));
            const saldo=plan?Number(plan.servicio)+Number(plan.intervalo)-lectura:null;
            return {equipo,sorted,lectura,ha:superficie,cap:horas?num(superficie/horas,2)+' ha/h':'—',diesel:superficie?num(sum(campo,r=>r.gasoil)/superficie,2)+' L/ha':'—',servicio:saldo==null?'Sin intervalo registrado':saldo<=0?'Mantenimiento pendiente':num(saldo)+' h restantes'};
        });
    }
    window.campoInforme=(tipo,rows)=>{
        const box=$('campo-'+tipo);if(!box)return;box.replaceChildren();
        if(tipo==='leche'){
            const days=milkWeek(rows), medidos=days.filter(d=>d.count), max=Math.max(1,...days.map(d=>d.litros));
            const bars=node('div');bars.className='bars';bars.setAttribute('aria-hidden','true');
            for(const d of days){const bar=node('span');bar.className=d.count?'':'missing';bar.style.height=Math.max(4,100*d.litros/max)+'%';bars.append(bar);}box.append(bars);
            box.append(node('p',num(sum(days,d=>d.litros))+' L registrados · '+medidos.length+'/7 días con datos'));
            table(box,['Fecha','Turnos registrados','Litros'],days.map(d=>[d.fecha,d.turnos||'Sin registro',d.count?num(d.litros):'—']),'');
            const semana=rows.filter(r=>r.fecha>=days[0].fecha && r.fecha<=today());
            table(box,['Destino registrado','Litros en siete días','Participación'],groups(semana,r=>r.destino||'Sin destino').map(([k,items])=>{
                const total=sum(semana,r=>r.litros), litros=sum(items,r=>r.litros);
                return [k,num(litros),total?num(litros/total*100)+'%':'—'];
            }),'');
        }else if(tipo==='racion'){
            const active=rows.filter(r=>r.fechaInicio<=today()&&r.fechaFin>=today());
            table(box,['Finca y lote','Alimento','MS asignada (kg)','Costo/kg MS'],active.map(r=>{
                const kg=Number(r.sacos)*Number(r.kgSaco||40)*Number(r.materiaSecaPct)/100;
                return [farm(r)+' · '+r.lote,r.producto,kg>0?num(kg):'Falta % MS',kg>0&&r.costo!=null?money(r.costo/kg):'—'];
            }),'Sin tandas activas para este filtro.');
        }else if(tipo==='palma'){
            const agenda=groups(rows,r=>[farm(r),r.cultivo,r.lote,r.labor].join(' · ')).flatMap(([nombre,registros])=>{
                const ultima=[...registros].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)) || String(b.proximaLabor||'').localeCompare(String(a.proximaLabor||'')))[0];
                return ultima.proximaLabor?[[ultima.proximaLabor,nombre,ultima.proximaLabor<today()?'Pendiente de registrar':ultima.proximaLabor===today()?'Hoy':'Programada']]:[];
            }).sort((a,b)=>a[0].localeCompare(b[0]));
            table(box,['Fecha prevista','Finca · cultivo · lote · labor','Estado'],agenda,'Sin próximas labores programadas.');
            table(box,['Finca y lote','Cosechas','Racimos evaluados','Maduros en muestra'],harvest(rows),'Sin cosechas de palma registradas este mes.');
        }else if(tipo==='equipo'){
            const lista=assets(rows), select=$('campo-equipo-select'), previo=select.value;
            select.replaceChildren(...lista.map(d=>new Option(d.equipo,d.equipo)));
            if(lista.some(x=>x.equipo===previo))select.value=previo;
            function render(){box.replaceChildren();const item=lista.find(x=>x.equipo===select.value);if(!item){box.append(node('p','Sin equipos registrados.'));return;}
                box.append(node('p','Horómetro: '+num(item.lectura)+' h · '+item.servicio));
                table(box,['Superficie del mes','Capacidad en campo','Gasoil en campo'],[[num(item.ha)+' ha',item.cap,item.diesel]],'');
                table(box,['Últimas labores','Horómetro','Gasoil'],item.sorted.slice(0,5).map(r=>[r.fecha,num(r.horoFin)+' h',num(r.gasoil)+' L']),'');
            }
            select.onchange=render;render();
        }
    };
    function qualityFields(){const visible=$('agro-cultivo').value.includes('Palma')&&$('agro-labor').value.startsWith('Cosecha');$('campo-muestra').hidden=!visible;$('campo-muestra').disabled=!visible;}
    $('agro-cultivo').addEventListener('change',qualityFields);$('agro-labor').addEventListener('change',qualityFields);
    $('form-agronomia').addEventListener('reset',()=>queueMicrotask(qualityFields));qualityFields();
    const catalog={
        hato:['animales','Hato & Sanidad','hato','Animales por lote'],
        leche:['ordenos','Ordeños','lecheria','Producción de leche'],
        alimento:['alimentacion_lotes','Asignaciones de alimento','alimentacion','Gasto en alimentación'],
        palma:['agronomia_labores','Cosechas de palma','palma','Calidad de cosecha'],
        equipo:['operaciones_maquinaria','Registros de maquinaria','operaciones','Estado de equipos'],
        finanzas:['finanzas_movimientos','Movimientos financieros','finanzas','Resultado del mes']
    };
    const normCat = v=>clean(v).split(/\W+/).map(w=>w.length>3?w.replace(/s$/,''):w).join(' ');
    function localPlan(q){
        const t=clean(q);
        const finca=t.includes('consolidado')||t.includes('ambas fincas')||t.includes('las dos fincas')||(t.includes('agua clara')&&/\b(el )?sur\b/.test(t))||/compar[ae]|rentable/.test(t)?'Global':t.includes('agua clara')?'Agua Clara':/\b(el )?sur\b/.test(t)?'El Sur':t.includes('pruebas')?'Pruebas':'';
        let tema='otro';
        if(/\b(lote|lotes|hato|animales|vacas|maut[ea]s?|ganado|toros?|becerr[oa]s?|novillas?)\b/.test(t))tema='hato';
        if(/leche|ordeno|litros de hoy|produccion semanal|resumen semanal de produccion/.test(t))tema='leche';
        if(/alimento|alimentacion|suplement|racion/.test(t))tema='alimento';
        if(/palma|racimos|cosecha/.test(t))tema='palma';
        if(/tractor|equipo|mantenim|maquina/.test(t))tema='equipo';
        if(/finanzas|resultado del mes|saldo|rentab|ingresos|egresos|ganancia|gastos/.test(t)&&tema!=='alimento')tema='finanzas';
        if(/elimina|borra|registra|modifica|guarda|\bpor que\b/.test(t))tema='otro';
        const categorias=[...new Set(t.match(/\b(maut[ea]s?|toros?|becerr[oa]s?|novillas?|vacas?)\b/g)||[])];
        const categoria=categorias.join(' y ');
        const lote=t.match(/\b(?:en |del )lote\s+([\w -]+?)(?:\s+de (?:agua clara|el sur)|[?.!]|$)/)?.[1]||'';
        const periodo=/\bayer\b/.test(t)?'ayer':/semana|ultimos siete|ultimos 7/.test(t)?'semana':/mes pasado|mes anterior/.test(t)?'mesAnterior':/\bhoy\b/.test(t)?'hoy':'';
        return {tema,finca,categoria,lote,periodo,pendientes:/pendiente|vencido/.test(t)};
    }
    function answer(plan,rows){
        const mes=today().slice(0,7),msg=[];
        const anterior=window.fechaMasDias(mes+'-01',-1).slice(0,7);
        const inicio=plan.periodo==='ayer'?window.fechaMasDias(today(),-1):plan.periodo==='hoy'?today():plan.periodo==='semana'?window.fechaMasDias(today(),-6):plan.periodo==='mesAnterior'?anterior+'-01':mes+'-01';
        const fin=plan.periodo==='ayer'?inicio:plan.periodo==='mesAnterior'?window.fechaMasDias(mes+'-01',-1):today();
        switch(plan.tema){
        case 'hato': {
            const cats=String(plan.categoria||'').split(/\s+y\s+|\s+e\s+|[,;/]+/).map(normCat).filter(Boolean),lote=clean(plan.lote);
            const lista=rows.filter(r=>!String(r.estado||'').includes('Baja')&&(!cats.length||cats.some(cat=>normCat(r.categoria).split(' ').includes(cat)||normCat(r.categoria)===cat))&&(!lote||clean(r.lote||'General')===lote));
            msg.push(lista.length+' animales activos'+(cats.length?' · '+plan.categoria:'')+(lote?' · '+plan.lote:''));
            if(cats.length>1)for(const cat of cats)msg.push(cat.charAt(0).toUpperCase()+cat.slice(1)+': '+lista.filter(r=>normCat(r.categoria).split(' ').includes(cat)||normCat(r.categoria)===cat).length);
            for(const [label,g] of groups(lista,r=>farm(r)+' · '+(r.lote||'General'))) msg.push(label+': '+g.length+' ('+groups(g,r=>r.categoria||'Sin categoría').map(([k,a])=>k+' '+a.length).join(', ')+')');
            return ['Censo disponible',msg.join('\n')];
        }
        case 'leche': {
            if(plan.periodo||plan.finca==='Global'){const registros=rows.filter(r=>r.fecha>=inicio&&r.fecha<=fin);return [inicio+' a '+fin,'Total registrado: '+num(sum(registros,r=>r.litros))+' L\n'+groups(registros,farm).map(([f,g])=>f+': '+num(sum(g,r=>r.litros))+' L · '+new Set(g.map(r=>r.fecha)).size+' días con datos').join('\n')];}
            const d=milkWeek(rows).at(-1),inicio=window.fechaMasDias(today(),-7),prev=rows.filter(r=>r.fecha>=inicio && r.fecha<today());
            const dias=new Set(prev.map(r=>r.fecha)).size,media=dias?sum(prev,r=>r.litros)/dias:0;
            msg.push(d.count?'Hoy: '+num(d.litros)+' L · '+d.turnos:'Sin ordeño registrado hoy.');
            msg.push(dias?'Promedio previo: '+num(media)+' L/día ('+dias+'/7 días con registro).':'Sin ordeños registrados en los siete días anteriores.');
            if(d.count&&media)msg.push('Variación: '+num((d.litros/media-1)*100)+'%.');
            return [inicio+' a '+today(),msg.join('\n')];
        }
        case 'alimento':case 'finanzas': {
            const feed=plan.tema==='alimento';
            const period=rows.filter(r=>(feed?r.fechaInicio:r.fecha)>=inicio&&(feed?r.fechaInicio:r.fecha)<=fin);
            const total=g=>sum(g,r=>feed?r.costo:r.tipo==='Ingreso'?r.monto:['Egreso','Inversión'].includes(r.tipo)?-r.monto:0);
            const orden=groups(period,farm).sort((a,b)=>total(b[1])-total(a[1]));
            return [inicio+' a '+fin,(feed?'Costo de tandas iniciadas':'Resultado de movimientos (no equivale a rentabilidad contable)')+'\n'+(orden.map(([f,g])=>f+': '+money(total(g))+(feed?'':' · Ingresos: '+money(sum(g,r=>r.tipo==='Ingreso'?r.monto:0))+' · Egresos: '+money(sum(g,r=>r.tipo==='Egreso'?r.monto:0))+' · Inversión: '+money(sum(g,r=>r.tipo==='Inversión'?r.monto:0)))).join('\n')||'Sin registros en el período.')];
        }
        case 'palma':return [mes,harvest(rows).map(([l,c,n,p])=>l+': '+c+' cosechas · muestra: '+n+' · maduros: '+p).join('\n')||'Sin cosechas registradas este mes.'];
        case 'equipo':return [mes,assets(rows).filter(x=>!plan.pendientes||x.servicio==='Mantenimiento pendiente').map(x=>x.equipo+': '+num(x.lectura)+' h · '+x.servicio+' · campo: '+x.cap).join('\n')||'Sin equipos registrados.'];
        }
    }
    const dialog=$('max-dialog'),reply=$('max-reply'),input=$('max-text');
    let generation=0,recognition=null,pendingMilk=null,lastPlan=null,history=[];
    const historyBox=node('details');historyBox.append(node('summary','Historial de esta sesión'));const historyList=node('div');historyBox.append(historyList);reply.before(historyBox);historyBox.hidden=true;
    function remember(q,a){history.push([q,a]);if(history.length>20)history.shift();historyList.replaceChildren();for(const [question,answer] of history){historyList.append(node('strong',question),node('p',answer));}historyBox.hidden=false;}
    const reset=()=>{lastPlan=null;history=[];historyList.replaceChildren();historyBox.hidden=true;pendingMilk=null;generation++;recognition?.abort();recognition=null;reply.replaceChildren();input.value='';};
    window.cerrarMax=()=>{if(dialog.open)dialog.close();reset();};
    dialog.addEventListener('close',reset);
    $('max-open').onclick=()=>{
        if(!window.__GC_FB?.auth.currentUser)return;
        $('max-scope').textContent=window.fincaActual+' · '+(navigator.onLine?'Con conexión':'Sin conexión');dialog.showModal();
    };
    async function ask(question,shortcut){
        const fb=window.__GC_FB,user=fb.auth.currentUser;if(!user)return;
        pendingMilk=null;
        const token=++generation,scope=window.fincaActual;
        const active=()=>token===generation&&dialog.open&&user.uid===fb.auth.currentUser?.uid&&scope===window.fincaActual;
        if(!shortcut && /\b(usdt|bcv|euros?|tasa de cambio|tasas de cambio)\b/i.test(question)){
            reply.textContent='Consultando tasas…';
            try{const quotes=await window.consultarTasas();if(active())reply.textContent=quotes.map(window.textoTasas).join('\n');}
            catch{if(active())reply.textContent='No se pudieron consultar las tasas.';}return;
        }
        if(!shortcut && /^(?:busca|buscar|investiga|investigar|consulta en internet|web:)\b/i.test(question.trim())){reply.textContent='La búsqueda web está desactivada. Puedo consultar los registros del ERP.';return;}
        const planLocal=shortcut?{tema:shortcut,finca:'',categoria:'',lote:''}:localPlan(question);
        const follow=!shortcut&&lastPlan&&/^(?:y\s+|ahora\s+|compara|en\s+|del\s+|el\s+mes)/i.test(question.trim())&&(planLocal.tema==='otro'||planLocal.tema===lastPlan.tema)&&!/elimina|borra|registra|modifica|guarda/.test(clean(question));
        if(follow)Object.assign(planLocal,{...lastPlan,finca:planLocal.finca||lastPlan.finca,periodo:planLocal.periodo||lastPlan.periodo,categoria:planLocal.categoria||lastPlan.categoria,lote:planLocal.lote||lastPlan.lote});
        let plan=planLocal,mode='Consulta local';
        reply.textContent='Max está consultando los registros…';
        try {
            if(!active())return;
            if(planLocal.tema==='hato' && planLocal.categoria.includes(' y ')){plan={...plan,tema:'hato',categoria:planLocal.categoria};}
            if(!catalog[plan.tema]){reply.textContent='Puedo consultar el hato por lote y categoría, leche de hoy y su tendencia, gasto mensual en alimento, calidad de cosecha, equipos y finanzas del mes. Elige una consulta o precisa la pregunta.';return;}
            if(planLocal.tema==='hato' && planLocal.categoria.includes(' y ')){plan={...plan,tema:'hato',categoria:planLocal.categoria,finca:planLocal.finca||plan.finca,lote:planLocal.lote||plan.lote};}
            const target=plan.finca||scope;
            if(scope!==target && !(['Global','Agua Clara','El Sur'].includes(scope)&&['Global','Agua Clara','El Sur'].includes(target))){reply.textContent='Esta consulta corresponde a '+target+'. Selecciona esa finca en el ERP y vuelve a preguntarme.';return;}
            const [col,source,tab]=catalog[plan.tema];
            const snapshot=await fb.getDocs(fb.collection(fb.db,col));
            if(!active())return;
            let data=[];snapshot.forEach(d=>{const r={...d.data(),id:d.id};if(plan.tema==='finanzas' ? window.finLibro.belongs(r,target) : window.registroDeFinca(r,target))data.push(r);});
            if(plan.tema==='finanzas'){data=await window.movimientosDeCaja(data);if(!active())return;}
        const cache=snapshot.metadata?.fromCache||!navigator.onLine;
            const key='max-sync:'+user.uid+':'+target+':'+col;
            let last=null;try{if(!cache)localStorage.setItem(key,new Date().toISOString());last=localStorage.getItem(key);}catch{}
            plan.finca=target;
            const [period,body]=answer(plan,data);
            lastPlan={...plan,finca:target};
            reply.replaceChildren(node('strong',target+' · '+period),node('p',cache&&!data.length?'Sin registros disponibles en este dispositivo para esta consulta.':body),
                node('small',source+' · '+mode+(cache?' · Copia local':' · Consulta en línea')+(last?' · Última lectura del servidor: '+new Date(last).toLocaleString('es-VE'):'')+(snapshot.metadata?.hasPendingWrites?' · Cambios pendientes':'') ));
            remember(question,target+' · '+period+'\n'+body);
            if(plan.tema==='leche'&&plan.periodo==='semana'){const days=milkWeek(data);table(reply,['Fecha','Litros'],days.map(d=>[d.fecha,d.count?num(d.litros):'Sin registro']),'Sin datos');}
            if(plan.tema==='hato'&&target==='Global'){table(reply,['Finca','Animales activos'],['Agua Clara','El Sur'].map(f=>[f,answer({...plan,finca:f},data.filter(r=>farm(r)===f))[1].split(' animales activos')[0]]),'');}
            const btn=node('button','Ver '+source);btn.type='button';btn.onclick=()=>{dialog.close();if(scope!==target)window.setFinca(target);window.switchTab(tab);};reply.append(btn);
        }catch{if(active())reply.textContent='No pude leer los registros de esta cuenta. Comprueba la sesión o abre el módulo con conexión para preparar la copia local.';}
    }
    for(const [key,v] of Object.entries(catalog)){
        const b=node('button',v[3]);b.type='button';b.onclick=()=>ask(v[3],key);$('max-shortcuts').append(b);
    }
    $('max-question').onsubmit=e=>{e.preventDefault();if(!handleMilk(input.value))ask(input.value.trim());};
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    $('max-voice').onclick=()=>{
        if(!Speech){reply.textContent='Usa el micrófono del teclado del teléfono para dictar en el cuadro de texto.';input.focus();return;}
        recognition?.abort();recognition=new Speech();recognition.lang='es-VE';
        recognition.onresult=e=>{input.value=e.results[0][0].transcript;if(handleMilk(input.value))return;reply.textContent='Revisa el texto y elige Preguntar o Preparar borrador.';};
        recognition.onerror=()=>{if(dialog.open)reply.textContent='No se pudo usar el micrófono. Puedes escribir o usar el dictado del teclado.';};
        try{recognition.start();reply.textContent='Escuchando…';}catch{input.focus();}
    };
    const numbers = new Map();
    const units = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(' ');
    const tens = 'treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ');
    const hundreds = 'ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ');
    function numberName(n){
        if(n<30)return units[n];
        if(n<100)return tens[Math.floor(n/10)-3]+(n%10?' y '+units[n%10]:'');
        return n===100?'cien':hundreds[Math.floor(n/100)-1]+(n%100?' '+numberName(n%100):'');
    }
    for(let n=0;n<1000;n++)numbers.set(numberName(n),n);
    function quantity(text,unit){
        const match=text.match(new RegExp('\\b('+unit+')\\b'));
        if(!match)return null;
        const before=text.slice(0,match.index).trimEnd();
        const digits=before.match(/(?:^|[\s:])(\d+(?:[.,]\d+)?)$/);
        if(digits)return digits[1].replace(',','.');
        const words=before.split(/\s+/);
        for(let i=Math.max(0,words.length-7);i<words.length;i++){
            const name=words.slice(i).join(' ');
            if(numbers.has(name) && !['mil','coma','menos','punto'].includes(words[i-1]))return String(numbers.get(name));
        }
        return null;
    }
    function milkShift(text){
        if(/\b(dia completo|todo el dia|total del dia|ambos turnos)\b/.test(text))return 'Día completo';
        if(/\bmanana\b/.test(text)&&!/\btarde\b/.test(text))return 'Mañana';
        if(/\btarde\b/.test(text)&&!/\bmanana\b/.test(text))return 'Tarde';
        return '';
    }
    function finishMilk(draft,shift){
        if(draft.scope!==window.fincaActual||draft.date!==today()){pendingMilk=null;reply.textContent='Cambió la finca o la fecha. Repite el ordeño para confirmar sus datos.';return;}
        if($('lech-litros').value||$('lech-vacas').value){pendingMilk=null;reply.textContent='Hay un ordeño en edición. Termínalo o limpia sus cantidades antes de preparar otro.';return;}
        pendingMilk=null;
        dialog.close();
        if(draft.farm!==window.fincaActual)window.setFinca(draft.farm);
        window.switchTab('lecheria');window.cambiarSubtabLecheria('diario');
        $('lech-fecha').value=draft.date;$('lech-turno').value=shift;
        $('lech-litros').value=draft.liters;$('lech-vacas').value=draft.cows??'';
        $('lech-litros').focus();window.mostrarToast('Borrador de ordeño listo. Revisa los datos y pulsa Guardar.');
    }
    function handleMilk(raw,explicit=false){
        const text=clean(raw).replace(/[.!?]+$/,'').trim();
        if(pendingMilk && /^(?:(?:fue |es |turno |el turno |en |por |de |la |el )*(?:manana|tarde|dia completo|todo el dia|total del dia|ambos turnos))$/.test(text)){
            finishMilk(pendingMilk,milkShift(text));return true;
        }
        if(!explicit && (/[¿?]/.test(raw)||/\b(cuant[oa]s?|como|compara|hubo mas|fueron mas)\b/.test(text)||!/\b(salieron|produjimos|produjeron|sacamos|ordenamos|registra|anota|registre)\b/.test(text)||!/\b(litros?|leche)\b/.test(text)))return false;
        generation++;pendingMilk=null;
        const liters=quantity(text,'litros?|l'),cows=quantity(text,'vacas?');
        if(liters===null||(/\bvacas?\b/.test(text)&&(cows===null||!Number.isInteger(Number(cows))))){reply.textContent='Indica la cantidad en cifras, por ejemplo «Hoy en Agua Clara salieron 80 litros». Las vacas son opcionales.';return true;}
        if(/ayer|anoche|pasado|^\s*manana\b|\bpara manana\b|\d{4}-\d{2}|\d+\/\d+/.test(text)){reply.textContent='Este borrador es para hoy. Para otra fecha, usa el formulario de Lechería.';return true;}
        const finca=localPlan(text).finca||window.fincaActual;
        if(finca==='Global'||(finca!==window.fincaActual&&!(window.fincaActual==='Global'&&['Agua Clara','El Sur'].includes(finca)))){reply.textContent='Selecciona la finca de destino y repite el ordeño.';return true;}
        const draft={scope:window.fincaActual,farm:finca,date:today(),liters,cows};
        const shift=milkShift(text);
        if(shift){finishMilk(draft,shift);return true;}
        pendingMilk=draft;input.value='';
        reply.replaceChildren(node('strong',finca+' · '+liters+' L · '+draft.date),node('p','¿Fue en la mañana, en la tarde o es el total del día?'));
        const actions=node('div');actions.className='max-actions';
        for(const label of ['Mañana','Tarde','Día completo']){
            const button=node('button',label);button.type='button';
            button.onclick=()=>{if(pendingMilk===draft)finishMilk(draft,label);};actions.append(button);
        }
        reply.append(actions);return true;
    }
    $('max-draft').onclick=()=>handleMilk(input.value,true);
})();
