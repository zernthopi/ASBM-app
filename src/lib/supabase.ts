import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const cle = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** false tant que .env.local (ou les secrets de déploiement) ne sont pas renseignés */
export const supabaseConfigure = Boolean(url && cle)

export const supabase = createClient(url ?? 'http://localhost:54321', cle ?? 'cle-absente', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

/** Message d'erreur lisible pour l'interface. */
export function messageErreur(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/Signups not allowed|not allowed for otp/i.test(m))
    return "Cette adresse n'est pas inscrite au club. Demande une invitation au bureau."
  if (/expired|invalid.*(otp|token)/i.test(m)) return 'Code incorrect ou expiré. Redemande un code.'
  if (/rate limit|too many/i.test(m)) return 'Trop de demandes. Réessaie dans quelques minutes.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Pas de connexion internet.'
  if (/Droit insuffisant|42501|permission denied/i.test(m)) return "Tu n'as pas accès à cette action."
  return m
}
