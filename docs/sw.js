const prefix = 'tensorthal-stock-shell-';
const cacheName = prefix + '0.1.0-10';
const shell = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './assets/mark.svg', './assets/icon-192.png', './assets/icon-512.png', './assets/maskable.png',
  './assets/brands.js', './vendor/charts.mjs',
  ...['app','appearance','calendar','analytics','config','charts','dialogs','icons','market-data','market-cache','news','storage','dashboards','view'].map(file => './js/' + file + '.js')
].map(path => new URL(path,self.registration.scope).href);

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache=await caches.open(cacheName);
  await cache.addAll(shell.map(url => new Request(url,{ cache:'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const id of await caches.keys()) if (id.startsWith(prefix) && id !== cacheName) await caches.delete(id);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req=e.request;
  if (req.method !== 'GET' || req.headers.has('Authorization') || !shell.includes(req.url)) return;
  e.respondWith((async () => {
    const cache=await caches.open(cacheName);
    return await cache.match(req) || fetch(req);
  })());
});


