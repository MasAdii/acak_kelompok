// Nama cache dan daftar file yang akan di-cache saat instalasi
const CACHE_NAME = 'groupify-matrix-v2'; // Versi baru untuk memastikan pembaruan
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json',
  './icons/icon-192x192.png',
  './icons/icon-512x512.png'
];

// Event 'install': dijalankan saat service worker pertama kali diinstal
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Caching assets...');
        return cache.addAll(ASSETS_TO_CACHE);
      })
      .catch(err => console.error('Service Worker: Failed to cache assets', err))
  );
  self.skipWaiting(); // Langsung aktifkan service worker baru
});

// Event 'activate': membersihkan cache lama jika ada versi baru
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Service Worker: Clearing old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  return self.clients.claim(); // Ambil alih kontrol halaman
});

// Event 'fetch': mencegat semua permintaan jaringan
// Strategi: Network-First. Coba ambil dari jaringan dulu. Jika gagal (offline), baru ambil dari cache.
self.addEventListener('fetch', (event) => {
  // Abaikan permintaan non-GET
  if (event.request.method !== 'GET') {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .catch(() => {
        // Jika fetch gagal (offline), coba cari di cache
        console.log(`Service Worker: Fetch failed for ${event.request.url}. Trying cache.`);
        return caches.match(event.request);
      })
  );
});
