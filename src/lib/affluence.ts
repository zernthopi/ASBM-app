import { enMinutes } from './heures.ts'

export type Statut = 'oui' | 'peut_etre'
export interface Presence { statut: Statut; arrivee: string; depart: string }
export interface Palier { personnes: number; couleur: string }
export interface Point { minute: number; valeur: number }

/**
 * Affluence prévue par tranche de `pas` minutes entre `debut` et `fin` (HH:MM).
 * Une personne compte dans une tranche si elle est là au début de la tranche
 * (arrivée ≤ t < départ). « Peut-être » compte `poidsPeutEtre`.
 */
export function courbeAffluence(
  presences: Presence[],
  debut: string,
  fin: string,
  pas: number,
  poidsPeutEtre: number,
): Point[] {
  const intervalles = presences.map((p) => ({
    a: enMinutes(p.arrivee),
    d: enMinutes(p.depart),
    poids: p.statut === 'oui' ? 1 : poidsPeutEtre,
  }))
  const points: Point[] = []
  for (let t = enMinutes(debut); t <= enMinutes(fin); t += pas) {
    const valeur = intervalles.reduce((s, i) => (i.a <= t && t < i.d ? s + i.poids : s), 0)
    points.push({ minute: t, valeur })
  }
  return points
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]
const versHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()

/** Couleur d'une valeur sur l'échelle absolue (interpolation linéaire, plafonnée au dernier palier). */
export function couleurAffluence(valeur: number, echelle: Palier[]): string {
  const premier = echelle[0]!
  const dernier = echelle[echelle.length - 1]!
  if (valeur <= premier.personnes) return premier.couleur
  if (valeur >= dernier.personnes) return dernier.couleur
  for (let i = 1; i < echelle.length; i++) {
    const a = echelle[i - 1]!
    const b = echelle[i]!
    if (valeur <= b.personnes) {
      const k = (valeur - a.personnes) / (b.personnes - a.personnes)
      const [ca, cb] = [hex(a.couleur), hex(b.couleur)]
      return versHex(ca.map((v, j) => v + (cb[j]! - v) * k))
    }
  }
  return dernier.couleur
}

/** Pic d'affluence (valeur max et première heure où il est atteint). */
export function pic(points: Point[]): Point | null {
  return points.reduce<Point | null>((m, p) => (m === null || p.valeur > m.valeur ? p : m), null)
}

export interface Personne { statut: Statut; a: number; d: number }
export interface Tranche { debut: number; tot: number; surs: number; peut: number }
export interface Fenetre { t0: number; t1: number }

/**
 * Fenêtre affichée : horaires officiels, élargie à l'heure pleine pour couvrir
 * toutes les présences (ex. quelqu'un qui arrive à 17 h 15 → la courbe démarre à 17 h).
 */
export function fenetre(personnes: Personne[], debutOfficiel: number, finOfficielle: number): Fenetre {
  const a = Math.min(debutOfficiel, ...personnes.map((p) => p.a))
  const d = Math.max(finOfficielle, ...personnes.map((p) => p.d))
  return { t0: Math.floor(a / 60) * 60, t1: Math.ceil(d / 60) * 60 }
}

/** Tranches de `pas` minutes ; une personne compte si elle est là au milieu de la tranche. */
export function tranches(personnes: Personne[], f: Fenetre, pas: number, poidsPeutEtre: number): Tranche[] {
  const out: Tranche[] = []
  for (let t = f.t0; t < f.t1; t += pas) {
    const milieu = t + pas / 2
    let tot = 0, surs = 0, peut = 0
    for (const p of personnes)
      if (p.a <= milieu && milieu < p.d) {
        if (p.statut === 'oui') { tot += 1; surs++ } else { tot += poidsPeutEtre; peut++ }
      }
    out.push({ debut: t, tot, surs, peut })
  }
  return out
}

/** Plage du pic : première tranche au maximum et fin du plateau qui suit. */
export function plagePic(ts: Tranche[], pas: number): { debut: number; fin: number; tranche: Tranche } | null {
  if (!ts.length) return null
  const max = Math.max(...ts.map((t) => t.tot))
  if (max === 0) return null
  const i = ts.findIndex((t) => t.tot === max)
  let j = i
  while (j + 1 < ts.length && ts[j + 1]!.tot === max) j++
  return { debut: ts[i]!.debut, fin: ts[j]!.debut + pas, tranche: ts[i]! }
}
