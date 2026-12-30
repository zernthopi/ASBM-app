import { expect, test } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

test('tâches : faite par quelqu’un d’autre, puis corrigée avec un commentaire', async ({ page }) => {
  await page.goto('/#/taches')
  const carte = page.locator('article', { hasText: 'Racheter des gobelets' })
  await carte.getByRole('button', { name: "C'est fait" }).click()
  await page.getByRole('combobox', { name: 'Faite par' }).selectOption({ label: 'Karim Benali' })
  await page.getByRole('button', { name: 'Valider' }).click()
  await page.getByRole('button', { name: 'Finies' }).click()
  const finie = page.locator('article', { hasText: 'Racheter des gobelets' })
  await expect(finie).toContainText('Karim Benali')
  await finie.getByRole('button', { name: 'Modifier' }).click()
  await page.getByRole('textbox', { name: 'Autre durée en minutes' }).fill('1h10')
  await page.getByRole('textbox', { name: 'Commentaire' }).fill('Le magasin était fermé, je suis allé plus loin')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(finie).toContainText('1 h 10')
  await expect(finie).toContainText('Le magasin était fermé')
  await page.goto('/#/salon/general')
  await expect(page.locator('.message-systeme').last()).toContainText('Karim Benali')
})

test('adhésion salle : pas de tâches', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('demo-role', 'adherent'))
  await page.reload()
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Tâches', exact: true })).toHaveCount(0)
})

test('salon : suggestions en tapant @ et mon nom surligné', async ({ page }) => {
  await page.goto('/#/salon/general')
  const champ = page.getByRole('textbox', { name: 'Message' })
  await champ.fill('Salut @kar')
  await expect(page.getByRole('option', { name: /Karim Benali/ })).toBeVisible()
  await champ.press('Enter')
  await expect(champ).toHaveValue('Salut @karim.benali ')
  await champ.pressSequentially('et @thomas.demo')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  const bulle = page.locator('.message.moi').last()
  await expect(bulle.locator('.mention')).toHaveText(['@Karim Benali', '@Thomas Démo'])
  await expect(bulle.locator('.mention-moi')).toHaveText('@Thomas Démo')
})

test('licence Essai : 3 séances, statut séparé de la licence', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: /Nico Thomas/ }).click()
  await page.getByRole('combobox', { name: 'Type de licence' }).selectOption('essai')
  await page.getByRole('button', { name: 'Valider', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'validée' })).toContainText('Essai (3 séances)')
  await expect(page.locator('.ligne', { hasText: 'Nico Thomas' }).locator('.etiquette').first()).toHaveText('Invité / essai')
  // un statut (clé de la salle) n'est pas changé par la licence
  await page.getByRole('button', { name: /Karim Benali/ }).click()
  await expect(page.getByRole('radio', { name: 'Clé de la salle' })).toBeChecked()
  await page.getByRole('combobox', { name: 'Type de licence' }).selectOption('salle')
  await page.getByRole('button', { name: 'Valider', exact: true }).click()
  await expect(page.locator('.ligne', { hasText: 'Karim Benali' }).locator('.etiquette').first()).toHaveText('Clé de la salle')
})

test('club : organigramme des statuts et des licenciés', async ({ page }) => {
  await page.goto('/#/club')
  await page.getByRole('link', { name: /Organigramme/ }).click()
  const statuts = page.getByRole('region', { name: 'Statuts' })
  await expect(statuts).toContainText('Président')
  await expect(statuts).toContainText('Clé de la salle')
  await expect(statuts.locator('.orga-carte', { hasText: 'Karim Benali' })).toContainText('Licence loisir')
  await expect(page.getByRole('heading', { name: /^Licence compétition · / })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Adhésion salle · 1/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Essai \(3 séances\) · 1/ })).toBeVisible()
})
