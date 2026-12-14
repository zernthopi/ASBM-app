import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigure } from './supabase.ts'

export interface Membre {
  id: string
  prenom: string
  nom: string
  role: string
  identifiant: string | null
  type_licence: string | null
  fin_adhesion: string | null
}

interface Etat {
  chargement: boolean
  session: Session | null
  membre: Membre | null
  /** vrai si le membre a ce droit (la base reste l'autorité : RLS) */
  peut: (droit: string) => boolean
  recharger: () => Promise<void>
  deconnecter: () => Promise<void>
}

const Contexte = createContext<Etat | null>(null)

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [chargement, setChargement] = useState(supabaseConfigure)
  const [session, setSession] = useState<Session | null>(null)
  const [membre, setMembre] = useState<Membre | null>(null)
  const [droits, setDroits] = useState<Set<string>>(new Set())

  const charger = useCallback(async (s: Session | null) => {
    setSession(s)
    if (!s) {
      setMembre(null)
      setDroits(new Set())
      setChargement(false)
      return
    }
    const [{ data: id }, { data: liste }] = await Promise.all([supabase.rpc('mon_membre_id'), supabase.rpc('mes_droits')])
    const { data: m } = id
      ? await supabase.from('membres').select('id, prenom, nom, role, identifiant, type_licence, fin_adhesion').eq('id', id as string).maybeSingle()
      : { data: null }
    setMembre((m as Membre | null) ?? null)
    setDroits(new Set((liste as string[] | null) ?? []))
    setChargement(false)
  }, [])

  useEffect(() => {
    if (!supabaseConfigure) return
    supabase.auth.getSession().then(({ data }) => charger(data.session))
    const { data } = supabase.auth.onAuthStateChange((evt, s) => {
      if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT' || evt === 'USER_UPDATED') void charger(s)
      else setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [charger])

  const valeur = useMemo<Etat>(
    () => ({
      chargement,
      session,
      membre,
      peut: (droit) => droits.has(droit),
      recharger: async () => charger((await supabase.auth.getSession()).data.session),
      deconnecter: async () => {
        await supabase.auth.signOut()
      },
    }),
    [chargement, session, membre, droits, charger],
  )
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}

export function useSession(): Etat {
  const c = useContext(Contexte)
  if (!c) throw new Error('useSession hors de FournisseurSession')
  return c
}
