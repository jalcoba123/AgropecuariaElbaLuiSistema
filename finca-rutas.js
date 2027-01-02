/* Rutas conservadoras en el plano georreferenciado. No controla equipos físicos ni registra movimientos. */
(()=>{
'use strict';
const M=window.IslaCampo;if(!M)return;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const at=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const clamp=t=>Math.max(0,Math.min(1,t));
function projection(a,b,p){const x=b[0]-a[0],y=b[1]-a[1],t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1));return {t,q:at(a,b,t)}}
function intersection(a,b,c,d,eps=.000001){
 const rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],den=cross(rx,ry,sx,sy),qx=c[0]-a[0],qy=c[1]-a[1];
 if(Math.abs(den)<eps*eps){
  if(Math.abs(cross(qx,qy,rx,ry))>eps*Math.max(eps,dist(a,b)))return null;
  const rr=rx*rx+ry*ry;if(!rr)return null;
  const t0=(qx*rx+qy*ry)/rr,t1=t0+(sx*rx+sy*ry)/rr,lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
  if(hi<lo-eps/Math.sqrt(rr))return null;
  return {collinear:hi-lo>eps/Math.sqrt(rr),t:clamp(lo),p:at(a,b,clamp(lo)),ends:[clamp(lo),clamp(hi)]};
 }
 const t=cross(qx,qy,sx,sy)/den,u=cross(qx,qy,rx,ry)/den;
 const tol=eps/Math.max(eps,Math.min(dist(a,b),dist(c,d)));
 if(t< -tol||t>1+tol||u< -tol||u>1+tol)return null;
 return {t:clamp(t),u:clamp(u),p:at(a,b,clamp(t)),collinear:false};
}
function routePlan(world,origin,dest){
 const fail=message=>({ok:false,message});
 if(!origin||!dest||origin.id===dest.id)return fail('Selecciona dos potreros diferentes.');
 if(world.demo)return fail('El recorrido de demostración usa un trazado ficticio.');
 const scale=world.scale;if(!(scale>0))return fail('Falta la escala territorial.');
 const meters=p=>p.map(x=>x/scale),scene=p=>p.map(x=>x*scale);
 const roads=[],walls=[],gates=[];
 const addEdges=(list,ps,closed,extra={})=>{
  for(let i=0;i<ps.length-(closed?0:1);i++){const a=meters(ps[i]),b=meters(ps[(i+1)%ps.length]);if(dist(a,b)>.02)list.push({a,b,...extra})}
 };
 for(const z of world.zones||[])if(!z.onlyBorder)addEdges(walls,z.polygon,true);
 for(const a of world.infra||[]){
  if(a.estado!=='existente'||!a.ps?.length)continue;
  if(a.tipo==='camino')addEdges(roads,a.ps,false,{width:Number(a.ancho)||5,ts:[0,1]});
  if(['cerca','cerca_electrica','corral'].includes(a.tipo))addEdges(walls,a.ps,a.tipo==='corral');
  if(a.tipo==='porton'&&a.abierto===true)gates.push({id:a.id,p:meters(a.ps[0]),width:Number(a.paso)||4,name:a.nombre});
 }
 if(roads.length>1500||walls.length>8000)return fail('La red supera el límite del cálculo interactivo. Reduce los trazos para este ensayo.');
 const boxOverlap=(a,b,c,d,pad=.03)=>Math.min(a[0],b[0])<=Math.max(c[0],d[0])+pad&&Math.min(c[0],d[0])<=Math.max(a[0],b[0])+pad&&Math.min(a[1],b[1])<=Math.max(c[1],d[1])+pad&&Math.min(c[1],d[1])<=Math.max(a[1],b[1])+pad;
 const allowed=(hit,w)=>gates.some(g=>dist(g.p,projection(w.a,w.b,g.p).q)<=.35&&dist(g.p,hit)<=g.width*.5+.15);
 function clear(a,b){
  if(dist(a,b)<.015)return true;
  for(const w of walls){if(!boxOverlap(a,b,w.a,w.b))continue;const h=intersection(a,b,w.a,w.b,.02);if(h&&(h.collinear||!allowed(h.p,w)))return false}
  return true;
 }
 const onZone=(g,z)=>z.polygon.some((p,i)=>{const a=meters(p),b=meters(z.polygon[(i+1)%z.polygon.length]);return dist(g.p,projection(a,b,g.p).q)<=.35});
 const A=meters(origin.mid),B=meters(dest.mid);
 const ga=gates.filter(g=>onZone(g,origin)&&clear(A,g.p)),gb=gates.filter(g=>onZone(g,dest)&&clear(B,g.p));
 if(!ga.length||!gb.length)return fail('Falta un portón existente y abierto accesible desde '+(!ga.length?origin.name:dest.name)+'.');
 // Intersecciones exactas y extremos compartidos conectan carreteras; se subdividen antes de evaluar barreras.
 for(let i=0;i<roads.length;i++)for(let j=i+1;j<roads.length;j++){
  const u=roads[i],v=roads[j];if(!boxOverlap(u.a,u.b,v.a,v.b,.005))continue;
  const h=intersection(u.a,u.b,v.a,v.b,.005);if(!h)continue;
  if(h.collinear){for(const p of [u.a,u.b,v.a,v.b]){const a=projection(u.a,u.b,p),b=projection(v.a,v.b,p);if(dist(a.q,p)<.005&&dist(b.q,p)<.005){u.ts.push(a.t);v.ts.push(b.t)}}}
  else{u.ts.push(h.t);v.ts.push(h.u??projection(v.a,v.b,h.p).t)}
 }
 const access=[...new Map([...ga,...gb].map(g=>[g.id,g])).values()],links=[];
 for(const g of access)for(const road of roads){
  const pr=projection(road.a,road.b,g.p);
  if(dist(pr.q,g.p)<=Math.max(3,road.width/2+2)&&clear(g.p,pr.q)){
   road.ts.push(pr.t);links.push([g.p,pr.q]);
  }
 }
 const nodes=[],ids=new Map(),adj=[];
 function node(p){
  // Quantized only to 1cm; stored geographic positions are untouched.
  const key=p.map(x=>Math.round(x*100)).join(',');if(ids.has(key))return ids.get(key);
  const i=nodes.length;ids.set(key,i);nodes.push(p);adj.push([]);return i;
 }
 function edge(a,b){
  if(!clear(a,b))return;const i=node(a),j=node(b),w=dist(a,b);if(i===j)return;adj[i].push([j,w]);adj[j].push([i,w]);
 }
 for(const r of roads){
  const ts=[...new Set(r.ts.map(t=>Math.round(t*1e9)/1e9))].sort((a,b)=>a-b);
  for(let j=1;j<ts.length;j++)edge(at(r.a,r.b,ts[j-1]),at(r.a,r.b,ts[j]));
 }
 for(const [a,b] of links)edge(a,b);
 const start=node(A),end=node(B);
 for(const g of ga)edge(A,g.p);for(const g of gb)edge(B,g.p);
 // Dijkstra con cola binaria; se conserva la geometría real de cada tramo.
 const best=Array(nodes.length).fill(Infinity),prev=Array(nodes.length).fill(-1),heap=[];
 function push(item){let i=heap.length;heap.push(item);while(i){const p=(i-1)>>1;if(heap[p][1]<=item[1])break;heap[i]=heap[p];i=p;heap[i]=item}}
 function pop(){const top=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][1]<heap[j][1])j++;if(last[1]<=heap[j][1])break;heap[i]=heap[j];i=j}heap[i]=last}return top}
 best[start]=0;push([start,0]);
 while(heap.length){const [i,score]=pop();if(score!==best[i])continue;if(i===end)break;for(const [j,w] of adj[i])if(score+w<best[j]){best[j]=score+w;prev[j]=i;push([j,best[j]])}}
 if(!Number.isFinite(best[end]))return fail('No hay una ruta conectada sin atravesar cercas cerradas. Revisa la continuidad de los caminos y portones.');
 const path=[];for(let i=end;i>=0;i=prev[i]){path.push(nodes[i]);if(i===start)break}path.reverse();
 const used=gates.filter(g=>path.slice(1).some((p,i)=>dist(g.p,projection(path[i],p,g.p).q)<=g.width*.5+.2)).map(g=>g.name);
 return {ok:true,path:path.map(scene),meters:best[end],gates:[...new Set(used)],clear:(a,b)=>clear(meters(a),meters(b))};
}
M.routePlan=routePlan;
})();
