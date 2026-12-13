module.exports=async function tasas(req,res){
    if(req.method!=='GET')return res.status(405).end();
    const sources=[
        ['USD BCV','DolarAPI · oficial','https://ve.dolarapi.com/v1/dolares/oficial'],
        ['Euro BCV','DolarAPI · oficial','https://ve.dolarapi.com/v1/euros/oficial'],
        ['USDT (precio de compra)','CriptoYa · Binance P2P, 100 USDT','https://criptoya.com/api/binancep2p/usdt/ves/100']
    ];
    const quotes=await Promise.all(sources.map(async ([name,source,url])=>{
        try{
            const response=await fetch(url,{signal:AbortSignal.timeout(5500)});
            if(!response.ok)throw Error();
            const raw=await response.json(),crypto=name.startsWith('USDT');
            const value=Number(crypto?raw.ask:raw.promedio),date=new Date(crypto?raw.time*1000:raw.fechaActualizacion);
            if(!(value>0)||!Number.isFinite(value)||!(date.getTime()>0))throw Error();
            return {name,source,value,date:date.toISOString()};
        }catch{return {name,source,value:null};}
    }));
    res.setHeader('Cache-Control','public, s-maxage=60');
    return res.status(200).json(quotes);
};