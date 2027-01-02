/* Conectividad geométrica del inventario, no medición ni control de equipos. */
(()=>{
'use strict';
const M=window.IslaCampo;if(!M)return;
const kinds={
 agua:{label:'Agua',line:'tuberia',types:['pozo','tanque','bomba','tuberia','conexion_agua','bebedero'],ends:['bebedero','bomba']},
 energia:{label:'Electricidad',line:'electrica',types:['fuente_electrica','electrica','conexion_electrica','energizador'],ends:['energizador']},
 cerca:{label:'Cerca eléctrica',line:'cerca_electrica',types:['energizador','cerca_electrica','conexion_cerca'],ends:[]}
};
const within=(a,b,t)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=t;
function project(p,a,b){
 const x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
 return [a[0]+x*t,a[1]+y*t];
}
const serviceKinds=tipo=>Object.keys(kinds).filter(k=>kinds[k].types.includes(tipo));
function serviceNetwork(world,key,includeProjected=false,power=null){
 const cfg=kinds[key],scale=world.demo?.52:world.scale,tol=.5*scale;
 const items=(world.infra||[]).filter(a=>cfg.types.includes(a.tipo)&&a.ps?.length&&(includeProjected||a.estado==='existente'));
 const lines=items.filter(a=>a.tipo===cfg.line&&a.ps.length>=2),points=items.filter(a=>a.tipo!==cfg.line),segments=[];
 const roots=new Map(items.map(a=>[a.id,a.id])),attached=new Set();
 const root=id=>{let r=id;while(roots.get(r)!==r)r=roots.get(r);while(id!==r){const p=roots.get(id);roots.set(id,r);id=p}return r};
 const join=(a,b)=>{if(a!==b){roots.set(root(a),root(b));attached.add(a);attached.add(b)}};
 let length=0;
 for(const a of lines)for(let i=1;i<a.ps.length;i++){
  const p=a.ps[i-1],q=a.ps[i];length+=Math.hypot(q[0]-p[0],q[1]-p[1])/scale;
  segments.push({id:a.id,p,q,x0:Math.min(p[0],q[0])-tol,x1:Math.max(p[0],q[0])+tol,y0:Math.min(p[1],q[1])-tol,y1:Math.max(p[1],q[1])+tol});
 }
 const status=new Map(),storage=points.filter(a=>a.tipo==='tanque'&&Number.isFinite(a.capacidadLitros)).reduce((n,a)=>n+a.capacidadLitros,0);
 // Limit avoid blocking the editor on exceptionally large unsegmented inventories.
 if((2*lines.length+points.length)*segments.length>6000000)return {items,status,length,storage,available:false,connected:0,pending:0,sources:0};
 function touch(id,p){
  for(const s of segments)if(s.id!==id&&p[0]>=s.x0&&p[0]<=s.x1&&p[1]>=s.y0&&p[1]<=s.y1&&within(p,project(p,s.p,s.q),tol))join(id,s.id);
 }
 // Intersections in the middle of two lines do not imply a junction.
 for(const a of lines){touch(a.id,a.ps[0]);touch(a.id,a.ps.at(-1))}
 for(const a of points)touch(a.id,a.ps[0]);
 if(key==='cerca'&&!power)power=serviceNetwork(world,'energia',includeProjected);
 const supply=a=>key==='agua'?['pozo','tanque'].includes(a.tipo):key==='energia'?a.tipo==='fuente_electrica':a.tipo==='energizador'&&(a.alimentacion==='autonoma'||a.alimentacion==='red'&&power.status.get(a.id)==='connected');
 const sources=points.filter(supply),fed=new Set(sources.filter(a=>attached.has(a.id)).map(a=>root(a.id)));
 const counted=key==='cerca'?lines:points.filter(a=>cfg.ends.includes(a.tipo)&&(key!=='energia'||a.alimentacion!=='autonoma'));
 for(const a of items){
  const connected=fed.has(root(a.id));
  status.set(a.id,supply(a)?attached.has(a.id)?'source':'isolated':key==='energia'&&a.tipo==='energizador'&&a.alimentacion==='autonoma'?'autonomous':key==='energia'&&a.tipo==='energizador'&&a.alimentacion!=='red'?'unknown':connected?'connected':attached.has(a.id)?'pending':'isolated');
 }
 const connected=counted.filter(a=>status.get(a.id)==='connected').length;
 return {items,status,length,storage,sources:sources.length,connected,pending:counted.length-connected,available:true};
}
Object.assign(M,{serviceKinds,serviceNetwork,serviceProjection:project,serviceTypes:kinds});
})();
