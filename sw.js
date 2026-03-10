// ═══════════════════════════════════════
// DLCAlert Pro — Service Worker
// Gère le cache offline + notifications push
// ═══════════════════════════════════════

const VERSION  = 'dlcalert-v1';
const ASSETS   = [
  '/index.html',
  '/manifest.json',
  '/sw.js',
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Cabinet+Grotesk:wght@400;500;700;800&display=swap'
];

// ── INSTALLATION : mise en cache des assets ──
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => {
      return cache.addAll(ASSETS).catch(() => {
        // Si les fonts Google échouent (offline), on continue quand même
        return cache.addAll(['/index.html', '/manifest.json']);
      });
    }).then(() => self.skipWaiting())
  );
});

// ── ACTIVATION : nettoyage des anciens caches ──
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== VERSION).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH : stratégie Cache First avec fallback réseau ──
self.addEventListener('fetch', event => {
  // Ignorer les requêtes non-GET
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        // Mettre en cache uniquement les ressources valides
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(VERSION).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Offline : retourner la page principale
        if (event.request.destination === 'document') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// ── NOTIFICATIONS PUSH ──
self.addEventListener('push', event => {
  const data = event.data ? event.data.json() : {};

  const title   = data.title   || '⚠️ DLCAlert Pro';
  const options = {
    body:    data.body    || 'Des produits nécessitent votre attention',
    icon:    '/icon-192.png',
    badge:   '/icon-192.png',
    vibrate: [200, 100, 200],
    tag:     'dlc-alert',
    renotify: true,
    data:    { url: data.url || '/index.html' },
    actions: [
      { action: 'view',    title: '👁 Voir le stock' },
      { action: 'dismiss', title: '✕ Ignorer'        }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// ── CLIC SUR NOTIFICATION ──
self.addEventListener('notificationclick', event => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      // Si l'app est déjà ouverte, la mettre au premier plan
      for (const client of clientList) {
        if (client.url.includes('index.html') && 'focus' in client) {
          return client.focus();
        }
      }
      // Sinon ouvrir une nouvelle fenêtre
      if (clients.openWindow) {
        return clients.openWindow('/index.html');
      }
    })
  );
});

// ── SYNC EN ARRIÈRE-PLAN ──
// Quand la connexion revient, synchroniser les données en attente
self.addEventListener('sync', event => {
  if (event.tag === 'sync-sales') {
    event.waitUntil(syncPendingSales());
  }
});

async function syncPendingSales() {
  // Récupérer les ventes en attente depuis IndexedDB
  // (sera implémenté avec le backend)
  console.log('[SW] Synchronisation des ventes en attente...');
}
