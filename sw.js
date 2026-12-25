// Mude VERSION a cada publicação: é isso que faz o iPhone baixar os arquivos novos.
// Forçando deploy
const VERSION = 'agenda-3';
const FILES = [
  './', './style.css', './manifest.webmanifest',
  './src/app.js', './src/alarm.js', './src/dates.js', './src/parser.js', './src/store.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('agenda-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.match(key).then((hit) => hit || fetch(e.request)));
});
