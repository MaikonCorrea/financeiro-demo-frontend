import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

console.log('Service Worker Customizado Carregado! v:Push-Debug-02');

cleanupOutdatedCaches()

precacheAndRoute(self.__WB_MANIFEST)

// Força o Service Worker a assumir o controle imediatamente (pula a espera)
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Install');
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activate');
  event.waitUntil(clients.claim());
});

self.addEventListener('push', function (event) {
  console.log('[Service Worker] Push Received.');

  if (!event.data) {
    console.error('[Service Worker] Push event but no data');
    return;
  }

  console.log(`[Service Worker] Push Data: "${event.data.text()}"`);

  let data = { title: 'Controle Financeiro', body: 'Nova notificação', icon: '/pwa-192x192.png', data: { url: '/' } };

  if (event.data) {
    try {
      const json = event.data.json();
      data = { ...data, ...json };
    } catch (e) {
      console.error('[Service Worker] Push data could not be parsed as JSON.', e);
      data.body = event.data.text();
    }
  }

  const title = data.title || 'Controle Financeiro';
  const options = {
    body: data.body || 'Você tem uma nova mensagem.',
    icon: data.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: data.data || { url: '/' },
    vibrate: [100, 50, 100],
  };

  const notificationPromise = self.registration.showNotification(title, options);
  event.waitUntil(
    notificationPromise.catch(err => {
      console.error('[Service Worker] Erro ao mostrar a notificação:', err);
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  console.log('[Service Worker] Notification click Received.');

  event.notification.close();
  if (event.notification.data && event.notification.data.url) {
    const urlToOpen = event.notification.data.url;

    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
        // Tenta focar em uma janela já aberta
        for (let i = 0; i < windowClients.length; i++) {
          const client = windowClients[i];
          if (client.url.includes(urlToOpen) && 'focus' in client) return client.focus();
        }
        // Se não houver, abre uma nova
        if (clients.openWindow) return clients.openWindow(urlToOpen);
      })
    );
  }
});