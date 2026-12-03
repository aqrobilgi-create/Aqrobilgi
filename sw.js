const C = 'aqro-v23', F = ['./','index.html','style.css','calc.js','db.js', 'pdf.js', 'lessons.js', 'orchard.js', 'peyk.js', 'market-i18n.js', 'market.js', 'final.js','weather.js','app.js','manifest.webmanifest','icon2-192.png','icon2-512.png','icon2-maskable.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('aqro-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => e.data === 'update' && self.skipWaiting());
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
