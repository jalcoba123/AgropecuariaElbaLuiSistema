/* Maqueta de campo. Ejes X al este, Y vertical y Z al sur. */
(()=>{
'use strict';
const {sin,cos,hypot,abs,min,max,sqrt,PI,floor}=Math,TAU=2*PI;
const clip=(n,a=0,b=1)=>min(b,max(a,n)),mix=(a,b,v)=>a+(b-a)*v;
const sum=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],norm=a=>mul(a,1/(hypot(...a)||1));
const lerp=(a,b,t)=>sum(a,mul(sub(b,a),t));
function seeded(s){return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)}
const pt=([x,z],y=0)=>[x,y,z];
function inside(poly,x,z){
    let ok=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [a,b]=poly[i],[c,d]=poly[j];
        if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)ok=!ok;
    }
    return ok;
}
function bounds(poly){
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
    const x=min(...xs),z=min(...zs),w=max(...xs)-x,h=max(...zs)-z;
    return {x,z,w,h,cx:x+w/2,cz:z+h/2};
}
function margin(poly,x,z){
    let dist=Infinity;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [a,b]=poly[i],[c,d]=poly[j],u=c-a,v=d-b;
        const t=clip(((x-a)*u+(z-b)*v)/(u*u+v*v||1));
        dist=min(dist,(x-a-u*t)**2+(z-b-v*t)**2);
    }
    return sqrt(dist);
}
function center(poly){
    const {x,z,w,h,cx,cz}=bounds(poly);
    if(inside(poly,cx,cz)&&margin(poly,cx,cz)>.32*min(w,h))return [cx,cz];
    let best=poly[0],far=0;
    for(let i=0;i<15;i++)for(let j=0;j<15;j++){
        const a=x+w*(i+.5)/15,b=z+h*(j+.5)/15;
        if(inside(poly,a,b)){const d=margin(poly,a,b);if(d>far){far=d;best=[a,b]}}
    }
    return best;
}
// Triangulación de anillos simples, también cóncavos, sin alterar el trazado.
const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function triangles(poly){
    const ring=poly.slice(),out=[];
    if(poly.reduce((s,a,i)=>s+turn([0,0],a,poly[(i+1)%poly.length]),0)<0)ring.reverse();
    while(ring.length>2){
        const n=ring.length;
        let found=false;
        for(let i=0;i<n;i++){
            const a=ring[(i+n-1)%n],b=ring[i],c=ring[(i+1)%n],side=turn(a,b,c);
            if(side< -1e-8)continue;
            if(side>1e-8&&ring.some(p=>p!==a&&p!==b&&p!==c&&turn(a,b,p)>=-1e-8&&turn(b,c,p)>=-1e-8&&turn(c,a,p)>=-1e-8))continue;
            if(side>1e-8)out.push([a,b,c]);
            ring.splice(i,1);found=true;break;
        }
        if(!found)break;
    }
    return out;
}
const rgb=c=>Array.isArray(c)?c:[(c>>16)/255,(c>>8&255)/255,(c&255)/255];
const shade=(c,k)=>mul(rgb(c),k);
const up=[0,1,0];
class Mesh{
    constructor(){this.data=[];this.tag=0}
    tri(a,b,c,col,axis=up,tag=this.tag){
        let n=norm(cross(sub(b,a),sub(c,a)));if(dot(n,axis)<0)n=mul(n,-1);
        const [r,g,l]=rgb(col),[x,y,z]=n;
        for(const p of [a,b,c])this.data.push(p[0],p[1],p[2],x,y,z,r,g,l,tag);
    }
    quad(a,b,c,d,col,n=up,tag=this.tag){
        this.tri(a,b,c,col,n,tag);this.tri(a,c,d,col,n,tag);
    }
    box(x,y,z,w,h,d,c,ang=0,tag=this.tag){
        const u=[cos(ang),0,sin(ang)],v=[-u[2],0,u[0]],p=[x,y,z];
        this.block(p,mul(u,w/2),[0,h/2,0],mul(v,d/2),c,tag);
    }
    block(p,u,v,w,c,t){
        const side=(a,b,h)=>{
            for(const s of [1,-1]){
                const n=mul(h,s),o=sum(p,n);
                this.quad(sub(sub(o,a),b),sum(sub(o,b),a),sum(sum(o,a),b),sum(sub(o,a),b),c,n,t);
            }
        };
        side(u,v,w);side(v,w,u);side(w,u,v);
    }
    beam(a,b,r,c,tag=this.tag){
        const d=mul(sub(b,a),.5),u=norm(cross(d,abs(d[1])>.99*hypot(...d)?[1,0,0]:up)),v=norm(cross(u,d));
        this.block(sum(a,d),d,mul(u,r),mul(v,r),c,tag);
    }
    tube(a,b,r,s,col,k=7,tag=this.tag){
        const axis=norm(sub(b,a)),u=norm(cross(axis,abs(axis[1])>.95?[1,0,0]:up)),v=cross(u,axis);
        let last=u;
        for(let i=1;i<=k;i++){
            const t=i*TAU/k,n=sum(mul(u,cos(t)),mul(v,sin(t))),p=sum(a,mul(last,r)),q=sum(a,mul(n,r)),m=sum(b,mul(last,s)),o=sum(b,mul(n,s));
            if(r>0){this.tri(p,q,o,col,last,tag);this.tri(a,p,q,col,mul(axis,-1),tag)}
            if(s>0){this.tri(o,m,p,col,n,tag);this.tri(b,m,o,col,axis,tag)}
            last=n;
        }
    }
    oval(x,y,z,w,h,d,col,k=7,rings=4,tag=this.tag){
        const core=[x,y,z];let last;
        for(let j=0;j<=rings;j++){
            const phi=PI*(j/rings-.5),r=cos(phi),row=[];
            for(let i=0;i<k;i++){
                const a=(i+.32*(j%2))*TAU/k;
                row.push([x+w*cos(a)*r,y+h*sin(phi),z+d*sin(a)*r]);
            }
            if(last)for(let i=0;i<k;i++){
                const n=(i+1)%k;
                const axis=sub(lerp(last[i],row[n],.5),core);
                if(j>1)this.tri(last[i],last[n],row[i],col,axis,tag);
                if(j<rings)this.tri(row[i],row[n],last[n],col,axis,tag);
            }
            last=row;
        }
    }
    flat(poly,y,col,t=this.tag){for(const [a,b,c] of triangles(poly))this.tri(pt(a,y),pt(b,y),pt(c,y),col,up,t)}
    build(){const data=new Float32Array(this.data);this.data=null;return data}
}
function camera(eye,fwd,aspect,tan=.37,extent=0){
    const right=norm(cross(fwd,up)),top=cross(right,fwd);
    const [a,b,c]=extent?[mul(right,1/extent),mul(top,1/extent),mul(fwd,1/extent)]:[mul(right,1/(tan*aspect)),mul(top,1/tan),mul(fwd,1.0005)];
    const m=new Float32Array([a[0],b[0],c[0],extent?0:fwd[0],a[1],b[1],c[1],extent?0:fwd[1],a[2],b[2],c[2],extent?0:fwd[2],-dot(a,eye),-dot(b,eye),-dot(c,eye)-(extent?0:.32),extent?1:-dot(fwd,eye)]);
    const project=p=>{
        const d=sub(p,eye),depth=dot(d,fwd);
        return [dot(a,d)/depth,dot(b,d)/depth,depth];
    };
    return {m,eye,fwd,right,top,tan,aspect,project};
}
const M=window.IslaCampo={Mesh,PI,TAU,clip,mix,sub,sum,dot,mul,cross,norm,lerp,seeded,pt,inside,bounds,margin,center,rgb,shade,up,camera};

