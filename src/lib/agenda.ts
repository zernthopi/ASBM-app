import { useEffect, useState } from 'react'
import { chargerCompetitions, libelleCategorie, tournoisAgenda } from './competitions.ts'
import { config, moduleActif } from './config.ts'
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
  /** Tournoi FFBF / ITSF hors club : page officielle (Coral, ITSF), ouverte dans un nouvel onglet */
  externe?: boolean
  /** Sans heure (tournoi sur une ou plusieurs journées) */
  journee?: boolean
  dateFin?: string
  categorie?: string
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
  // Tournois FFBF de la région et ITSF 250+ en France (sauf s'ils sont déjà au calendrier du club le même jour)
  try {
    const fin = au ?? new Date(new Date(`${du}T12:00:00Z`).getTime() + config.competitions.agenda_jours * 864e5).toISOString().slice(0, 10)
    const tournoisClub = new Set(liste.filter((x) => x.genre === 'tournoi').map((x) => x.date))
    for (const t of tournoisAgenda(await chargerCompetitions(), du, fin))
      if (!tournoisClub.has(t.debut))
        liste.push({ cle: `x${t.code}`, genre: 'tournoi', date: t.debut, dateFin: t.fin, debut: 0, fin: null, titre: t.nom, lieu: t.ville || null,
          lien: t.lien || '#/tournois', annule: false, externe: true, journee: true, categorie: `${t.source.toUpperCase()} · ${libelleCategorie(t.categorie)}` })
  } catch { /* calendrier indisponible : l'agenda reste utilisable */ }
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
/** Horaire d'un rendez-vous : « 18 h – 19 h », « toute la journée » ou « jusqu'au dim. 11 » */
export function horaire(a: AutreRendezVous, heure: (m: number) => string) {
  if (a.journee) {
    if (!a.dateFin || a.dateFin === a.date) return 'toute la journée'
    const f = new Date(`${a.dateFin}T12:00:00Z`)
    return `jusqu’au ${['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][f.getUTCDay()]} ${f.getUTCDate()}`
  }
  return `${heure(a.debut)}${a.fin !== null ? ` – ${heure(a.fin)}` : ''}`
}

export function dimanche(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7))
  return d.toISOString().slice(0, 10)
}
