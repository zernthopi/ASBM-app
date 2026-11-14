import { useCallback, useEffect, useState } from 'react'
import { messageErreur } from './supabase.ts'

/** Charge des données et expose recharger() ; l'erreur est déjà traduite. */
export function useDonnees<T>(charger: () => PromiseLike<{ data: unknown; error: unknown }>, deps: unknown[] = []) {
  const [donnees, setDonnees] = useState<T | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recharger = useCallback(async () => {
    const { data, error } = await charger()
    if (error) setErreur(messageErreur(error))
    else {
      setErreur(null)
      setDonnees(data as T)
    }
  }, deps)
  useEffect(() => {
    void recharger()
  }, [recharger])
  return { donnees, erreur, recharger, setErreur }
}

/** Lance une action ; renvoie true si elle a réussi, sinon place le message d'erreur. */
export async function tenter(fn: () => PromiseLike<{ error: unknown }>, setErreur: (e: string | null) => void): Promise<boolean> {
  setErreur(null)
  const { error } = await fn()
  if (error) {
    setErreur(messageErreur(error))
    return false
  }
  return true
}
