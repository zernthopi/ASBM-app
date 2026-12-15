import { expect, test } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

test('agenda : tournois PACA et ITSF 250+ en France, lien vers tous les tournois', async ({ page }) => {
  await page.goto('/#/agenda')
  await expect(page.locator('.rdv-externe', { hasText: 'Open Loisir de Nice' })).toContainText('FFBF · Open Loisir')
  await expect(page.locator('.rdv-externe', { hasText: 'Open National de Montreuil' })).toContainText('ITSF · ITSF 500')
  await expect(page.locator('.rdv-externe', { hasText: 'Open Régional de Marseille' })).toBeVisible()
  for (const absent of ['Open National de Lyon', 'Open Loisir de Lille', 'World Cup Hamburg', 'Gold Finals Paris'])
    await expect(page.getByText(absent)).toHaveCount(0)
  await expect(page.locator('.rdv-externe', { hasText: 'Open Loisir de Nice' })).toHaveAttribute('href', 'https://app.tablesoccer.org/p/F2')
  await page.getByRole('link', { name: /Tous les tournois/ }).click()
  await expect(page.getByRole('heading', { name: 'Tous les tournois' })).toBeVisible()
})

test('tous les tournois : filtres FFBF (type, région, table) et ITSF (France)', async ({ page }) => {
  await page.goto('/#/tournois')
  const liste = page.locator('.liste-tournois .tournoi')
  await expect(liste).toHaveCount(4)
  await expect(liste.first().locator('.vignette-table img')).toHaveAttribute('src', /tables\/bonzini\.webp$/)
  await expect(page.getByRole('group', { name: 'Table' }).getByRole('button', { name: /Leonhart/ }).locator('img')).toHaveAttribute('src', /leonhart\.webp$/)
  const zone = page.getByRole('group', { name: 'Zone' })
  await zone.getByRole('button', { name: /Région PACA/ }).click()
  await expect(liste).toHaveCount(2)
  await page.getByRole('group', { name: 'Type' }).getByRole('button', { name: /Open Loisir/ }).click()
  await expect(liste).toHaveCount(1)
  await expect(liste).toContainText('Open Loisir de Nice')
  await zone.getByRole('button', { name: 'Toute la France' }).click()
  await page.getByRole('group', { name: 'Table' }).getByRole('button', { name: /Leonhart/ }).click()
  await expect(liste).toHaveCount(1)
  await expect(liste).toContainText('Lille')

  await page.getByRole('tab', { name: 'ITSF' }).click()
  await expect(liste).toHaveCount(3)
  await page.getByRole('group', { name: 'Pays' }).getByRole('button', { name: /En France/ }).click()
  await expect(liste).toHaveCount(2)

  await page.getByRole('tab', { name: 'Club' }).click()
  await expect(liste.first()).toContainText('Open Régional de Marseille')
})

test('résultats : podiums et joueurs du club mis en avant', async ({ page }) => {
  await page.goto('/#/tournois?onglet=resultats')
  await expect(page.getByRole('heading', { name: /joueurs de l’ASBM/ })).toBeVisible()
  await expect(page.locator('.resultat-club .joueur-club').first()).toContainText('Jonathan Bonet')
  await page.getByRole('group', { name: 'Source' }).getByRole('button', { name: 'ITSF' }).click()
  await expect(page.locator('.resultat')).toHaveCount(1)
  await expect(page.locator('.resultat')).toContainText('European Championships')
  await page.getByRole('group', { name: 'Source' }).getByRole('button', { name: 'Joueurs du club' }).click()
  await expect(page.locator('.resultat-club')).toHaveCount(1)
  await expect(page.locator('.resultat-club')).toContainText('5e')
})

test('accueil : le prochain tournoi peut être un tournoi de la région', async ({ page }) => {
  await page.route('**/competitions.json', async (r) => {
    const { competitionsFictives } = await import('./competitions-fixture.ts')
    const d = competitionsFictives()
    d.ffbf.calendrier[1]!.debut = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)
    await r.fulfill({ json: d })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Prochain tournoi' })).toBeVisible()
  await expect(page.locator('a.lien-carte', { hasText: 'Open Loisir de Nice' })).toBeVisible()
})
