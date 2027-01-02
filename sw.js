// Tiene una copia dell'app per aprirla anche senza rete. I dati li gestisce store.js.
const V = 'scheda-v29';
const FILES = ['./', 'index.html', 'app.css', 'intro.js', 'as.png', 'app.js', 'store.js', 'import.js', 'analisi.js', 'config.js', 'vendor/barlow-latin-400-normal.woff2', 'vendor/barlow-latin-600-normal.woff2', 'vendor/barlow-condensed-latin-600-normal.woff2', 'vendor/barlow-condensed-latin-700-normal.woff2'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== 'scheda-video').map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
