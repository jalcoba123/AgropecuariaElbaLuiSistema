const CACHE = 'ganadocontrol-mobile-v20';
const appFiles = ['./', './index.html', './manifest.json', './logo.jpg', './icon-180.png', './icon-192.png', './icon-512.png', './pagos.js', './campo-mod.js?v=20', './campo-mod.css', './max.js?v=19', './max.css', './fin-act.js?v=19'];
const sdk = ['app','auth','firestore','storage'].map(name => 'https://www.gstatic.com/firebasejs/10.9.0/firebase-' + name + '.js');
const excel = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
const assets = new Set([...appFiles, ...sdk, excel].map(url => new URL(url, self.registration.scope).href));

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll([...appFiles, ...sdk].map(url => new Request(new URL(url, self.registration.scope), {cache:'reload', mode:'cors'})));
        try { await cache.add(new Request(excel, { mode:'cors' })); } catch { /* Excel es opcional. */ }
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
