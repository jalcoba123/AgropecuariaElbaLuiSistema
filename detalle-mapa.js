/* Fondo del mapa de potreros. Las teselas de Esri se consultan sólo para la vista en línea. */
(() => {
'use strict';
function layer(L){
    const source='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
    const Imagery=L.GridLayer.extend({
        createTile(c,done){
            const tile=document.createElement('div'),img=new Image();
            tile.style.overflow='hidden';
            img.alt='';img.draggable=false;
            img.style.cssText='position:absolute;max-width:none!important;max-height:none!important';
            tile.append(img);
            function request(z){
                const n=2**(c.z-z),x=Math.floor(c.x/n),y=Math.floor(c.y/n);
                img.style.width=img.style.height=100*n+'%';
                img.style.left=-100*(c.x-x*n)+'%';img.style.top=-100*(c.y-y*n)+'%';
                img.onload=()=>{
                    tile.dataset.level=String(z);
                    done(null,tile);
                };
                // Cada hijo muestra únicamente su cuadrante del padre. Un hueco de cobertura
                // a gran escala no equivale a perder la conexión en toda la finca.
                img.onerror=()=>z>16?request(z-1):done(Error('Imagen no disponible'),tile);
                img.src=source+z+'/'+y+'/'+x+(z>=17?'?blankTile=false':'');
            }
            request(c.z);
            return tile;
        }
    });
    const grid=new Imagery({
        maxNativeZoom:19,maxZoom:20,keepBuffer:2,className:'pt-satelite',
        attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community'
    });
    grid.on('tileunload',({tile})=>{
        const img=tile.firstChild;
        if(img){img.onload=img.onerror=null;img.removeAttribute('src')}
    });
    return grid;
}

// El lector se carga al elegir un archivo. Las copias guardadas son PNG y no dependen del lector.
function reader(signal){
    if(window.GeoTIFF?.fromBlob)return Promise.resolve(window.GeoTIFF);
    return new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        const stop=()=>finish(false);
        function finish(ok){
            clearTimeout(timer);signal.removeEventListener('abort',stop);script.remove();
            if(ok&&window.GeoTIFF?.fromBlob)resolve(window.GeoTIFF);
            else reject(Error('Conéctate a internet para cargar el lector de GeoTIFF e inténtalo de nuevo.'));
        }
        const timer=setTimeout(stop,18000);
        signal.addEventListener('abort',stop,{once:true});
        script.onload=()=>finish(true);script.onerror=stop;
        script.src='https://cdn.jsdelivr.net/npm/geotiff@3.0.5/dist-browser/geotiff.js';
        script.integrity='sha384-QchpYxK+DqZYCChtK4SebrECTZEIQ0ahLhme9vwraN6KNxOGwtS66BG72wo1HQDN';
        script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';
        document.head.append(script);
    });
}

const rad=Math.PI/180;
const north=lat=>Math.asinh(Math.tan(lat*rad));
const latitude=y=>Math.atan(Math.sinh(y))/rad;
function projection(code){
    if(code===4326)return {forward:(lat,lng)=>[lng,lat],invert:(x,y)=>[y,x]};
    if(code===3857)return {
        forward:(lat,lng)=>[lng*rad*6378137,north(lat)*6378137],
        invert:(x,y)=>[latitude(y/6378137),x/6378137/rad]
    };
    const zone=code%100,south=code>=32701;
    if(!(zone>=1&&zone<=60&&[326,327].includes(Math.floor(code/100))))
        throw Error('Usa un GeoTIFF en WGS 84, UTM WGS 84 o Web Mercator.');
    function forward(lat,lng){
        const [x,y]=window.MosaicoFinca.utm(lat,lng,zone);
        return [x,y+(Number(south)-Number(lat<0))*1e7];
    }
    function invert(x,y){
        let lat=(y-(south?1e7:0))/110600,lng=zone*6-183+(x-500000)/(111320*Math.cos(lat*rad));
        for(let i=0;i<7;i++){
            const [a,b]=forward(lat,lng);
            lat+=(y-b)/110600;lng+=(x-a)/(111320*Math.cos(lat*rad));
        }
        const [a,b]=forward(lat,lng);
        if(!(Math.hypot(a-x,b-y)<.02&&Math.abs(lng-(zone*6-183))<9))throw Error('Revisa las coordenadas UTM de la imagen.');
        return [lat,lng];
    }
    return {forward,invert};
}

