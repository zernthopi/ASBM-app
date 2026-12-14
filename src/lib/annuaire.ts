import { useEffect, useState } from 'react'
import { supabase } from './supabase.ts'

export interface Fiche { id: string; prenom: string; nom: string; role: string; identifiant: string | null }
let cache: Promise<Map<string, Fiche>> | null = null

/** Annuaire des membres actifs (prénom, nom, rôle, identifiant), chargé une fois. */
export function chargerAnnuaire(forcer = false): Promise<Map<string, Fiche>> {
  if (!cache || forcer)
    cache = Promise.resolve(supabase.from('membres').select('id, prenom, nom, role, identifiant').order('prenom')).then(
      ({ data }) => new Map(((data ?? []) as Fiche[]).map((m) => [m.id, m])),
    )
  return cache
}

export function useAnnuaire() {
  const [annuaire, setAnnuaire] = useState<Map<string, Fiche>>(new Map())
  useEffect(() => {
    void chargerAnnuaire().then(setAnnuaire)
  }, [])
  const nom = (id: string | null | undefined, moi?: string) => {
    if (!id) return '—'
    if (moi && id === moi) return 'Toi'
    const f = annuaire.get(id)
    return f ? `${f.prenom} ${f.nom.charAt(0)}.` : 'Ancien membre'
  }
  return { annuaire, nom }
}
