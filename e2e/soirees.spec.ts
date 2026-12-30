import { expect, test } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

test('agenda : les soirées à venir, leur clé, invité et mot du bureau', async ({ page }) => {
  await page.goto('/#/agenda')
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await expect(page.getByText('Semaine prochaine').or(page.getByText('Cette semaine')).first()).toBeVisible()
  await expect(page.getByText('Aucune clé annoncée').first()).toBeVisible()
  const premiere = page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first()
  await expect(premiere).toContainText('Karim Benali ouvre à 19 h')
  await expect(premiere.locator('.pastille-invite')).toContainText('invité à accueillir')
  await expect(premiere).toContainText('📝 Léa vient')
})

test('créneau (licencié) : je viens 17 h 15 – 23 h pour m’entraîner, alertes de clés', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('demo-role', 'licencie'))
  await page.goto('/#/agenda')
  await page.reload()
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  await expect(page.getByRole('heading', { name: 'Affluence prévue' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Les clés' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Oui', exact: true }).click()
  await page.getByRole('button', { name: "Je m'entraîne, je ne joue pas" }).click()
  await page.getByRole('button', { name: "J'arrive à : une heure plus tôt" }).click()
  await page.getByRole('button', { name: "J'arrive à : 15 minutes plus tard" }).click()
  await page.getByRole('button', { name: 'Je pars à : une heure plus tard' }).click()
  await expect(page.getByRole('group', { name: /J'arrive à 17 h 15/ })).toBeVisible()
  await expect(page.getByRole('group', { name: /Je pars à 23 h 00/ })).toBeVisible()
  await expect(page.getByText('Enregistré ✓')).toBeVisible()
  // avant le premier porteur de clé et après le dernier : deux alertes
  await expect(page.getByText(/la salle sera encore fermée : premier porteur de clé à 19 h \(Karim Benali\)/)).toBeVisible()
  await expect(page.getByText(/Pour rester jusqu’à 23 h/)).toBeVisible()
  await expect(page.locator('.personne', { hasText: 'Toi' })).toContainText('s’entraîne seul')
  await expect(page.locator('.personne', { hasText: 'Nico' })).toContainText('s’entraîne seul')
  await expect(page.locator('.personne', { hasText: 'Sophie' })).toContainText('joue')
})

test('créneau (porteur de clé) : je viens tôt, la courbe me montre comme ouvreur', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  await page.getByRole('button', { name: 'Oui', exact: true }).click()
  await page.getByRole('button', { name: "J'arrive à : une heure plus tôt" }).click()
  await expect(page.getByText(/salle ouverte à 1\d h \d\d par toi|salle ouverte à 1\d h par toi/)).toBeVisible()
  await expect(page.getByText(/la salle sera encore fermée/)).toHaveCount(0)
  await expect(page.locator('.marque-cle').first()).toContainText('toi')
})

test('créneau : invité à accueillir et mot du bureau', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  await expect(page.getByRole('note').filter({ hasText: 'Invité à accueillir' })).toContainText('Léa Petit')
  await expect(page.locator('.personne', { hasText: 'Léa' }).locator('.pastille-invite')).toBeVisible()
  const mot = page.getByRole('region', { name: 'Mot du bureau' })
  await mot.getByRole('button', { name: 'Modifier' }).click()
  await mot.getByRole('textbox', { name: 'Mot du bureau' }).fill('Retour : 8 présents, table 3 à revisser.')
  await mot.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(mot).toContainText('table 3 à revisser')
  await page.goto('/#/salon/general')
  await expect(page.locator('.message-systeme').last()).toContainText('Mot du bureau')
})

test('séance exceptionnelle : le bureau la supprime', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance.exceptionnelle:not(.passee)', { hasText: '14 h' }).first().click()
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Supprimer cette séance exceptionnelle' }).click()
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await expect(page.locator('a.carte-seance.exceptionnelle', { hasText: '14 h' })).toHaveCount(0)
})

test('invité : pas de tâches', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('demo-role', 'invite'))
  await page.reload()
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Tâches', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Mes tâches/ })).toHaveCount(0)
  await page.goto('/#/taches')
  await expect(page.getByRole('alert')).toContainText('réservées aux membres')
})

test('créneau : la courbe suit mes horaires', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').nth(1).click()
  const pic = page.getByText(/^Pic/).locator('..')
  const avant = await page.locator('span', { hasText: /^Pic/ }).innerText()
  await page.getByRole('button', { name: 'Oui', exact: true }).click()
  await expect(page.locator('span', { hasText: /^Pic/ })).not.toHaveText(avant)
  await expect(pic).toBeVisible()
})

test('créneau : clés des porteurs et repères d’ouverture / fermeture sur la courbe', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  // Karim (clé de la salle) arrive le premier des porteurs de clé à 19 h, Marc (bureau) ferme à 22 h
  await expect(page.locator('.personne', { hasText: 'Karim' }).getByLabel('porteur de clé')).toBeVisible()
  await expect(page.locator('.personne', { hasText: 'Sophie' }).getByLabel('porteur de clé')).toHaveCount(0)
  await expect(page.locator('path[data-cle="ouverture"]')).toHaveAttribute('stroke-dasharray', '5 3')
  await expect(page.locator('path[data-cle="fermeture"]')).toHaveCount(1)
  await expect(page.getByText(/salle ouverte à 19 h par Karim Benali/)).toBeVisible()
  await expect(page.getByText(/fermeture à 22 h par/)).toBeVisible()
  await expect(page.locator('.marque-cle').first()).toContainText('Karim Benali')
})

test('créneau (porteur de clé) : je reste après le dernier autre porteur, pas d’alerte', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  await page.getByRole('button', { name: 'Oui', exact: true }).click()
  await page.getByRole('button', { name: 'Je pars à : 15 minutes plus tard' }).click()
  await page.getByRole('button', { name: 'Je pars à : 15 minutes plus tard' }).click()
  await expect(page.getByRole('group', { name: /Je pars à 22 h 30/ })).toBeVisible()
  await expect(page.getByText('Enregistré ✓')).toBeVisible()
  await expect(page.getByText(/Pour rester jusqu’à/)).toHaveCount(0)
  await expect(page.getByText(/fermeture à 22 h 30 par toi/)).toBeVisible()
})

test('accueil : courbe d’affluence et nombre de présents sur chaque séance', async ({ page }) => {
  await page.goto('/')
  const carte = page.locator('a.carte', { has: page.locator('.nb-presents') }).first()
  await expect(carte.locator('.chiffre-presents')).toHaveText('4')
  await expect(carte.locator('.nb-presents')).toContainText('+ 1 peut-être')
  await expect(carte.locator('svg')).toBeVisible()
})
