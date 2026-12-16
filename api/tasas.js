module.exports=async function tasas(req,res){
    if(req.method!=='GET')return res.status(405).end();
    const sources=[
        ['USD BCV','DolarAPI · oficial','https://ve.dolarapi.com/v1/dolares/oficial'],
        ['Euro BCV','DolarAPI · oficial','https://ve.dolarapi.com/v1/euros/oficial'],
        ['USDT (referencia P2P)','Binance P2P · promedio de compra y venta','https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search']
    ];
    const quotes=await Promise.all(sources.map(async ([name,source,url])=>{
        try{
            if(name.startsWith('USDT')){
                try{
                    const response=await fetch('https://www.usdt.com.ve/api/v1/rates/current',{signal:AbortSignal.timeout(4500)});
                    if(!response.ok)throw Error();
                    const raw=await response.json(),d=raw.data;
                    const buy=Number(d?.binance?.buy_rate),sell=Number(d?.binance?.sell_rate),date=new Date(d?.captured_at);
                    if(!raw.success||!(buy>0&&sell>0)||!Number.isFinite(buy+sell)||!Number.isFinite(date.getTime())||Date.now()-date.getTime()>1800000||date.getTime()>Date.now()+60000)throw Error();
                    return {name,source:'usdt.com.ve · punto medio Binance P2P · CC BY 4.0',value:(buy+sell)/2,date:date.toISOString(),buy,sell};
                }catch{}

                const sides=await Promise.all(['BUY','SELL'].map(async tradeType=>{
                    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({asset:'USDT',fiat:'VES',tradeType,page:1,rows:50,payTypes:[],publisherType:'merchant'}),signal:AbortSignal.timeout(8000)});
                    if(!response.ok)throw Error();
                    const raw=await response.json();
                    const prices=(raw.data||[]).map(x=>Number(x.adv?.price)).filter(x=>Number.isFinite(x)&&x>0);
                    if(prices.length!==50)throw Error('Muestra incompleta');
                    return prices;
                }));
                const prices=sides.flat(),value=prices.reduce((a,b)=>a+b,0)/prices.length;
                return {name,source,value,date:new Date().toISOString(),sampleSize:prices.length};
            }
            const response=await fetch(url,{signal:AbortSignal.timeout(5500)});
            if(!response.ok)throw Error();
            const raw=await response.json();
            const value=Number(raw.promedio),date=new Date(raw.fechaActualizacion);
            if(!(value>0)||!Number.isFinite(value)||!(date.getTime()>0))throw Error();
            return {name,source,value,date:date.toISOString()};
        }catch{return {name,source,value:null};}
    }));
    res.setHeader('Cache-Control','public, s-maxage=300');
    return res.status(200).json(quotes);
};