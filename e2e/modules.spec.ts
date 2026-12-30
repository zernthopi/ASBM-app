import { expect, test } from '@playwright/test'
import { brancherCompetitions } from './competitions-fixture.ts'

test.beforeEach(({ page }) => brancherCompetitions(page))

test('tâches : je prends une tâche puis je la termine', async ({ page }) => {
  await page.goto('/#/taches')
  const carte = page.locator('article', { hasText: 'Racheter des gobelets' })
  await carte.getByRole('button', { name: 'Je prends' }).click()
  await page.getByRole('button', { name: /Mes tâches/ }).click()
  const mienne = page.locator('article', { hasText: 'Racheter des gobelets' })
  await expect(mienne).toContainText('Prise par Toi')
  await mienne.getByRole('button', { name: "C'est fait" }).click()
  await page.getByRole('combobox', { name: 'Temps passé' }).selectOption('45')
  await page.getByRole('button', { name: 'Valider' }).click()
  await page.getByRole('button', { name: 'Finies' }).click()
  await expect(page.locator('article', { hasText: 'Racheter des gobelets' })).toContainText('45 min')
  await expect(page.locator('article', { hasText: 'Racheter des gobelets' })).toContainText('Finie par Toi')
  // la fin de la tâche est annoncée dans Général
  await page.goto('/#/salon/general')
  await expect(page.locator('.message-systeme').last()).toContainText('Racheter des gobelets')
})

test('tâches : onglets, durée et catégories éditables par le bureau', async ({ page }) => {
  await page.goto('/#/taches')
  await expect(page.getByText('rotation', { exact: false }).or(page.getByText('faire tourner les tâches', { exact: false }))).toBeVisible()
  for (const o of ['To-do', 'Mes tâches', 'Finies']) await expect(page.getByRole('button', { name: new RegExp(`^${o}`) })).toBeVisible()
  await page.getByRole('button', { name: 'Catégories' }).click()
  await page.getByRole('textbox', { name: 'Nouvelle catégorie' }).fill('Communication')
  await page.getByRole('button', { name: 'Ajouter' }).click()
  await page.getByRole('button', { name: 'Fermer' }).click()
  await page.getByRole('button', { name: '+ Nouvelle tâche' }).click()
  await page.getByRole('textbox', { name: 'Titre' }).fill('Affiche du tournoi')
  await page.getByRole('combobox', { name: 'Catégorie' }).selectOption({ label: 'Communication' })
  await page.getByRole('combobox', { name: 'Durée estimée' }).selectOption('90')
  await page.getByRole('button', { name: 'Créer' }).click()
  await expect(page.locator('article', { hasText: 'Affiche du tournoi' })).toContainText('1 h 30')
  await expect(page.locator('article', { hasText: 'Affiche du tournoi' })).toContainText('Communication')
})

test('salon : j’envoie un message avec une mention', async ({ page }) => {
  await page.goto('/#/salon/general')
  await page.getByRole('textbox', { name: 'Message' }).fill('Ce soir 19 h, @karim.benali tu viens ? @Sophie aussi.')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  const bulle = page.locator('.message.moi').last()
  await expect(bulle).toContainText('Ce soir 19 h')
  await expect(bulle.locator('.mention')).toHaveText(['@Karim Benali', '@Sophie Lambert'])
})

test('salon : quatre canaux, Compétitions réservé aux licences compétition', async ({ page }) => {
  await page.goto('/#/salon')
  const canaux = page.getByRole('navigation', { name: 'Canaux' }).getByRole('link')
  await expect(canaux).toHaveText(['Général', 'Compétitions', 'Bureau', 'Retours appli'])
  await page.evaluate(() => localStorage.setItem('demo-role', 'cle_salle'))
  await page.reload() // Thomas Démo a une licence compétition
  await expect(canaux).toHaveText(['Général', 'Compétitions', 'Retours appli'])
})

test('membres : le président voit ce que change une accréditation', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: /Sophie Lambert/ }).click()
  await page.getByRole('radio', { name: 'Clé de la salle' }).check()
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
  await expect(page.getByRole('link', { name: /Membres et accès/ })).toHaveCount(0)
  await page.goto('/#/membres')
  await page.reload()
  await expect(page.getByRole('alert')).toContainText("Tu n'as pas accès")
})

test('membres : le bureau valide une licence pour la saison', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: /Léa Petit/ }).click()
  await page.getByRole('combobox', { name: 'Type de licence' }).selectOption('decouverte')
  await page.getByRole('button', { name: 'Valider', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'validée' })).toContainText('Licence découverte')
  await expect(page.locator('.ligne', { hasText: 'Léa Petit' }).locator('.etiquette').first()).toHaveText('Licencié')
})

test('responsable informatique : crée des comptes, pas de licences', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('demo-role', 'informatique'))
  await page.goto('/#/membres')
  await page.reload()
  await expect(page.getByRole('button', { name: '+ Ajouter un membre' })).toBeVisible()
  await page.getByRole('button', { name: /Sophie Lambert/ }).click()
  await expect(page.getByRole('combobox', { name: 'Type de licence' })).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: 'Statut' })).toBeVisible()
})

