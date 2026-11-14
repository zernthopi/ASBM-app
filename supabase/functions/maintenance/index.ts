// Efface du Storage les photos devenues inutiles (purge RGPD, comptes supprimés).
// Appelée chaque nuit par pg_cron avec le secret partagé SECRET_CRON.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const secret = Deno.env.get('SECRET_CRON')
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) return new Response('Interdit', { status: 403 })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await db.from('fichiers_a_supprimer').select('chemin').limit(500)
  if (error) return new Response(error.message, { status: 500 })
  const chemins = (data ?? []).map((f) => f.chemin as string)
  if (!chemins.length) return Response.json({ effaces: 0 })
  const { error: errStorage } = await db.storage.from('photos').remove(chemins)
  if (errStorage) return new Response(errStorage.message, { status: 500 })
  await db.from('fichiers_a_supprimer').delete().in('chemin', chemins)
  return Response.json({ effaces: chemins.length })
})
