/* Notifications push du club (chargé par le service worker généré par vite-plugin-pwa). */
self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data ? event.data.json() : {} } catch (e) { d = { corps: event.data && event.data.text() } }
  const base = self.registration.scope
  // Heure de réception gardée sur l'appareil : Paramètres → « Tester appli fermée » voit si le téléphone a retardé l'arrivée
  const noter = caches.open('asbm-push')
    .then((c) => c.put(base + 'dernier-push-' + (d.type === 'test' ? 'test' : 'autre'),
      new Response(JSON.stringify({ id: d.id, envoye: d.envoye, recu: Date.now() }))))
    .catch(() => undefined)
  event.waitUntil(Promise.all([
    self.registration.showNotification(d.titre || 'ASBM', {
      body: d.corps || '',
      icon: base + 'icons/icone-192.png',
      badge: base + 'icons/icone-192.png',
      tag: d.id ? 'asbm-' + d.id : undefined,
      vibrate: [200, 100, 200],
      timestamp: d.envoye || Date.now(),
      data: { url: base + '#' + (d.url || '/') },
    }),
    noter,
  ]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
      for (const f of fenetres) {
        if (f.url.startsWith(self.registration.scope) && 'focus' in f) {
          f.navigate(url)
          return f.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
