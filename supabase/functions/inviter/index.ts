// Invitation d'un membre par e-mail (bureau / président).
// Crée la fiche membre et le compte de connexion ; le membre se connecte ensuite avec un code reçu par e-mail.
// Appel : supabase.functions.invoke('inviter', { body: { prenom, nom, email, role, type_licence } })
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const repondre = (status: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return repondre(405, { erreur: 'Méthode non autorisée' })

  const url = Deno.env.get('SUPABASE_URL')!
  const appelant = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  // Le droit est vérifié par la base, avec l'identité de l'appelant
  const { data: autorise, error: errDroit } = await appelant.rpc('a_le_droit', { p_droit: 'membres.inviter' })
  if (errDroit || autorise !== true) return repondre(403, { erreur: 'Droit insuffisant' })

  const { prenom, nom, email, role = 'licencie', type_licence = null } = await req.json().catch(() => ({}))
  const courriel = String(email ?? '').trim().toLowerCase()
  if (!prenom || !nom || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(courriel))
    return repondre(400, { erreur: 'Prénom, nom et e-mail valides requis' })
  if (role === 'president') return repondre(400, { erreur: 'Le rôle de président se transmet depuis l’écran Membres' })

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: membre, error: errMembre } = await admin
    .from('membres')
    .insert({ prenom: String(prenom).trim(), nom: String(nom).trim(), email: courriel, role, type_licence })
    .select('id')
    .single()
  if (errMembre) {
    const deja = errMembre.code === '23505'
    return repondre(deja ? 409 : 400, { erreur: deja ? 'Cet e-mail est déjà inscrit' : errMembre.message })
  }
  // Compte de connexion (le trigger rattacher_compte relie la fiche au compte)
  const { error: errCompte } = await admin.auth.admin.createUser({ email: courriel, email_confirm: true })
  if (errCompte && !/already/i.test(errCompte.message)) {
    await admin.from('membres').delete().eq('id', membre.id)
    return repondre(500, { erreur: `Compte non créé : ${errCompte.message}` })
  }
  if (errCompte) await admin.rpc('rattacher_existant', { p_email: courriel })
  const { data: auteur } = await appelant.rpc('mon_membre_id')
  await admin.from('journal').insert({ auteur, action: 'inviter', cible: membre.id, details: { role } })
  return repondre(200, { id: membre.id })
})
