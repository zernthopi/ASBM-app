// Vide la file des notifications : appelée dès qu'une notification est ajoutée (trigger + pg_net),
// et chaque minute par pg_cron en secours.
// Secrets (supabase secrets set …) : VAPID_PRIVATE_JWK (JSON), VAPID_CONTACT (mailto:…), SECRET_CRON
// (même valeur que le secret Vault « secret_cron » utilisé par pg_cron). verify_jwt désactivé : voir config.toml.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildPushHTTPRequest } from 'npm:@pushforge/builder@2'

const LOT = 100
const ESSAIS_MAX = 3

Deno.serve(async (req) => {
  const secret = Deno.env.get('SECRET_CRON')
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) return new Response('Interdit', { status: 403 })
  const cleService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  const db = createClient(Deno.env.get('SUPABASE_URL')!, cleService)
  const privateJWK = JSON.parse(Deno.env.get('VAPID_PRIVATE_JWK')!)
  const adminContact = Deno.env.get('VAPID_CONTACT') ?? 'mailto:contact@asbm.fr'

  // Lot réservé en base (bail de 2 min) : un appel déclenché par l'ajout d'une notification
  // et l'appel de secours de chaque minute ne peuvent pas envoyer la même deux fois.
  const { data: file, error } = await db.rpc('reserver_notifications', { p_lot: LOT }) as {
    data: { id: number; membre_id: string; type: string; titre: string; corps: string; url: string | null; essais: number }[] | null; error: { message: string } | null }
  if (error) return new Response(error.message, { status: 500 })
  if (!file?.length) return Response.json({ envoyees: 0 })

  const membres = [...new Set(file.map((n) => n.membre_id))]
  const { data: abonnements } = await db
    .from('abonnements_push')
    .select('id, membre_id, endpoint, p256dh, auth')
    .in('membre_id', membres)

  let envoyees = 0
  for (const n of file) {
    const appareils = (abonnements ?? []).filter((a) => a.membre_id === n.membre_id)
    if (!appareils.length) {
      await db.from('file_notifications').update({ statut: 'ignore', erreur: 'aucun appareil abonné' }).eq('id', n.id)
      continue
    }
    let succes = false
    let derniere = ''
    for (const a of appareils) {
      try {
        const { endpoint, headers, body } = await buildPushHTTPRequest({
          privateJWK,
          subscription: { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          message: {
            payload: { titre: n.titre, corps: n.corps, url: n.url, id: n.id, type: n.type, envoye: Date.now() },
            adminContact,
            options: { ttl: 6 * 3600, urgency: 'high' },
          },
        })
        const r = await fetch(endpoint, { method: 'POST', headers, body })
        if (r.ok) succes = true
        else if (r.status === 404 || r.status === 410) await db.from('abonnements_push').delete().eq('id', a.id) // abonnement expiré
        else derniere = `${r.status} ${await r.text()}`.slice(0, 300)
      } catch (e) {
        derniere = String(e).slice(0, 300)
      }
    }
    const essais = n.essais + 1
    await db
      .from('file_notifications')
      .update(
        succes
          ? { statut: 'envoye', essais, erreur: null }
          : { statut: essais >= ESSAIS_MAX ? 'echec' : 'a_envoyer', essais, erreur: derniere || 'aucun appareil joignable',
              envoyer_apres: new Date(Date.now() + essais * 5 * 60_000).toISOString() },
      )
      .eq('id', n.id)
    if (succes) envoyees++
  }
  return Response.json({ envoyees, traitees: file.length })
})
