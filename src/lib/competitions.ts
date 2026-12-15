// Tournois et résultats FFBF / ITSF : même données et mêmes règles que la page Compétitions du site
// (asbm13.github.io). Le fichier public/competitions.json est régénéré à chaque déploiement et chaque matin
// (scripts/competitions/maj.mjs) depuis l'API publique api.tablesoccer.org.
import { useEffect, useState } from 'react'
import { config } from './config.ts'

/** [prénom, nom, pays, code joueur] */
export type Joueur = [string, string, string, string]
export interface TournoiFfbf {
  code: string; nom: string; debut: string; fin: string; ville: string; adresse?: string; pays: string
  region: string; codeRegion: string; categorie: string; groupe: 'loisir' | 'regional' | 'national' | 'championnat'
  table: string; lien: string; info?: string; organisateur: { sigle: string; nom: string }; statut: string
}
export interface TournoiItsf {
  code: string; nom: string; debut: string; fin: string; ville: string; pays: string
  categorie: string; table: string; lien: string; statut: string
}
export interface Podium { nom: string; podium: { rang: number; joueurs: Joueur[] }[] }
export interface ResultatClub {
  code: string; nom: string; debut: string; fin: string; ville: string; pays: string; categorie: string; table: string; lien: string
  epreuves: { nom: string; equipes: number; classements: { rang: number; joueurs: Joueur[] }[] }[]
}
export interface Competitions {
  maj: string
  sources: { itsf: string; ffbf: string }
  itsf?: { calendrier: TournoiItsf[]; resultats: (TournoiItsf & { epreuves: Podium[] })[] }
  ffbf?: { saison: string; calendrier: TournoiFfbf[]; resultats: (TournoiFfbf & { epreuves: Podium[] })[] }
  club?: { sigle: string; joueurs: { code: string; prenom: string; nom: string; pays: string }[]; resultats: ResultatClub[] }
  /** Logos officiels des catégories ITSF : chemin dans public/ (copié au build) ou adresse d'origine */
  logos?: Record<string, string>
}

export const urlLogo = (chemin: string | undefined) => (!chemin ? null : /^https?:/.test(chemin) ? chemin : `${import.meta.env.BASE_URL}${chemin}`)

let cache: Promise<Competitions> | null = null
/** Charge public/competitions.json une fois par session (toujours la dernière version publiée). */
export function chargerCompetitions(): Promise<Competitions> {
  cache ??= fetch(`${import.meta.env.BASE_URL}competitions.json`, { cache: 'no-cache' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json() as Promise<Competitions>
    })
    .catch((e) => {
      cache = null
      throw e
    })
  return cache
}

export function useCompetitions() {
  const [donnees, setDonnees] = useState<Competitions | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => {
    let actif = true
    chargerCompetitions()
      .then((d) => actif && setDonnees(d))
      .catch(() => actif && setErreur('Calendrier des tournois indisponible pour le moment.'))
    return () => {
      actif = false
    }
  }, [])
  return { donnees, erreur }
}

// ---------------------------------------------------------------- libellés (comme sur le site)

export const GROUPES_FFBF = [
  { id: 'loisir', libelle: 'Open Loisir' },
  { id: 'regional', libelle: 'Régionaux' },
  { id: 'national', libelle: 'Nationaux' },
  { id: 'championnat', libelle: 'Championnats' },
] as const

/** Classe de couleur d'une catégorie de tournoi (ITSF ou FFBF). */
export function classeCategorie(nom: string) {
  if (/gold/i.test(nom)) return 'gold'
  if (/world series/i.test(nom)) return 'ws'
  if (/ITSF (500|750|1000)|World Cup|Champions League/i.test(nom)) return 'i500'
  if (/ITSF 250/i.test(nom)) return 'i250'
  if (nom === 'Open Loisir') return 'loisir'
  if (nom === 'Open Régional') return 'regional'
  if (nom === 'Open National') return 'national'
  if (/championnat|coupe/i.test(nom)) return 'championnat'
  return 'autre'
}

const COURTS: Record<string, string> = {
  'Championnat Régional Individuel': 'Régional individuel',
  'Championnat Régional Club': 'Régional clubs',
  'Championnats de France Individuels': 'France individuels',
  'Championnats de France des Clubs': 'France clubs',
  'Coupe de France des Clubs': 'Coupe de France',
  'World Series Bonzini': 'World Series',
}
export const libelleCategorie = (nom: string) => COURTS[nom] ?? nom
export const libelleTable = (nom: string) => (nom === 'Other' || !nom ? 'Autre table' : nom)
export const slugTable = (nom: string) =>
  (nom || 'autre').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Marques de table présentes, triées par nombre de tournois (« Autre » à la fin). */
