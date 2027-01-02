/* La Ribera es una maqueta de demostración. No contiene coordenadas ni documentos del ERP. */
(()=>{
'use strict';
const M=window.IslaCampo;
const {Mesh,PI,TAU,clip,mix,sub,sum,dot,mul,cross,norm,lerp,seeded,pt,inside,bounds,margin,center,rgb,shade,up}=M;
const {floor,max,min,hypot,sin,cos,abs,atan2}=Math;
const ground={pasto:0xaac954,palma:0x7caa4e,corte:0xd5ca55,cultivo:0xd1ab56,infra:0xd1a569,reserva:0x689754,otro:0x9cb087};
const status={descanso:0xe4c457,disponible:0x9bcc69,programado:0xa2b879,alerta:0xd99058};
function sample(){
    const limite=[[-49,-18],[-45,-31],[-32,-36],[-13,-34],[0,-37],[23,-35],[41,-33],[48,-23],[49,0],[47,21],[41,31],[22,35],[9,34],[0,37],[-15,36],[-40,32],[-47,24],[-49,5]];
    const zone=(id,name,use,polygon,state,extra={})=>({id,name,use,polygon,state,cows:[],...extra});
    const cows=Array.from({length:12},(_,i)=>({id:'ej-'+i,tag:'D'+String(101+i),chip:'DEMO-'+(300+i),kg:266+i*6,group:'Levante',alert:i===3}));
    const zones=[
        zone('vega','La Vega','pasto',[[-45,5],[-6,5],[-6,32],[-38,29],[-45,23]],'En pastoreo',{group:'Levante',cows,cap:16,key:'pastoreo'}),
        zone('cedro','El Cedro','pasto',[[1,5],[45,5],[43,21],[38,28],[21,32],[1,32]],'Disponible',{cap:14,key:'disponible'}),
        zone('palma','El Palmar','palma',[[1,-32],[36,-30],[44,-22],[45,-1],[1,-1]],'Palma aceitera',{vivas:680}),
        zone('casa','La Vaquera','infra',[[-27,-28],[-6,-28],[-6,-1],[-27,-1]],'Instalaciones'),
        zone('laguna','La Laguna','reserva',[[-45,-17],[-41,-29],[-28,-30],[-28,-1],[-45,-1]],'Reserva')
    ];
    for(const a of zones)a.area=abs(a.polygon.reduce((s,[x,z],i,l)=>s+x*l[(i+1)%l.length][1]-z*l[(i+1)%l.length][0],0))*.0032;
    return {demo:true,name:'La Ribera',limite,zones,refs:[],infra:[],scale:1};
}
function fromFarm(farm){
    const {limite=[],items=[],refs=[]}=farm,infraData=farm.infra||[],G=window.GeoCampo;
    // Encuadre progresivo: incluye carreteras, puntos y corrales aunque no exista un lindero.
    const all=[...limite,...items.flatMap(a=>a.points),...refs,...infraData.flatMap(a=>a.puntos)].filter(G.valid);
    const anchorOnly=!all.length&&G.valid(farm.anchor);if(anchorOnly)all.push(farm.anchor);
    if(!all.length)return null;
    const lat=all.reduce((s,p)=>s+p.lat,0)/all.length,lng=all[0].lng,cosLat=cos(lat*PI/180);
    const meters=p=>[(p.lng-lng)*111195*cosLat,(lat-p.lat)*111195];
    const {cx,cz,w,h}=bounds(all.map(meters)),scale=78/max(60,w,h);
    const xy=p=>{const [x,z]=meters(p);return [(x-cx)*scale,(z-cz)*scale]};
    const zones=items.map(a=>({...a,polygon:a.points.map(xy)}));
    const edge=limite.map(xy);
    if(!zones.length&&edge.length)zones.push({id:'borde',name:farm.name,use:'otro',polygon:edge,cows:[],area:G.ha(limite),state:'Solo perímetro',onlyBorder:true});
    const pins=refs.filter(G.valid).map(p=>({...p,p:xy(p)}));
    const infra=infraData.filter(a=>a.puntos?.length&&Object.hasOwn(window.Territorio.infraTipos,a.tipo)).map(a=>({...a,ps:a.puntos.map(xy)}));
    const toGeo=([x,z])=>({lat:lat-(z/scale+cz)/111195,lng:lng+(x/scale+cx)/(111195*cosLat)});
    // Plataforma ilustrativa y continua alrededor de todas las geometrías; no se guarda como propiedad ni superficie.
    const x=max(20,w*scale/2+12),z=max(20,h*scale/2+12),workspace=[[-x,-z],[x,-z],[x,z],[-x,z]];
    return {name:farm.name,zones,limite:edge,workspace,anchorOnly,refs:pins,infra,scale,toGeo,toScene:xy,revision:farm.revision||0,demo:false};
}
function ring(x,z,w,d,k=18,warp=0){
    return Array.from({length:k},(_,i)=>{
        const a=i*TAU/k,f=1+warp*(sin(3*a)+.44*cos(5*a));
        return [x+w*f*cos(a),z+d*f*sin(a)];
    });
}
const wood=0x96552e,white=0xffedc4,steel=0xa6bdc8,ink=0x26343a,red=0xd63925,teal=0x1a696f;
function makeCow(i){
    const m=new Mesh(),ivory=0xfff5db,skin=[ivory,0xb55b2d,0xf0d9b4,0x42302b,0xfffbee,0xd59255][i%6],dark=i%2===0?0x322a29:0x73371f;
    m.oval(-.08,1.31,0,1.33,.72,.61,skin,9,5);
    m.oval(-.89,1.39,0,.61,.66,.63,skin,7,4);
    m.oval(.65,1.52,0,.58,.65,.59,skin,8,4);
    for(const k of [-1,1]){
        if(i%3===0||i%6===4){
            m.oval(-.59,1.52,k*.426,.515,.45,.189,dark,7,4);
            m.oval(.48,1.1,k*.49,.31,.33,.13,dark,6,3);
            m.oval(.89,1.58,k*.39,.32,.34,.2,dark,7,3);
        }
        for(const l of [-1,1]){
            m.tag=l*k===1?4:5;
            const x=l*.88,z=k*.345;
            m.tube([x,.17,z],[x,1.35,z],.115,.212,skin,5);
            m.box(x+.03,.122,z,.32,.225,.25,ink);
        }
    }
    m.tag=6;
    m.tube([.74,1.39,0],[1.29,1.86,0],.53,.352,skin,7);
    m.oval(1.364,1.816,0,.521,.53,.44,i%3===0?dark:skin,8,5);
    m.oval(1.683,1.57,0,.38,.28,.365,0xfab7a6,8,4);
    for(const k of [-1,1]){
        m.oval(1.977,1.65,k*.145,.064,.048,.05,0x753933,5,3);
        m.oval(1.62,1.92,k*.322,.085,.095,.088,ink,6,3);
        m.oval(1.31,2.037,k*.53,.195,.11,.283,dark,6,3);
        m.tube([1.31,2.17,k*.25],[1.236,2.48,k*.47],.095,.02,white,6);
        m.box(1.33,1.925,k*.682,.164,.22,.08,0xffb400);
    }
    if(i%2===0)m.oval(1.713,2.,0,.135,.223,.175,ivory,6,3);
    m.tag=7;m.tube([-1.32,1.64,0],[-1.563,.61,0],.073,.05,skin,5);
    m.oval(-1.56,.57,0,.113,.21,.109,dark,6,3);
    return m.build();
}
function makeTractor(){
    const m=new Mesh();
    for(const k of [-1,1])for(const back of [true,false]){
        const x=back?-1.05:1.32,r=back?.95:.58;
        m.tube([x,r,k*.66],[x,r,k*1.17],r,r,0x263435,12);
        m.tube([x,r,k*1.16],[x,r,k*1.21],r*.6,r*.6,0xffb420,12);
        m.tube([x,r,k*1.208],[x,r,k*1.27],r*.24,r*.24,0x7d5030,8);
        for(let i=0;i<12;i++){
            const a=TAU*i/12;
            m.beam([x+r*cos(a),r+r*sin(a),k*.72],[x+r*cos(a+.1),r+r*sin(a+.1),k*1.1],.07,ink);
        }
    }
    m.box(0,1,0,3.85,.59,1.3,0x1a5655);m.box(.95,1.52,0,2.07,.87,1.395,0xe54924);
    m.box(2.007,1.47,0,.067,.58,1.06,ink);m.box(2.08,.87,0,.28,.23,1.57,ink);
    m.box(-.67,2.19,0,1.65,1.53,1.59,0x307683);
    for(const k of [-1,1]){
        m.box(-.87,1.91,k,1.9,.126,.55,red);
        m.box(2.026,1.756,k*.51,.12,.23,.239,0xffdf77,0,2);
        for(const h of [-1,1])m.box(-.67+h*.8,2.36,k*.784,.111,1.53,.11,ink);
    }
    m.box(-.67,3.09,0,2.02,.215,1.89,red);
    m.tube([1.23,1.79,.455],[1.23,2.85,.455],.104,.104,ink,7);
    m.oval(-1.15,3.31,0,.142,.17,.142,0xff9011,6,3,2);
    return m.build();
}
function makeRotor(){
    const m=new Mesh();m.tag=8;
    for(let i=0;i<12;i++){
        const p=(r,a,h)=>[r*cos(a),r*sin(a),h],a=i*PI/6;
        m.quad(p(1.12,a,0),p(1.12,a+.19,.14),p(3.63,a+.325,.28),p(3.6,a,0),i%3?0xe4eddf:red,[0,0,1]);
        m.beam(p(0,a,0),p(3.6,a,0),.039,0x405553);
    }
    m.tube([0,0,-.1],[0,0,.57],.48,.237,red,10);
    return m.build();
}
function makeBird(){
    const m=new Mesh();m.tag=9;
    for(const k of [-1,1]){
        m.tri([.3,0,0],[-.38,0,0],[.13,.28,k*.65],0xfffdf1);
        m.tri([-.36,0,0],[.13,.28,k*.65],[-.45,.31,k*1.31],white);
    }
    m.oval(0,0,0,.51,.11,.12,white,5,3);m.box(.54,.01,0,.25,.069,.069,0xff9e30);
    return m.build();
}
let animals;
function world(plan){
    const {demo,zones,limite}=plan;
    const m=new Mesh(),rand=seeded(768719),choose=a=>a[floor(rand()*a.length)];
    const ao=document.createElement('canvas');ao.width=ao.height=768;
    const ctx=ao.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,768,768);
    ctx.setTransform(768/124,0,0,768/124,384,384);
    const lights=[],objects=[],birds=[],herd=[],back=[];
    function contact(x,z,w,d=w,intensity=.7,light=false){
        ctx.save();ctx.translate(x,z);ctx.scale(w,d);
        const grd=ctx.createRadialGradient(0,0,0,0,0,1);
        ctx.globalCompositeOperation='darken';grd.addColorStop(0,(light?'rgba(255,0,255,':'rgba(0,255,255,')+intensity+')');grd.addColorStop(1,'transparent');
        ctx.fillStyle=grd;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    function led(x,y,z,h=1){lights.push({p:[x,y,z],h})}
    function path(poly,y,width,c,t=0){
        for(let i=1;i<poly.length;i++){
            const [x,z]=poly[i-1],[X,Z]=poly[i],dx=X-x,dz=Z-z,l=hypot(dx,dz)||1;
            const a=dz*width/(2*l),b=-dx*width/(2*l);
            m.quad([x-a,y,z-b],[x+a,y,z+b],[X+a,y,Z+b],[X-a,y,Z-b],c,up,t);
        }
    }
    function island(poly,c){
        m.flat(poly,0,c,-1);
        const strata=[0,-.48,-.91,-2.34,-2.68,-4.04],clay=[0x6f9941,0x715332,0xb16a40,0xd79762,0x935036];
        const winding=poly.reduce((s,[x,z],i,l)=>s+x*l[(i+1)%l.length][1]-z*l[(i+1)%l.length][0],0);
        const colorK=winding>0?1:-1;
        for(let i=0;i<poly.length;i++){
            const a=poly[i],b=poly[(i+1)%poly.length],axis=mul([b[1]-a[1],0,a[0]-b[0]],colorK);
            for(let j=1;j<strata.length;j++){
                const u=strata[j-1],v=strata[j];
                m.quad(pt(a,u),pt(b,u),pt(b,v),pt(a,v),shade(clay[j-1],.91+rand()*.17),axis);
            }
        }
    }
    const gates=(plan.infra||[]).filter(a=>a.tipo==='porton').map(a=>{
        const zone=zones.find(z=>z.id===a.terrenoId),parent=plan.infra.find(z=>z.id===(a.cercaId||a.corralId)),p=a.ps[0];
        const w=(a.paso||4)*(demo?.52:plan.scale);
        const edge=(zone||parent)&&window.Territorio.gateOnEdge(zone?.polygon||parent.ps,p,w,!a.cercaId);
        const fit=edge&&edge.dist<(demo?.01:.25*plan.scale);
        const nominal=demo?max(1.35,w):w;
        const span=fit?min(edge.len,2*min(edge.t,edge.len-edge.t),nominal):nominal;
        return {a,p,u:fit?edge.u:1,v:fit?edge.v:0,span,fit};
    });
    function fence(a,b,gap=false,whiteRails=false){
        const len=hypot(b[0]-a[0],b[1]-a[1]);if(!len)return;
        const u=(b[0]-a[0])/len,v=(b[1]-a[1])/len,holes=[];
        for(const g of gates){
            if(!g.fit||abs(g.u*v-g.v*u)>.001)continue;
            const x=g.p[0]-a[0],z=g.p[1]-a[1],t=x*u+z*v;
            if(abs(x*v-z*u)>.002||t+g.span/2<0||t-g.span/2>len)continue;
            holes.push([max(0,t-g.span/2),min(len,t+g.span/2)]);
        }
        const at=t=>[a[0]+u*t,a[1]+v*t];let cursor=0;
        for(const [lo,hi] of holes.sort((x,y)=>x[0]-y[0])){
            if(lo>cursor)rails(at(cursor),at(lo),gap,whiteRails);
            cursor=max(cursor,hi);
        }
        if(cursor<len)rails(at(cursor),b,gap,whiteRails);
    }
    function rails(a,b,gap=false,whiteRails=false){
        const len=hypot(a[0]-b[0],a[1]-b[1]);
        if(len<(demo?.18:.25*plan.scale))return;
        // En la finca real las dimensiones son métricas. Se limita la densidad de postes de la maqueta, no el trazado.
        const n=demo?max(1,Math.round(len/3.6)):max(1,min(24,Math.round(len/(8*plan.scale))));
        const scale=demo?min(1,.33+len/5):plan.scale;
        for(let i=0;i<=n;i++){
            const t=i/n,x=mix(a[0],b[0],t),z=mix(a[1],b[1],t);
            m.box(x,.66*scale,z,.23*scale,1.38*scale,.23*scale,wood);
            m.box(x,1.34*scale,z,.24*scale,.14*scale,.24*scale,white);
            contact(x,z,.65,.65,.55);
        }
        if(!gap)for(const h of [.5,1.02])m.beam(pt(a,h*scale),pt(b,h*scale),.076*scale,whiteRails?white:0xd4a05f);
    }
    function grass(x,z,h=1){
        const a=rand()*TAU,c=choose([0x709c30,0xc9d955,0x79ab43,0xe5d776,0x659742]);
        for(let i=0;i<3;i++){
            const u=sin(a+2*i)*h,v=cos(a+2*i)*h;
            m.tri([x+u*.03,.08,z+v*.17],[x-u*.2,.08,z-v*.09],[x+u*.32,(.32+rand()*.44)*h,z+v*.41],c,[u,1,v],10);
        }
    }
    function rock(x,z,r,y=.19){m.oval(x,y,z,r,r*(.54+rand()*.55),r*(.45+rand()*.47),choose([0xaf9C84,0x89877a,0xd2c29c,0x6d7471]),6,3);contact(x,z,r*1.52)}
    function tree(x,z,k){
        const h=k*5,shadeLeaf=choose([0x398450,0x569532,0x73ab39,0x247746,0x8fb533,0x3d8e56]);
        m.tube([x,0,z],[x+.17*k,h,z],.39*k,.14*k,0x815336,6);
        contact(x,z,k*4.4,k*4.4,1);
        for(let i=0;i<3;i++){
            const a=i*2.09+.5,dx=k*1.39*sin(a),dz=k*1.39*cos(a);
            m.beam([x,h*.42,z],[x+dx,h*.93,z+dz],.105*k,wood);
            m.oval(x+dx,h*(.86+.16*rand()),z+dz,1.84*k,1.74*k,1.83*k,shade(shadeLeaf,.81+rand()*.21),6,3,3);
        }
        m.oval(x,h*1.23,z,2.23*k,2.14*k,2.01*k,shade(shadeLeaf,1.18),7,4,3);
    }
    function palm(x,z,k){
        const h=4.22*k,u=rand()*.5,v=rand()*.4;
        contact(x,z,2.89*k,2.89*k,.83);
        m.tube([x,0,z],[x+u,h,z+v],k*.43,k*.31,0x8c5b2c,8);
        for(let i=1;i<=4;i++)m.tube([x+u*i/5,h*i/5,z+v*i/5],[x+u*i/5,h*i/5+k*.19,z+v*i/5],(.48-i*.03)*k,(.41-i*.02)*k,0xbd8345,7);
        const phase=rand()*6.28;
        for(let i=0;i<12;i++){
            const a=phase+i*2.4,dx=sin(a),dz=cos(a),leaf=i<7?1:.60,green=i<7?choose([0x15783f,0x308e38,0x368b31,0x087049]):choose([0x79b52e,0x93c843,0x458e22]);
            const p=(r,y,w)=>[x+u+k*(dx*leaf*r+dz*w),h+y*k,z+v+k*(dz*leaf*r-dx*w)];
            const top=i<7?.84:1.85;
            const root=p(0,0,0),mid=p(1.56,top,0),end=p(2.85,top-.38,0),tip=p(3.51,i<7?-1.26:.46,0);
            for(const j of [-1,1]){
                const left=p(1.57,top-.43,.595*j*leaf),right=p(2.79,top-.72,.42*j*leaf),c=shade(green,j<0?.87:1.09);
                m.tri(root,mid,left,c,up,3);m.quad(mid,left,right,end,c,up,3);m.tri(end,right,tip,c,up,3);
            }
        }
        for(let i=0;i<3;i++)m.oval(x+u+sin(i*2.09)*.4*k,h-.38*k,z+v+cos(i*2.09)*.4*k,.34*k,.48*k,.35*k,0xcd5118,6,3);
    }
    function silo(x,z,k){
        const r=2.02*k,h=7.9*k;
        contact(x,z,r*1.8);
        m.tube([x,0,z],[x,h,z],r,r,0xb8c5be,14);
        for(let i=0;i<=5;i++)m.tube([x,h*i/5,z],[x,h*i/5+.125,z],r+.055,r+.055,i===4?red:0x7b8d91,14);
        m.tube([x,h,z],[x,h+1.88*k,z],r+.25,.29*k,teal,14);
        m.tube([x,h+1.86*k,z],[x,h+2.24*k,z],.39*k,.39*k,ink,8);
        for(const s of [-1,1])m.box(x+s*.35*k,h*.5,z+r,.082,h,.09,ink);
        for(let i=1;i<12;i++)m.box(x,h*i/12,z+r,.81*k,.076,.12,white);
    }
    function barn(x,z,k){
        const box=(a,b,c,w,h,d,color,t=0)=>m.box(x+a*k,b*k,z+c*k,w*k,h*k,d*k,color,0,t);
        const p=(a,b,c)=>[x+k*a,k*b,z+k*c];
        contact(x,z,9*k,11*k,1);
        box(0,2.51,0,10,5,14,red);
        for(const j of [-1,1]){
            m.tri(p(-5,5,j*7),p(5,5,j*7),p(0,8.78,j*7),red,[0,0,j]);
            for(let i=-4;i<=4;i++)box(i,2.49,j*7.01,.082,4.99,.07,0xa63621);
            for(const i of [-1,1]){
                box(4.92*i,2.53,6.998*j,.34,5.12,.33,white);
                box(1.166*i,1.88,j*7.14,2.23,3.67,.15,0x8c3527);
                box(2.37*i,2.02,j*7.22,.23,4.02,.23,white);
                m.beam(p(-2.27,2.01+i*1.72,j*7.25),p(2.27,2.01-i*1.72,j*7.25),.119*k,white);
                m.beam(p(5.47*i,4.84,7.56*j),p(0,8.89,7.56*j),.176*k,white);
            }
            box(0,4,j*7.22,5.02,.24,.23,white);box(0,1.95,j*7.28,.13,3.84,.13,white);
            box(0,6.14,j*7.05,1.97,1.59,.18,white);box(0,6.14,j*7.18,1.59,1.28,.13,teal,2);
            box(0,6.14,j*7.28,.11,1.4,.12,white);box(0,6.14,j*7.28,1.67,.13,.12,white);
            led(x,6.12*k,z+j*7.23*k,1.45);
            box(j*5.09,.38,0,.19,.68,14,white);
            for(let i=-2;i<=2;i++){
                box(j*5.024,2.94,i*2.54,.18,1.68,1.83,white);
                box(j*5.13,2.95,i*2.54,.134,1.34,1.5,teal,2);
                box(j*5.2,2.92,i*2.54,.102,1.39,.13,white);
            }
            m.quad(p(0,8.93,-7.56),p(j*5.66,4.84,-7.56),p(j*5.66,4.84,7.56),p(0,8.93,7.56),0x2a4955);
            for(let i=-7;i<=7;i++)m.beam(p(j*5.64,4.88,i),p(0,8.97,i),.048*k,0x47616b);
            box(5.59*j,4.81,0,.22,.23,15.29,white);
        }
        box(0,8.97,0,.48,.26,15.47,0x627882);
        box(0,9.37,-1,2.4,1.54,2.7,white);box(0,9.57,-1,2.51,.64,2.77,teal,2);
        m.tube(p(0,10.15,-1),p(0,11.77,-1),2.37*k,.04,red,4);
        m.tube(p(0,11.4,-1),p(0,13,-1),.062,.062,ink,5);
        m.tri(p(0,13,-1),p(0,12.28,-1),p(1.66,12.55,-1),0xf8aa24,up,3);
    }
    function mill(x,z,k){
        contact(x,z,3.33*k);
        for(const i of [-1,1])for(const j of [-1,1]){
            const p=t=>[x+i*(1.67-t*1.46)*k,t*11*k,z+j*(1.67-t*1.46)*k];
            m.beam(p(0),p(1),.119*k,0x5d736b);
            for(let a=0;a<4;a++){
                const start=p(a/4),end=p((a+1)/4);
                const b=i===1?[2*x-end[0],end[1],end[2]]:[end[0],end[1],2*z-end[2]];
                m.beam(start,b,.065*k,0xbec6b3);
            }
        }
        m.box(x,10.99*k,z,.94*k,.74*k,1.65*k,ink);
        objects.push({mesh:makeRotor(),x,z:z+1.13*k,y:11*k,size:k});
    }
    function trough(x,z,k){
        m.tube([x,.04,z],[x,k,z],1.59*k,1.59*k,steel,12);
        m.tube([x,k,z],[x,k+.028,z],1.38*k,1.38*k,0x27a6bc,12,1);
        contact(x,z,k*2.19);
    }
    function lamp(x,z){
        m.box(x,1.67,z,.135,3.41,.135,wood);m.box(x,3.38,z,.48,.6,.48,0xfbd76f,0,2);
        m.tube([x,3.72,z],[x,4.08,z],.59,.03,ink,5);led(x,3.39,z,1.22);
    }

    if(demo)island(limite,0x88b446);
    else{
        const base=plan.workspace;
        // Base continua de diseño: no islote, ni agua o topografía ficticia.
        m.flat(base,0,0x8a9e69,-3);
        if(limite.length>=3){
            m.flat(limite,.002,0x9caf73,-3);
            path([...limite,limite[0]],.008,.065,0xe2e7b3);
        }
        path([...base,base[0]],.005,.026,0xaebf98);
    }
    const models=animals||(animals=Array.from({length:6},(_,i)=>makeCow(i)));
    let count=0,trees=0,posts=0;
    for(const a of zones){
        const poly=a.polygon,mid=center(poly),{x,z,w,h}=bounds(poly);
        const isPasture=a.use==='pasto',span=min(w,h),k=clip(span/22,.055,1);
        a.mid=mid;a.width=w;a.height=h;
        const tint=status[a.key]||ground[a.use]||ground.otro;
        if(a.onlyBorder)continue;
        m.flat(poly,demo?.045:.004,tint,demo?(isPasture?-2:-1):-4);
        if(!demo){
            // Linderos de diseño, no cercas físicas hasta que se registren como infraestructura.
            path([...poly,poly[0]],.008,.038,0xe4efd1);
        }else if(isPasture||a.use==='palma'||a.use==='cultivo'){
            for(let i=0;i<poly.length&&posts<1200;i++){
                const p=poly[i],q=poly[(i+1)%poly.length];
                if(demo&&(a.id==='vega'&&i===1||a.id==='cedro'&&i===3)){
                    const x=p[0];
                    fence([x,5],[x,14],false,true);fence([x,20],[x,32],false,true);
                    for(const j of [14,20])lamp(x,j);
                }else{
                    const l=hypot(q[0]-p[0],q[1]-p[1]);
                    if(l>1.2||gates.some(g=>g.a.terrenoId===a.id)){fence(p,q,false,isPasture);posts+=Math.ceil(l/3.6)}
                    else path([p,q],.068,.17,white);
                }
            }
        }else path([...poly,poly[0]],.088,.31,0xf7e1aa);
        if(a.use==='palma'){
            const spacing=demo?6.21:max(3.1,min(7.4,k*7.4));
            for(let iz=0;iz*spacing<h&&trees<112;iz++)for(let ix=0;ix*spacing<w&&trees<112;ix++){
                const u=x+spacing*(ix+.5+.23*(iz%2)),v=z+(iz+.57)*spacing;
                if(inside(poly,u,v)&&margin(poly,u,v)>spacing*.25){palm(u,v,(.81+.24*rand())*spacing/6.72);trees++}
            }
        }else if(a.use==='reserva'&&!demo){
            for(let i=0;i<min(150,w*h*.12)&&trees<120;i++){
                const u=x+w*rand(),v=z+h*rand();if(inside(poly,u,v)){tree(u,v,(.54+rand()*.44)*k);trees++}
            }
        }else if(a.use==='cultivo'||a.use==='corte'){
            for(let i=0;i<(demo?min(340,w*h*.66):0);i++){
                const u=x+w*rand(),v=z+h*rand();if(inside(poly,u,v))grass(u,v,1.8*k);
            }
        }
        if(isPasture){
            for(let i=0;i<(demo?min(550,w*h*.33):0);i++){
                const u=x+w*rand(),v=z+h*rand();
                if(inside(poly,u,v))grass(u,v,.54+rand()*.69);
            }
            const size=clip(min(k,Math.sqrt(w*h/(min(a.cows.length,20)||1))/6.5),.07,1);
            const coords=[];
            const quota=max(1,floor(56/max(1,zones.filter(z=>z.cows.length).length)));
            let visual=min(a.cows.length,quota,24,max(0,64-count));
            const animals=[...a.cows].sort((a,b)=>Number(!!b.alert)-Number(!!a.alert)).slice(0,visual);
            a.rendered=visual;
            for(const cow of animals){
                let u=mid[0],v=mid[1],best=-Infinity;
                for(let j=0;j<32;j++){
                    const X=x+w*(.094+rand()*.812),Z=z+h*(.12+rand()*.76);
                    if(!inside(poly,X,Z))continue;
                    const score=min(margin(poly,X,Z)*2,...coords.map(p=>hypot(p[0]-X,p[1]-Z)));
                    if(demo&&a.id==='vega'&&((X< -37&&Z<21)||(X> -35&&X< -23&&Z>22)||(X> -12&&Z<11)))continue;
                    if(score>best){u=X;v=Z;best=score}
                    if(best>size*5.26)break;
                }
                coords.push([u,v]);const offset=rand()*19;
                const obj={mesh:models[count++%models.length],x:u,y:.075,z:v,rot:rand()*6.28,size:size*(.9+.18*rand()),phase:offset};
                objects.push(obj);herd.push({cow,zone:a,obj,x:u,z:v,rot:obj.rot,offset,idx:coords.length-1});
            }
        }
    }

    if(demo){
        const roads=[[[-2.5,-35.5],[-2.5,35.73]],[[-48,2],[48,2]],[[-16,-10],[-16,2]]];
        roads.forEach((r,i)=>{
            path(r,.069+i*.014,i===2?5.1:4.86,0xe8ba78,-1);
            for(const j of [-1,1])path(r.map(([x,z])=>[x+(i===1?0:j),z+(i===1?j:0)]),.072+i*.014,.42,0xe5bf80);
        });
        for(let i=0;i<114;i++){
            const x=rand()*3.87-4.5,z=rand()*62-31;
            m.box(x,.126,z,.05+rand()*.19,.05,.12,choose([0xbb955e,0xe8c598]));
        }
        barn(-16,-14,1.11);
        silo(-22.15,-24,.94);silo(-16.76,-24.26,.87);
        mill(-7.67,-5.65,.96);
        for(const j of [-1,1])for(let i=0;i<3;i++)m.tube([-24.52,-.12+i*.64,-6+j*1.11],[-21.73,-.12+i*.64,-6+j*1.11],1.03,1.03,0xeab337,9);
        for(const j of [0,1,2])m.tube([-31.7+j*3,.91,25],[-31.7+j*3,.91,27.72],1.27,1.27,0xffca4f,11);
        for(let i=0;i<13;i++){
            const z=7.45+i*1.8;
            path([[4,z],[39-(i>8?i-8:0),z]],.051,.34,0xb2d579,-1);
        }
        for(const [x,z,k] of [[-43,10,.98],[-40.5,13,.83],[-42,18,.72],[40.7,7,1],[43,12,.77],[39,11,.68],[4,29,.62],[-10,29,.77],[-29,-4,.94],[-31,-25,.8],[-39,-26,1.15],[-44,-22,.74],[-11,-27,.85],[-26,-24,.73],[43,-24,.65],[19,32.51,.69]])tree(x,z,k);
        for(const [x,z] of [[-8.76,8.68],[4.18,9.05]])trough(x,z,1.08);
        const pond=ring(-36.2,-14.22,6.7,7.78,28,.086);
        m.flat(ring(-36.2,-14.22,7.19,8.26,28,.086),.073,0xeac071);
        m.flat(pond,.105,0x31b8c8,1);
        m.flat(ring(-36.2,-14.22,5.95,6.88,28,.083),.132,0x167fa4,1);
        for(let i=0;i<30;i++){
            const [x,z]=choose(pond);
            if(i<12)rock(x,z,.27+rand()*.84);else grass(x,z,2.42);
        }
        for(let i=0;i<10;i++)m.box(-28.47-i*.57,.45,-13.47,.55,.2,2.77,shade(wood,1+rand()*.66));
        for(const x of [-33,-30])for(const z of [-14.66,-12.29])m.box(x,.54,z,.16,1.22,.16,wood);
        for(const x of [-21.4,-10.85,5.4,34,-43])lamp(x,-.67);
        for(const z of [-29,-14,27,34])lamp(-4.97,z);
        for(let i=0;i<95;i++){
            const n=floor(rand()*limite.length),a=limite[n],b=limite[(n+1)%limite.length],t=rand();
            const x=mix(a[0],b[0],t),z=mix(a[1],b[1],t);
            rock(x,z,.42+rand()*1.63,-3.47+rand()*.76);
            if(i%3===1)grass(x*.972,z*.972,2.04);
        }
        for(let i=0;i<13;i++){
            const x=-39+i*3.15,z=-31.67+rand()*2.4;
            if(inside(limite,x,z))tree(x,z,.66+rand()*.6);
        }
        const truck={mesh:makeTractor(),x:-2.61,z:25,y:.124,size:.91,rot:-PI/2};
        objects.push(truck);plan.truck=truck;
    }else{
        for(const mark of plan.refs){
            const [x,z]=mark.p;
            if(mark.tipo==='Bebedero'||mark.tipo==='Pozo')trough(x,z,.78);
            else if(mark.tipo==='Almacén')barn(x,z,.45);
            else if(mark.tipo==='Portón'){
                m.box(x,1.88,z,3.27,.15,.17,white);for(const j of [-1,1])m.box(x+j*1.5,.94,z,.17,1.88,.17,wood);
            }else if(mark.tipo==='Corral'){
                const ps=[[x-3,z-2],[x+3,z-2],[x+3,z+2],[x-3,z+2]];ps.forEach((p,i)=>fence(p,ps[(i+1)%4]));
            }else lamp(x,z);
        }
    }
    // Los modelos son símbolos a escala visual; sus posiciones y recorridos son los registrados.
    for(const a of plan.infra||[]){
        const ps=a.ps;if(!ps?.length)continue;
        const [x,z]=ps[0],planned=a.estado!=='existente',c=planned?0xf4d284:0xd6b078;
        if(a.tipo==='camino'){
            const width=demo?clip((a.ancho||5)*plan.scale,.18,5):(a.ancho||5)*plan.scale;
            const y=demo?.16:.010;
            path(ps,y-.001,width*(demo?1.08:1),0x826b4b,demo?-1:-5);
            path(ps,y,width,demo?c:planned?0xc9a875:0xbd9b6b,demo?-1:-5);
            for(const [u,v] of ps)m.flat(ring(u,v,width/2,width/2,12),y+.001,demo?c:planned?0xc9a875:0xbd9b6b,demo?-1:-5);
            if(demo&&width>.35)path(ps,.18,max(.055,width*.075),0xf2e5bf,-1);
            if(!demo&&width>.04)for(let i=1;i<ps.length;i++){
                const a=ps[i-1],b=ps[i],dx=b[0]-a[0],dz=b[1]-a[1],len=hypot(dx,dz)||1;
                for(const sign of [-1,1]){
                    const ox=-dz/len*width*.23*sign,oz=dx/len*width*.23*sign;
                    path([[a[0]+ox,a[1]+oz],[b[0]+ox,b[1]+oz]],y+.002,width*.11,0xd4b786,-5);
                }
            }
        }else if(a.tipo==='manga'||a.tipo==='embarcadero'){
            const width=(a.ancho||2)*(demo?.52:plan.scale),height=demo?.15:.012;
            path(ps,height,width,a.tipo==='manga'?0xb0a090:0xac8c6e,-5);
            for(let i=1;i<ps.length;i++){
                const [u,v]=ps[i-1],[x,z]=ps[i],len=hypot(x-u,z-v)||1;
                const dx=-(z-v)/len*width*.5,dz=(x-u)/len*width*.5;
                for(const sign of [-1,1])fence([u+dx*sign,v+dz*sign],[x+dx*sign,z+dz*sign],false,true);
            }
        }else if(a.tipo==='drenaje'){
            path(ps,.15,.28,0x2e98b6);path(ps,.17,.12,0x7ce0e8);
        }else if(a.tipo==='corral'){
            m.flat(ps,demo?.11:.009,planned?0xd7b16b:0xc29460,demo?-1:-5);
            for(let i=0;i<ps.length;i++)fence(ps[i],ps[(i+1)%ps.length],false,true);
        }else if(a.tipo==='tuberia'){
            const k=demo?.52:plan.scale;path(ps,.015,Math.max(.018,k*.16),planned?0x65b6d8:0x168fd2,-5);
        }else if(a.tipo==='cerca_electrica'){
            for(let i=1;i<ps.length;i++)fence(ps[i-1],ps[i],false,true);
            path(ps,demo?.22:.012,demo?.08:Math.max(.015,plan.scale*.08),0xe6d74b,-5);
        }else if(a.tipo==='tanque'){
            const k=demo?.52:plan.scale;
            m.tube([x,.07*k,z],[x,2.4*k,z],1.1*k,1.1*k,0x459ac4,14);
            m.tube([x,2.4*k,z],[x,2.64*k,z],1.1*k,.74*k,0x92d6e5,14);
        }else if(['bomba','conexion_agua','fuente_electrica','conexion_electrica','energizador','conexion_cerca'].includes(a.tipo)){
            const k=demo?.52:plan.scale,c=['bomba','conexion_agua'].includes(a.tipo)?0x2a95c7:0xf5c54a;
            m.box(x,.46*k,z,.63*k,.92*k,.58*k,ink);m.box(x,.88*k,z,.86*k,.35*k,.78*k,c);
        }else if(a.tipo==='cerca'){
            for(let i=1;i<ps.length;i++)fence(ps[i-1],ps[i],false,true);
        }else if(a.tipo==='electrica'){
            const poles=[ps[0]],sk=demo?1:plan.scale*1.9;
            for(let i=1;i<ps.length;i++){
                const u=ps[i-1],v=ps[i],n=demo?max(1,Math.ceil(hypot(v[0]-u[0],v[1]-u[1])/7)):max(1,min(40,Math.ceil(hypot(v[0]-u[0],v[1]-u[1])/(50*plan.scale))));
                for(let j=1;j<=n;j++)poles.push([mix(u[0],v[0],j/n),mix(u[1],v[1],j/n)]);
            }
            for(const [u,v] of poles){
                m.box(u,1.55*sk,v,.12*sk,3.1*sk,.12*sk,steel);m.box(u,2.93*sk,v,.86*sk,.12*sk,.15*sk,ink);
                for(const d of [-.32,.32])m.box(u+d*sk,3.08*sk,v,.10*sk,.19*sk,.10*sk,0xf5d454);
            }
            for(let i=1;i<poles.length;i++)for(const d of [-.32,.32]){
                const u=poles[i-1],v=poles[i];m.beam([u[0]+d*sk,3.1*sk,u[1]],[v[0]+d*sk,3.1*sk,v[1]],.035*sk,ink);
            }
        }else if(a.tipo==='bebedero'||a.tipo==='pozo')trough(x,z,demo?.64:plan.scale*.72);
        else if(a.tipo==='porton'){
            const {span:w,u,v}=gates.find(g=>g.a===a),k=demo?min(1,w/1.5):plan.scale,electric=a.accionamiento==='electrico';
            const at=(d,h,r=0)=>[x+u*d-v*r,h*k,z+v*d+u*r];
            const leaf=(d,h)=>!a.abierto?at(d-w/2,h):electric?at(d-w*1.52,h,.15*k):at(-w/2,h,d);
            const color=electric?0x147b86:0xa85b28;
            for(const sign of [-1,1]){
                const [px,,pz]=at(sign*w/2,0);
                m.box(px,.87*k,pz,.19*k,1.74*k,.19*k,ink);
                m.box(px,1.76*k,pz,.24*k,.12*k,.24*k,electric?0xffbc38:white);
                contact(px,pz,.45*k);
            }
            for(const y of [.23,.64,1.06,1.45])m.beam(leaf(0,y),leaf(w,y),.07*k,color);
            for(const d of [0,w/2,w])m.beam(leaf(d,.23),leaf(d,1.45),.06*k,steel);
            m.beam(leaf(0,.23),leaf(w/2,1.45),.05*k,steel);
            m.beam(leaf(w/2,1.45),leaf(w,.23),.05*k,steel);
            if(electric){
                const [px,,pz]=at(-w/2,0,.24*k);
                m.box(px,.48*k,pz,.36*k,.88*k,.35*k,teal);
                m.box(px,.99*k,pz,.19*k,.15*k,.19*k,a.abierto?0x56efad:0xff9d3e);
                led(px,.99*k,pz,.32);
            }
        }else if(a.tipo==='almacen')barn(x,z,.36);else lamp(x,z);
    }
    for(const l of lights)contact(l.p[0],l.p[2],6*l.h,6*l.h,.91,true);
    const wing=makeBird();
    for(let i=0;i<5;i++){
        const bird={mesh:wing,phase:i*.73,size:.76+i*.059};
        birds.push(bird);objects.push(bird);
    }
    objects.unshift({mesh:m.build()});
    return {...plan,objects,back,ao,herd,birds,lights};
}
function animate(w,t,move){
    if(w.truck){
        const truck=w.truck,a=t*.114;
        truck.z=25*cos(a);truck.rot=atan2(-25*sin(a),-1.13*cos(a));truck.x=-2.48-1.13*sin(a);
    }
    w.birds.forEach((b,i)=>{
        const a=t*.136+i*.24;
        b.x=sin(a)*(34+i*1.91);b.z=cos(a)*(23+i*1.26);b.y=12.6+1.41*sin(a*4+i)+i*.66;b.rot=atan2(-sin(a)*.73,cos(a));
    });
    for(const a of w.herd){
        const o=a.obj,s=o.size;o.phase=t+a.offset;
        const m=move?.routes.get(a);
        if(!m){
            o.x=a.x+.24*s*sin(o.phase*.55);o.z=a.z+.16*s*cos(o.phase*.55);
            o.rot=a.rot+.24*sin(o.phase*.49);o.move=0;o.y=.075;
        }else{
            const q=clip((move.progress*1.38-.38*m.delay)),p=m.pos(q);
            const r=m.pos(clip(q+.005)),l=m.pos(clip(q-.005));
            o.x=p[0];o.z=p[1];o.move=q>.001&&q<.999?1:0;
            o.rot=q<=0?a.rot:atan2(r[1]-l[1],r[0]-l[0]);o.y=.116+.069*abs(sin(o.phase*10))*o.move;
        }
    }
}
const imageryURL='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
const tileY=(lat,n)=>n*(1-Math.asinh(Math.tan(clip(lat,-85.0511,85.0511)*PI/180))/PI)/2;
function satellitePlan(plan,zoomMax=18){
    if(plan.demo||!plan.toGeo||!plan.workspace)return null;
    const b=bounds(plan.workspace),nw=plan.toGeo([b.x,b.z]),se=plan.toGeo([b.x+b.w,b.z+b.h]);
    if(!(nw.lat>se.lat&&nw.lng<se.lng&&nw.lng>=-180&&se.lng<=180&&nw.lat<85&&se.lat>-85))return null;
    for(let z=zoomMax;z>=1;z--){
        const n=2**z,x0=(nw.lng+180)/360*n,x1=(se.lng+180)/360*n,y0=tileY(nw.lat,n),y1=tileY(se.lat,n);
        const left=floor(x0),top=floor(y0),cols=Math.ceil(x1)-left,rows=Math.ceil(y1)-top;
        if(cols*rows<=20&&max(cols,rows)<=6)return {z,n,x0,x1,y0,y1,left,top,cols,rows,nw,se,b,key:[nw.lat,nw.lng,se.lat,se.lng].map(x=>x.toFixed(9)).join('|')};
    }
    return null;
}
function loadTile(z,x,y,signal){
    return new Promise((resolve,reject)=>{
        if(signal?.aborted){reject(Error('Carga cancelada'));return}
        const img=new Image();img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
        let timer;
        const end=(ok)=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);img.onload=img.onerror=null;if(ok)resolve(img);else{img.src='';reject(Error('Imagen satelital no disponible'))}};
        const abort=()=>end(false);img.onload=()=>end(true);img.onerror=()=>end(false);
        signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(abort,8500);
        img.src=imageryURL+z+'/'+y+'/'+((x%2**z+2**z)%2**z)+(z>=17?'?blankTile=false':'');
    });
}
async function satelliteAtlas(plan,signal){
    let p=satellitePlan(plan);if(!p)throw Error('No hay coordenadas válidas para la imagen.');
    for(let attempt=0;attempt<2;attempt++){
        try{
            const mosaic=document.createElement('canvas');mosaic.width=p.cols*256;mosaic.height=p.rows*256;
            const ctx=mosaic.getContext('2d'),jobs=[];
            for(let y=0;y<p.rows;y++)for(let x=0;x<p.cols;x++)jobs.push({x,y});
            await Promise.all(jobs.map(async({x,y})=>{const img=await loadTile(p.z,p.left+x,p.top+y,signal);ctx.drawImage(img,x*256,y*256,256,256)}));
            if(signal?.aborted)throw Error('Carga cancelada');
            const atlas=document.createElement('canvas');
            atlas.width=max(16,min(1536,Math.ceil((p.x1-p.x0)*256)));atlas.height=max(16,min(1536,Math.ceil((p.y1-p.y0)*256)));
            const out=atlas.getContext('2d'),sx=(p.x0-p.left)*256,sw=(p.x1-p.x0)*256;
            // Cada fila se remuestrea de Mercator a latitud lineal, igual que world.toGeo.
            for(let y=0;y<atlas.height;y++){
                const lat=mix(p.nw.lat,p.se.lat,y/atlas.height),lat2=mix(p.nw.lat,p.se.lat,(y+1)/atlas.height);
                const sy=(tileY(lat,p.n)-p.top)*256,sh=(tileY(lat2,p.n)-tileY(lat,p.n))*256;
                out.drawImage(mosaic,sx,sy,sw,max(.1,sh),0,y,atlas.width,1);
            }
            // Verifica que CORS permite usar la textura. No guarda tiles en disco.
            out.getImageData(0,0,1,1);mosaic.width=mosaic.height=1;
            return {canvas:atlas,bounds:[p.b.x,p.b.z,p.b.w,p.b.h],key:p.key,zoom:p.z};
        }catch(e){if(signal?.aborted||attempt===1||p.z<=1)throw e;p=satellitePlan(plan,p.z-1);if(!p)throw e}
    }
}
Object.assign(M,{world,sample,fromFarm,animate,satellitePlan,satelliteAtlas});
})();