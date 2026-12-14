// Comptes des membres, sans e-mail (bureau / président).
//  - { action: 'creer', prenom, nom, role, type_licence? } : crée la fiche et le compte ;
//    renvoie l'identifiant et le code à 6 chiffres, à donner en main propre.
//  - { action: 'nouveau_code', membre_id } : remplace le code d'un membre (code oublié, compte sans code).
// L'adresse du compte Supabase est technique (config technique.connexion.modele_adresse) : rien n'est envoyé.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const repondre = (status: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Code à N chiffres, tiré au hasard de façon sûre */
function nouveauCode(longueur: number): string {
  const octets = crypto.getRandomValues(new Uint32Array(longueur))
  return Array.from(octets, (o) => String(o % 10)).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return repondre(405, { erreur: 'Méthode non autorisée' })

  const url = Deno.env.get('SUPABASE_URL')!
  const appelant = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  // Les droits sont vérifiés par la base, avec l'identité de l'appelant
  const { data: peutInviter } = await appelant.rpc('a_le_droit', { p_droit: 'membres.inviter' })
  if (peutInviter !== true) return repondre(403, { erreur: 'Droit insuffisant' })
  const { data: auteur } = await appelant.rpc('mon_membre_id')

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: param } = await admin.from('parametres').select('valeur').eq('cle', 'technique').single()
  const connexion = (param?.valeur as { connexion?: { modele_adresse?: string; longueur_code?: number } } | null)?.connexion ?? {}
  const modele = connexion.modele_adresse ?? '{id}@membres.asbm-marseille.fr'
  const longueur = connexion.longueur_code ?? 6
  const adresse = (identifiant: string) => modele.replace('{id}', identifiant).toLowerCase()

  const corps = await req.json().catch(() => ({}))
  const action = corps.action ?? 'creer'

  // ---------------------------------------------------------------- nouveau code
  if (action === 'nouveau_code') {
    const { data: m } = await admin.from('membres').select('id, prenom, nom, identifiant, email, role, user_id').eq('id', corps.membre_id).single()
    if (!m) return repondre(404, { erreur: 'Membre introuvable' })
    if (m.role === 'president' && m.id !== auteur) {
      const { data: estPresident } = await appelant.rpc('a_le_droit', { p_droit: 'membres.changer_role' })
      if (estPresident !== true) return repondre(403, { erreur: 'Seul le président peut changer ce code' })
    }
    const code = nouveauCode(longueur)
    let identifiant = m.identifiant as string | null
    if (!identifiant) {
      const { data: propose } = await admin.rpc('proposer_identifiant', { p_prenom: m.prenom, p_nom: m.nom })
      identifiant = propose as string
    }
    if (m.user_id) {
      const { error } = await admin.auth.admin.updateUserById(m.user_id, { password: code })
      if (error) return repondre(500, { erreur: `Code non changé : ${error.message}` })
      // les comptes créés avant (avec un vrai e-mail) gardent leur adresse : on la donne comme identifiant
      await admin.from('membres').update({ identifiant }).eq('id', m.id)
    } else {
      const email = adresse(identifiant)
      const { data: u, error } = await admin.auth.admin.createUser({ email, password: code, email_confirm: true })
      if (error) return repondre(500, { erreur: messageCreation(error.message) })
      await admin.from('membres').update({ identifiant, email, user_id: u.user.id }).eq('id', m.id)
    }
    await admin.from('journal').insert({ auteur, action: 'nouveau_code', cible: m.id })
    const { data: maj } = await admin.from('membres').select('identifiant, email').eq('id', m.id).single()
    return repondre(200, { identifiant: connexionAffichee(maj, modele), code })
  }

  // ---------------------------------------------------------------- création
  const prenom = String(corps.prenom ?? '').trim()
  const nom = String(corps.nom ?? '').trim()
  const role = String(corps.role ?? 'licencie')
  if (!prenom || !nom) return repondre(400, { erreur: 'Prénom et nom requis' })
  if (role === 'president') return repondre(400, { erreur: 'Le rôle de président se transmet depuis la fiche du membre' })

  const typeLicence = corps.type_licence ? String(corps.type_licence) : null
  // Licence saisie à la création : valable jusqu'à la fin de la saison en cours
  const { data: finSaison } = typeLicence ? await admin.rpc('fin_saison') : { data: null }
  const { data: identifiant } = await admin.rpc('proposer_identifiant', { p_prenom: prenom, p_nom: nom })
  const email = adresse(identifiant as string)
  const code = nouveauCode(longueur)
  const { data: membre, error: errMembre } = await admin
    .from('membres')
    .insert({ prenom, nom, identifiant, email, role, type_licence: typeLicence, fin_adhesion: finSaison ?? null })
    .select('id')
    .single()
  if (errMembre) return repondre(400, { erreur: errMembre.message })
  // Le trigger rattacher_compte relie la fiche au compte (même adresse)
  const { error: errCompte } = await admin.auth.admin.createUser({ email, password: code, email_confirm: true })
  if (errCompte) {
    await admin.from('membres').delete().eq('id', membre.id)
    return repondre(500, { erreur: messageCreation(errCompte.message) })
  }
  await admin.from('journal').insert({ auteur, action: 'creer_membre', cible: membre.id, details: { role, type_licence: typeLicence } })
  return repondre(200, { id: membre.id, identifiant, code })
})

function messageCreation(m: string) {
  return /invalid/i.test(m)
    ? `Supabase refuse l'adresse technique (${m}). Change technique.connexion.modele_adresse dans asbm.config.yaml, ex. "monadresse+{id}@gmail.com".`
    : `Compte non créé : ${m}`
}

/** Ce que le membre tape dans « Identifiant » : l'identifiant si l'adresse suit le modèle, sinon l'adresse complète */
function connexionAffichee(m: { identifiant: string | null; email: string | null } | null, modele: string) {
  if (!m) return ''
  if (m.identifiant && m.email === modele.replace('{id}', m.identifiant).toLowerCase()) return m.identifiant
  return m.email ?? m.identifiant ?? ''
}
