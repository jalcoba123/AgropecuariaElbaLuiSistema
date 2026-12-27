/* Cálculos orientativos LOTTT: no sustituyen liquidación laboral revisada. */
(function(root){
'use strict';
const labels={base:'Salario base',productividad:'Bono de productividad',asistencia:'Bono de asistencia',responsabilidad:'Bono de responsabilidad',otros:'Otros conceptos salariales'};
const keys=Object.keys(labels), money=n=>Math.round(Number(n)*100);
const day=f=>Date.parse(f+'T00:00:00Z')/86400000, iso=n=>new Date(n*86400000).toISOString().slice(0,10);
function valid(p){return p&&keys.every(k=>Number.isSafeInteger(p[k])&&p[k]>=0);}
function total(p){return keys.reduce((s,k)=>s+p[k],0);}
function split(p,desde,hasta){
    const out=Object.fromEntries(keys.map(k=>[k,0]));
    for(let i=day(desde);i<=day(hasta);){
        const d=new Date(i*86400000),y=d.getUTCFullYear(),m=d.getUTCMonth(),n=d.getUTCDate(),days=new Date(Date.UTC(y,m+1,0)).getUTCDate(),fin=Math.min(days,n+day(hasta)-i);
        for(const k of keys)out[k]+=Math.round(p[k]*fin/days)-Math.round(p[k]*(n-1)/days);
        i+=fin-n+1;
    }
    return out;
}
function addMonths(f,n){const d=new Date(f+'T00:00:00Z'),k=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);d.setUTCDate(Math.min(k,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);}
const tipos=['Pago anual adicional','Garantía de prestaciones','Anticipo de prestaciones documentado','Prestaciones al terminar','Utilidades','Vacaciones','Bono vacacional','Indemnización revisada','Intereses de prestaciones'];
function estimate(r,corte,tarifas){
    const inicio=r.reingreso||r.inicio,fin=r.fin&&r.fin<corte?r.fin:corte;
    if(!inicio||fin<inicio||!tarifas.length)return null;
    const ts=tarifas.filter(t=>t.fecha<=fin);
    if(!ts.length)return null;
    const sueldo=f=>{const t=ts.filter(t=>t.fecha<=f).at(-1);return !t?0:valid(t.planMensual)?total(t.planMensual):t.centavos*30;};
    const mensual=sueldo(fin);let meses=0;while(meses<1200&&addMonths(inicio,meses+1)<=iso(day(fin)+1))meses++;
    const anos=Math.floor(meses/12),diasVac=Math.min(30,15+Math.max(0,anos-1)),diasBono=Math.min(30,15+anos);
    const integral=(f,year)=>sueldo(f)/30*(1+(30+Math.min(30,15+year))/360);
    let garantia=0;for(let q=3;q<=meses;q+=3){const f=iso(day(addMonths(inicio,q))-1);garantia+=15*integral(f,Math.floor(q/12));}
    for(let y=2;y<=anos;y++){const f=iso(day(addMonths(inicio,y*12))-1);garantia+=Math.min(30,2*(y-1))*integral(f,y);}
    const fraccion=day(iso(day(fin)+1))>day(addMonths(inicio,anos*12+6));
    const retro=(anos+(fraccion?1:0))*30*integral(fin,anos);
    const prestaciones=Math.round(Math.max(garantia,retro, r.fin&&r.fin<=corte&&meses<3?5*meses*integral(fin,anos):0));
    let vac=0,bono=0;for(let y=1;y<=anos;y++){const d=Math.min(30,14+y),s=sueldo(iso(day(addMonths(inicio,y*12))-1))/30;vac+=d*s;bono+=Math.min(30,15+y)*s;}
    const frac=(meses%12)/12;if(r.fin&&r.fin<=corte){const d=Math.min(30,15+anos);vac+=d*mensual/30*frac;bono+=Math.min(30,16+anos)*mensual/30*frac;}
    const startYear=Math.max(day(inicio),day(fin.slice(0,4)+'-01-01')),endYear=day(fin.slice(0,4)+'-12-31'),yearDays=endYear-day(fin.slice(0,4)+'-01-01')+1;
    const util=Math.round(mensual*Math.max(0,day(fin)-startYear+1)/yearDays);
    const pagos=(r.pagosLaborales||[]).filter(p=>p.fecha<=corte&&p.periodo===inicio);
    const paid=k=>pagos.filter(p=>p.tipo===k).reduce((s,p)=>s+p.centavos,0);
    const acreditado=paid(tipos[1])+paid(tipos[2])+paid(tipos[3]);
    return {inicio,fin,meses,anos,mensual,diasVac,diasBono,garantia:Math.round(garantia),retro:Math.round(retro),prestaciones,acreditado,pendientePrestaciones:Math.max(0,prestaciones-acreditado),utilidades:util,utilidadesPagadas:pagos.filter(p=>p.tipo==='Utilidades'&&p.ejercicio===fin.slice(0,4)).reduce((s,p)=>s+p.centavos,0),vacaciones:Math.round(vac),vacacionesPagadas:paid('Vacaciones'),bonoVacacional:Math.round(bono),bonoPagado:paid('Bono vacacional'),anual:mensual,anualPagado:paid(tipos[0]),pagos};
}
root.rrhhVE={keys,labels,valid,total,split,money,estimate,tipos,addMonths};
})(typeof window==='undefined'?globalThis:window);
