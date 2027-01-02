const CACHE = 'ganadocontrol-mobile-v57';
const appFiles = ['./', './index.html', './manifest.json', './logo.jpg', './icon-180.png', './icon-192.png', './icon-512.png', './pagos.js?v=5', './compras-ganado.js?v=2', './plantaciones.js?v=2', './rendimiento-hato.js?v=1', './rrhh-ve.js?v=1', './nomina.js?v=25', './geo-campo.js?v=1', './territorio.js?v=7', './mosaico-finca.js?v=2', './detalle-mapa.js?v=1', './satelite-finca.js?v=2', './potreros.js?v=43', './finca-motor.js?v=3', './finca-paisaje.js?v=7', './finca-rutas.js?v=2', './finca-servicios.js?v=1', './finca-3d.js?v=9', './finca-3d.css?v=6', './campo-mod.js?v=29', './campo-mod.css?v=22', './mapa-campo.css?v=3', './ajustes-modulos.js?v=7', './max.js?v=20', './max.css', './fin-act.js?v=45'];
const sdk = ['app','auth','firestore','storage'].map(name => 'https://www.gstatic.com/firebasejs/10.9.0/firebase-' + name + '.js');
const excel = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
const optional = [excel, ...['js','css'].map(ext => 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.' + ext)];
const assets = new Set([...appFiles, ...sdk, ...optional].map(url => new URL(url, self.registration.scope).href));

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll([...appFiles, ...sdk].map(url => new Request(new URL(url, self.registration.scope), {cache:'reload', mode:'cors'})));
        await Promise.allSettled(optional.map(url => cache.add(new Request(url,{mode:'cors'}))));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith('ganadocontrol-') && key !== CACHE) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (req.mode === 'navigate' && url.origin === self.location.origin) {
        event.respondWith(fetch(req).catch(async () => (await caches.open(CACHE)).match(new URL('index.html', self.registration.scope).href)));
    } else if (assets.has(req.url)) {
        event.respondWith((async () => (await (await caches.open(CACHE)).match(req.url)) || fetch(req))());
    }
});

// Verifica los recursos para arrancar la app y abrir Leaflet, sin tocar las fotos de IndexedDB.
self.addEventListener('message',event=>{
    if(event.data?.type!=='GC_MAPA_SIN_RED'||!event.ports[0])return;
    const reply=ready=>event.ports[0].postMessage({ready});
    event.waitUntil((async()=>{
        const cache=await caches.open(CACHE);
        const required=[...appFiles,...sdk,...optional.filter(x=>x!==excel)]
            .map(path=>new URL(path,self.registration.scope).href);
        const stored=new Set((await cache.keys()).map(r=>r.url));
        const missing=required.filter(url=>!stored.has(url));
        if(missing.length&&event.data.repair===true){
            await cache.addAll(missing.map(url=>new Request(url,{mode:'cors',cache:'reload'})));
            reply(true);
        }else reply(!missing.length);
    })().catch(()=>reply(false)));
});
