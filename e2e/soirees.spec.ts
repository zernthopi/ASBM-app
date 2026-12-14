import { expect, test } from '@playwright/test'

test('agenda : les soirées à venir et leur clé', async ({ page }) => {
  await page.goto('/#/agenda')
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await expect(page.getByText('Semaine prochaine').or(page.getByText('Cette semaine')).first()).toBeVisible()
  await expect(page.getByText('Ouverture à prendre').first()).toBeVisible()
})

test('créneau : je viens 17 h 15 – 23 h et je prends la clé', async ({ page }) => {
  await page.goto('/#/agenda')
  await page.locator('a.carte-seance:not(.passee):not([class*=rdv-])').first().click()
  await expect(page.getByRole('heading', { name: 'Affluence prévue' })).toBeVisible()

  await page.getByRole('button', { name: 'Oui', exact: true }).click()
  await page.getByRole('button', { name: "J'arrive à : une heure plus tôt" }).click()
  await page.getByRole('button', { name: "J'arrive à : 15 minutes plus tard" }).click()
  await page.getByRole('button', { name: 'Je pars à : une heure plus tard' }).click()
  await expect(page.getByRole('group', { name: /J'arrive à 17 h 15/ })).toBeVisible()
  await expect(page.getByRole('group', { name: /Je pars à 23 h 00/ })).toBeVisible()
  await expect(page.getByText('Enregistré ✓')).toBeVisible()
  // avant l'ouverture et après la fermeture : deux alertes
  await expect(page.getByText(/la salle sera encore fermée/)).toBeVisible()
  await expect(page.getByText(/Pour rester jusqu’à 23 h/)).toBeVisible()

  await page.getByRole('button', { name: /J'ouvre à 17 h 15/i }).click()
  await expect(page.locator('.ligne-cle').filter({ hasText: 'Toi' })).toContainText('ouvre en premier')
  await expect(page.getByText(/la salle sera encore fermée/)).toHaveCount(0)

  await page.getByRole('button', { name: 'Me retirer' }).first().click()
  await expect(page.locator('.ligne-cle').filter({ hasText: 'Toi' })).toHaveCount(0)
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
  await expect(page.getByText(/salle ouverte à 19 h/)).toBeVisible()
  await expect(page.getByText(/fermeture à 22 h/)).toBeVisible()
})