const limitMessage='Recorta el GeoTIFF a la finca o expórtalo a 1 o 2 m por píxel. Este archivo es demasiado grande para el equipo.';
const formatMessage='Elige una imagen GeoTIFF de 8 bits, RGB o gris, con coordenadas y el norte arriba.';
function geometry(image,points){
    const dir=image.getFileDirectory(),keys=image.getGeoKeys()||{};
    const code=keys.ProjectedCSTypeGeoKey||keys.GeographicTypeGeoKey;
    const photo=dir.getValue('PhotometricInterpretation'),bands=image.getSamplesPerPixel();
    const color=photo===2&&[3,4].includes(bands),mono=photo===1&&[1,2].includes(bands);
    if(!code||!(color||mono)||Array.from({length:bands},(_,i)=>i).some(i=>image.getBitsPerSample(i)!==8||image.getSampleFormat(i)!==1))
        throw Error(formatMessage);
    const {forward,invert}=projection(code);
    const w=image.getWidth(),h=image.getHeight(),tie=dir.getValue('ModelTiepoint');
    const transform=dir.getValue('ModelTransformation'),orientation=dir.getValue('Orientation');
    if((orientation&&orientation!==1)||(transform&&(transform[1]||transform[4]))||(!transform&&(!tie||tie.length!==6||!dir.hasTag('ModelPixelScale'))))
        throw Error(formatMessage);
    const [dx,dy]=transform?[transform[0],transform[5]]:image.getResolution();
    const [x,y]=transform?[transform[3],transform[7]]:image.getOrigin();
    const half=keys.GTRasterTypeGeoKey===2?.5:0;
    const left=x-((transform?0:tie[0])+half)*dx,top=y-((transform?0:tie[1])+half)*dy;
    if(!(dx>0&&dy<0&&w>0&&h>0))throw Error(formatMessage);
    if(w*h>125e6||Math.max(w,h)>40000||image.getTileWidth()*image.getTileHeight()>16e6)throw Error(limitMessage);
    const corners=[[0,0],[w,0],[0,h],[w,h]].map(([i,j])=>invert(left+dx*i,top+dy*j));
    const lats=corners.map(p=>p[0]),lngs=corners.map(p=>p[1]);
    const n=Math.max(...lats),s=Math.min(...lats),e=Math.max(...lngs),west=Math.min(...lngs);
    const mx=(e-west)*111320*Math.cos((n+s)/2*rad),my=(n-s)*110600;
    if(!(n<=85&&s>=-85&&west>=-180&&e<=180&&mx>1&&my>1&&mx<50000&&my<50000))
        throw Error('Revisa la extensión y las coordenadas del archivo.');
    // Presupuesto de memoria para Safari. Se informa la escala de salida, incluso al reducir un vuelo.
    const scale=Math.max(1,w/4096,h/4096,Math.sqrt(w*h/1e7));
    const width=Math.ceil(w/scale),height=Math.ceil(h/scale);
    const gsd=Math.max(mx/width,my/height);
    if(gsd>=10)throw Error('La imagen debe ofrecer más detalle que la descarga de 10 m por píxel.');
    const box={n,s,w:west,e,width,height};
    function pixel(lat,lng){
        const [a,b]=forward(lat,lng);
        return [(a-left)/dx,(b-top)/dy];
    }
    const inside=p=>{
        const [i,j]=pixel(p.lat,p.lng);
        return i>=0&&i<=w&&j>=0&&j<=h;
    };
    if(points.length){
        const range=points.reduce((b,p)=>[Math.min(b[0],p.lng),Math.min(b[1],p.lat),Math.max(b[2],p.lng),Math.max(b[3],p.lat)],[180,90,-180,-90]);
        if(west>=range[2]||s>=range[3]||e<=range[0]||n<=range[1])
            throw Error('La imagen queda fuera de los terrenos de esta finca. Revisa el archivo o elige otra finca.');
    }
    const alpha=dir.getValue('ExtraSamples')?.[0];
    return {box,gsd,w,h,pixel,mono,bands,alpha:(alpha===1||alpha===2)&&(bands===2||bands===4),
        nodata:image.getGDALNoData(),partial:!points.every(inside),reduced:scale>1};
}
async function importFile(file,points,signal,update){
    const check=()=>{if(signal.aborted)throw Error('Importación cancelada.')};
    if(!file?.size||!/[.]tiff?$/i.test(file.name))throw Error(formatMessage);
    if(file.size>524288000)throw Error(limitMessage);
    update(4,'Leyendo las coordenadas');
    const lib=await reader(signal);check();
    let image;
    try{
        const tiff=await lib.fromBlob(file,signal);
        image=await tiff.getImage();
    }catch{throw Error(formatMessage)}
    const {box,gsd,w,h,pixel,mono,bands,alpha,nodata,partial,reduced}=geometry(image,points);
    const {width,height,n,s,e}=box,top=north(n),span=north(s)-top;
    const lat=y=>latitude(top+span*y/height),lng=x=>box.w+(e-box.w)*x/width;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error(limitMessage);
    let count=0;
    try{
        // Leer por franjas mantiene acotada la memoria y permite cancelar entre lecturas.
        for(let start=0,end;start<height;start=end){
            check();
            end=Math.min(start+Math.max(16,Math.min(384,Math.floor(3e6/w*height/h))),height);
            const rows=[];
            for(const y of [start,end])for(const x of [0,width/2,width])rows.push(pixel(lat(y),lng(x))[1]);
            const y0=Math.max(0,Math.floor(Math.min(...rows))-2),y1=Math.min(h,Math.ceil(Math.max(...rows))+2);
            if(y1<=y0)continue;
            if(w*(y1-y0)>16e6)throw Error(limitMessage);
            let src;
            try{src=await image.readRasters({window:[0,y0,w,y1],interleave:true,signal})}
            catch{throw Error('No se pudo leer la imagen. Prueba un GeoTIFF RGB con compresión LZW o sin comprimir.')}
            check();
            const out=ctx.createImageData(width,end-start),rgba=out.data;
            for(let j=start;j<end;j++){
                const phi=lat(j+.5);
                for(let i=0;i<width;i+=32){
                    const last=Math.min(width,i+32);
                    const [ax,ay]=pixel(phi,lng(i+.5)),[bx,by]=pixel(phi,lng(last+.5));
                    for(let k=i;k<last;k++){
                        const t=(k-i)/(last-i),x=Math.floor(ax+t*(bx-ax)),y=Math.floor(ay+t*(by-ay));
                        if(x<0||x>=w||y<y0||y>=y1)continue;
                        const p=((y-y0)*w+x)*bands,o=((j-start)*width+k)*4;
                        const r=src[p],g=mono?r:src[p+1],b=mono?r:src[p+2],a=alpha?src[p+bands-1]:255;
                        if(!a||(r===nodata&&g===nodata&&b===nodata))continue;
                        rgba[o]=r;rgba[o+1]=g;rgba[o+2]=b;rgba[o+3]=a;count++;
                    }
                }
            }
            ctx.putImageData(out,0,start);
            update(10+Math.round(end/height*78),'Alineando la imagen con el mapa');
            await new Promise(resolve=>setTimeout(resolve,0));
        }
        check();
        if(!count)throw Error('No se encontraron píxeles válidos en este archivo.');
        update(91,'Preparando tu copia local');
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        check();
        if(!blob?.size)throw Error(limitMessage);
        return {box,gsd,blob,time:Date.now(),partial,reduced};
    }finally{canvas.width=canvas.height=1}
}
window.DetalleMapa={layer,importFile};
})();
