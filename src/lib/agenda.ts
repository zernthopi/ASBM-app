import { useEffect, useState } from 'react'
import { moduleActif } from './config.ts'
import { enMinutes } from './heures.ts'
import { supabase } from './supabase.ts'

/** Ce qui n'est pas une séance mais va dans l'agenda : cours techniques, tournois, évènements */
export interface AutreRendezVous {
  cle: string
  genre: 'cours' | 'tournoi' | 'evenement'
  date: string
  debut: number
  fin: number | null
  titre: string
  lieu: string | null
  lien: string
  annule: boolean
}

export const libelleGenre = { cours: 'Cours technique', tournoi: 'Tournoi', evenement: 'Évènement' } as const

/** Cours et évènements entre deux dates (incluses). Chaque module peut être désactivé dans la config. */
export async function chargerAutres(du: string, au?: string): Promise<AutreRendezVous[]> {
  const liste: AutreRendezVous[] = []
  const vide = Promise.resolve({ data: [] as unknown[] })
  let qc = supabase.from('cours').select('id, titre, date, debut, fin, annule').gte('date', du)
  if (au) qc = qc.lte('date', au)
  let qe = supabase.from('evenements').select('id, titre, type, date, debut, fin, lieu, annule').gte('date', du)
  if (au) qe = qe.lte('date', au)
  const [cours, evts] = await Promise.all([
    moduleActif('plus') ? qc.order('date').limit(60) : vide,
    moduleActif('vie_du_club') ? qe.order('date').limit(60) : vide,
  ])
  for (const c of (cours.data ?? []) as { id: number; titre: string; date: string; debut: string; fin: string; annule: boolean }[])
    liste.push({ cle: `c${c.id}`, genre: 'cours', date: c.date, debut: enMinutes(c.debut.slice(0, 5)), fin: enMinutes(c.fin.slice(0, 5)),
      titre: c.titre, lieu: null, lien: '/cours', annule: c.annule })
  for (const e of (evts.data ?? []) as { id: number; titre: string; type: string; date: string; debut: string; fin: string | null; lieu: string; annule: boolean }[])
    liste.push({ cle: `e${e.id}`, genre: e.type.startsWith('tournoi') ? 'tournoi' : 'evenement', date: e.date, debut: enMinutes(e.debut.slice(0, 5)),
      fin: e.fin ? enMinutes(e.fin.slice(0, 5)) : null, titre: e.titre, lieu: e.lieu, lien: `/evenement/${e.id}`, annule: e.annule })
  return liste.sort((a, b) => a.date.localeCompare(b.date) || a.debut - b.debut)
}

export function useAutres(du: string, au?: string) {
  const [autres, setAutres] = useState<AutreRendezVous[]>([])
  useEffect(() => {
    void chargerAutres(du, au).then(setAutres).catch(() => setAutres([]))
  }, [du, au])
  return autres
}

/** Dimanche de la semaine d'une date ISO */
export function dimanche(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7))
  return d.toISOString().slice(0, 10)
}
