import type { Page } from '@playwright/test'

// Calendriers FFBF / ITSF fictifs, datés à partir d'aujourd'hui : les parcours ne dépendent pas des vraies données.
const jour = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const ffbf = (code: string, nom: string, n: number, region: [string, string], groupe: string, categorie: string, table: string, sigle = 'AUTRE') => ({
  code, nom, debut: jour(n), fin: jour(n + 1), ville: nom.split(' ').pop(), adresse: '', pays: 'FR', region: region[1], codeRegion: region[0],
  categorie, groupe, table, lien: `https://app.tablesoccer.org/p/${code}`, organisateur: { sigle, nom: sigle }, statut: 'created',
})
const PACA: [string, string] = ['FRPAC', 'Provence-Alpes-Côte d’Azur']
export const competitionsFictives = () => ({
  maj: new Date().toISOString(),
  sources: { itsf: 'https://www.tablesoccer.org/tournaments', ffbf: 'https://coral.ffbabyfoot.fr/tournaments/' },
  ffbf: {
    saison: '2026/2027',
    calendrier: [
      ffbf('F1', 'Open Régional de Marseille', 20, PACA, 'regional', 'Open Régional', 'Bonzini', 'ASBM'),
      ffbf('F2', 'Open Loisir de Nice', 30, PACA, 'loisir', 'Open Loisir', 'Bonzini'),
      ffbf('F3', 'Open National de Lyon', 40, ['FRARA', 'Auvergne-Rhône-Alpes'], 'national', 'Open National', 'Bonzini'),
      ffbf('F4', 'Open Loisir de Lille', 50, ['FRHDF', 'Hauts-de-France'], 'loisir', 'Open Loisir', 'Leonhart'),
    ],
    resultats: [{ ...ffbf('R2', 'Open Régional de Toulon', -10, PACA, 'regional', 'Open Régional', 'Bonzini'), statut: 'finished',
      epreuves: [{ nom: 'Open Double', podium: [{ rang: 1, joueurs: [['Jonathan', 'Bonet', 'FR', 'J1'], ['Ana', 'Lopez', 'FR', 'X1']] }] }] }],
  },
  itsf: {
    calendrier: [
      { code: 'I1', nom: 'Open National de Montreuil (ITSF 500)', debut: jour(25), fin: jour(26), ville: 'Montreuil', pays: 'FR', categorie: 'ITSF 500', table: 'Bonzini', lien: 'https://app.tablesoccer.org/p/I1', statut: 'created' },
      { code: 'I2', nom: 'World Cup Hamburg', debut: jour(35), fin: jour(38), ville: 'Hamburg', pays: 'DE', categorie: 'World Cup', table: 'Leonhart', lien: '', statut: 'created' },
      { code: 'I3', nom: 'Gold Finals Paris', debut: jour(45), fin: jour(45), ville: 'Paris', pays: 'FR', categorie: 'Gold Finals', table: 'Bonzini', lien: '', statut: 'created' },
    ],
    resultats: [{ code: 'R1', nom: 'European Championships', debut: jour(-20), fin: jour(-18), ville: 'Wien', pays: 'AT', categorie: 'ITSF 1000', table: 'Leonhart',
      lien: 'https://app.tablesoccer.org/p/R1', statut: 'finished', epreuves: [{ nom: 'Open Singles', podium: [{ rang: 1, joueurs: [['Max', 'Muster', 'AT', 'Z1']] }] }] }],
  },
  club: {
    sigle: 'ASBM',
    joueurs: [{ code: 'J1', prenom: 'Jonathan', nom: 'Bonet', pays: 'FR' }],
    resultats: [{ code: 'R2', nom: 'Open Régional de Toulon', debut: jour(-10), fin: jour(-10), ville: 'Toulon', pays: 'FR', categorie: 'Open Régional', table: 'Bonzini',
      lien: 'https://app.tablesoccer.org/p/R2', epreuves: [{ nom: 'Open Double', equipes: 24, classements: [{ rang: 1, joueurs: [['Jonathan', 'Bonet', 'FR', 'J1'], ['Ana', 'Lopez', 'FR', 'X1']] }] },
        { nom: 'Open Simple', equipes: 40, classements: [{ rang: 5, joueurs: [['Jonathan', 'Bonet', 'FR', 'J1']] }] }] }],
  },
})

export const brancherCompetitions = (page: Page) => page.route('**/competitions.json', (r) => r.fulfill({ json: competitionsFictives() }))