const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 rgb;
layout(location=3) in float part;
uniform mat4 vp,lightVP;
uniform vec4 obj,act;
uniform float clock;
out vec3 P,N,C,shadow;
flat out float mat;
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
    vec3 p=pos,n=normal;
    float t=act.y;
    if(part==3.) p.xz+=.115*vec2(sin(p.x*.37+clock*1.6),cos(clock+p.z*.27));
    if(part==4.||part==5.){
        float a=(part==4.?1.:-1.)*sin(t*10.)*.51*act.z;
        p.xy=spin(a)*(p.xy-vec2(0.,1.))+vec2(0.,1.);n.xy=spin(a)*n.xy;
        p.y+=abs(a)*.23;
    }
    if(part==6.){
        float a=-.76*(1.-act.z)*smoothstep(-.65,.62,sin(t*1.06));
        p.xy=spin(a)*(p.xy-vec2(.79,1.43))+vec2(.79,1.43);n.xy=spin(a)*n.xy;
    }
    if(part==7.) p.z+=.38*sin(t*3.8)*max(0.,1.65-p.y);
    if(part==8.){p.xy=spin(-clock*1.42)*p.xy;n.xy=spin(-clock*1.42)*n.xy;}
    if(part==9.)p.y+=abs(p.z)*.5*sin(clock*6.+act.y);
    if(part==10.)p.x+=.09*sin(clock*2.8+p.z*6.+p.x);
    p.xz=spin(act.x)*p.xz;n.xz=spin(act.x)*n.xz;
    P=p*obj.w+obj.xyz;N=n;C=rgb;mat=part;
    shadow=(lightVP*vec4(P,1.)).xyz*.5+.5;
    gl_Position=vp*vec4(P,1.);
}`;
const fs=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow shadows;
uniform sampler2D ao;
uniform sampler2D satellite;
uniform bool satelliteOn;
uniform vec4 satBounds;
uniform vec3 eye,sun,fogColor;
uniform vec4 env,act;
uniform float delta,clock;
in vec3 P,N,C,shadow;
flat in float mat;
out vec4 o;
float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float value(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float sunlit(float cosA){
    if(delta<=0.||abs(shadow.x-.5)>.499||abs(shadow.y-.5)>.499)return 1.;
    vec3 s=shadow;
    s.z-=delta*(.42+1.55*min(5.,sqrt(max(0.,1.-cosA*cosA))/max(.13,cosA)));
    vec3 d=vec3(delta,0.,-delta)*.7;
    return .25*(texture(shadows,s+d.xxy)+texture(shadows,s+d.xzy)+texture(shadows,s+d.zxy)+texture(shadows,s+d.zzy));
}
void main(){
    vec3 v=normalize(eye-P);
    float day=env.x,warm=env.y;
    vec3 n=normalize(N);
    float dist=distance(eye,P);
    float lit=max(dot(sun,n),0.),soft=sunlit(lit);
    vec3 base=C;
    if(mat<-.5){
        vec2 uv=P.xz;
        float g=value(uv*.42)*.11+value(uv*1.75)*.085+value(uv*5.)*.06;
        base*=.87+g;
        if(mat< -1.5&&mat> -2.5)base*=.94+.07*smoothstep(.15,.32,fract(uv.x*.32+uv.y*.04));
        base*=mix(.54,1.02,texture(ao,uv/124.+.5).r);
    }
    if(mat< -2.5){
        vec2 uv=P.xz;
        float patches=value(uv*.19),fine=value(uv*2.9),grain=value(uv*8.5);
        if(mat< -4.5)base*=.80+.25*patches+.15*fine+.055*grain;
        else {
            base*=.82+.28*patches+.13*fine+.035*grain;
            base=mix(base,base*vec3(.90,1.055,.78),.24*smoothstep(.35,.8,patches));
        }
    }
    if(satelliteOn&&mat< -2.5&&mat> -4.5){
        vec2 st=(P.xz-satBounds.xy)/satBounds.zw;
        if(all(greaterThanEqual(st,vec2(0.)))&&all(lessThanEqual(st,vec2(1.)))){
            vec3 photo=texture(satellite,st).rgb;
            base=mix(photo,base,mat< -3.5?.28:.045);
        }
    }
    vec3 sky=mix(vec3(.15,.245,.43),vec3(.62,.705,.78),day);
    vec3 bounce=mix(vec3(.085,.12,.21),vec3(.52,.445,.385),day);
    vec3 direct=mix(vec3(.19,.26,.45),mix(vec3(.64,.57,.42),vec3(1.07,.49,.19),warm),day);
    vec3 ambient=mix(bounce,sky,n.y*.48+.52);
    vec3 col=base*(ambient*(.86+.14*soft)+direct*lit*soft);
    col+=pow(1.-max(0.,abs(dot(n,v))),3.)*.065*soft*day;
    if(mat<-.5)col+=vec3(1.,.53,.135)*(1.-day)*pow(max(0.,1.-texture(ao,P.xz/124.+.5).g),1.43);
    if(mat==2.)col=mix(vec3(1.25,.8,.26),C*(.83+lit*.18),day);
    if(mat==11.)col=vec3(.99,.96,.44);
    if(mat==1.){
        vec2 q=P.xz;
        float wave=value(q*vec2(.61,2.8)+vec2(clock*.55,clock*.21));
        float shin=pow(max(dot(normalize(sun+v),normalize(vec3(.05*(wave-.4),1.,(wave-.5)*.38))),0.),70.);
        col=C*(.65+wave*.32+soft*.21)*mix(vec3(.18,.43,.68),vec3(1.),day)+vec3(1.,.95,.66)*(.8*shin+.4*smoothstep(.76,.92,wave))*soft;
    }
    if(mat==12.)col=mix(C*vec3(.11,.25,.55),C,day);
    if(act.w>.5)col=mix(col,vec3(1.,.79,.32),.15+.08*sin(clock*4.));
    float haze=smoothstep(105.,360.,dist)*.085;
    if(mat==12.)haze=.28+.55*smoothstep(120.,410.,dist);
    col=mix(col,fogColor,haze);
    o=vec4(col,1.);
}`;
const skyVS=`#version 300 es
precision highp float;
out vec2 xy;
void main(){
    xy=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;
    gl_Position=vec4(xy,.99999,1.);
}`;
const skyFS=`#version 300 es
precision highp float;
in vec2 xy;
uniform vec3 forward,dX,dY,eye,sun,fogColor;
uniform vec4 env;
uniform float clock;
uniform bool territorial;
out vec4 o;
float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
void main(){
    vec3 d=normalize(forward+dX*xy.x+dY*xy.y);
    float day=env.x,warm=env.y;
    vec3 top=mix(vec3(.018,.04,.151),mix(vec3(.16,.58,.79),vec3(.29,.35,.65),warm),day);
    vec3 sky=mix(fogColor,top,pow(smoothstep(0.,.65,d.y),.55));
    float sd=max(dot(sun,d),0.);
    sky+=mix(vec3(.31,.5,.72),vec3(1.,.67,.29),day)*(.49*pow(sd,12.)+.45*pow(sd,90.)+smoothstep(.9985,.9989,sd));
    vec2 st=d.xz*142./(max(.06,d.y)+.25);
    float s=hash(floor(st));
    sky+=step(.992,s)*(1.-smoothstep(.05,.32,length(fract(st)-.5)))*(1.-day)*smoothstep(.03,.25,d.y);
    if(!territorial&&d.y>0.&&d.y<.38){
        float a=atan(d.z,d.x);
        float t=sin(11.*a)+.6*sin(29.*a)+.27*sin(63.*a)+.08*sin(174.*a);
        float r=.138+.056*sin(6.*a)+.035*t;
        float q=.069+.028*cos(9.*a)+.016*t+.004*sin(a*410.);
        float l=.023+.011*cos(a*15.)+.009*t+.005*sin(526.*a);
        vec3 hills=mix(vec3(.025,.086,.152),vec3(.11,.37,.43),day);
        sky=mix(sky,mix(fogColor,hills,.24+.48*d.y),1.-smoothstep(r,r+.002,d.y));
        sky=mix(sky,mix(fogColor,hills,.50+.69*d.y),1.-smoothstep(q,q+.002,d.y));
        sky=mix(sky,mix(fogColor,hills,.69),1.-smoothstep(l,l+.002,d.y));
        sky+=vec3(.95,.6,.2)*(.34*pow(sd,14.)+.35*pow(sd,100.))*day;
    }
    if(territorial&&d.y<0.){
        // Contexto neutro: no simula lagos, montañas ni linderos no registrados.
        float dep=-eye.y/min(-.0001,d.y);
        vec2 q=eye.xz+d.xz*dep;
        float grain=hash(floor(q*.8));
        vec3 plain=vec3(.43,.50,.36)*(.92+.11*grain)*mix(vec3(.37,.43,.58),vec3(1.),day);
        sky=mix(plain,fogColor,.85*smoothstep(70.,400.,dep));
    }else if(d.y<0.){
        float dep=-(eye.y+3.6)/d.y;
        vec2 q=eye.xz+d.xz*dep;
        float shore=exp(-.000095*dot(q,q));
        float w=sin(q.y*.42+q.x*.05+clock*.6)*.018+sin(q.x*.51+q.y*.13+clock*.37)*.017;
        float rip=hash(floor(q*vec2(.66,2.89)+vec2(.66*sin(clock*.6+q.y),sin(clock*.5)*.3)));
        vec3 water=mix(vec3(.038,.235,.33),vec3(.095,.59,.61),shore);
        water=mix(water,vec3(.03,.2,.245),exp(-.000022*pow(length(q),3.)));
        water+=vec3(.74,.9,.9)*(w+.014*rip+.09*smoothstep(.974,.999,rip));
        water*=mix(vec3(.25,.37,.56),vec3(1.),day);
        float h=pow(max(dot(normalize(vec3(sun.x,-sun.y,sun.z)),d),0.),12.);
        water+=mix(vec3(.36,.48,.76),vec3(1.,.73,.46),day)*h*(.055+.09*rip+.29*warm);
        sky=mix(water,fogColor,.68*smoothstep(200.,470.,dep));
    }
    o=vec4(sky*(1.-.072*dot(xy,xy)),1.);
}`;
function daylight(hour){
    const a=(hour-6)*PI/12,day=clip((sin(a)+.14)*2.6),warm=clip((.7-sin(a))*1.72)*day;
    const sun=norm([cos(a)*.95,max(.14,abs(sin(a))),-.49]);
    const fog=lerp([.12,.23,.366],lerp([.87,.96,.98],[1.,.702,.408],warm),day);
    return {sun,fog,env:[day,warm,hour,0]};
}
M.daylight=daylight;
function webGL(canvas,gl){
    const buffers=new Map(),programs=[],locations=new Map();
    function program(vs,fs){
        const p=gl.createProgram();
        for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
            const shader=gl.createShader(type);
            gl.shaderSource(shader,src);gl.compileShader(shader);
            if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
            gl.attachShader(p,shader);gl.deleteShader(shader);
        }
        gl.linkProgram(p);
        if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
        programs.push(p);locations.set(p,{});return p;
    }
    const main=program(vs,fs),depth=program(vs,'#version 300 es\nprecision highp float;\nvoid main(){}'),sky=program(skyVS,skyFS);
    const loc=(p,k)=>locations.get(p)[k]??(locations.get(p)[k]=gl.getUniformLocation(p,k));
    const matrix=(p,k,m)=>gl.uniformMatrix4fv(loc(p,k),false,m);
    const set3=(p,k,v)=>gl.uniform3fv(loc(p,k),v);
    const shadowTex=gl.createTexture(),aoTex=gl.createTexture(),satTex=gl.createTexture(),fbo=gl.createFramebuffer();
    const resolution=matchMedia('(max-width:700px)').matches?1024:2048;
    function tex(t,n){
        gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);
        for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
        for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
    }
    tex(shadowTex,0);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,resolution,resolution,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTex,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    const shadows=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    tex(aoTex,1);tex(satTex,2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));
    let lastSat=null,previousAO=null,lastLight=-100,lastClock=-1,lp;
    function empty(){
        for(const {vao,buffer} of buffers.values()){gl.deleteVertexArray(vao);gl.deleteBuffer(buffer)}
        buffers.clear();previousAO=null;lastLight=-100;
    }
    function draw(p,objects){
        for(const o of objects){
            if(!o.mesh?.length)continue;
            let obj=buffers.get(o.mesh);
            if(!obj){
                const vao=gl.createVertexArray(),buffer=gl.createBuffer();
                gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
                gl.bufferData(gl.ARRAY_BUFFER,o.mesh,gl.STATIC_DRAW);
                for(let i=0;i<4;i++){
                    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);
                }
                obj={buffer,vao};buffers.set(o.mesh,obj);
            }else gl.bindVertexArray(obj.vao);
            gl.uniform4f(loc(p,'obj'),o.x||0,o.y||0,o.z||0,o.size||1);
            gl.uniform4f(loc(p,'act'),o.rot||0,o.phase||0,o.move||0,o.mark?1:0);
            gl.drawArrays(gl.TRIANGLES,0,o.mesh.length/10);
        }
        gl.bindVertexArray(null);
    }
    function render(cam,world,time,hour){
        const {sun,fog,env}=daylight(hour);
        if(previousAO!==world.ao){
            empty();tex(aoTex,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,world.ao);
            previousAO=world.ao;
        }
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        if(shadows&&(abs(lastLight-hour)>.02||abs(time-lastClock)>.065)){
            lp=camera([0,0,0],mul(sun,-1),1,1,79).m;
            gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,resolution,resolution);gl.clear(gl.DEPTH_BUFFER_BIT);
            gl.useProgram(depth);matrix(depth,'vp',lp);
            gl.uniform1f(loc(depth,'clock'),time);draw(depth,world.objects);
            gl.bindFramebuffer(gl.FRAMEBUFFER,null);lastLight=hour;lastClock=time;
        }
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
        gl.useProgram(sky);
        set3(sky,'forward',cam.fwd);set3(sky,'dX',mul(cam.right,cam.aspect*cam.tan));set3(sky,'dY',mul(cam.top,cam.tan));
        function light(p){
            set3(p,'eye',cam.eye);set3(p,'sun',sun);set3(p,'fogColor',fog);
            gl.uniform4fv(loc(p,'env'),env);gl.uniform1f(loc(p,'clock'),time);
        }
        light(sky);gl.uniform1i(loc(sky,'territorial'),world.demo?0:1);gl.drawArrays(gl.TRIANGLES,0,3);
        gl.useProgram(main);light(main);
        gl.uniform1f(loc(main,'delta'),shadows?1/resolution:0);
        gl.uniform1i(loc(main,'shadows'),0);gl.uniform1i(loc(main,'ao'),1);
        const sat=world.satellite;
        if(sat&&sat!==lastSat){tex(satTex,2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sat.canvas);lastSat=sat}
        gl.uniform1i(loc(main,'satellite'),2);gl.uniform1i(loc(main,'satelliteOn'),sat?1:0);
        if(sat)gl.uniform4fv(loc(main,'satBounds'),sat.bounds);
        matrix(main,'vp',cam.m);matrix(main,'lightVP',lp||cam.m);
        draw(main,world.objects);draw(main,world.back);
    }
    return {render,empty,destroy(){empty();gl.deleteFramebuffer(fbo);gl.deleteTexture(shadowTex);gl.deleteTexture(aoTex);gl.deleteTexture(satTex);programs.forEach(p=>gl.deleteProgram(p))}};
}


