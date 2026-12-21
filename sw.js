/* Lapbook-PWA – Service Worker: macht die App offline nutzbar.
   Bei jeder Änderung an den App-Dateien VERSION hochzählen, damit die iPads die neue Fassung holen. */
const VERSION = 'lapbook-v4-2';
const DATEIEN = [
  './', 'index.html', 'lehrer.html', 'style.css', 'core.js', 'pwa.js', 'schueler.js', 'lehrer.js',
  'lib/qrcode.js', 'lib/jsQR.js', 'manifest.json', 'manifest-lehrer.json',
  'icon-180.png', 'icon-512.png', 'icon-lehrer-180.png', 'icon-lehrer-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Erst aus dem Speicher antworten (schnell, offline), im Hintergrund aktualisieren
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const treffer = await cache.match(e.request, { ignoreSearch: true });
    const netz = fetch(e.request).then(antwort => {
      if (antwort && antwort.ok && new URL(e.request.url).origin === location.origin) cache.put(e.request, antwort.clone());
      return antwort;
    }).catch(() => treffer);
    return treffer || netz;
  }));
});
