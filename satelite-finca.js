/* Copias locales por usuario y finca. Las imágenes sobreviven a cambios de versión del ERP. */
(() => {
'use strict';
const $=id=>document.getElementById('sat-'+id);
const attribution='<a href="https://source.coop/earthgenome/earthindeximagery-v7" target="_blank" rel="noopener noreferrer">Earth Genome</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · Sentinel-2 2025–26, adaptado';
const extent=b=>[[b.s,b.w],[b.n,b.e]];
const km=m=>(m/100).toLocaleString('es-VE',{maximumFractionDigits:2});
const sizeText=b=>km(b.width)+' × '+km(b.height)+' km';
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
    const saved=new Map(),panel=$('panel'),button=$('open'),choice=$('zone'),farm=$('farm');
    let session=null,manual=false,local=false,busy=null,ready=false,persistent=false,waiting=false,
        storageError='',weak=false;
    const live=()=>session?.activa();
    const current=()=>saved.get(farm.value);

    const covers=(r,pts)=>pts.every(p=>p.lat>=r.box.s&&p.lat<=r.box.n&&p.lng>=r.box.w&&p.lng<=r.box.e);
    const outline=f=>plan(f).flat();
    function status(){
        if(!live())return;
        const map=getMap(),at=map?.getBounds();
        const out=local&&at&&![...saved.values()].some(r=>at.intersects(extent(r.box)));
        const stale=[...saved].some(([f,r])=>!covers(r,outline(f)));
        let message='Descargar zona',state='';
        if(waiting)message='Buscando copia';
        else if(busy)message='Guardando…';
        else if(out){message='Ver zona';state='warn'}
        else if(local){message='Copia local';state='ok'}
        else if(stale){message='Ampliar zona';state='warn'}
        else if(saved.size){message=ready?'Guardado':'Revisar copia';state=ready?'ok':'warn'}
        $('label').textContent=message;button.dataset.state=state;
        button.title=local?'Mostrando la imagen guardada. Toca para ver opciones.':'Guardar mapa satelital para usarlo sin conexión';
        button.setAttribute('aria-label','Mapa sin señal · '+message);
    }
    function display(center=false){
        const map=getMap();
        if(!live()||!map)return;
        const use=saved.size>0&&(manual||weak||!navigator.onLine);
        if(use!==local||use){local=use;network(!use)}
        for(const r of saved.values()){
            if(use){
                if(!r.layer)r.layer=L.imageOverlay(r.url,extent(r.box),{
                    pane:'tilePane',className:'sat-image',interactive:false,attribution
                });
                if(!map.hasLayer(r.layer))r.layer.addTo(map);
            }else r.layer?.remove();
        }
        if(use&&center&&!outline(farm.value).length&&current())focus(extent(current().box));
        status();
    }
    function connect(){
        weak=false;
        if(!navigator.onLine)manual=false;
        display();
        if(panel.open&&!busy)render();
    }
    function tileError(){
        if(!live()||!saved.size||local||!getMap())return;
        const at=getMap().getBounds();
        if([...saved.values()].some(r=>at.intersects(extent(r.box)))){weak=true;display()}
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
        const r=current(),online=navigator.onLine,missing=storageError||(!getMap()?'Espera a que se abra el mapa.':'');
        $('place').textContent=farm.value;
        $('stored').hidden=!r;
        $('options').hidden=!online||!!missing;
        $('save').disabled=!online||!!missing;
        $('save').hidden=!online||!!missing;
        $('save').textContent=r?'Actualizar copia':'Guardar zona';
        $('clear').hidden=true;$('remove').hidden=!r;
        $('auto').hidden=!local||!online;
        if(r){
            $('preview').src=r.url;
            $('when').textContent='Guardado el '+new Date(r.time).toLocaleDateString('es-VE')+' · '+sizeText(r.box)+' · '+Math.ceil(r.blob.size/1024)+' KB';
            $('gap').hidden=covers(r,outline(farm.value));
            $('show').textContent=local?'Centrar en la copia':'Ver copia sin señal';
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
        const r=current(),points=outline(farm.value);
        focus(points.length&&covers(r,points)?points:extent(r.box));
    }
    function show(){
        if(!live()||waiting||panel.open||!getMap())return;
        setupOptions();render();panel.showModal();
        if(saved.size)verify(true);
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
    function closePanel(){abort();panel.close()}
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
            success=true;display();verify();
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
        if(!live()||busy||!current())return;
        const start=session,f=farm.value;
        $('clear').disabled=true;
        try{
            await data(start,f,'delete');
            if(!start.activa())return;
            release(saved.get(f));saved.delete(f);
            if(!saved.size)manual=weak=false;
            display();setupOptions();render();setText('Copia eliminada de este equipo. Los terrenos siguen guardados en el ERP.');
        }catch(e){if(start.activa())setText(errText(e),true)}
        finally{$('clear').disabled=false}
    }
    // Respaldo independiente del navegador, con los límites trazados y norte arriba.
    function backup(){
        if(!live()||!current()||busy)return;
        const start=session,f=farm.value,r=current(),b=r.box;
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
        ctx.fillText(sizeText(b)+'   ·   Centro '+((b.s+b.n)/2).toFixed(5)+', '+((b.w+b.e)/2).toFixed(5)+'   ·   10 m/px de origen',28,h+119,out.width-52);
        ctx.fillStyle='#b4d5cf';ctx.font='19px sans-serif';
        ctx.fillText('Earth Genome · Earth Index V7 · Sentinel-2 2025–26, adaptado · CC BY 4.0 · creativecommons.org/licenses/by/4.0',28,h+157,out.width-56);
        out.toBlob(blob=>{
            if(!start.activa()||saved.get(f)!==r)return;
            if(!blob){setText('No se pudo preparar el PNG.',true);return}
            const link=document.createElement('a');link.download='Mapa_'+f.replaceAll(' ','_')+'.png';
            link.href=URL.createObjectURL(blob);panel.append(link);link.click();link.remove();
            setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        },'image/png');
    }
    function select(){setupOptions();render()}
    button.onclick=show;farm.onchange=select;choice.onchange=render;
    $('close').onclick=closePanel;$('cancel').onclick=abort;panel.oncancel=abort;
    $('save').onclick=download;$('png').onclick=backup;
    $('check').onclick=()=>verify(true);
    $('show').onclick=()=>{
        if(!live()||!current()||busy)return;
        manual=true;panel.close();display();centerCopy();
    };
    $('auto').onclick=()=>{panel.close();returnLive()};
    $('remove').onclick=()=>{$('remove').hidden=true;$('clear').hidden=false};
    $('clear').onclick=removeCopy;
    window.addEventListener('online',connect);
    window.addEventListener('offline',connect);
    navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(live()&&saved.size)verify()});
    async function open(start){
        if(!start.activa()||session===start)return;
        session=start;waiting=true;button.hidden=false;button.disabled=true;
        getMap().on('moveend',status);
        farm.replaceChildren(...names().map(f=>new Option(f,f)));$('chooser').hidden=names().length<2;
        status();
        await Promise.all(names().map(async name=>{
            try{
                const record=await data(start,name);
                if(!record||!start.activa())return;
                const decoded=await decode(record);
                if(!start.activa()){release(decoded);return}
                saved.set(name,decoded);
            }catch(e){
                if(start.activa())storageError=e.name==='Error'?'':'Este navegador no permite abrir las copias. Revisa el espacio y los permisos.';
            }
        }));
        if(!start.activa())return;
        waiting=false;button.disabled=false;
        if(saved.size){
            farm.value=saved.keys().next().value;
            verify();
        }
        display(true);
    }
    function close(){
        abort();busy=null;lock(false);panel.close();
        session=null;button.hidden=true;getMap()?.off('moveend',status);
        $('preview').removeAttribute('src');$('when').textContent=$('place').textContent='';
        farm.replaceChildren();choice.replaceChildren();setText('');
        saved.forEach(release);saved.clear();
        if(local)network(true);
        local=manual=weak=ready=persistent=waiting=false;storageError='';
    }
    return {open,close,status,tileError,returnLive,using:()=>local,isOpen:()=>panel.open};
}
window.SateliteFinca={create};
})();
