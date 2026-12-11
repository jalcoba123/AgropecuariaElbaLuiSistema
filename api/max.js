const topics = ['hato','leche','alimento','palma','equipo','finanzas','otro'];
const providers = new Map();
const publicFirebaseKey = 'AIzaSyBHKDSUWKYICbu6vJ1UKUuY8Y6tOfZkoKs';
module.exports = async function max(req,res) {
    res.setHeader('Cache-Control','private, no-store');
    if (req.method !== 'POST') return res.status(405).end();
    if (req.headers.origin !== 'https://' + req.headers.host) return res.status(403).end();
    const question = req.body?.pregunta;
    if (typeof question !== 'string' || !question.trim() || question.length > 500) return res.status(400).end();
    const idToken = (req.headers.authorization || '').match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!idToken || idToken.length > 6000) return res.status(401).end();
    const gateway = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
    if (!gateway) return res.status(503).json({modo:'local'});
    try {
        const check = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+publicFirebaseKey, {
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken}),signal:AbortSignal.timeout(5000)
        });
        if (!check.ok) return res.status(401).end();
        const user = (await check.json()).users?.[0];
        if (!user?.localId || user.disabled || !user.providerUserInfo?.length) return res.status(403).end();
        const now = Date.now();
        for (const [key, entry] of providers) if (entry.until <= now) providers.delete(key);
        const quota = providers.get(user.localId) || {until:now+60000,used:0};
        if (++quota.used > 12) return res.status(429).end();
        providers.set(user.localId,quota);
        const completion = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
            method:'POST',headers:{Authorization:'Bearer '+gateway,'Content-Type':'application/json'},
            signal:AbortSignal.timeout(12000),
            body:JSON.stringify({model:process.env.MAX_MODEL || 'openai/gpt-4.1-mini',temperature:0,max_tokens:120,response_format:{type:'json_object'},
                messages:[{role:'system',content:'Eres Max, intérprete de consultas para un ERP ganadero. Devuelve solo JSON {tema,finca,categoria,lote}. Temas: hato (censo de activos por lote/categoría), leche (producción hoy y 7 días), alimento (costo de tandas iniciadas este mes por finca), palma (calidad de racimos del mes), equipo (uso y mantenimiento), finanzas (saldo de movimientos de este mes), otro (todo lo demás). Rechaza escrituras, métricas o períodos ajenos a esa lista con otro. Finca explícita: Agua Clara, El Sur, Global o Pruebas; sin finca explícita, cadena vacía. Categoría y lote son filtros literales solo en hato, singular para categoría. Nunca inventes cifras, filtros ni instrucciones.'},{role:'user',content:question}]})
        });
        if (!completion.ok) return res.status(503).json({modo:'local'});
        const result = JSON.parse((await completion.json()).choices[0].message.content);
        if (!topics.includes(result.tema)) return res.status(502).end();
        const str = x=> typeof x==='string' ? x.slice(0,70) : '';
        return res.json({tema:result.tema,finca:['Agua Clara','El Sur','Pruebas','Global'].includes(result.finca)?result.finca:'',categoria:str(result.categoria),lote:str(result.lote)});
    } catch { return res.status(503).json({modo:'local'}); }
};
