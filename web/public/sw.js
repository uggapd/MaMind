const version = 'mamind-ui-081-clean';
const shell = [
  './',
  './index.html',
  './app.html',
  './manifest.webmanifest',
  './logo192.png',
  './logo512.png',
  './brand.js',
  './akun.js',
  './masuk.js',
  './tampilan.css',
  './firebase-config.json',
  './fonts/Nunito-Variable.woff2',
  './fonts/PlusJakartaSans-Variable.woff2'
];
const addresses = new Set(shell.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(version).then(c => Promise.all(shell.map(p => c.add(p).catch(() => {}))))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if ((name.startsWith('maminders-ui-') || name.startsWith('mamind-ui-')) && name !== version) {
        await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const cleanHref = u.origin + u.pathname;
  const isAudio = u.pathname.includes('/audio/');
  if (!addresses.has(cleanHref) && !isAudio) return;

  e.respondWith((async () => {
    const cache = await caches.open(version);
    try {
      const res = await fetch(e.request);
      if (res.ok && !res.redirected) await cache.put(cleanHref, res.clone()).catch(() => {});
      return res;
    } catch {
      return (await cache.match(cleanHref)) || Response.error();
    }
  })());
});