test('tournoi : ne remplace pas Coral, « J’y vais », partenaire et covoiturage', async ({ page }) => {
  await page.goto('/#/evenements')
  await page.getByRole('link', { name: /Open Loisir de Marseille/ }).click()
  await expect(page.getByRole('note').filter({ hasText: 'Coral' })).toBeVisible()
  await page.getByRole('button', { name: 'J’y vais' }).click()
  await expect(page.getByRole('button', { name: 'Je n’y vais plus' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Partenaires et déplacement' })).toBeVisible()
})

test('cours : sans nombre de places, visible dans l’agenda et annoncé', async ({ page }) => {
  await page.goto('/#/cours')
  await page.getByRole('button', { name: '+ Nouveau cours' }).click()
  await expect(page.getByRole('textbox', { name: 'Titre' })).toHaveAttribute('placeholder', /la grille/)
  await expect(page.getByRole('spinbutton', { name: 'Places' })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Titre' }).fill('Le tir en snake')
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.goto('/#/agenda')
  await expect(page.locator('.rdv-cours', { hasText: 'Le tir en snake' })).toBeVisible()
  await page.goto('/#/salon/general')
  await expect(page.locator('.message-systeme').last()).toContainText('Le tir en snake')
})

test('accueil : semaine en cours et prochain tournoi en bas', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('prochains événements / entraînements')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Prochain tournoi' })).toBeVisible()
  await expect(page.locator('.lien-carte').last()).toContainText('Open Loisir de Marseille')
})

test('membres : ajouter un membre sans e-mail donne un identifiant et un code', async ({ page }) => {
  await page.goto('/#/membres')
  await page.getByRole('button', { name: '+ Ajouter un membre' }).click()
  await page.getByRole('textbox', { name: 'Prénom', exact: true }).fill('Élodie')
  await page.getByRole('textbox', { name: 'Nom', exact: true }).fill('Martin')
  await page.getByRole('button', { name: 'Créer le compte' }).click()
  const carte = page.getByRole('status').filter({ hasText: 'Identifiant' })
  await expect(carte).toContainText('elodie.martin')
  await expect(carte).toContainText(/Appli : http.*\//)
  await expect(carte).toContainText(/Code : \d{6}/)
})

test('paramètres : mon compte et changer mon code', async ({ page }) => {
  await page.goto('/#/parametres')
  await expect(page.getByText('thomas.demo')).toBeVisible()
  await page.getByRole('button', { name: 'Changer mon code de connexion' }).click()
  await page.getByRole('textbox', { name: 'Nouveau code' }).fill('482913')
  await page.getByRole('textbox', { name: 'Confirmer le code' }).fill('482913')
  await page.getByRole('button', { name: 'Changer', exact: true }).click()
  await expect(page.getByText('Code changé ✓')).toBeVisible()
})

test('membres : décompte par rôle et par licence (clé et bureau compris)', async ({ page }) => {
  await page.goto('/#/membres')
  await expect(page.getByRole('heading', { name: 'Rôles' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Licenciés · 8' })).toBeVisible()
  for (const [n, t] of [['1', 'découverte'], ['3', 'loisir'], ['3', 'compétition'], ['1', 'adhérent']])
    await expect(page.locator('.tuile', { hasText: new RegExp(`^${n}${t}$`) })).toBeVisible()
  await page.locator('.tuile', { hasText: /compétition$/ }).click()
  await expect(page.locator('.liste > .ligne')).toHaveCount(3)
})

test('club : site et réseaux en pictos, sections FFBF et Coral', async ({ page }) => {
  await page.goto('/#/club')
  await expect(page.getByRole('link', { name: 'Site', exact: true })).toHaveAttribute('href', 'https://asbm13.github.io')
  await expect(page.getByRole('link', { name: 'Facebook', exact: true })).toHaveAttribute('href', /facebook\.com/)
  await expect(page.getByRole('link', { name: 'YouTube', exact: true })).toHaveAttribute('href', 'https://www.youtube.com/@babyfootmarseille')
  await expect(page.getByRole('link', { name: /Site de la FFBF/ })).toHaveAttribute('href', 'https://ffbabyfoot.fr/')
  await expect(page.getByRole('link', { name: /L’appli de la FFBF/ })).toHaveAttribute('href', 'https://app.ffbabyfoot.fr/')
  await expect(page.getByRole('link', { name: /^Coral Tournois/ })).toHaveAttribute('href', 'https://app.tablesoccer.org/')
  await expect(page.getByRole('link', { name: /Règles officielles ITSF/ })).toHaveAttribute('href', 'https://tablesoccer.org/rules')
})

test('salon : le bureau efface n’importe quel message, un licencié seulement les siens', async ({ page }) => {
  await page.goto('/#/salon/general')
  page.on('dialog', (d) => void d.accept())
  const sophie = page.locator('.message', { hasText: 'Qui vient ce soir' })
  await sophie.getByRole('button', { name: 'Effacer' }).click()
  await expect(sophie).toHaveCount(0)
  const trace = page.locator('.message', { hasText: 'message effacé' })
  await expect(trace).toHaveCount(1)
  await trace.getByRole('button', { name: 'Retirer' }).click()
  await expect(trace).toHaveCount(0)
  const auto = page.locator('.message-systeme', { hasText: 'Sortir les poubelles' })
  await auto.getByRole('button', { name: 'Effacer' }).click()
  await expect(auto).toHaveCount(0)

  await page.evaluate(() => localStorage.setItem('demo-role', 'licencie'))
  await page.reload()
  await expect(page.locator('.message', { hasText: 'Moi ! J’ouvre' }).getByRole('button', { name: 'Effacer' })).toHaveCount(0)
  await expect(page.locator('.message-systeme').getByRole('button', { name: 'Effacer' })).toHaveCount(0)
})
