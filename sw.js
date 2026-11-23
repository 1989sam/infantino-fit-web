/* Service worker Infantino-Fit Web : fonctionnement hors ligne */
const VERSION = 'ifw-1.0.0';
const CORE = VERSION + '-core';
const IMG = 'ifw-img';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'db.js', 'program.js', 'logo.png',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CORE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== CORE && k !== IMG).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.includes('/img/')) {
    // photos : cache d'abord
    e.respondWith(caches.open(IMG).then(c => c.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) c.put(req, r.clone());
      return r;
    }))));
    return;
  }
  // fichiers de l'app : réseau d'abord (mises à jour), cache si hors ligne
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const cl = r.clone(); caches.open(CORE).then(c => c.put(req, cl)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
});

/* Téléchargement de toutes les photos pour le hors-ligne, demandé par la page */
let busy = false;
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'cacheImages' || busy) return;
  busy = true;
  const list = e.data.list || [];
  e.waitUntil((async () => {
    const c = await caches.open(IMG);
    let done = 0, i = 0;
    const report = async () => {
      const cl = await self.clients.matchAll();
      cl.forEach(x => x.postMessage({ type: 'imgProgress', done, total: list.length }));
    };
    async function worker() {
      while (i < list.length) {
        const url = list[i++];
        try {
          if (!(await c.match(url))) { const r = await fetch(url); if (r.ok) await c.put(url, r); }
        } catch (err) { }
        done++;
        if (done % 40 === 0) report();
      }
    }
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    await report();
    busy = false;
  })());
});
