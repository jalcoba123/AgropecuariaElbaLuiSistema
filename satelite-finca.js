/* Copias locales por usuario y finca. Las imágenes sobreviven a cambios de versión del ERP. */
(() => {
'use strict';
const $=id=>document.getElementById('sat-'+id);
const attribution='<a href="https://source.coop/earthgenome/earthindeximagery-v7" target="_blank" rel="noopener noreferrer">Earth Genome</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · Sentinel-2 2025–26, adaptado';
const extent=b=>[[b.s,b.w],[b.n,b.e]];
const km=m=>(m/100).toLocaleString('es-VE',{maximumFractionDigits:2});
const sizeText=b=>km((b.e-b.w)*11132*Math.cos((b.n+b.s)*Math.PI/360))+' × '+km((b.n-b.s)*11060)+' km';
const resolution=r=>r.gsd?r.gsd.toLocaleString('es-VE',{maximumSignificantDigits:3})+' m/px':'10 m/px';
const fileSize=r=>r.blob.size>=1e6?(r.blob.size/1e6).toFixed(1).replace('.',',')+' MB':Math.ceil(r.blob.size/1024)+' KB';
function data(session,name,mode='get',value=null,signal){
    return new Promise((resolve,reject)=>{
        const db=indexedDB.open('gc-fondo-satelital',1);
        db.onupgradeneeded=()=>db.result.createObjectStore('mapas');
        db.onerror=()=>reject(db.error);
        db.onsuccess=()=>{
            const handle=db.result;
            if(!session.activa()||signal?.aborted){handle.close();reject(Error('Descarga cancelada.'));return}
            const tx=handle.transaction('mapas',mode==='get'?'readonly':'readwrite');
            const table=tx.objectStore('mapas'),key=[session.uid,name];
            const abort=()=>{try{tx.abort()}catch{}};
            signal?.addEventListener('abort',abort,{once:true});
            const finish=()=>{signal?.removeEventListener('abort',abort);handle.close()};
            tx.onabort=()=>{finish();reject(tx.error||Error('Descarga cancelada.'))};
            try{
                const request=mode==='put'?table.put(value,key):mode==='delete'?table.delete(key):table.get(key);
                tx.oncomplete=()=>{finish();resolve(request.result)};
            }catch(err){finish();reject(err)}
        };
    });
}
async function checkApp(repair=false){
    const sw=navigator.serviceWorker?.controller;
    if(!sw)return false;
    return new Promise(resolve=>{
        const channel=new MessageChannel();
        const done=v=>{clearTimeout(timer);channel.port1.close();resolve(v)};
        const timer=setTimeout(()=>done(false),repair?10000:2500);
        channel.port1.onmessage=e=>done(e.data?.ready===true);
        try{sw.postMessage({type:'GC_MAPA_SIN_RED',repair},[channel.port2])}catch{done(false)}
    });
}
async function decode(record){
    const url=URL.createObjectURL(record.blob);
    try{
        const img=new Image();img.src=url;await img.decode();
        if(img.naturalWidth!==record.box.width||img.naturalHeight!==record.box.height)throw Error();
        return {...record,url,img};
    }catch{URL.revokeObjectURL(url);throw Error('La copia no se puede leer. Vuelve a descargar la zona.')}
}
function release(r){if(r){r.layer?.remove();URL.revokeObjectURL(r.url)}}
function create({getMap,names,plan,network,focus,notify}){
    const saved=new Map(),details=new Map(),panel=$('panel'),button=$('open'),choice=$('zone'),farm=$('farm');
    let session=null,manual=false,local=false,busy=null,ready=false,persistent=false,waiting=false,
        storageError='',weak=false;
    const live=()=>session?.activa();
    const current=()=>saved.get(farm.value);
    const detail=()=>details.get(farm.value);
    const copies=()=>[...saved.values(),...details.values()];
    const any=()=>saved.size+details.size>0;
    const hdKey=f=>['detalle',f];
    let pending=null,preferBase=false,viewBase=false;
    const selected=()=>preferBase&&current()?current():detail()||current();
    const visibleCopies=()=>copies().filter(r=>!viewBase||!r.gsd);
    const hdHint='GeoTIFF RGB o gris de 8 bits · WGS 84, UTM WGS 84 o Web Mercator.';
    function hdText(text,warning=false){
        $('hd-msg').textContent=text;$('hd-msg').classList.toggle('sat-warning',warning);
    }
    function discard(){
        release(pending?.record);pending=null;
        $('sample').removeAttribute('src');$('file').value='';
        $('review').hidden=$('keep').hidden=$('discard').hidden=true;
        $('pick').hidden=false;hdText(hdHint);
    }

    const covers=(r,pts)=>pts.every(p=>p.lat>=r.box.s&&p.lat<=r.box.n&&p.lng>=r.box.w&&p.lng<=r.box.e);
    const outline=f=>plan(f).flat();
    function status(){
        if(!live())return;
        const map=getMap(),at=map?.getBounds();
        const out=local&&at&&!visibleCopies().some(r=>at.intersects(extent(r.box)));
        const stale=names().some(f=>{
            const records=[saved.get(f),details.get(f)].filter(Boolean);
            return records.length&&!records.some(r=>covers(r,outline(f))&&!r.partial);
        });
        let message='Descargar zona',state='';
        if(waiting)message='Buscando copia';
        else if(busy)message='Guardando…';
        else if(out){message='Ver zona';state='warn'}
        else if(local){message='Copia local';state='ok'}
        else if(stale){message='Ampliar zona';state='warn'}
        else if(any()){message=ready?'Guardado':'Revisar copia';state=ready?'ok':'warn'}
        $('label').textContent=message;button.dataset.state=state;
        button.title=local?'Mostrando la imagen guardada. Toca para ver opciones.':'Guardar mapa satelital para usarlo sin conexión';
        button.setAttribute('aria-label','Mapa sin señal · '+message);
    }
    function display(center=false){
        const map=getMap();
        if(!live()||!map)return;
        if(!manual||!saved.size)viewBase=false;
        const use=any()&&(manual||weak||!navigator.onLine);
        if(use!==local||use){local=use;network(!use)}
        for(const r of copies()){
            if(use&&(!viewBase||!r.gsd)){
                if(!r.layer)r.layer=L.imageOverlay(r.url,extent(r.box),{
                    pane:'tilePane',className:r.gsd?'sat-image sat-ortho':'sat-image',interactive:false,
                    zIndex:r.gsd?3:1,attribution:r.gsd?'Imagen propia · '+resolution(r):attribution
                });
                if(!map.hasLayer(r.layer))r.layer.addTo(map);
            }else r.layer?.remove();
        }
        if(use&&center&&!outline(farm.value).length&&selected())focus(extent(selected().box));
        status();
    }
    function connect(){
        weak=false;
        if(!navigator.onLine)manual=false;
        display();
        if(panel.open&&!busy)render();
    }
    function tileError(){
        if(!live()||!any()||local||!getMap())return;
        const at=getMap().getBounds();
        if(copies().some(r=>at.intersects(extent(r.box)))){weak=true;display()}
    }
    function returnLive(){
        if(!local)return false;
        if(!navigator.onLine){show();return true}
        manual=weak=false;display();return true;
    }
    function setText(text,warning=false){
        $('msg').textContent=text;$('msg').classList.toggle('sat-warning',warning);
    }
    function appStatus(){
        $('verify').textContent=!ready?'Imagen guardada. Para comprobar el acceso sin señal, vuelve a abrir el ERP con internet y verifica la copia.':
            persistent?'Mapa y aplicación disponibles sin señal. El navegador concedió almacenamiento persistente.':
            'Mapa y aplicación disponibles sin señal. Guarda también el PNG por si el equipo libera espacio.';
        $('verify').classList.toggle('sat-warning',!ready);
        $('check').hidden=ready||!navigator.onLine;
    }
    async function verify(repair=false){
        const start=session;
        const [ok,keep]=await Promise.all([checkApp(repair),navigator.storage?.persisted?.().catch(()=>false)]);
        if(start!==session||!live())return;
        ready=ok;persistent=!!keep;appStatus();status();
    }
    function setupOptions(){
        const f=farm.value,r=current(),points=outline(f),items=[];
        if(points.length)items.push(new Option('Finca completa y 400 m alrededor','farm'));
        if(r)items.push(new Option('Misma zona guardada','saved'));
        items.push(new Option('Área visible en el mapa','screen'));
        choice.replaceChildren(...items);
        if(r&&(!points.length||covers(r,points)))choice.value='saved';
    }
    function selectedBox(){
        const b=getMap().getBounds();
        if(choice.value==='saved'&&current())return current().box;
        return window.MosaicoFinca.area(choice.value==='farm'?outline(farm.value):[b.getSouthWest(),b.getNorthEast()],choice.value==='screen');
    }
    function render(){
        if(!live()||busy)return;
        const r=selected(),online=navigator.onLine,missing=storageError||(!getMap()?'Espera a que se abra el mapa.':'');
        $('place').textContent=farm.value;
        $('stored').hidden=!r;
        $('options').hidden=!online||!!missing;
        $('save').disabled=!online||!!missing;
        $('save').hidden=!online||!!missing;
        $('save').textContent=current()?'Actualizar satélite':r?'Guardar satélite':'Guardar zona';
        $('switch').hidden=!(current()&&detail());
        $('low').setAttribute('aria-pressed',String(!!r&&!r.gsd));
        $('high').setAttribute('aria-pressed',String(!!r?.gsd));
        $('hd').hidden=!!missing||!window.DetalleMapa;
        $('pick').textContent=detail()?'Elegir otro GeoTIFF':'Elegir GeoTIFF';
        $('remove').textContent=r?.gsd?'Quitar HD':'Quitar copia';
        $('clear').textContent=r?.gsd?'Confirmar borrado HD':'Confirmar borrado local';
        $('clear').hidden=true;$('remove').hidden=!r;
        $('auto').hidden=!local||!online;
        if(r){
            $('preview').src=r.url;
            $('kind').textContent=(r.gsd?'Imagen HD':'Satélite')+' · '+resolution(r);
            $('when').textContent=new Date(r.time).toLocaleDateString('es-VE')+' · '+sizeText(r.box)+' · '+fileSize(r);
            $('gap').hidden=!r.partial&&covers(r,outline(farm.value));
            $('gap').textContent=r.gsd?'La imagen HD cubre parte del terreno. Puedes guardar la finca completa a 10 m/px.':
                'Parte del terreno está fuera de la copia. Elige «Finca completa» para ampliarla.';
            $('show').textContent=r.gsd?'Ver imagen HD':local?'Centrar en la copia':'Ver copia sin señal';
            appStatus();
        }else $('preview').removeAttribute('src');
        if(missing){setText(missing,true);return}
        if(!online){setText(r?'Estás usando la imagen de este equipo.':'Conéctate para descargar la zona por primera vez.');return}
        try{
            const box=selectedBox();
            $('measure').textContent=sizeText(box);
            setText(choice.value==='screen'?'Comprueba que la finca esté dentro de la vista antes de guardar.':
                r?'Una actualización fallida conserva la copia anterior.':'Se guardará en este equipo. Puedes probarla antes de salir al campo.');
        }catch(err){$('save').disabled=true;$('measure').textContent='';setText(err.message,true)}
    }
    function centerCopy(){
        const r=selected(),points=outline(farm.value);
        focus(points.length&&covers(r,points)?points:extent(r.box));
    }
    function show(){
        if(!live()||waiting||busy||panel.open||!getMap())return;
        preferBase=local&&viewBase;discard();$('hd').open=false;
        setupOptions();render();panel.showModal();panel.scrollTop=0;
        if(any())verify(true);
    }
    function lock(on){
        for(const item of panel.querySelectorAll('button,select'))if(item!==$('close'))item.disabled=on;
        $('loading').hidden=!on;$('close').setAttribute('aria-label',on?'Cancelar descarga':'Cerrar');
        $('cancel').hidden=!on;$('cancel').disabled=false;
        status();
    }
    function progress(percent,text){
        $('progress').value=percent;$('progressText').textContent=text;
    }
    function abort(){
        busy?.abort();
    }
    function closePanel(){abort();discard();panel.close()}
    const errText=e=>e.name==='QuotaExceededError'?'El equipo no tiene espacio suficiente. Libera espacio y vuelve a intentarlo.':
        e.name==='SecurityError'?'Este navegador no permite guardar mapas localmente.':
        e instanceof DOMException?'No se pudo guardar la copia en el dispositivo.':e.message;
    async function download(){
        if(!live()||busy||!navigator.onLine)return;
        const start=session,f=farm.value,job=new AbortController(),signal=job.signal;
        let incoming=null,success=false,problem='';
        busy=job;lock(true);setText('');progress(2,'Preparando la zona');
        const update=(p,t)=>{if(busy===job&&start.activa()&&!signal.aborted)progress(p,t)};
        try{
            const box=selectedBox();
            navigator.storage?.persist?.().catch(()=>false);
            verify(true);
            const blob=await window.MosaicoFinca.image(box,signal,update);
            if(signal.aborted||!start.activa())return;
            update(96,'Comprobando la copia');
            const value={box,blob,time:Date.now()};
            incoming=await decode(value);
            await data(start,f,'put',value,signal);
            if(!start.activa())return;
            release(saved.get(f));saved.set(f,incoming);incoming=null;
            success=true;preferBase=true;display();verify();
        }catch(e){problem=signal.aborted?'Descarga cancelada.':errText(e);job.abort()}
        finally{
            release(incoming);
            if(busy===job){
                busy=null;lock(false);
                if(start.activa()){
                    setupOptions();render();
                    if(success){setText('Zona guardada en este equipo.');notify('Mapa de '+f+' guardado en este equipo.')}
                    else setText((problem||'Descarga cancelada.')+(current()?' Conservas la copia anterior.':''),true);
                }
            }
        }
    }
    async function removeCopy(){
        if(!live()||busy||!selected())return;
        const start=session,f=farm.value,target=selected().gsd?details:saved;
        let problem='';const job=new AbortController();busy=job;lock(true);progress(30,'Quitando la copia de este equipo');
        try{
            await data(start,target===details?hdKey(f):f,'delete',null,job.signal);
            if(!start.activa())return;
            release(target.get(f));target.delete(f);
            if(!any())manual=weak=false;
            if(!current())viewBase=false;
            discard();display();
        }catch(e){if(start.activa())problem=errText(e)}
        finally{
            if(busy===job){
                busy=null;lock(false);setupOptions();render();
                setText(problem||'Copia eliminada de este equipo. Los terrenos siguen guardados en el ERP.',!!problem);
            }
        }
    }
    // Respaldo independiente del navegador, con los límites trazados y norte arriba.
    function backup(){
        if(!live()||!selected()||busy)return;
        const start=session,f=farm.value,r=selected(),b=r.box;
        const out=document.createElement('canvas'),ctx=out.getContext('2d');
        const z=Math.min(1760/Math.max(b.width,b.height),1080/Math.min(b.width,b.height));
        const w=Math.round(b.width*z),h=Math.round(b.height*z);
        out.width=Math.max(1040,w);out.height=h+185;
        const left=(out.width-w)/2;
        ctx.fillStyle='#0b262f';ctx.fillRect(0,0,out.width,out.height);
        ctx.font='bold 39px sans-serif';ctx.fillStyle='#ecfff6';
        ctx.fillText(f,30,55,out.width-260);
        ctx.font='25px sans-serif';ctx.textAlign='right';ctx.fillText('↑  Norte',out.width-32,52);
        ctx.save();ctx.translate(left,78);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
        ctx.drawImage(r.img,0,0,w,h);
        const y=lat=>Math.asinh(Math.tan(lat*Math.PI/180)),top=y(b.n),delta=top-y(b.s);
        ctx.lineJoin='round';
        for(const ps of plan(f)){
            if(ps.length<3)continue;
            ctx.beginPath();
            for(const p of ps)ctx.lineTo((p.lng-b.w)/(b.e-b.w)*w,(top-y(p.lat))/delta*h);
            ctx.closePath();
            ctx.lineWidth=6;ctx.strokeStyle='#002d32b0';ctx.stroke();
            ctx.lineWidth=3;ctx.strokeStyle='#cfff85';ctx.stroke();
        }
        ctx.restore();
        ctx.textAlign='left';ctx.font='24px sans-serif';
        ctx.fillText(sizeText(b)+'   ·   Centro '+((b.s+b.n)/2).toFixed(5)+', '+((b.w+b.e)/2).toFixed(5)+'   ·   '+resolution(r)+' de origen',28,h+119,out.width-52);
        ctx.fillStyle='#b4d5cf';ctx.font='19px sans-serif';
        ctx.fillText(r.gsd?'Imagen georreferenciada propia · Vista de referencia con límites del ERP':'Earth Genome · Earth Index V7 · Sentinel-2 2025–26, adaptado · CC BY 4.0 · creativecommons.org/licenses/by/4.0',28,h+157,out.width-56);
        out.toBlob(blob=>{
            if(!start.activa()||(r.gsd?details:saved).get(f)!==r)return;
            if(!blob){setText('No se pudo preparar el PNG.',true);return}
            const link=document.createElement('a');link.download='Mapa_'+f.replaceAll(' ','_')+(r.gsd?'_HD':'')+'.png';
            link.href=URL.createObjectURL(blob);panel.append(link);link.click();link.remove();
            setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        },'image/png');
    }
    async function prepareHD(file){
        if(!live()||busy||!file)return;
        discard();
        const start=session,f=farm.value,job=new AbortController(),signal=job.signal;
        const update=(p,t)=>{if(busy===job&&start.activa()&&!signal.aborted)progress(p,t)};
        let problem='',record;
        busy=job;lock(true);setText('');$('hd').open=true;
        $('loading').scrollIntoView({block:'nearest'});
        try{
            const paths=outline(f);
            const value=await window.DetalleMapa.importFile(file,paths,signal,update);
            if(!start.activa()||signal.aborted)return;
            update(96,'Verificando la imagen');
            record=await decode(value);
            if(!start.activa()||signal.aborted)return;
            pending={record,value,f};record=null;
            $('sample').src=pending.record.url;
            $('scale').textContent='≈ '+resolution(value)+(value.reduced?' · adaptada':'');
            $('dims').textContent=sizeText(value.box)+' · '+fileSize(value);
            $('caution').textContent=(value.partial?'Cobertura parcial. ':paths.length?'':'Comprueba la ubicación al abrir la imagen. ')+
                (detail()?'Reemplazará la imagen HD de '+f+'.':'Guardar en '+f+' en este equipo.');
            $('review').hidden=$('keep').hidden=$('discard').hidden=false;
            $('pick').hidden=true;$('keep').textContent=detail()?'Reemplazar HD':'Guardar HD';
        }catch(e){problem=signal.aborted?'Importación cancelada.':errText(e)}
        finally{
            release(record);
            if(busy===job){
                busy=null;lock(false);
                if(start.activa()){
                    render();hdText(problem||(pending?'La descarga satelital se conserva.':'Importación cancelada.'),!!problem);
                    if(panel.open)$('hd').scrollIntoView({block:'nearest'});
                }
            }
        }
    }
    async function keepHD(){
        if(!live()||busy||!pending||pending.f!==farm.value)return;
        const start=session,{record,f,value}=pending,job=new AbortController();
        busy=job;lock(true);progress(97,'Guardando la imagen HD');
        let problem='';
        try{
            navigator.storage?.persist?.().catch(()=>false);
            await data(start,hdKey(f),'put',value,job.signal);
            if(!start.activa())return;
            release(details.get(f));details.set(f,record);pending=null;
            preferBase=viewBase=false;
            discard();$('hd').open=false;display();verify(true);
        }catch(e){problem=errText(e)}
        finally{
            if(busy===job){
                busy=null;lock(false);
                if(start.activa()){
                    setupOptions();render();
                    if(problem)hdText(problem,true);
                    else{panel.scrollTop=0;setText('Imagen HD guardada en este equipo.');notify('Imagen HD de '+f+' guardada.')}
                }
            }
        }
    }
    function select(){discard();preferBase=false;$('hd').open=false;setupOptions();render()}
    $('pick').onclick=()=>{if(live()&&!busy)$('file').click()};
    $('file').onchange=()=>prepareHD($('file').files[0]);
    $('keep').onclick=keepHD;$('discard').onclick=discard;
    $('low').onclick=()=>{preferBase=true;render()};
    $('high').onclick=()=>{preferBase=false;render()};
    panel.addEventListener('close',discard);
    button.onclick=show;farm.onchange=select;choice.onchange=render;
    $('close').onclick=closePanel;$('cancel').onclick=abort;panel.oncancel=abort;
    $('save').onclick=download;$('png').onclick=backup;
    $('check').onclick=()=>verify(true);
    $('show').onclick=()=>{
        if(!live()||!selected()||busy)return;
        manual=true;viewBase=!selected().gsd&&!!detail();panel.close();display();centerCopy();
    };
    $('auto').onclick=()=>{panel.close();returnLive()};
    $('remove').onclick=()=>{$('remove').hidden=true;$('clear').hidden=false};
    $('clear').onclick=removeCopy;
    window.addEventListener('online',connect);
    window.addEventListener('offline',connect);
    navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(live()&&any())verify()});
    async function open(start){
        if(!start.activa()||session===start)return;
        session=start;waiting=true;button.hidden=false;button.disabled=true;
        getMap().on('moveend',status);
        farm.replaceChildren(...names().map(f=>new Option(f,f)));$('chooser').hidden=names().length<2;
        status();
        await Promise.all(names().flatMap(name=>[saved,details].map(async target=>{
            try{
                const record=await data(start,target===details?hdKey(name):name);
                if(!record||!start.activa())return;
                const decoded=await decode(record);
                if(!start.activa()){release(decoded);return}
                target.set(name,decoded);
            }catch(e){
                if(start.activa())storageError=e.name==='Error'?'':'Este navegador no permite abrir las copias. Revisa el espacio y los permisos.';
            }
        })));
        if(!start.activa())return;
        waiting=false;button.disabled=false;
        if(any()){
            farm.value=names().find(f=>details.has(f)||saved.has(f));
            verify();
        }
        display(true);
    }
    function close(){
        abort();busy=null;lock(false);panel.close();
        session=null;button.hidden=true;getMap()?.off('moveend',status);
        $('preview').removeAttribute('src');$('when').textContent=$('place').textContent='';
        farm.replaceChildren();choice.replaceChildren();setText('');
        discard();preferBase=viewBase=false;
        saved.forEach(release);saved.clear();details.forEach(release);details.clear();
        if(local)network(true);
        local=manual=weak=ready=persistent=waiting=false;storageError='';
    }
    return {open,close,status,tileError,returnLive,using:()=>local,isOpen:()=>panel.open};
}
window.SateliteFinca={create};
})();
