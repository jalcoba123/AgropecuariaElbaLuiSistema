/* Geometría local para superficies agrícolas. Anillos simples abiertos en grados WGS84.
   Los lados compartidos son válidos. No redondear los vértices al guardarlos. */
(() => {
'use strict';
const EPS=1e-9, R=6371008.8, rad=Math.PI/180;
const next=(p,i)=>p[(i+1)%p.length];
const near=(a,b)=>Math.hypot(a.lat-b.lat,a.lng-b.lng)<EPS;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=85&&Math.abs(p.lng)<=180;
const cross=(a,b,p)=>(b.lng-a.lng)*(p.lat-a.lat)-(b.lat-a.lat)*(p.lng-a.lng);
function side(a,b,p){
    const d=cross(a,b,p),tol=EPS*Math.hypot(a.lat-b.lat,a.lng-b.lng);
    return d>tol?1:d<-tol?-1:0;
}
const point=(a,b,t)=>({lat:a.lat+(b.lat-a.lat)*t,lng:a.lng+(b.lng-a.lng)*t});
function nearest(a,b,p){
    const x=b.lng-a.lng,y=b.lat-a.lat;
    return point(a,b,Math.min(1,Math.max(0,((p.lng-a.lng)*x+(p.lat-a.lat)*y)/(x*x+y*y||1))));
}
const on=(a,b,p)=>near(p,nearest(a,b,p));
const d2=(p,a)=>Math.pow(a.lat-p.lat,2)+Math.pow(a.lng-p.lng,2);
function meters(a,b){
    const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
    return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
function length(p,closed=false){
    let m=0;
    for(let i=1;i<p.length;i++)m+=meters(p[i-1],p[i]);
    return m+(closed&&p.length>2?meters(p.at(-1),p[0]):0);
}
function signed(p){
    let sum=0;
    for(let i=1;i+1<p.length;i++)sum+=cross(p[0],p[i],p[i+1]);
    return sum/2;
}
function ha(p){
    if(p.length<3)return 0;
    // Integrate cos(latitude) along each straight segment, keeping a local origin.
    const base=Math.sin(p[0].lat*rad);
    let sum=0;
    for(let i=0;i<p.length;i++){
        const a=p[i], b=next(p,i), h=(b.lat-a.lat)*rad/2;
        sum+=(b.lng-a.lng)*rad*(Math.sin((a.lat+b.lat)*rad/2)*(h?Math.sin(h)/h:1)-base);
    }
    return Math.abs(sum)*R*R/10000;
}
function test(p){
    if(p.length<3)return 'Marca al menos tres esquinas.';
    if(p.length>600)return 'Simplifica el límite a 600 esquinas o menos.';
    if(!p.every(valid))return 'Revisa las coordenadas.';
    for(let i=0;i<p.length;i++){
        const a=p[i],b=next(p,i),prev=p[(i+p.length-1)%p.length];
        if(near(a,b)||on(a,b,prev)||on(prev,a,b))return 'Hay esquinas repetidas o un lado que vuelve sobre sí mismo.';
        for(let j=i+2;j<p.length;j++){
            if(i===0&&j===p.length-1)continue;
            const c=p[j],d=next(p,j);
            if(Math.max(a.lat,b.lat)<Math.min(c.lat,d.lat)-EPS||Math.max(c.lat,d.lat)<Math.min(a.lat,b.lat)-EPS||
               Math.max(a.lng,b.lng)<Math.min(c.lng,d.lng)-EPS||Math.max(c.lng,d.lng)<Math.min(a.lng,b.lng)-EPS)continue;
            if((side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))return 'El contorno se cruza. Mueve o quita una esquina.';
        }
    }
    return ha(p)>.000001?'':'El contorno no encierra superficie.';
}
// 1 dentro, 0 sobre el lindero, -1 fuera.
function inside(poly,p){
    let yes=false;
    for(let i=0;i<poly.length;i++){
        const a=poly[i],b=next(poly,i);
        if(on(a,b,p))return 0;
        if((a.lat>p.lat)!==(b.lat>p.lat)&&p.lng<(b.lng-a.lng)*(p.lat-a.lat)/(b.lat-a.lat)+a.lng)yes=!yes;
    }
    return yes?1:-1;
}
function ccw(p){return signed(p)<0?p.slice().reverse():p.slice()}
function segments(poly,other,visit){
    for(let i=0;i<poly.length;i++){
        const a=poly[i],b=next(poly,i);
        const parts=other.filter(c=>!near(a,c)&&!near(b,c)&&on(a,b,c)).sort((c,d)=>d2(a,c)-d2(a,d));
        let x=a;
        for(const y of [...parts,b]){
            if(!near(x,y)&&visit(x,y))return true;
            x=y;
        }
    }
    return false;
}
function crosses(a,b){
    return a.some((x,i)=>b.some((y,j)=>{
        const u=next(a,i),v=next(b,j);
        return side(x,u,y)*side(x,u,v)<0&&side(y,v,x)*side(y,v,u)<0;
    }));
}
function contains(outer,inner){
    return !crosses(outer,inner)&&inner.every(p=>inside(outer,p)>=0)&&
        !segments(inner,outer,(a,b)=>inside(outer,point(a,b,.5))<0);
}
function overlap(a,b){
    if(a.length<3||b.length<3)return false;
    const bounds=p=>['lat','lng'].map(k=>[Math.min(...p.map(x=>x[k])),Math.max(...p.map(x=>x[k]))]);
    const A=bounds(a),B=bounds(b);
    if(A.some(([l,r],i)=>r<=B[i][0]+EPS||B[i][1]<=l+EPS))return false;
    if(crosses(a,b))return true;
    function intrudes(x,y){
        return segments(x,y,(u,v)=>{
            const m=point(u,v,.5),where=inside(y,m);
            if(where)return where>0;
            // Contornos antihorarios que recorren el mismo lado en el mismo sentido se superponen.
            return y.some((s,i)=>{
                const t=next(y,i);
                return on(s,t,m)&&(v.lat-u.lat)*(t.lat-s.lat)+(v.lng-u.lng)*(t.lng-s.lng)>0;
            });
        });
    }
    a=ccw(a);b=ccw(b);
    return intrudes(a,b)||intrudes(b,a);
}
function join(a,b){
    if(overlap(a,b))throw Error('Hay solapamiento. Corrige los límites antes de unir.');
    a=ccw(a);b=ccw(b);
    const edges=[];
    let shared=false;
    function append(s,t){
        const i=edges.findIndex(([x,y])=>near(s,y)&&near(t,x));
        if(i<0)edges.push([s,t]);else{shared=true;edges.splice(i,1)}
    }
    segments(a,b,append);segments(b,a,append);
    if(!shared)throw Error('Selecciona terrenos con un tramo de lindero común.');
    const chain=edges.shift().slice();
    while(edges.length){
        const i=edges.findIndex(([x])=>near(x,chain.at(-1)));
        if(i<0)throw Error('La unión dejaría un hueco o un contorno separado.');
        chain.push(edges.splice(i,1)[0][1]);
    }
    if(!near(chain.pop(),chain[0])||test(chain))throw Error('La unión no produce un contorno simple.');
    return chain;
}
function split(poly,a,b){
    if(near(a,b))throw Error('Marca dos puntos distintos para orientar el corte.');
    const pos=[],neg=[];
    let count=0;
    for(let i=0;i<poly.length;i++){
        const p=poly[i],q=next(poly,i),s=side(a,b,p),t=side(a,b,q);
        if(!s&&!t)throw Error('El corte coincide con un lado. Prueba otra dirección.');
        if(s>=0)pos.push(p);
        if(s<=0)neg.push(p);
        if(!s)count++;
        if(s*t<0){
            const v=cross(a,b,p),m=point(p,q,v/(v-cross(a,b,q)));
            pos.push(m);neg.push(m);count++;
        }
    }
    if(count!==2||test(pos)||test(neg)||overlap(pos,neg))throw Error('Traza una línea que cruce el contorno en exactamente dos lugares.');
    return [pos,neg];
}
function simplify(path,tolerance){
    if(path.length<3)return path.slice();
    const last=path.length-1,keep=new Set([0,last]),stack=[[0,last]];
    while(stack.length){
        const [i,j]=stack.pop();
        let best=tolerance,index=-1;
        for(let k=i+1;k<j;k++){
            const d=meters(path[k],nearest(path[i],path[j],path[k]));
            if(d>best){best=d;index=k}
        }
        if(index>=0){keep.add(index);stack.push([i,index],[index,j])}
    }
    const result=path.filter((_,i)=>keep.has(i));
    if(result.length>3&&meters(result[0],result.at(-1))<tolerance*1.5)result.pop();
    return result;
}
window.GeoCampo={valid,near,nearest,meters,length,ha,test,inside,contains,overlap,join,split,simplify};
})();
