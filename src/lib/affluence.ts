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
