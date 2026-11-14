import { describe, expect, it } from 'vitest'
import { courbeAffluence, couleurAffluence, pic } from './affluence.ts'
import { crans, enHHMM, enMinutes, enTexte } from './heures.ts'

const echelle = [
  { personnes: 0, couleur: '#E1EBF3' },
  { personnes: 2, couleur: '#8FD6F5' },
  { personnes: 4, couleur: '#2AA9E0' },
  { personnes: 6, couleur: '#075A8F' },
  { personnes: 8, couleur: '#0B1D3A' },
]

describe('heures', () => {
  it('convertit dans les deux sens', () => {
    expect(enMinutes('22:45')).toBe(1365)
    expect(enHHMM(1365)).toBe('22:45')
    expect(enTexte(1080)).toBe('18 h')
    expect(enTexte(1365)).toBe('22 h 45')
  })
  it('liste les crans des horloges', () => {
    const c = crans('16:00', '23:45', 15)
    expect(c).toHaveLength(32)
    expect(c[0]).toBe(960)
    expect(c.at(-1)).toBe(1425)
  })
})

describe('affluence', () => {
  const presences = [
    { statut: 'oui' as const, arrivee: '17:00', depart: '22:45' },
    { statut: 'oui' as const, arrivee: '18:00', depart: '22:00' },
    { statut: 'peut_etre' as const, arrivee: '19:00', depart: '21:00' },
  ]
  const points = courbeAffluence(presences, '17:00', '23:00', 15, 0.5)

  it('compte par quart d’heure, départ exclu', () => {
    const v = (h: string) => points.find((p) => p.minute === enMinutes(h))!.valeur
    expect(v('17:00')).toBe(1)
    expect(v('18:00')).toBe(2)
    expect(v('19:00')).toBe(2.5)
    expect(v('21:00')).toBe(2)
    expect(v('22:00')).toBe(1)
    expect(v('22:45')).toBe(0)
  })
  it('trouve le pic', () => {
    expect(pic(points)).toEqual({ minute: enMinutes('19:00'), valeur: 2.5 })
  })
  it('colore sur une échelle absolue', () => {
    expect(couleurAffluence(0, echelle)).toBe('#E1EBF3')
    expect(couleurAffluence(4, echelle)).toBe('#2AA9E0')
    expect(couleurAffluence(12, echelle)).toBe('#0B1D3A')
    expect(couleurAffluence(3, echelle)).toMatch(/^#[0-9A-F]{6}$/)
  })
})

import { fenetre, plagePic, tranches } from './affluence.ts'

describe('tranches (courbe du créneau)', () => {
  const gens = [
    { statut: 'oui' as const, a: 1110, d: 1260 },
    { statut: 'oui' as const, a: 1140, d: 1320 },
    { statut: 'peut_etre' as const, a: 1230, d: 1320 },
    { statut: 'oui' as const, a: 1035, d: 1365 }, // 17 h 15 – 22 h 45
  ]
  it('élargit la fenêtre à l’heure pleine', () => {
    expect(fenetre(gens, 1080, 1320)).toEqual({ t0: 1020, t1: 1380 })
    expect(fenetre([], 1080, 1320)).toEqual({ t0: 1080, t1: 1320 })
  })
  it('compte au milieu de chaque quart d’heure', () => {
    const ts = tranches(gens, fenetre(gens, 1080, 1320), 15, 0.5)
    expect(ts).toHaveLength(24)
    expect(ts.find((t) => t.debut === 1020)!.tot).toBe(0) // 17 h – 17 h 15
    expect(ts.find((t) => t.debut === 1035)!.tot).toBe(1)
    expect(ts.find((t) => t.debut === 1230)!).toMatchObject({ tot: 3.5, surs: 3, peut: 1 })
    const p = plagePic(ts, 15)!
    expect(p.debut).toBe(1230)
    expect(p.fin).toBe(1260)
  })
})
