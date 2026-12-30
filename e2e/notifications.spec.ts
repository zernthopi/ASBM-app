import { expect, test } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

test('notifications : un push réveille l’appli fermée (service worker arrêté)', async ({ page, context, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'pilotage du service worker : Chrome seulement')
  await context.grantPermissions(['notifications'])
  const cdp = await context.newCDPSession(page)
  let registrationId = ''
  let etat = ''
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { registrationId = e.registrations[0]?.registrationId ?? registrationId })
  cdp.on('ServiceWorker.workerVersionUpdated', (e) => { etat = e.versions.at(-1)?.runningStatus ?? etat })
  await cdp.send('ServiceWorker.enable')
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect.poll(() => registrationId).not.toBe('')
  await page.goto('about:blank') // plus aucune page de l'appli ouverte
  await cdp.send('ServiceWorker.stopAllWorkers')
  await expect.poll(() => etat).toBe('stopped')
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: baseURL!, registrationId,
    data: JSON.stringify({ titre: 'La salle est ouverte', corps: 'Karim vient d’ouvrir', url: '/agenda', id: 41, type: 'test', envoye: Date.now() }),
  })
  await expect.poll(() => etat).toBe('running')
  await page.goto('/')
  // le push est bien traité appli fermée : l'heure de réception est gardée pour le résultat du test (Paramètres)
  await expect.poll(() => page.evaluate(async () => (await (await (await caches.open('asbm-push')).match('/dernier-push-test'))?.json())?.id)).toBe(41)
  // le Chrome réduit de la CI (headless shell) refuse toute notification : affichage vérifié dans un vrai Chrome
  if (await page.evaluate(() => Notification.permission) === 'granted')
    await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title)))
      .toEqual(['La salle est ouverte'])
})

test('notifications : aide si rien ne s’affiche appli fermée', async ({ page }) => {
  await page.goto('/#/parametres')
  await page.getByText('Rien ne s’affiche quand l’appli est fermée ?').click()
  await expect(page.getByText(/Sans restriction|Concentration/).first()).toBeVisible()
})

test('notifications : les messages d’un canal se regroupent, et rien si le canal est à l’écran', async ({ page, context, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'pilotage du service worker : Chrome seulement')
  await context.grantPermissions(['notifications'])
  const cdp = await context.newCDPSession(page)
  let registrationId = ''
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { registrationId = e.registrations[0]?.registrationId ?? registrationId })
  await cdp.send('ServiceWorker.enable')
  await page.goto('/#/agenda')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect.poll(() => registrationId).not.toBe('')
  test.skip(await page.evaluate(() => Notification.permission) !== 'granted', 'ce navigateur refuse toute notification (headless shell)')
  const pousser = (id: number, qui: string, corps: string) => cdp.send('ServiceWorker.deliverPushMessage', {
    origin: baseURL!, registrationId,
    data: JSON.stringify({ titre: `${qui} · Général`, corps, url: '/salon/general', id, type: 'salon_tout', envoye: Date.now() }),
  })
  const affichees = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body]))
  await pousser(1, 'Karim', 'Qui vient ?')
  await expect.poll(affichees).toEqual([['Karim · Général', 'Qui vient ?']])
  await Promise.all([pousser(2, 'Sophie', 'Moi'), pousser(3, 'Nico', 'Moi aussi')])
  await expect.poll(affichees).toEqual([['Général · 3 messages', 'Nico : Moi aussi\nSophie : Moi\nKarim : Qui vient ?']])
  // ouvrir le canal retire la notification, et un nouveau message n'en crée pas
  await page.goto('/#/salon/general')
  await expect.poll(affichees).toEqual([])
  await pousser(4, 'Karim', 'Top')
  await page.waitForTimeout(700)
  expect(await affichees()).toEqual([])
  // sur un autre écran de l'appli, elle revient
  await page.getByRole('link', { name: 'Agenda' }).click()
  await pousser(5, 'Karim', 'À ce soir')
  await expect.poll(affichees).toEqual([['Karim · Général', 'À ce soir']])
})

test('membres : le bureau voit qui ne reçoit pas les notifications', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: /reçoivent les notifications/ }).click()
  await expect(page.locator('.liste > .ligne')).toHaveCount(2)
  await expect(page.locator('.ligne', { hasText: 'Léa Petit' })).toBeVisible()
})