export function marquesPresentes(liste: { table: string }[]) {
  const compte = new Map<string, number>()
  for (const t of liste) compte.set(t.table || 'Other', (compte.get(t.table || 'Other') ?? 0) + 1)
  return [...compte.entries()]
    .sort((a, b) => (a[0] === 'Other' ? 1 : b[0] === 'Other' ? -1 : b[1] - a[1] || a[0].localeCompare(b[0])))
    .map(([nom, nombre]) => ({ nom, nombre, slug: slugTable(nom) }))
}

export const place = (rang: number) => (rang === 1 ? '1er' : `${rang}e`)

/** Drapeau en émoji à partir du code pays à 2 lettres (« FR » → 🇫🇷). */
export function drapeau(code: string) {
  return /^[A-Z]{2}$/i.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : ''
}
const pays = (() => {
  try {
    return new Intl.DisplayNames(['fr'], { type: 'region' })
  } catch {
    return null
  }
})()
export const nomPays = (code: string) => (code && pays?.of(code.toUpperCase())) || code

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const d = (iso: string) => new Date(`${iso}T12:00:00Z`)
export const moisAnnee = (iso: string) => `${MOIS[d(iso).getUTCMonth()]} ${d(iso).getUTCFullYear()}`
/** « sam. 10 – dim. 11 janv. » ou « sam. 10 janvier » */
export function plageDates(debut: string, fin: string) {
  const a = d(debut)
  const b = d(fin || debut)
  const jour = (x: Date) => `${JOURS[x.getUTCDay()]} ${x.getUTCDate()}`
  if (debut === fin || !fin) return `${jour(a)} ${MOIS[a.getUTCMonth()]}`
  if (a.getUTCMonth() === b.getUTCMonth()) return `${jour(a)} – ${jour(b)} ${MOIS[a.getUTCMonth()]}`
  const court = (x: Date) => MOIS[x.getUTCMonth()]!.replace(/^(janv|févr|avr|juil|sept|oct|nov|déc)\p{L}*/u, '$1.')
  return `${jour(a)} ${court(a)} – ${jour(b)} ${court(b)}`
}

export function parMois<T extends { debut: string }>(liste: T[]) {
  const groupes: { mois: string; tournois: T[] }[] = []
  for (const t of liste) {
    const m = moisAnnee(t.debut)
    const dernier = groupes[groupes.length - 1]
    if (dernier && dernier.mois === m) dernier.tournois.push(t)
    else groupes.push({ mois: m, tournois: [t] })
  }
  return groupes
}

/** Niveau ITSF suffisant pour l'agenda : « ITSF 250 » et plus, World Series, World Cup, Champions League. */
export function itsfAuNiveau(categorie: string, min = config.competitions.agenda_itsf_min) {
  if (/world (series|cup|championships)|champions league/i.test(categorie)) return true
  const n = /ITSF (\d+)/i.exec(categorie)
  return !!n && Number(n[1]) >= min
}

/** Tournois externes à montrer dans l'agenda : FFBF de la région du club + ITSF 250+ en France (sans doublon). */
export function tournoisAgenda(c: Competitions, du: string, au: string) {
  const { region_ffbf } = config.competitions
  const dedans = (t: { debut: string; fin: string; statut: string }) => t.statut !== 'finished' && (t.fin || t.debut) >= du && t.debut <= au
  const vus = new Set<string>()
  const liste: { code: string; nom: string; debut: string; fin: string; ville: string; categorie: string; lien: string; source: 'ffbf' | 'itsf' }[] = []
  for (const t of c.ffbf?.calendrier ?? [])
    if (t.codeRegion === region_ffbf && dedans(t) && !vus.has(t.code)) {
      vus.add(t.code)
      liste.push({ code: t.code, nom: t.nom, debut: t.debut, fin: t.fin, ville: t.ville, categorie: t.categorie, lien: t.lien, source: 'ffbf' })
    }
  for (const t of c.itsf?.calendrier ?? [])
    if (t.pays === 'FR' && itsfAuNiveau(t.categorie) && dedans(t) && !vus.has(t.code)) {
      vus.add(t.code)
      liste.push({ code: t.code, nom: t.nom, debut: t.debut, fin: t.fin, ville: t.ville, categorie: t.categorie, lien: t.lien, source: 'itsf' })
    }
  return liste.sort((a, b) => a.debut.localeCompare(b.debut) || a.nom.localeCompare(b.nom))
}
