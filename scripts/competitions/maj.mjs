// Met à jour public/competitions.json avant le build de l'appli (calendriers et résultats FFBF / ITSF,
// résultats des joueurs du club). Même source et même collecte que le site du club (asbm13.github.io) :
// l'API publique api.tablesoccer.org, via core.mjs (copie de scripts/competitions-core.mjs du site).
// En cas d'échec réseau, chaque partie garde ses données précédentes : le build continue toujours.
//
//   node scripts/competitions/maj.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { API, collecter } from './core.mjs'

const FICHIER = new URL('../../public/competitions.json', import.meta.url)
const SOURCES = { itsf: 'https://www.tablesoccer.org/tournaments', ffbf: 'https://coral.ffbabyfoot.fr/tournaments/' }

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
async function api(organisation, chemin) {
  const entetes = { 'Content-Type': 'application/json', 'X-Organization': organisation, 'X-Locale': organisation === 'ITSF' ? 'en' : 'fr' }
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(`${API}/${chemin}`, { headers: entetes, signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error(`${chemin} : HTTP ${r.status}`)
      return await r.json()
    } catch (e) {
      if (essai >= 2) throw e
      await pause(1500)
    }
  }
}

async function principal() {
  const avant = JSON.parse(await readFile(FICHIER, 'utf8').catch(() => '{}'))
  const aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
  const erreurs = []
  const d = await collecter(api, aujourdhui, { journal: (m) => erreurs.push(m) })
  const sortie = {
    maj: d.itsf || d.ffbf ? new Date().toISOString() : avant.maj,
    sources: SOURCES,
    itsf: d.itsf ? { calendrier: d.itsf.calendrier, resultats: d.itsf.resultats } : avant.itsf,
    ffbf: d.ffbf ? { saison: d.ffbf.saison, calendrier: d.ffbf.calendrier, resultats: d.ffbf.resultats } : avant.ffbf,
    club: d.club ? { sigle: d.club.sigle, joueurs: d.club.joueurs, resultats: d.club.resultats } : avant.club,
  }
  await writeFile(FICHIER, JSON.stringify(sortie))
  console.log(`Compétitions : ITSF ${sortie.itsf?.calendrier?.length ?? 0} à venir, FFBF ${sortie.ffbf?.calendrier?.length ?? 0} tournois, `
    + `club ${sortie.club?.resultats?.length ?? 0} tournois.`)
  for (const e of erreurs) console.warn(`Compétitions : mise à jour partielle impossible (${e}). Données précédentes conservées.`)
}

principal().catch((e) => console.warn(`Compétitions : mise à jour impossible (${e.message}). Données précédentes conservées.`))
