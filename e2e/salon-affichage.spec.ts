import { expect, test, type Page } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

const cadre = async (page: Page, selecteur: string) => (await page.locator(selecteur).last().boundingBox())!

test('salon : la zone de saisie reste au-dessus du menu et ne cache pas le dernier message', async ({ page }) => {
  await page.goto('/#/salon/general')
  const champ = page.getByRole('textbox', { name: 'Message' })
  for (let i = 1; i <= 8; i++) {
    await champ.fill(`Message ${i}\nsur deux lignes`)
    await page.getByRole('button', { name: 'Envoyer' }).click()
    await expect(page.locator('.message.moi').last()).toContainText(`Message ${i}`)
  }
  const verifier = async () => {
    const saisie = await cadre(page, '.composer')
    const menu = await cadre(page, '.nav')
    expect(Math.abs(saisie.y + saisie.height - menu.y)).toBeLessThanOrEqual(2) // collée au menu
    return saisie
  }
  await expect.poll(async () => {
    const m = await cadre(page, '.message')
    return m.y + m.height <= (await cadre(page, '.composer')).y
  }).toBe(true)
  await verifier()
  // en remontant dans la conversation, la saisie ne bouge pas
  await page.evaluate(() => window.scrollTo(0, 0))
  await verifier()
})
