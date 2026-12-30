import { z } from 'zod'

const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'heure au format HH:MM')
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date au format AAAA-MM-JJ')
const couleur = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'couleur #RRGGBB')
const id = z.string().regex(/^[a-z][a-z0-9_]*$/, 'identifiant en minuscules sans accent')
const listeRoles = z.array(z.string())

export const ConfigSchema = z
  .object({
    version: z.literal(1),
    modules: z.object({
      soirees: z.boolean(),
      vie_du_club: z.boolean(),
      bureau: z.boolean(),
      plus: z.boolean(),
    }),
    club: z.object({
      nom: z.string(),
      nom_court: z.string(),
      fuseau: z.string(),
      adresse_salle: z.string(),
      email_contact: z.string(),
      site_web: z.string().url(),
      regles_itsf: z.string().url(),
      ffbf: z.string().url(),
      ffbf_appli: z.string().url(),
      coral: z.string().url(),
      coral_iphone: z.string().url(),
      reseaux: z.array(z.object({ nom: z.string().min(1), icone: z.enum(['bulle', 'photo', 'video']), image: z.string().optional(), compte: z.string(), lien: z.string().url() })),
      saison_debut: z.string().regex(/^\d{2}-\d{2}$/),
    }),
    competitions: z.object({
      sigle_ffbf: z.string().min(1),
      region_ffbf: z.string().regex(/^FR[A-Z]{3}$/),
      libelle_region: z.string().min(1),
      agenda_itsf_min: z.number().int().min(0),
      agenda_jours: z.number().int().min(7).max(400),
    }),
    roles: z.record(id, z.object({ libelle: z.string(), unique: z.boolean().optional() })),
    delegations: z.record(id, z.object({ libelle: z.string(), droits: z.array(z.string()) })),
    droits: z.record(z.string().regex(/^[a-z_]+(\.[a-z_]+)+$/), listeRoles),
    seances: z.object({
      regulieres: z.array(z.object({ jour: z.number().int().min(1).max(7), debut: heure, fin: heure })),
      generer_semaines_a_l_avance: z.number().int().min(1).max(52),
      fermetures: z.array(z.object({ du: date, au: date, motif: z.string() })),
    }),
    horloges: z.object({
      heure_min: heure,
      heure_max: heure,
      pas_minutes: z.number().int().refine((n) => 60 % n === 0, 'doit diviser 60'),
      arrivee_par_defaut: z.literal('debut_officiel'),
      depart_par_defaut: z.literal('fin_officielle'),
    }),
    affluence: z.object({
      pas_minutes: z.number().int().refine((n) => 60 % n === 0, 'doit diviser 60'),
      poids_peut_etre: z.number().min(0).max(1),
      echelle: z.array(z.object({ personnes: z.number().min(0), couleur })).min(2),
    }),
    cles: z.object({
      ouvreurs_max_par_seance: z.number().int().min(1),
      alerte_ouverture_non_prise: z.object({ veille_a: heure }),
      relance_jour_meme_a: heure,
      ouverture_maintenant_valide_minutes: z.number().int().min(15),
    }),
    invites: z.object({ seances_essai: z.number().int().min(0), code_invitation_valide_jours: z.number().int().min(1) }),
    taches: z.object({
      durees_minutes: z.array(z.number().int().min(5).max(1440)).min(1),
      rappel_tache_prise_heures_avant: z.number().min(0),
    }),
    acces: z.object({ roles_soumis_licence: listeRoles, statuts: listeRoles, role_par_licence: z.object({ essai: id, salle: id, defaut: id }) }),
    signalements: z.object({
      gravites: z.array(id).min(1),
      votes_pour_remonter: z.number().int().min(1),
      photo_max_mo: z.number().positive(),
    }),
    salon: z.object({
      delai_annonces_minutes: z.number().int().min(0).max(120),
      canaux: z
        .array(z.object({ id, libelle: z.string(), lire: listeRoles.optional(), ecrire: listeRoles, licences: z.array(id).optional() }))
        .min(1),
      canal_annonces: id,
      messages_conserves_jours: z.number().int().min(1),
    }),
    evenements: z.object({ rappel_benevoles_jours_avant: z.number().int().min(0) }),
    cours: z.object({ niveaux: z.array(id).min(1) }),
    entraide: z.object({ annonces_conservees_jours: z.number().int().min(1) }),
    tarifs: z.object({
      licences: z.array(z.object({ id, libelle: z.string(), prix: z.number().min(0).nullable() })).min(1),
      adhesion_salle: z.number().min(0).nullable(),
    }),
    notifications: z.object({
      par_defaut: z.record(id, listeRoles),
      silence: z.object({ de: heure, a: heure }),
    }),
    rgpd: z.object({
      responsable: z.string(),
      conservation: z.object({
        membre_apres_fin_adhesion_ans: z.number().min(0),
        invite_sans_adhesion_mois: z.number().min(0),
        presences_mois: z.number().min(0),
        photos_signalements_mois: z.number().min(0),
        pieces_comptables_ans: z.number().min(10, 'au moins 10 ans pour la comptabilité'),
      }),
      bilan_ag_masquable: z.boolean(),
    }),
    technique: z.object({
      images: z.object({ largeur_max_px: z.number().int().min(400), qualite_webp: z.number().min(0.1).max(1) }),
      connexion: z.object({
        mode: z.literal('identifiant'),
        longueur_code: z.number().int().min(6).max(10),
        modele_adresse: z.string().regex(/^[^@\s]*\{id\}[^@\s]*@[a-z0-9.-]+\.[a-z]{2,}$/i, 'doit contenir {id} et un domaine, ex. {id}@membres.club.fr'),
      }),
      keepalive_jours: z.number().int().min(1).max(6),
    }),
  })
  .superRefine((c, ctx) => {
    const roles = new Set(Object.keys(c.roles))
    const verifier = (liste: string[], chemin: (string | number)[]) =>
      liste.forEach((r, i) => {
        if (r !== 'tous' && !roles.has(r))
          ctx.addIssue({ code: 'custom', path: [...chemin, i], message: `rôle inconnu : « ${r} »` })
      })
    for (const [droit, liste] of Object.entries(c.droits)) verifier(liste, ['droits', droit])
    for (const [cle, liste] of Object.entries(c.notifications.par_defaut)) verifier(liste, ['notifications', 'par_defaut', cle])
    c.salon.canaux.forEach((canal, i) => {
      verifier(canal.ecrire, ['salon', 'canaux', i, 'ecrire'])
      if (canal.lire) verifier(canal.lire, ['salon', 'canaux', i, 'lire'])
    })
    for (const [nom, d] of Object.entries(c.delegations))
      d.droits.forEach((droit, i) => {
        if (!(droit in c.droits))
          ctx.addIssue({ code: 'custom', path: ['delegations', nom, 'droits', i], message: `droit inconnu : « ${droit} »` })
      })
    if (Object.values(c.roles).filter((r) => r.unique).length > 1)
      ctx.addIssue({ code: 'custom', path: ['roles'], message: 'un seul rôle peut être « unique »' })
    if (c.horloges.heure_min >= c.horloges.heure_max)
      ctx.addIssue({ code: 'custom', path: ['horloges'], message: 'heure_min doit précéder heure_max' })
    c.seances.regulieres.forEach((s, i) => {
      if (s.debut >= s.fin) ctx.addIssue({ code: 'custom', path: ['seances', 'regulieres', i], message: 'début après la fin' })
      if (s.debut < c.horloges.heure_min || s.fin > c.horloges.heure_max)
        ctx.addIssue({ code: 'custom', path: ['seances', 'regulieres', i], message: 'séance hors de la plage des horloges' })
    })
    const paliers = c.affluence.echelle.map((e) => e.personnes)
    if (paliers.some((p, i) => i > 0 && p <= paliers[i - 1]!))
      ctx.addIssue({ code: 'custom', path: ['affluence', 'echelle'], message: 'paliers croissants attendus' })
    // Droits indispensables : le code s'appuie sur ces noms
    verifier(c.acces.roles_soumis_licence, ['acces', 'roles_soumis_licence'])
    verifier(c.acces.statuts, ['acces', 'statuts'])
    verifier(Object.values(c.acces.role_par_licence), ['acces', 'role_par_licence'])
    if (!c.salon.canaux.some((k) => k.id === c.salon.canal_annonces))
      ctx.addIssue({ code: 'custom', path: ['salon', 'canal_annonces'], message: 'doit être un des canaux' })
    const typesLicence = new Set(c.tarifs.licences.map((l) => l.id))
    c.salon.canaux.forEach((k, i) =>
      (k.licences ?? []).forEach((t, j) => {
        if (!typesLicence.has(t)) ctx.addIssue({ code: 'custom', path: ['salon', 'canaux', i, 'licences', j], message: `type de licence inconnu : « ${t} »` })
      }),
    )
    for (const requis of ['membres.changer_role', 'cles.prendre', 'presence.declarer', 'licences.ecrire', 'salon.tous_canaux'])
      if (!(requis in c.droits)) ctx.addIssue({ code: 'custom', path: ['droits'], message: `droit obligatoire manquant : ${requis}` })
  })

export type Config = z.infer<typeof ConfigSchema>
