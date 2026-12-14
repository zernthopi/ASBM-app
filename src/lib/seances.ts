import { config } from './config.ts'
import { useCallback, useEffect, useState } from 'react'
import { supabase, messageErreur } from './supabase.ts'
import { enMinutes } from './heures.ts'
import type { Personne, Statut } from './affluence.ts'

export interface Gens { prenom: string; nom: string; role?: string }
export interface PresenceComplete {
  membre_id: string
  statut: Statut
  arrivee: string
  depart: string
  membres: Gens | null // null : ancien membre (masqué de l'annuaire)
}
export interface Ouverture {
  id: number
  membre_id: string
  type: 'ouverture' | 'renfort' | 'fermeture'
  heure: string
  ouverte_a: string | null
  membres: Gens | null
}
export interface SeanceComplete {
  id: number
  date: string
  debut: string
  fin: string
  exceptionnelle: boolean
  annulee: boolean
  note: string | null
  presences: PresenceComplete[]
  ouvertures: Ouverture[]
}

export const CHAMPS_SEANCE =
  'id, date, debut, fin, exceptionnelle, annulee, note, ' +
  'presences(membre_id, statut, arrivee, depart, membres(prenom, nom, role)), ' +
  'ouvertures(id, membre_id, type, heure, ouverte_a, membres(prenom, nom, role))'

/** « Sophie Lambert » → « Sophie L. » */
export const nomCourt = (g: Gens | null) => (g ? `${g.prenom} ${g.nom.charAt(0).toUpperCase()}.` : 'Ancien membre')

export const minutes = (t: string) => enMinutes(t.slice(0, 5))

export const versPersonnes = (ps: PresenceComplete[]): Personne[] =>
  ps.map((p) => ({ statut: p.statut, a: minutes(p.arrivee), d: minutes(p.depart) }))

/** Ouvreurs (ouverture + renfort) triés par heure. */
export const ouvreurs = (s: SeanceComplete) =>
  s.ouvertures.filter((o) => o.type !== 'fermeture').sort((a, b) => a.heure.localeCompare(b.heure))

export const fermeur = (s: SeanceComplete) => s.ouvertures.find((o) => o.type === 'fermeture') ?? null

/** Salle ouverte « maintenant » si une ouverture a été signalée il y a moins de `validiteMin` minutes. */
export function salleOuverte(s: SeanceComplete, validiteMin: number, maintenant = Date.now()): Ouverture | null {
  return (
    s.ouvertures.find((o) => o.ouverte_a && maintenant - new Date(o.ouverte_a).getTime() < validiteMin * 60_000) ?? null
  )
}

/** Charge une séance et la tient à jour en direct (présences, clés). */
export function useSeance(id: number) {
  const [seance, setSeance] = useState<SeanceComplete | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('seances').select(CHAMPS_SEANCE).eq('id', id).maybeSingle()
    if (error) setErreur(messageErreur(error))
    else if (!data) setErreur('Séance introuvable.')
    else setSeance(data as unknown as SeanceComplete)
  }, [id])

  useEffect(() => {
    void charger()
    const canal = supabase
      .channel(`seance-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'presences', filter: `seance_id=eq.${id}` }, () => void charger())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ouvertures', filter: `seance_id=eq.${id}` }, () => void charger())
      .subscribe()
    return () => {
      void supabase.removeChannel(canal)
    }
  }, [id, charger])

  return { seance, erreur, recharger: charger }
}

/** Porteur de clé : rôle autorisé à prendre les clés (asbm.config.yaml, droit cles.prendre) */
export const porteurCle = (role: string | null | undefined) => !!role && (config.droits['cles.prendre'] as string[]).includes(role)
