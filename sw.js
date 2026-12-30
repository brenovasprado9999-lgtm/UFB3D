// permite instalar no Android e jogar sem internet
const C = 'uf3d-v2';
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'vendor/three.min.js', 'img/icon-64.png', 'img/icon-192.png', 'img/icon-512.png',
  ...['config','teams','audio','stadium','player3d','dribbles','match','ai','input','modes','ui','main'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)).catch(() => {}); return r; }).catch(() => caches.match(e.request))));
