/* Recorta una zona de la ortoimagen global Earth Index V7, sin un servidor intermedio.
   https://source.coop/earthgenome/earthindeximagery-v7 · CC BY 4.0 · Copernicus Sentinel-2.
   Sólo se consulta TCI (RGB, GeoTIFF UTM de 10 m). No se almacenan teselas de Esri ni de OSM. */
(() => {
'use strict';
const ROOT='https://data.source.coop/earthgenome/earthindeximagery-v7/';
const CYCLE='_2025-08-16_2026-08-16/TCI.tif';
const {floor,cos,sin,tan,atan,sinh,asinh,round,sqrt,PI,max,min}=Math,rad=PI/180;
const bands='CDEFGHJKLMNPQRSTUVWX', alphabet='ABCDEFGHJKLMNPQRSTUV';
const limit=1600;
function area(points,viewport=false){
    if(!points.length)throw Error('Acerca el mapa a tu finca o marca su perímetro.');
    let s=90,w=180,n=-90,e=-180;
    for(const p of points){
        if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))throw Error('Revisa las coordenadas.');
        s=min(s,p.lat);w=min(w,p.lng);n=max(n,p.lat);e=max(e,p.lng);
    }
    const scale=111320*cos(rad*(n+s)/2);
    const marginX=max(viewport?0:400,(1400-(e-w)*scale)/2)/scale;
    const marginY=max(viewport?0:400,(1400-(n-s)*110600)/2)/110600;
    s-=marginY;n+=marginY;w-=marginX;e+=marginX;
    const width=Math.ceil((e-w)*scale/10),height=Math.ceil((n-s)*110600/10);
    if(width>limit||height>limit)throw Error('Acerca el mapa a la finca. La descarga admite hasta 16 km por lado.');
    if(s< -60||n>70||w< -180||e>180||s>=n||w>=e)throw Error('Zona fuera del mosaico disponible.');
    return {s,w,n,e,width,height};
}
// WGS84 -> UTM (serie del meridiano central). El recorte final se remuestrea a Web Mercator para Leaflet.
function utm(lat,lng,z){
    const a=6378137,e=.0066943799901413165,ep=e/(1-e),p=lat*rad,c=cos(p),t=tan(p);
    const N=a/sqrt(1-e*sin(p)**2),A=(lng-(6*z-183))*rad*c,T=t*t,C=ep*c*c;
    const M=a*((1-e/4-3*e**2/64-5*e**3/256)*p
      -(3*e/8+3*e**2/32+45*e**3/1024)*sin(2*p)
      +(15*e**2/256+45*e**3/1024)*sin(4*p)-35*e**3/3072*sin(6*p));
    const x=500000+.9996*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120);
    const y=(lat<0?10000000:0)+.9996*(M+N*t*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+
      (61-58*T+T*T+600*C-330*ep)*A**6/720));
    return [x,y];
}
function project(b,zone){
    const {width,height,n,s,e,w}=b,top=asinh(tan(n*rad)),bottom=asinh(tan(s*rad));
    const zones=new Map(),length=width*height;
    const east=new Float32Array(length),north=new Float32Array(length),indices=new Uint8Array(length);
    const lng=x=>w+(x+.5)*(e-w)/width;
    for(let j=0;j<height;j++){
        const lat=atan(sinh(top+(bottom-top)*(j+.5)/height))/rad;
        for(let i=0;i<width;){
            const z=zone||floor((lng(i)+180)/6)+1;
            let end=min(i+31,width-1);
            while(!zone&&end>i&&lng(end)>=z*6-180)end--;
            const [x0,y0]=utm(lat,lng(i),z),[x1,y1]=utm(lat,lng(end),z);
            for(let col=i;col<=end;col++){
                const f=(col-i)/max(1,end-i),x=x0+f*(x1-x0),y=y0+f*(y1-y0);
                const a=floor(x/100000),r=floor(y/100000);
                const k=(lat<0?-1:1)*(z*10000+a*100+r+1);
                let cell=zones.get(k);
                if(!cell){
                    if(a<1||a>8)throw noData();
                    const id=String(z).padStart(2,'0'),square=['ABCDEFGH','JKLMNPQR','STUVWXYZ'][(z-1)%3][a-1]+alphabet[(r+(z%2?0:5))%20];
                    const center=lat+((r+.5)*100000-y)/110600;
                    const names=[...new Set([center,lat,center-.68,center+.68].map(v=>id+bands[floor((v+80)/8)]+square))];
                    cell={names,index:zones.size,epsg:(lat<0?32700:32600)+z,blocks:new Map()};
                    zones.set(k,cell);
                }
                const at=j*width+col;east[at]=x;north[at]=y;indices[at]=cell.index;
            }
            i=end+1;
        }
    }
    return {cells:[...zones.values()],east,north,indices};
}
const invalid=()=>Error('El formato del mosaico cambió. No se sustituyó la imagen.');
const noData=()=>Object.assign(Error('Faltan imágenes en esta zona. Prueba con una vista más pequeña.'),{noCoverage:true});
async function part(url,offset,size,signal){
    const ac=new AbortController(),stop=()=>ac.abort();
    if(signal.aborted)throw Error('Descarga cancelada.');
    signal.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(stop,24000);
    try{
        const end=offset+size-1;
        const result=await fetch(url,{headers:{Range:'bytes='+offset+'-'+end},credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal,cache:'no-store'});
        if(result.status===404){ac.abort();return null}
        if(result.status!==206||!result.headers.get('Content-Range')?.startsWith('bytes '+offset+'-'+end+'/')){
            ac.abort();throw Error('El servidor no entregó el recorte solicitado. Reintenta con conexión estable.');
        }
        const bytes=await result.arrayBuffer();
        if(bytes.byteLength!==size)throw Error('La descarga llegó incompleta. Vuelve a intentarlo.');
        return bytes;
    }catch(err){
        if(signal.aborted)throw Error('Descarga cancelada.');
        if(err.name==='AbortError'||err instanceof TypeError)throw Error('Se interrumpió la conexión con el satélite. Intenta de nuevo.');
        throw err;
    }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
}
async function header(cell,signal){
    for(const name of cell.names){
        const url=ROOT+name+CYCLE,raw=await part(url,0,16384,signal);
        if(!raw)continue;
        const d=new DataView(raw),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
        if(u32(0)!==0x002a4949)throw invalid();
        const p=u32(4),count=u16(p),tags=new Map();
        if(count>128)throw invalid();
        for(let i=0;i<count;i++){const a=p+2+i*12;tags.set(u16(a),a)}
        function tag(k,num=0){
            const i=tags.get(k);if(!i)throw invalid();
            const type=u16(i+2),length=u32(i+4),step=({3:2,4:4,12:8})[type];
            if(!step||num>=length)throw invalid();
            const o=(step*length>4?u32(i+8):i+8)+num*step;
            return type===3?u16(o):type===4?u32(o):d.getFloat64(o,true);
        }
        if(tag(256)!==10980||tag(257)!==10980||tag(277)!==3||tag(259)!==8||tag(262)!==2||
           tag(284)!==1||tag(317)!==1||tag(322)!==512||tag(323)!==512||tag(33550)!==10||tag(33550,1)!==10||
           [0,1,2].some(k=>tag(258,k)!==8||tag(33922,k)!==0))throw invalid();
        let crs;
        for(let i=1;i<=tag(34735,3);i++)if(tag(34735,i*4)===3072)crs=tag(34735,i*4+3);
        if(crs!==cell.epsg)continue;
        Object.assign(cell,{url,tag,x:tag(33922,3),y:tag(33922,4)});
        return;
    }
    throw noData();
}
async function inflate(block,signal){
    const data=await part(block.url,block.start,block.size,signal);
    if(!data)throw noData();
    const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const rgb=new Uint8Array(512*512*3);
    let n=0;
    for(;;){
        const {value,done}=await reader.read();if(done)break;
        if(n+value.length>rgb.length){await reader.cancel();throw invalid()}
        rgb.set(value,n);n+=value.length;
    }
    if(n!==rgb.length)throw invalid();
    return rgb;
}
async function crop(b,signal,progress,zone){
    if(!window.DecompressionStream)throw Error('Actualiza el navegador para poder preparar imágenes sin señal.');
    const {cells,east,north,indices}=project(b,zone);
    progress(5,'Localizando el mosaico');
    await Promise.all(cells.map(c=>header(c,signal)));
    const jobs=[],pixels=new Uint32Array(indices.length);
    for(let i=0;i<indices.length;i++){
        const cell=cells[indices[i]],x=floor((east[i]-cell.x)/10),y=floor((cell.y-north[i])/10);
        if(x<0||y<0||x>=10980||y>=10980)throw noData();
        const id=floor(y/512)*22+floor(x/512);
        if(!cell.blocks.has(id)){
            const start=cell.tag(324,id),size=cell.tag(325,id);
            if(size<1||size>820000||!start||jobs.length>=30)throw invalid();
            cell.blocks.set(id,jobs.length);
            jobs.push({url:cell.url,start,size});
        }
        indices[i]=cell.blocks.get(id);pixels[i]=((y%512)*512+x%512)*3;
    }
    let done=0;
    const size=jobs.reduce((a,j)=>a+j.size,0);
    const status=()=>progress(12+round(done/jobs.length*76),'Descargando '+(size/1e6).toFixed(1).replace('.',',')+' MB · '+done+' de '+jobs.length);
    status();
    for(let i=0;i<jobs.length;i+=3){
        await Promise.all(jobs.slice(i,i+3).map(async j=>{j.rgb=await inflate(j,signal);done++;status()}));
    }
    progress(91,'Ajustando la imagen al mapa');
    const canvas=document.createElement('canvas');canvas.width=b.width;canvas.height=b.height;
    const ctx=canvas.getContext('2d'),out=ctx.createImageData(b.width,b.height);
    let empty=0;
    for(let i=0;i<indices.length;i++){
        const rgb=jobs[indices[i]].rgb,p=pixels[i],o=i*4;
        if(!(rgb[p]|rgb[p+1]|rgb[p+2])){empty++;continue}
        out.data[o]=rgb[p];out.data[o+1]=rgb[p+1];out.data[o+2]=rgb[p+2];out.data[o+3]=255;
    }
    if(empty>indices.length*.002)throw noData();
    // Levantar las sombras del compuesto anual sin recortar el cielo ni las altas luces.
    const curve=Uint8ClampedArray.from({length:256},(_,i)=>255*(i/255)**.75);
    for(let o=0;o<out.data.length;o+=4)for(let c=0;c<3;c++)out.data[o+c]=curve[out.data[o+c]];
    // Contraste local de luminancia a la escala original, sin inventar píxeles ni bordes
    // alrededor de huecos sin datos. Se limita la corrección para evitar halos.
    const light=new Uint8Array(indices.length),stride=b.width,px=out.data;
    for(let i=0;i<light.length;i++){
        const o=i*4;
        light[i]=(54*px[o]+183*px[o+1]+19*px[o+2])>>8;
    }
    for(let row=1;row<b.height-1;row++)for(let col=1;col<stride-1;col++){
        const i=row*stride+col,o=i*4;
        if(!px[o+3]||!px[o-1]||!px[o+7]||!px[o+3-4*stride]||!px[o+3+4*stride])continue;
        const mean=(light[i-1]+light[i+1]+light[i-stride]+light[i+stride])*.25;
        const gain=max(-10,min(10,(light[i]-mean)*.55));
        for(let c=0;c<3;c++)px[o+c]+=gain;
    }
    ctx.putImageData(out,0,0);
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!blob?.size)throw Error('No se pudo preparar la imagen en este equipo.');
    return blob;
}
async function image(b,signal,progress){
    try{return await crop(b,signal,progress)}
    catch(err){
        // A ambos lados de un límite UTM puede haber cobertura sólo en el huso contiguo.
        const lon=(b.e+b.w)/2,border=round(lon/6)*6;
        if(!err.noCoverage||signal.aborted||Math.abs(lon-border)>.6)throw err;
        const zones=b.w<border&&b.e>border?[30,31]:[lon>=border?30:31];
        for(const zone of zones){
            try{return await crop(b,signal,progress,border/6+zone)}
            catch(missing){if(!missing.noCoverage||signal.aborted)throw missing}
        }
        throw err;
    }
}
window.MosaicoFinca={area,image,utm};
})();
