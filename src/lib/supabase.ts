import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { clientDemo } from '@client-demo'

// .trim() : une valeur collée avec un retour à la ligne casserait les adresses
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') || undefined
const cle = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || undefined

/** Mode démo : données fictives en mémoire, sans Supabase (VITE_DEMO=1) */
export const modeDemo = import.meta.env.VITE_DEMO === '1'

/** false tant que .env.local (ou les secrets de déploiement) ne sont pas renseignés */
export const supabaseConfigure = modeDemo || Boolean(url && cle)

export const supabase: SupabaseClient = modeDemo
  ? (clientDemo as unknown as SupabaseClient)
  : createClient(url ?? 'http://localhost:54321', cle ?? 'cle-absente', {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })

/** Message d'erreur lisible pour l'interface. */
export function messageErreur(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/Invalid login credentials/i.test(m)) return 'Identifiant ou code incorrect. En cas d’oubli, demande un nouveau code au bureau.'
  if (/Signups not allowed|not allowed for otp/i.test(m)) return "Ce compte n'existe pas. Demande ton identifiant au bureau."
  if (/Password should be|weak/i.test(m)) return 'Code trop court ou trop simple.'
  if (/rate limit|too many/i.test(m)) return 'Trop de demandes. Réessaie dans quelques minutes.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Pas de connexion internet.'
  if (/Droit insuffisant|42501|permission denied/i.test(m)) return "Tu n'as pas accès à cette action."
  return m
}
