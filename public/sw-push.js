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
  event.waitUntil(Promise.all([afficher(d, base), noter]))
})

/* Une notification par canal du salon, mise à jour à chaque message (comme un groupe WhatsApp) ; les autres restent séparées.
   L'une après l'autre : deux messages reçus ensemble ne s'effacent pas. */
let file = Promise.resolve()
function afficher(d, base) {
  const suite = () => (/^salon_/.test(d.type || '') ? afficherSalon(d, base) : montrer(d, base, { tag: d.id ? 'asbm-' + d.id : undefined }))
  file = file.then(suite, suite)
  return file
}

function montrer(d, base, options, donnees) {
  return self.registration.showNotification(d.titre || 'ASBM', Object.assign({
    body: d.corps || '',
    icon: base + 'icons/icone-192.png',
    badge: base + 'icons/icone-192.png',
    vibrate: [200, 100, 200],
    timestamp: d.envoye || Date.now(),
    data: Object.assign({ url: base + '#' + (d.url || '/') }, donnees),
  }, options))
}

/* Demande à la page ouverte si elle affiche ce canal (l'adresse vue d'ici ne suit pas la navigation dans l'appli).
   Sans réponse en 0,5 s : on notifie. */
function litCanal(fenetre, url) {
  return new Promise((repondre) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (e) => repondre(e.data === true)
    setTimeout(() => repondre(false), 500)
    fenetre.postMessage({ type: 'canal-affiche', url }, [port2])
  })
}

async function afficherSalon(d, base) {
  // Canal déjà sous les yeux : pas de notification (sauf appareils Apple, qui exigent d'en montrer une à chaque push)
  if (!/iPhone|iPad|Macintosh/.test(self.navigator.userAgent)) {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const lus = await Promise.all(fenetres.filter((f) => f.visibilityState === 'visible').map((f) => litCanal(f, d.url)))
    if (lus.some(Boolean)) return
  }
  const tag = 'asbm' + (d.url || '/salon').replace(/\//g, '-')
  const deja = (await self.registration.getNotifications({ tag }))[0]
  const avant = (deja && deja.data) || {}
  const coupe = d.titre.lastIndexOf(' · ')
  const lignes = [(coupe > 0 ? d.titre.slice(0, coupe) : d.titre) + ' : ' + d.corps].concat(avant.lignes || []).slice(0, 5)
  const total = (avant.total || 0) + 1
  const vue = total === 1 ? d : Object.assign({}, d, { titre: d.titre.slice(coupe > 0 ? coupe + 3 : 0) + ' · ' + total + ' messages', corps: lignes.join('\n') })
  await montrer(vue, base, { tag, renotify: true }, { lignes, total })
}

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
