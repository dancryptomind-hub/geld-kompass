/* Geld-Kompass Pro Service Worker: App-Installation und Offline-Nutzung.
   Seiten und Daten: zuerst aus dem Netz (immer aktuell), offline aus dem Speicher.
   Schriften und Symbole: aus dem Speicher (ändern sich selten). */
var VERSION = 'gk-2026-12-15-nomad-reminders';
var CORE = ['/frame-guard.js','/app/guide-assistant.js?v=1','/app/guide-assistant.js?v=20261118','/app/guide-knowledge.js?v=20261118','/app/guide-presence.js?v=1','/app/guide-wanderer.svg?v=1','/globus/globe.css?v4','/globus/earth-surface.js?v3','/home-globe.js?v20261206a','/globus/globe.css?v3','/globus/earth-surface.js?v2','/home-globe.js?v20261203earth2','/home-globe.js?v20261124c','/data/land-110m.json','/vendor/d3-geo/d3-array-3.2.4.min.js','/vendor/d3-geo/d3-geo-3.1.1.min.js','/visuals.js?v20261205c','/visuals.css?v20261205c','/account-chip.js?v20261205a','/visuals.js?v20261205b','/visuals.css?v20261205b','/visuals.js?v20261205a','/visuals.css?v20261205a','/visuals.js?v20261105a','/audit-engine.js?v20261106b','/chart-interactions.js?v20261105b','/vendor/lightweight-charts/lightweight-charts-5.2.1.js','/visuals.js?v20261104a', '/visuals.css?v20261104a', '/share-state.js', '/app/transaction-presets.js', '/app/visuals.css', '/app/booking-icons.js', '/', '/app/', '/i18n.js', '/inflation.js', '/journey.js', '/journey-ui.js', '/retirement.js',
  '/data/markets.json', '/data/hicp_annual.json', '/manifest.webmanifest', '/manifest.en.webmanifest',
  '/assets/Figtree-400.ttf', '/assets/Figtree-600.ttf', '/assets/Figtree-700.ttf', '/assets/Figtree-800.ttf', '/assets/PlayfairDisplay-700.ttf',
  '/icons/icon-192.png?v=3', '/icons/icon-512.png?v=3', '/start/', '/buchbegruessung/', '/site.css', '/ui.css?v=1', '/rechner/', '/rechner/rechner.css', '/rechner/rechner.js'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  // Authentication callbacks can contain one-time codes: never put account URLs in offline caches.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/konto' || url.pathname.indexOf('/konto/') === 0) return;
  var stat = /\.(ttf|png|jpg|svg|ico)$/.test(url.pathname);
  if (stat) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { var cp = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); return res; });
    }));
    return;
  }
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok) { var cp = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || (req.mode === 'navigate' ? caches.match(url.pathname.indexOf('/app') === 0 ? '/app/' : '/') : Response.error());
    });
  }));
});

self.addEventListener('push', function (event) {
  var data;
  try { data = event.data && event.data.json(); } catch (_) { return; }
  if (!data || data.kind !== 'nomad' || typeof data.title !== 'string' || typeof data.body !== 'string') return;
  var path = data.link === '/app/?lang=en#nomad' ? '/app/?lang=en#nomad' : '/app/#nomad';
  event.waitUntil(self.registration.showNotification(data.title.slice(0,100), {
    body: data.body.slice(0,240), tag: String(data.tag || 'gk-nomad').slice(0,80),
    icon: '/icons/icon-192.png?v=3', data: { nomad: true, path: path }
  }));
});
self.addEventListener('notificationclick', function (event) {
  if (!event.notification.data || !event.notification.data.nomad) return;
  event.notification.close();
  var path = event.notification.data.path === '/app/?lang=en#nomad' ? '/app/?lang=en#nomad' : '/app/#nomad';
  event.waitUntil(self.clients.openWindow(path));
});