/* Rasterizador con búfer de profundidad para navegadores sin WebGL 2.
   Comparte mallas, cámara y controles. Se omiten las sombras dinámicas. */
M.software=function(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});
 let img,zbuf;
 function empty(){img=zbuf=null}
 function render(cam,w,time,hour){
  const W=canvas.width,H=canvas.height;
  if(!img||img.width!==W||img.height!==H){img=ctx.createImageData(W,H);zbuf=new Float32Array(W*H)}
  const pixels=new Uint32Array(img.data.buffer);
  zbuf.fill(0);
  const {env,sun}=daylight(hour),day=env[0],warm=env[1],vp=cam.m;
  const pixel=(r,g,b)=>0xff000000|(clip(255*r,0,255)|0)|((clip(255*g,0,255)|0)<<8)|((clip(255*b,0,255)|0)<<16);
  for(let y=0;y<H;y++){
   const alt=cam.fwd[1]+cam.tan*cam.top[1]*(1-2*y/H),t=clip(-alt*.95);
   const c=alt>0?pixel(.14+day*(.77-alt),.18+day*(.72-alt*.65),.32+day*.59):w.demo?pixel(.024+.056*day,.16+day*(.24+t*.14),.23+.34*day):pixel(.19+.24*day,.24+.26*day,.17+.19*day);
   pixels.fill(c,W*y,W*y+W);
  }
  const v=new Float32Array(9);
  for(const item of w.objects){
   const {mesh,x=0,y=0,z=0,size=1,rot=0}=item,a=cos(rot),b=sin(rot);
   for(let i=0;i<mesh.length;i+=30){
    const k=mesh[i+9];let visible=true;
    for(let j=0;j<3;j++){
     const id=i+j*10;
     let u=mesh[id],h=mesh[id+1],l=mesh[id+2];
     if(k===8){const t=-time*1.42,du=u*cos(t)-h*sin(t);h=h*cos(t)+u*sin(t);u=du}
     if(k===9)h+=abs(l)*.5*sin(time*6+item.phase);
     if((k===4||k===5)&&item.move)u+=(k===4?1:-1)*sin(item.phase*10)*.36*(h-1.3);
     const X=x+size*(a*u-b*l),Y=y+size*h,Z=z+size*(b*u+a*l);
     const depth=vp[3]*X+vp[7]*Y+vp[11]*Z+vp[15];
     if(depth<.25){visible=false;break}
     v[j*3]=(1+(vp[0]*X+vp[4]*Y+vp[8]*Z+vp[12])/depth)*W*.5;
     v[j*3+1]=(1-(vp[1]*X+vp[5]*Y+vp[9]*Z+vp[13])/depth)*H*.5;
     v[j*3+2]=1/depth;
    }
    if(!visible)continue;
    const x0=v[0],y0=v[1],x1=v[3],y1=v[4],x2=v[6],y2=v[7];
    const left=max(0,Math.ceil(min(x0,x1,x2))),right=min(W-1,floor(max(x0,x1,x2)));
    const top=max(0,Math.ceil(min(y0,y1,y2))),bottom=min(H-1,floor(max(y0,y1,y2)));
    if(left>right||top>bottom)continue;
    const det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
    if(abs(det)<.01)continue;
    const light=max(0,(a*mesh[i+3]-b*mesh[i+5])*sun[0]+mesh[i+4]*sun[1]+(b*mesh[i+3]+a*mesh[i+5])*sun[2]);
    const scale=.22+.36*day+light*(.31+.31*day)+mesh[i+4]*.09;
    const col=k===2&&day<.4?0xff4499ff:pixel(mesh[i+6]*(scale+warm*.15)*(.56+.44*day),mesh[i+7]*scale*(.87+.13*day),mesh[i+8]*(scale+.09));
    const da=(y1-y2)/det,db=(y2-y0)/det;
    for(let py=top;py<=bottom;py++){
     let wa=((y1-y2)*(left-x2)+(x2-x1)*(py-y2))/det;
     let wb=((y2-y0)*(left-x2)+(x0-x2)*(py-y2))/det;
     let idx=W*py+left;
     for(let px=left;px<=right;px++,idx++,wa+=da,wb+=db){
      if(wa<-.00001||wb<-.00001||wa+wb>1.00001)continue;
      const d=wa*v[2]+wb*v[5]+(1-wa-wb)*v[8];
      if(d>zbuf[idx]){pixels[idx]=col;zbuf[idx]=d}
     }
    }
   }
  }
  ctx.putImageData(img,0,0);
 }
 return {render,lite:true,empty};
};
M.webGL=webGL;
})();