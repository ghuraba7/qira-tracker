// Tukar versi ini setiap kali fail aplikasi dalam senarai ini dikemas kini.
const scope = self.registration.scope;
const prefix = 'qira-shell:' + scope + ':';
const cacheName = prefix + 'qira-password-toggle-16';
const shell = new URL('index.html', scope).href;
const assets = new Set([
  'index.html',
  'agenda.css',
  'js/session-timer.js',
  'js/mushaf-reader.js',
  'manifest.webmanifest',
  'icons/qira-tail-192.png',
  'icons/qira-tail-512.png',
  'icons/uz-avatar.png',
  'data/holidays-my.json',
  'js/auth/config.js',
  'js/auth/session.js',
  'js/backup/backup.js',
  'js/core/constants.js',
  'js/core/errors.js',
  'js/core/holidays.js',
  'js/core/ids.js',
  'js/core/logger.js',
  'js/core/phone.js',
  'js/core/quran-meta.js',
  'js/core/sha1.js',
  'js/core/time-kl.js',
  'js/core/validate.js',
  'js/db/idb-driver.js',
  'js/db/index.js',
  'js/db/repos/app-log.js',
  'js/db/repos/attendance.js',
  'js/db/repos/base.js',
  'js/db/repos/class-holidays.js',
  'js/db/repos/daily-notes.js',
  'js/db/repos/makeups.js',
  'js/db/repos/payments.js',
  'js/db/repos/reading-events.js',
  'js/db/repos/registrations.js',
  'js/db/repos/settings.js',
  'js/db/repos/students.js',
  'js/db/repos/uzur.js',
  'js/db/schema.js',
  'js/features/tracker-storage.js',
  'js/pwa.js',
  'js/security/pin.js',
  'js/sync/engine.js',
  'js/sync/outbox.js',
  'js/sync/replay.js',
  'js/tracker-view.js'
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  const requests = [...assets].map(url => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  const key = request.mode === 'navigate' && (url.href === scope || url.href === shell)
    ? shell : url.href;
  if (!assets.has(key)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(request);
  })());
});
















