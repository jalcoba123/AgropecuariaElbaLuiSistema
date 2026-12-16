(() => {
    'use strict';
    const $=id=>document.getElementById(id),hoy=()=>window.nominaCampo.hoy(),fecha=d=>window.nominaCampo.fecha(d);
    const estados={pastoreo:'En pastoreo',descanso:'En descanso',disponible:'Disponible',programado:'Programado',sinplan:'Sin plan'};
    const color={pastoreo:'#28cc65',descanso:'#ffad33',disponible:'#45dcca',programado:'#63b5ff',sinplan:'#ced9e3'};
    const haFmt=new Intl.NumberFormat('es-VE',{maximumFractionDigits:2});
    function libre(c){
        if(!c.salida||c.descanso==null||c.descanso==='')return '';
        const t=Date.parse(c.salida+'T00:00:00Z'),n=Number(c.descanso);
        return Number.isFinite(t)&&Number.isInteger(n)&&n>=0?new Date(t+n*86400000).toISOString().slice(0,10):'';
    }
    function estado(c,d){
        if(c.entrada && c.entrada>d)return 'programado';
        if(c.salida&&c.salida<=d){const f=libre(c);return f?(d<f?'descanso':'disponible'):'sinplan';}
        return c.entrada?'pastoreo':'sinplan';
    }
    function plan(r){
        const d=hoy(),e=estado(r,d);
        if(e==='programado'){
            const c=[...(r.historialRotaciones||[])].reverse().find(c=>c.entrada && c.entrada<=d);
            if(c&&['pastoreo','descanso'].includes(estado(c,d)))return {c,e:estado(c,d),siguiente:r.entrada};
        }
        return {c:r,e,siguiente:''};
    }
    function ciclo(r){return {lote:r?.lote||'',entrada:r?.entrada||'',salida:r?.salida||'',descanso:r?.descanso??''};}
    function puntos(r){return (Array.isArray(r?.puntos)?r.puntos:[]).filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=85&&Math.abs(p.lng)<=180).map(p=>({lat:p.lat,lng:p.lng}));}
    const giro=(a,b,c)=>(b.lng-a.lng)*(c.lat-a.lat)-(b.lat-a.lat)*(c.lng-a.lng);
    function ha(ps){
        if(ps.length<3)return 0;
        const rad=Math.PI/180,m=6371008.8*rad;let doble=0;
        for(let i=1;i<ps.length-1;i++)doble+=giro(ps[0],ps[i],ps[i+1]);
        return Math.abs(doble)*m*m*Math.cos(ps.reduce((s,p)=>s+p.lat,0)*rad/ps.length)/20000;
    }
    function perimetro(ps){if(ps.length<2)return 0;return ps.reduce((sum,a,i)=>{const b=ps[(i+1)%ps.length],rad=Math.PI/180,x=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;return sum+12742017.6*Math.asin(Math.sqrt(Math.min(1,x)));},0);}
    function area(ps){const n=ha(ps);return (n>0&&n<.01?'< 0,01':haFmt.format(n))+' ha aprox.';}
    function verificar(ps){
        if(ps.length<3||new Set(ps.map(p=>p.lat+','+p.lng)).size!==ps.length)return 'Marca al menos tres esquinas distintas, sin repetir puntos.';
        const dentro=(a,b,c)=>c.lng>=Math.min(a.lng,b.lng)&&c.lng<=Math.max(a.lng,b.lng)&&c.lat>=Math.min(a.lat,b.lat)&&c.lat<=Math.max(a.lat,b.lat);
        for(let i=0;i<ps.length;i++)for(let j=i+2;j<ps.length;j++){
            if(!i&&j===ps.length-1)continue;
            const a=ps[i],b=ps[(i+1)%ps.length],c=ps[j],d=ps[(j+1)%ps.length],g=giro(a,b,c),h=giro(a,b,d),k=giro(c,d,a),l=giro(c,d,b);
            if((g*h<0&&k*l<0)||(!g&&dentro(a,b,c))||(!h&&dentro(a,b,d))||(!k&&dentro(c,d,a))||(!l&&dentro(c,d,b)))return 'Dos lados se cruzan. Mueve o quita un punto antes de guardar.';
        }
        return ha(ps)>1e-7?'':'Los límites deben encerrar una superficie.';
    }
    let leaflet;
    function cargar(){
        if(window.L)return Promise.resolve(window.L);
        if(!leaflet)leaflet=new Promise((resolve,reject)=>{
            if(!$('pot-leaflet-css')){const css=document.createElement('link');css.id='pot-leaflet-css';css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';document.head.append(css);}
            const js=document.createElement('script');js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';js.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';js.crossOrigin='anonymous';
            js.onload=()=>resolve(window.L);js.onerror=()=>{leaflet=null;js.remove();reject(Error('No se pudo cargar el mapa. Revisa la conexión.'));};document.head.append(js);
        });
        return leaflet;
    }
    window.crearPotreros=({boton,celda,vacia,destino,normal,error})=>{
        const nom=window.nominaCampo,form=$('pot-form'),rot=$('pot-rotate-form'),modal=$('pot-rotate'),select=$('pot-select');
        const msg=(id,t)=>{$(id).textContent=t;};
        let s=null,rows=[],cargado=false,sel='',editor=null,rotando=null,primera=true,enRotacion=false;
        let map,guardados,edicion,sinImagen=false,falla='';
        const elegido=()=>rows.find(x=>x.id===sel);
        const ficha=document.createElement('div');ficha.className='pot-ficha-extra';$('pot-selection').after(ficha);
        const resumen=document.createElement('div');resumen.className='pot-resumen-extra';$('pot-count').closest('.campo-kpis')?.after(resumen);if(!resumen.isConnected)$('pot-list').closest('table').parentElement.before(resumen);
        const extra=document.createElement('div');extra.className='fin-fields';extra.innerHTML='<label>Tipo de pasto<input name="pasto" maxlength="80"></label><label>Capacidad estimada (animales)<input name="capacidad" type="number" min="0" step="1"></label><label>Infraestructura y mantenimiento<textarea name="infraestructura" maxlength="500"></textarea></label>';form.querySelector('[type=submit]').parentElement.before(extra);
        function animales(r,c){return c.lote?(window.inventarioCache||[]).filter(a=>(a.finca||'Agua Clara')===r.finca&&a.lote===c.lote&&!String(a.estado||'').includes('Baja')).length:0;}
        function detalle(){ficha.replaceChildren();const r=elegido();if(!r)return;const {c,e}=plan(r),n=animales(r,c),superficie=ha(puntos(r));const dias=c.salida?Math.max(0,Math.floor((Date.parse(hoy())-Date.parse(c.salida))/86400000)):0;for(const [k,v] of [['Superficie',area(puntos(r))],['Perímetro',haFmt.format(perimetro(puntos(r)))+' m'],['Pasto',r.pasto||'Sin registrar'],['Animales del lote',String(n)],['Animales/ha',superficie>0?haFmt.format(n/superficie):'—'],['Capacidad',r.capacidad??'Sin definir'],['Descanso',e==='descanso'?dias+' de '+c.descanso+' días':estados[e]],['Infraestructura',r.infraestructura||'Sin registrar']]){const item=nom.nodo('div',null);item.append(nom.nodo('small',k),nom.nodo('strong',String(v)));ficha.append(item);}if(e==='pastoreo'&&r.capacidad>0&&n>r.capacidad)ficha.append(nom.nodo('p','Alerta: lote supera la capacidad estimada.','campo-note'));}

        const botonGPS=boton('Usar mi ubicación',ubicar,'fin-secondary');
        const agregarGPS=boton('Añadir como esquina',agregarEsquinaGPS,'fin-secondary');
        botonGPS.id='pot-gps';agregarGPS.id='pot-gps-add';agregarGPS.hidden=true;
        const avisoGPS=nom.nodo('p',null,'campo-note');
        avisoGPS.id='pot-gps-msg';avisoGPS.setAttribute('role','status');avisoGPS.setAttribute('aria-atomic','true');
        const verTodos=$('pot-fit');
        verTodos.before(botonGPS,agregarGPS);
        verTodos.parentElement.after(avisoGPS);
        let gps=null, capaGPS=null;

        function controlesGPS(){
            botonGPS.disabled=!!editor?.guardando || !!(gps && !gps.punto);
            agregarGPS.hidden=!editor || !gps?.punto;
            agregarGPS.disabled=!!editor?.guardando;
        }
        function limpiarGPS(){
            gps=null;
            capaGPS?.clearLayers();
            msg('pot-gps-msg','');controlesGPS();
        }
        function mostrarGPS(){
            if(!capaGPS || !gps?.punto)return;
            capaGPS.clearLayers();
            const opciones={pane:'potGPS',interactive:false};
            const radio=L.circle(gps.punto,{...opciones,radius:gps.precision,color:'#2563eb',weight:1,
                fillColor:'#60a5fa',fillOpacity:.18,className:'pot-gps-radio'}).addTo(capaGPS);
            L.circleMarker(gps.punto,{...opciones,radius:7,color:'#fff',weight:3,
                fillColor:'#1261bc',fillOpacity:1,className:'pot-gps-punto'}).addTo(capaGPS);
            map.invalidateSize();
            map.fitBounds(radio.getBounds(),{padding:[24,24],maxZoom:17,animate:false});
        }
        function ubicar(){
            const sesionGPS=s;
            if(!sesionGPS?.activa() || enRotacion || editor?.guardando || (gps && !gps.punto))return;
            limpiarGPS();
            const lectura=gps={punto:null};
            const vigente=()=>gps===lectura && sesionGPS.activa() && !enRotacion;
            function fallo(texto){
                if(!vigente())return;
                limpiarGPS();msg('pot-gps-msg',texto);
            }
            function recibir({coords,timestamp}){
                if(!vigente())return;
                const {latitude:lat,longitude:lng,accuracy}=coords;
                if(!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(accuracy)||accuracy<0||Math.abs(lat)>85||Math.abs(lng)>180){
                    fallo('No se obtuvo una ubicación válida para el mapa. Vuelve a intentarlo o usa las coordenadas.');return;
                }
                lectura.punto={lat,lng};lectura.precision=accuracy;
                primera=false;$('pot-position').open=false;
                const hora=Number.isFinite(timestamp)?new Date(timestamp).toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'}):'';
                msg('pot-gps-msg',(hora?'Ubicación a las '+hora:'Ubicación obtenida')+' · Precisión estimada ±'+Math.ceil(accuracy).toLocaleString('es-VE')+' m · '+lat.toFixed(5)+', '+lng.toFixed(5));
                controlesGPS();
                if(map)mostrarGPS();
                else if(falla)init(sesionGPS);
            }
            function rechazada(e){
                const mensajes={
                    1:'El acceso a la ubicación está desactivado. Permítelo para este sitio en tu navegador o usa las coordenadas.',
                    2:'El dispositivo no pudo determinar tu ubicación. Revisa que la ubicación esté activada o usa las coordenadas.',
                    3:'Se agotó el tiempo de espera. Vuelve a tocar «Usar mi ubicación» o usa las coordenadas.'
                };
                fallo(mensajes[e.code] || 'No se pudo obtener tu ubicación. Reintenta o usa las coordenadas.');
            }
            msg('pot-gps-msg','Buscando tu ubicación…');controlesGPS();
            try{
                if(!window.isSecureContext){fallo('Abre el enlace principal con HTTPS para usar tu ubicación. También puedes escribir las coordenadas.');return;}
                if(!navigator.geolocation){fallo('Este navegador no ofrece ubicación. Puedes escribir las coordenadas de la finca.');return;}
                navigator.geolocation.getCurrentPosition(recibir,rechazada,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
            }catch{fallo('No se pudo acceder a la ubicación. Revisa el permiso del navegador o usa las coordenadas.');}
        }
        function agregarEsquinaGPS(){
            if(!s?.activa() || !editor || editor.guardando || !gps?.punto)return;
            const limite=window.gcModuleSettings?.('potreros').gps;if(limite!=null&&gps.precision>limite&&!window.confirm('Precisión GPS ±'+Math.ceil(gps.precision)+' m. Supera el margen configurado. ¿Añadir de todos modos?'))return;
            const punto=gps.punto;
            if(editor.ps.some(p=>p.lat===punto.lat && p.lng===punto.lng)){
                limpiarGPS();msg('pot-gps-msg','Esa ubicación ya es una esquina. Mide la siguiente desde otro punto.');return;
            }
            agregarPunto(editor,punto);
            limpiarGPS();
            botonGPS.focus({preventScroll:true});
            msg('pot-gps-msg','Esquina '+editor.ps.length+' añadida. Toca «Usar mi ubicación» en la siguiente esquina.');
        }
        function alertaMapa(){msg('pot-map-msg',falla||(sinImagen?'La imagen satelital necesita conexión. Los límites y la rotación se pueden consultar.':cargado&&!rows.length?'Usa tu ubicación o ingresa las coordenadas de la finca para trazar el primer potrero.':''));}
        function enfocar(ps){if(map&&ps.length){map.invalidateSize();map.fitBounds(L.latLngBounds(ps),{padding:[25,25],maxZoom:17,animate:false});}}
        function iniciarVista(){if(!map||!primera||!cargado||editor||enRotacion)return;primera=false;const cfg=window.gcModuleSettings?.('potreros')||{};if(cfg.lat!=null&&cfg.lng!=null){map.setView([cfg.lat,cfg.lng],cfg.zoom??17,{animate:false});return;}const ps=rows.flatMap(puntos);if(ps.length)enfocar(ps);else{map.setView([8,-66],6,{animate:false});$('pot-position').open=true;}}
        function vista(r){
            if(r)limpiarGPS();
            enRotacion=r;$('pot-rotation-panel').hidden=!r;$('pot-map-panel').hidden=r;
            for(const [id,on] of [['pot-map-tab',!r],['pot-rotation-tab',r]]){$(id).setAttribute('aria-pressed',String(on));$(id).classList.toggle('active',on);}
            if(!r&&map)requestAnimationFrame(()=>{map.invalidateSize();iniciarVista();});
        }
        function controles(){
            controlesGPS();
            const r=elegido();$('pot-edit').disabled=!r||!!editor;$('pot-cycle').disabled=!r||!!editor;$('pot-fit').disabled=!rows.length||!!editor;
            select.disabled=!!editor;$('pot-rotation-tab').disabled=!!editor;$('pot-new').disabled=!!editor;
            detalle();const p=r?plan(r):null;msg('pot-selection',p?[r.nombre,r.finca,area(puntos(r)),estados[p.e],p.c.lote,p.siguiente?'Próxima entrada '+fecha(p.siguiente):''].filter(Boolean).join(' · '):'');
        }
        function poligonos(){
            if(!guardados)return;guardados.clearLayers();
            for(const r of rows){
                const ps=puntos(r);if(ps.length<3||editor?.base?.id===r.id)continue;
                const e=plan(r).e,activo=sel===r.id;
                const l=L.polygon(ps,{color:color[e],weight:activo?5:3,fillOpacity:activo?0.46:0.24,interactive:!editor,bubblingMouseEvents:false}).addTo(guardados);
                l.bindTooltip(nom.nodo('span',r.nombre+' · '+estados[e]));l.on('click',()=>{if(!editor)seleccionar(r.id,false);});
            }
        }
        function seleccionar(id,centrar){limpiarGPS();sel=id;select.value=id;controles();poligonos();if(centrar&&elegido())enfocar(puntos(elegido()));}
        function anotar(e){e.pasos.push({ps:e.ps.map(p=>({...p})),i:e.i});if(e.pasos.length>100)e.pasos.shift();msg('pot-edit-msg','');}
        function agregarPunto(e,punto){
            anotar(e);e.ps.push({lat:punto.lat,lng:punto.lng});e.i=e.ps.length-1;dibujar();
        }
        function datos(){
            const e=editor;if(!e)return;
            msg('pot-points',e.ps.length+(e.ps.length===1?' punto · ':' puntos · ')+area(e.ps)+(e.i>=0?' · Punto '+(e.i+1)+' seleccionado':''));
            $('pot-insert').disabled=e.i<0||e.ps.length<2;$('pot-remove').disabled=e.i<0;$('pot-undo').disabled=!e.pasos.length;
        }
        function dibujar(){
            datos();if(!edicion)return;edicion.clearLayers();const e=editor;if(!e)return;
            const l=L.polygon(e.ps,{color:'#fff',dashArray:'7 5',weight:3,fillColor:'#158477',fillOpacity:.45,interactive:false}).addTo(edicion);
            e.ps.forEach((p,i)=>{
                const mark=L.marker(p,{draggable:true,bubblingMouseEvents:false,title:'Punto '+(i+1),icon:L.divIcon({className:'pot-vertex'+(e.i===i?' selected':''),html:String(i+1),iconSize:[26,26],iconAnchor:[13,13]})}).addTo(edicion);
                mark.on('click',()=>{e.i=i;dibujar();});
                mark.on('dragstart',()=>{anotar(e);e.i=i;});
                mark.on('drag',()=>{const loc=mark.getLatLng().wrap();e.ps[i]={lat:Math.min(85,Math.max(-85,loc.lat)),lng:loc.lng};l.setLatLngs(e.ps);datos();});mark.on('dragend',dibujar);
            });
        }
        async function init(s0){
            try{
                const L=await cargar();if(s!==s0||!s0.activa())return;
                falla='';alertaMapa();
                if(!map){
                    map=L.map('pot-map',{scrollWheelZoom:false}).setView([8,-66],6);
                    const imagen=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community',maxNativeZoom:17,maxZoom:20}).addTo(map);
                    const calles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxNativeZoom:19,maxZoom:20});
                    L.control.layers({'Satélite':imagen,'Mapa de referencia':calles},null,{position:'topright',collapsed:false}).addTo(map);
                    const reintentar=L.control({position:'bottomleft'});
                    reintentar.onAdd=()=>{const b=L.DomUtil.create('button','fin-secondary');b.type='button';b.textContent='Recargar mapa';b.style.background='#fff';b.style.color='#17334a';L.DomEvent.disableClickPropagation(b);L.DomEvent.on(b,'click',()=>{if(map.hasLayer(imagen))imagen.redraw();else calles.redraw();});return b;};reintentar.addTo(map);
                    imagen.on('tileerror',()=>{if(s){sinImagen=true;alertaMapa();}});imagen.on('tileload',()=>{if(s&&sinImagen){sinImagen=false;alertaMapa();}});
                    guardados=L.layerGroup().addTo(map);edicion=L.layerGroup().addTo(map);
                    const paneGPS=map.createPane('potGPS');
                    paneGPS.style.zIndex='450';paneGPS.style.pointerEvents='none';
                    capaGPS=L.layerGroup().addTo(map);
                    map.on('click',ev=>{const e=editor,p=ev.latlng.wrap();if(e&&!e.guardando&&Math.abs(p.lat)<=85)agregarPunto(e,p);});
                }
                map.invalidateSize();poligonos();dibujar();iniciarVista();mostrarGPS();
            }catch(e){if(s===s0&&s0.activa()){falla=e.message;alertaMapa();}}
        }
        function editar(r){
            if(editor||!s)return;
            vista(false);primera=false;if(r)seleccionar(r.id,true);
            const ps=puntos(r);editor={base:r,ps,i:ps.length?0:-1,pasos:[],guardando:false};
            form.reset();form.hidden=false;form.elements.nombre.value=r?.nombre||'';for(const k of ['pasto','capacidad','infraestructura'])form.elements[k].value=r?.[k]??'';destino(form,s,r);
            $('pot-workspace').classList.add('pot-editing');msg('pot-edit-title',r?'Editar límites':'Nuevo potrero');msg('pot-edit-msg','');msg('pot-msg','');
            controles();poligonos();dibujar();if(!map)init(s);
            requestAnimationFrame(()=>{map?.invalidateSize();if(r)enfocar(ps);});form.elements.nombre.focus({preventScroll:true});
        }
        function cancelar(){
            limpiarGPS();editor=null;form.hidden=true;form.reset();$('pot-workspace').classList.remove('pot-editing');controles();poligonos();dibujar();
            if(map)requestAnimationFrame(()=>map.invalidateSize());
        }
        $('pot-new').onclick=()=>editar(null);$('pot-edit').onclick=()=>{if(elegido())editar(elegido());};
        $('pot-cancel').onclick=()=>{if(!editor?.guardando)cancelar();};
        $('pot-insert').onclick=()=>{const e=editor;if(!e||e.guardando||e.i<0||e.ps.length<2)return;anotar(e);const a=e.ps[e.i],b=e.ps[(e.i+1)%e.ps.length];e.ps.splice(++e.i,0,{lat:(a.lat+b.lat)/2,lng:(a.lng+b.lng)/2});dibujar();};
        $('pot-remove').onclick=()=>{const e=editor;if(!e||e.guardando||e.i<0)return;anotar(e);e.ps.splice(e.i,1);e.i=Math.min(e.i,e.ps.length-1);dibujar();};
        $('pot-undo').onclick=()=>{const e=editor;if(!e||e.guardando||!e.pasos.length)return;const u=e.pasos.pop();e.ps=u.ps;e.i=u.i;dibujar();};
        form.onsubmit=async ev=>{
            ev.preventDefault();const e=editor,s0=s;if(!e||e.guardando||!s0?.activa())return;
            const nombre=form.elements.nombre.value.trim(),problema=verificar(e.ps);
            if(!nombre||problema){msg('pot-edit-msg',nombre?problema:'Escribe el nombre del potrero.');return;}
            const patch={nombre,puntos:e.ps.map(p=>({...p})),pasto:form.elements.pasto.value.trim(),capacidad:form.elements.capacidad.value===''?null:Number(form.elements.capacidad.value),infraestructura:form.elements.infraestructura.value.trim()};if(!e.base)Object.assign(patch,ciclo(),{finca:form.elements.finca.value});
            const b=ev.submitter||form.querySelector('[type=submit]');e.guardando=true;b.disabled=true;controlesGPS();
            try{const r=await s0.guardar(e.base,patch);if(s0.activa()&&e===editor){cancelar();seleccionar(r.id,true);$('pot-position').open=false;msg('pot-msg','Límites del potrero guardados.');}}
            catch(err){if(s0.activa())msg('pot-edit-msg',error(err));}finally{b.disabled=false;e.guardando=false;controlesGPS();}
        };
        select.onchange=()=>seleccionar(select.value,true);
        $('pot-fit').onclick=()=>{seleccionar('',false);enfocar(rows.flatMap(puntos));};
        $('pot-locate').onsubmit=async e=>{e.preventDefault();const f=e.target,s0=s;if(!s0)return;limpiarGPS();if(!map)await init(s0);if(map&&s0.activa()){primera=false;map.invalidateSize();map.setView([Number(f.elements.lat.value),Number(f.elements.lng.value)],17);$('pot-position').open=false;}};
        $('pot-rotation-tab').onclick=()=>{if(!editor)vista(true);};$('pot-map-tab').onclick=()=>vista(false);
        function tabla(){
            const body=$('pot-list');body.replaceChildren();const q=normal($('pot-search').value),filter=$('pot-filter').value;let grazing=0,rest=0;resumen.textContent='Superficie total: '+haFmt.format(rows.reduce((a,r)=>a+ha(puntos(r)),0))+' ha · Disponibles: '+rows.filter(r=>plan(r).e==='disponible').length;
            for(const r of rows){
                const {c,e,siguiente}=plan(r);if(e==='pastoreo')grazing++;if(e==='descanso')rest++;
                if((filter&&filter!==estados[e])||(q&&!normal([r.nombre,r.finca,c.lote,r.lote].join(' ')).includes(q)))continue;
                const tr=body.insertRow(),name=celda(tr,'Potrero',null,'campo-ident');name.append(nom.nodo('strong',r.nombre),nom.nodo('small',[r.finca,area(puntos(r))].join(' · ')));
                const td=celda(tr,'Estado'),badge=nom.nodo('span',estados[e],'pot-status');badge.dataset.estado=e;td.append(badge);if(siguiente)td.append(nom.nodo('small','Próxima entrada '+fecha(siguiente)));
                celda(tr,'Lote',c.lote||'—');celda(tr,'Entrada',fecha(c.entrada));celda(tr,'Salida prevista',fecha(c.salida));celda(tr,'Disponible desde',fecha(libre(c)));
                celda(tr,'Acciones',null,'campo-acciones').append(boton('Rotación',()=>abrirRot(r),'fin-edit campo-destacado'),boton('Ver mapa',()=>{vista(false);seleccionar(r.id,true);}));
            }
            if(!body.rows.length)vacia(body,7,!cargado?'Cargando potreros…':rows.length?'Sin coincidencias.':'Sin potreros registrados en esta finca.');
            for(const [id,v] of [['pot-count',rows.length],['pot-grazing',grazing],['pot-rest',rest]])msg(id,cargado?String(v):'—');
        }
        $('pot-search').oninput=tabla;$('pot-filter').onchange=tabla;
        function rellenar(){
            if(!rotando)return;const c=ciclo(rot.elements.modo.value==='nuevo'?null:rotando);
            if(c.descanso==='')c.descanso=window.gcModuleSettings?.('potreros').descanso??'';
            for(const [k,v] of Object.entries(c))rot.elements[k].value=v;msg('pot-next-date',fecha(libre(c)));msg('pot-rotate-msg','');
        }
        function abrirRot(r){
            if(!r||!s||editor)return;rotando=r;rot.reset();rot.elements.modo.querySelector('[value=nuevo]').disabled=!Object.values(ciclo(r)).some(v=>v!==null&&v!=='');
            const input=rot.elements.lote;let dl=$('pot-lotes-finca');if(!dl){dl=document.createElement('datalist');dl.id='pot-lotes-finca';rot.append(dl);}dl.replaceChildren(...(window.lotesDeFinca?.(r.finca)||[]).map(l=>new Option(l,l)));input.setAttribute('list',dl.id);msg('pot-rotate-title','Rotación · '+r.nombre);rellenar();const box=$('pot-cycles');box.replaceChildren();
            for(const c of [...(r.historialRotaciones||[])].reverse())box.append(nom.nodo('p',[c.lote||'Sin lote',fecha(c.entrada)+' – '+fecha(c.salida),c.descanso!==''&&c.descanso!=null?c.descanso+' días de descanso':''].filter(Boolean).join(' · ')));
            if(!box.childNodes.length)box.textContent='Sin ciclos anteriores.';box.closest('details').open=false;modal.showModal();
        }
        $('pot-cycle').onclick=()=>abrirRot(elegido());rot.elements.modo.onchange=rellenar;rot.oninput=()=>msg('pot-next-date',fecha(libre({salida:rot.elements.salida.value,descanso:rot.elements.descanso.value})));
        rot.onsubmit=async ev=>{
            ev.preventDefault();const r=rotando,s0=s,b=ev.submitter||rot.querySelector('[type=submit]');if(!s0?.activa()||!r||b.disabled)return;
            const patch=ciclo(Object.fromEntries(new FormData(rot)));patch.lote=patch.lote.trim();const nuevo=rot.elements.modo.value==='nuevo';
            let aviso='';
            if(patch.salida&&(!patch.entrada||patch.salida<patch.entrada))aviso='Revisa las fechas de entrada y salida.';
            if(nuevo&&(!r.salida||!patch.entrada||patch.entrada<r.salida||(r.entrada&&patch.entrada<=r.entrada)))aviso='Completa la salida del ciclo actual y fija la siguiente entrada a partir de esa salida.';
            if(!nuevo&&patch.entrada&&r.historialRotaciones?.at(-1)?.salida>patch.entrada)aviso='La entrada coincide con un ciclo anterior.';
            if(aviso){msg('pot-rotate-msg',aviso);return;}if(nuevo)patch.historialRotaciones=[...(r.historialRotaciones||[]),ciclo(r)];
            b.disabled=true;
            try{await s0.guardar(r,patch);if(s0.activa()&&rotando===r){modal.close();msg('pot-msg','Rotación guardada.');}}
            catch(err){if(s0.activa())msg('pot-rotate-msg',error(err));}finally{b.disabled=false;}
        };
        modal.addEventListener('close',()=>{if(!modal.open)rotando=null;});
        return {
            abrir(s0){s=s0;primera=true;sinImagen=false;falla='';msg('pot-scope',s.farm==='Global'?'Consolidado':s.farm);vista(false);init(s0);},
            actualizar(lista,listo){rows=lista;cargado=listo;select.replaceChildren(new Option('Todos los potreros',''));rows.forEach(r=>select.add(new Option(r.nombre+(s?.farm==='Global'?' · '+r.finca:''),r.id)));if(!elegido())sel='';select.value=sel;controles();tabla();poligonos();alertaMapa();iniciarVista();},
            cerrar(){s=null;rows=[];cargado=false;sel='';rotando=null;cancelar();if(modal.open)modal.close();$('pot-search').value='';$('pot-filter').value='';$('pot-locate').reset();$('pot-position').open=false;$('pot-list').replaceChildren();select.replaceChildren();$('pot-cycles').replaceChildren();primera=true;if(map)map.setView([8,-66],6,{animate:false});['pot-msg','pot-map-msg','pot-edit-msg','pot-selection'].forEach(id=>msg(id,''));}
        };
    };
})();
