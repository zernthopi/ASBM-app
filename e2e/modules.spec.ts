import { expect, test } from '@playwright/test'

test('tâches : je prends une tâche puis je la termine', async ({ page }) => {
  await page.goto('/#/taches')
  const carte = page.locator('article', { hasText: 'Racheter des gobelets' })
  await carte.getByRole('button', { name: 'Je prends' }).click()
  await page.getByRole('button', { name: /Mes tâches/ }).click()
  const mienne = page.locator('article', { hasText: 'Racheter des gobelets' })
  await expect(mienne).toContainText('Prise par Toi')
  await mienne.getByRole('button', { name: "C'est fait" }).click()
  await page.getByRole('button', { name: 'Faites' }).click()
  await expect(page.locator('article', { hasText: 'Racheter des gobelets' })).toContainText('Faite par Toi')
})

test('salon : j’envoie un message avec une mention', async ({ page }) => {
  await page.goto('/#/salon/general')
  await page.getByRole('textbox', { name: 'Message' }).fill('Ce soir 19 h, @Karim tu viens ?')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  const bulle = page.locator('.message.moi').last()
  await expect(bulle).toContainText('Ce soir 19 h')
  await expect(bulle.locator('.mention')).toHaveText('@Karim')
})

test('buvette : une vente baisse le stock et s’annule', async ({ page }) => {
  await page.goto('/#/buvette')
  const orangina = page.locator('.produit', { hasText: 'Orangina' })
  await expect(orangina).toContainText('Stock : 6')
  await page.getByRole('button', { name: 'Vendu : Orangina' }).click()
  await expect(orangina).toContainText('Stock : 5')
  await expect(page.getByText('Bientôt épuisé')).toContainText('Orangina')
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(orangina).toContainText('Stock : 6')
})

test('buvette : ajout au stock enregistré en trésorerie', async ({ page }) => {
  await page.goto('/#/buvette')
  await page.getByRole('button', { name: '+ Nouveau produit' }).click()
  await page.getByRole('textbox', { name: 'Produit' }).fill('Ice tea')
  await page.getByRole('spinbutton', { name: 'Quantité' }).fill('12')
  await page.getByRole('textbox', { name: "Prix d'achat unitaire" }).fill('0,50')
  await page.getByRole('textbox', { name: 'Prix de vente' }).fill('1,20')
  await expect(page.getByText('Achat total')).toContainText('6,00')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.locator('.produit', { hasText: 'Ice tea' })).toContainText('Stock : 12')
  await page.goto('/#/tresorerie')
  await expect(page.getByText('Achat 12 × Ice tea')).toBeVisible()
})

test('licences : encaisser le solde d’une licence', async ({ page }) => {
  await page.goto('/#/licences')
  const nico = page.locator('details', { hasText: 'Nico T.' })
  await nico.locator('summary').click()
  await nico.getByRole('button', { name: /Encaisser/ }).click()
  await expect(nico.locator('summary')).toContainText('Payée')
})

test('licences : un versement trop gros est refusé', async ({ page }) => {
  await page.goto('/#/licences')
  const marc = page.locator('details', { hasText: 'Marc D.' })
  await marc.locator('summary').click()
  await marc.getByRole('textbox', { name: 'Montant du versement' }).fill('100')
  await marc.getByRole('button', { name: /Encaisser/ }).click()
  await expect(page.getByRole('alert')).toContainText('reste dû')
})

test('membres : le président voit ce que change une accréditation', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: /Sophie Lambert/ }).click()
  await page.getByRole('radio').nth(2).check() // clé de la salle
  await expect(page.getByText(/Pourra : prendre les clés/)).toBeVisible()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.locator('.ligne', { hasText: 'Sophie Lambert' }).locator('.etiquette').first()).toHaveText('Clé de la salle')
})

test('licencié : pas d’accès au bureau', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('demo-role', 'licencie'))
  await page.goto('/#/club')
  await page.reload()
  await expect(page.getByRole('link', { name: /Boîte à idées/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Trésorerie/ })).toHaveCount(0)
  await page.goto('/#/tresorerie')
  await page.reload()
  await expect(page.getByRole('alert')).toContainText("Tu n'as pas accès")
})

test('membres : ajouter un membre sans e-mail donne un identifiant et un code', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: '+ Ajouter un membre' }).click()
  await page.getByRole('textbox', { name: 'Prénom', exact: true }).fill('Élodie')
  await page.getByRole('textbox', { name: 'Nom', exact: true }).fill('Martin')
  await page.getByRole('button', { name: 'Créer le compte' }).click()
  const carte = page.getByRole('status').filter({ hasText: 'Identifiant' })
  await expect(carte).toContainText('elodie.martin')
  await expect(carte).toContainText(/Code : \d{6}/)
})

test('club : changer mon code', async ({ page }) => {
  await page.goto('/#/club')
  await page.getByRole('button', { name: 'Changer mon code de connexion' }).click()
  await page.getByRole('textbox', { name: 'Nouveau code' }).fill('482913')
  await page.getByRole('textbox', { name: 'Confirmer le code' }).fill('482913')
  await page.getByRole('button', { name: 'Changer', exact: true }).click()
  await expect(page.getByText('Code changé ✓')).toBeVisible()
})
