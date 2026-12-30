/**
 * Faux client Supabase pour le mode démo (VITE_DEMO=1) : données fictives en mémoire,
 * pour essayer toute l'appli sur téléphone avant de brancher Supabase. Rien n'est envoyé nulle part.
 * Les règles importantes (droits, licences, canaux, annonces dans Général…) sont imitées ; la vraie sécurité est dans la base.
 */
import brut from '../config.generated.json'

type Ligne = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Cfg = {
  droits: Record<string, string[]>
  seances: { regulieres: { jour: number; debut: string; fin: string }[] }
  tarifs: { licences: { id: string; libelle: string }[] }
  club: { saison_debut: string }
  roles: Record<string, { unique?: boolean; libelle: string }>
  acces: { roles_soumis_licence: string[]; statuts: string[]; role_par_licence: Record<string, string> }
  salon: { canal_annonces: string; canaux: { id: string; libelle: string; lire: string[]; ecrire: string[]; licences?: string[] }[] }
}
const config = brut as unknown as Cfg

const lireRole = () => {
  try {
    return localStorage.getItem('demo-role') || 'president'
  } catch {
    return 'president'
  }
}
const ROLE = lireRole()
const MOI = 'demo-moi'
const maintenant = () => new Date().toISOString()
const auj = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date())
const decaler = (jours: number) => {
  const d = new Date(`${auj}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + jours)
  return d.toISOString().slice(0, 10)
}
const an = Number(auj.slice(0, 4))
const saison = auj.slice(5) >= config.club.saison_debut ? `${an}-${an + 1}` : `${an - 1}-${an}`
const finSaison = `${saison.slice(5)}-${config.club.saison_debut}` // lendemain de la fin
const finAdhesion = new Date(new Date(`${finSaison}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10)

// ---------------------------------------------------------------- données
const db: Record<string, Ligne[]> = {}
const ids: Record<string, number> = {}
const T = (t: string) => (db[t] ??= [])
const CLES: Record<string, string[]> = {
  presences: ['seance_id', 'membre_id'], signalement_votes: ['signalement_id', 'membre_id'],
  inscriptions_evenement: ['evenement_id', 'membre_id'], benevolats: ['creneau_id', 'membre_id'],
  annonce_participants: ['annonce_id', 'membre_id'], inscriptions_cours: ['cours_id', 'membre_id'],
  idee_soutiens: ['idee_id', 'membre_id'], preferences_notifications: ['membre_id', 'type'], categories_taches: ['id'],
}
function ajouter(t: string, l: Ligne): Ligne {
  const ligne = { ...l }
  if (!('id' in ligne) && !CLES[t]) ligne.id = ids[t] = (ids[t] ?? 0) + 1
  T(t).push(ligne)
  return ligne
}

const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.]+/g, '')
// [id, prénom, nom, rôle, licence] ; Sophie a une licence échue l'an dernier ? non : elle est à jour (sinon pas d'accès)
const membres: [string, string, string, string, string | null][] = [
  [MOI, 'Thomas', 'Démo', ROLE, 'competition'], ['m1', 'Sophie', 'Lambert', 'licencie', 'competition'], ['m2', 'Karim', 'Benali', 'cle_salle', 'loisir'],
  ['m3', 'Léa', 'Petit', 'invite', 'essai'], ['m4', 'Marc', 'Durand', 'bureau', 'competition'], ['m5', 'Nico', 'Thomas', 'licencie', 'loisir'],
  ['m6', 'Julie', 'Roux', ROLE === 'president' ? 'bureau' : 'president', 'loisir'], ['m7', 'Paul', 'Garcia', 'adherent', 'salle'],
  ['m8', 'Hugo', 'Martin', ROLE === 'informatique' ? 'licencie' : 'informatique', 'decouverte'],
]
for (const [id, prenom, nom, role, licence] of membres)
  ajouter('membres', { id, prenom, nom, role, actif: true, masquer_bilan: false, email: null,
    identifiant: role === 'invite' ? null : slug(`${prenom}.${nom}`), type_licence: licence, fin_adhesion: licence ? finAdhesion : null, cree_le: maintenant() })
const gens = (id: string) => {
  const m = T('membres').find((x) => x.id === id)
  return m ? { prenom: m.prenom, nom: m.nom, role: m.role } : null
}

// Séances (10 jours passés → 4 semaines à venir)
for (let k = -10; k < 28; k++) {
  const iso = decaler(k)
  const jour = ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
  for (const r of config.seances.regulieres.filter((x) => x.jour === jour))
    ajouter('seances', { date: iso, debut: `${r.debut}:00`, fin: `${r.fin}:00`, exceptionnelle: false, annulee: false, note: null })
}
const futures = T('seances').filter((s) => s.date >= auj)
const pres = (s: Ligne, membre_id: string, statut: string, a: string, d: string, jeu = 'joue') =>
  ajouter('presences', { seance_id: s.id, membre_id, statut, arrivee: `${a}:00`, depart: `${d}:00`, jeu })
// Les porteurs de clé (Karim : clé de la salle, Marc : bureau…) se repèrent par leur présence, plus par une rubrique « clés »
if (futures[0]) {
  pres(futures[0], 'm1', 'oui', '18:30', '21:00'); pres(futures[0], 'm2', 'oui', '19:00', '22:00')
  pres(futures[0], 'm3', 'oui', '19:00', '20:30'); pres(futures[0], 'm4', 'oui', '20:00', '22:00')
  pres(futures[0], 'm5', 'peut_etre', '20:30', '22:00', 'entrainement')
  futures[0].note = 'Léa vient pour sa première séance d’essai : accueillez-la et proposez-lui une partie !'
}
if (futures[1]) {
  for (const [m, a, d] of [['m1', '18:00', '22:00'], ['m2', '18:00', '21:30'], ['m4', '18:30', '22:00'], ['m5', '19:00', '22:00'], ['m6', '18:00', '20:00']] as const)
    pres(futures[1], m, 'oui', a, d)
}
for (const s of T('seances').filter((x) => x.date < auj)) {
  pres(s, 'm1', 'oui', '18:00', '22:00'); pres(s, 'm2', 'oui', '18:00', '22:00')
}
// Une séance exceptionnelle (stage du samedi après-midi)
ajouter('seances', { date: decaler(5), debut: '14:00:00', fin: '17:00:00', exceptionnelle: true, annulee: false, note: 'Stage technique ouvert à tous' })

// Vie du club
const evtOpen = ajouter('evenements', { type: 'tournoi_officiel', titre: 'Open Loisir de Marseille', date: decaler(12), debut: '10:00:00', fin: '19:00:00',
  lieu: 'Au club', exterieur: false, description: 'Tournoi loisir ouvert à tous, doublettes tirées au sort.', jauge: 32, annule: false })
const evtLyon = ajouter('evenements', { type: 'tournoi_amical', titre: 'Open de Lyon', date: decaler(19), debut: '09:30:00', fin: null,
  lieu: 'Lyon 7e', exterieur: true, description: 'Déplacement en groupe : covoiturage et hébergement ci-dessous.', jauge: null, annule: false })
for (const m of ['m1', 'm2', 'm4', 'm5']) ajouter('inscriptions_evenement', { evenement_id: evtOpen.id, membre_id: m })
ajouter('inscriptions_evenement', { evenement_id: evtLyon.id, membre_id: 'm2' })
const cr1 = ajouter('creneaux_benevoles', { evenement_id: evtOpen.id, libelle: 'Buvette', debut: '10:00:00', fin: '13:00:00', places: 2 })
ajouter('creneaux_benevoles', { evenement_id: evtOpen.id, libelle: 'Table de marque', debut: '13:00:00', fin: '16:00:00', places: 1 })
ajouter('creneaux_benevoles', { evenement_id: evtOpen.id, libelle: 'Déplacer les babies (veille)', debut: '20:00:00', fin: '21:00:00', places: 4 })
ajouter('benevolats', { creneau_id: cr1.id, membre_id: 'm6' })
ajouter('annonces', { type: 'covoiturage', evenement_id: evtLyon.id, seance_id: null, titre: 'Départ Castellane samedi 6 h', details: 'Retour dimanche soir', places: 3, cree_par: 'm2', cree_le: maintenant() })
ajouter('annonces', { type: 'hebergement', evenement_id: evtLyon.id, seance_id: null, titre: 'Airbnb 4 couchages près de la salle', details: '25 € par personne', places: 4, cree_par: 'm4', cree_le: maintenant() })
ajouter('annonces', { type: 'partenaire', evenement_id: null, seance_id: null, titre: 'Cherche un gardien pour bosser les relances mercredi', details: null, places: 1, cree_par: 'm1', cree_le: maintenant() })
ajouter('annonces', { type: 'covoiturage', evenement_id: null, seance_id: null, titre: 'Depuis Aubagne les vendredis, 2 places', details: 'Départ 17 h 30', places: 2, cree_par: 'm5', cree_le: maintenant() })
for (const [ordre, [id, libelle]] of ([['nettoyage', 'Nettoyage'], ['courses', 'Courses'], ['maintenance_baby', 'Maintenance baby'], ['informatique', 'Informatique'],
  ['administratif', 'Administratif'], ['bricolage', 'Bricolage']] as const).entries())
  ajouter('categories_taches', { id, libelle, ordre: ordre + 1, actif: true })
const tacheDemo = (titre: string, categorie: string, duree: number | null, extra: Ligne = {}) =>
  ajouter('taches', { titre, categorie, description: null, echeance: null, evenement_id: null, statut: 'libre', pris_par: null, fait_le: null, duree_minutes: duree,
    cree_par: 'm4', commentaire: null, ...extra })
tacheDemo('Racheter des gobelets', 'courses', 30, { echeance: decaler(5) })
tacheDemo('Nettoyer les barres des tables 1 à 4', 'nettoyage', 45, { description: 'Dégraissant dans le placard' })
tacheDemo('Courses pour l’Open', 'courses', 60, { description: 'Chips, gâteaux, eau', echeance: decaler(11), evenement_id: evtOpen.id, statut: 'prise', pris_par: 'm6' })
tacheDemo('Mettre à jour la liste des licenciés FFBF', 'administratif', 30, { statut: 'prise', pris_par: MOI })
tacheDemo('Sortir les poubelles', 'nettoyage', 15, { statut: 'faite', pris_par: 'm2', fait_le: maintenant() })
tacheDemo('Changer les balles usées', 'maintenance_baby', 60, { statut: 'faite', pris_par: 'm1', fait_le: maintenant() })
ajouter('signalements', { titre: 'Barre des demis voilée', emplacement: 'Table 3', gravite: 'genant', description: 'Ça accroche en tournant', photo: null, statut: 'ouvert', cree_par: 'm1', cree_le: maintenant(), reponse: null })
ajouter('signalements', { titre: 'Poignée gardien qui tourne dans le vide', emplacement: 'Table 1', gravite: 'bloquant', description: null, photo: null, statut: 'valide', cree_par: 'm5', cree_le: maintenant(), reponse: 'Pièce commandée' })
ajouter('signalement_votes', { signalement_id: 1, membre_id: 'm2' })
ajouter('signalement_votes', { signalement_id: 1, membre_id: 'm4' })
const msg = (canal: string, auteur: string | null, texte: string, minutes: number) =>
  ajouter('messages', { canal, auteur, texte, systeme: auteur === null, cree_le: new Date(Date.now() - minutes * 60_000).toISOString(), supprime: false })
msg('general', null, `🏆 Nouveau tournoi : Open Loisir de Marseille, le ${evtOpen.date.split('-').reverse().slice(0, 2).join('/')} (Au club)`, 400)
msg('general', 'm1', 'Qui vient ce soir ? Je cherche un avant pour une revanche 😄', 180)
msg('general', 'm2', 'Moi ! J’ouvre à 19 h si personne avant', 170)
msg('general', null, '🧹 Tâche finie par Karim B. : Sortir les poubelles (15 min)', 120)
msg('general', 'm4', '@thomas.demo tu peux ramener la grille de rechange ? Merci @Nico', 60)
msg('competitions', 'm1', 'Qui fait l’Open de Lyon en doublette ? Je cherche un gardien.', 240)
msg('bureau', 'm6', 'Point licences jeudi après la séance ?', 90)
msg('retours', 'm5', 'Ce serait bien de voir la météo de la salle sur l’accueil 🙂', 600)

ajouter('codes_invitation', { code: 'ASBM2026', expire_le: new Date(Date.now() + 10 * 86_400_000).toISOString(), utilisations: 3 })

// Plus
ajouter('cours', { titre: 'La grille pour débuter', niveau: 'debutant', description: 'Prise de balle et tir de base.', date: decaler(2), debut: '18:00:00', fin: '19:00:00', places: null, animateur: 'm4', annule: false })
ajouter('cours', { titre: 'Relances et passes à la 5', niveau: 'intermediaire', description: null, date: decaler(9), debut: '18:00:00', fin: '19:00:00', places: null, animateur: 'm2', annule: false })
ajouter('inscriptions_cours', { cours_id: 1, membre_id: 'm1' })
ajouter('inscriptions_cours', { cours_id: 2, membre_id: 'm5' })
ajouter('idees', { titre: 'Un tableau des scores dans la salle', texte: 'Pour les matchs en 10 points', statut: 'proposee', reponse: null, cree_par: 'm5', cree_le: maintenant() })
ajouter('idees', { titre: 'Une soirée débutants par mois', texte: null, statut: 'retenue', reponse: 'On teste en janvier', cree_par: 'm1', cree_le: maintenant() })
ajouter('idee_soutiens', { idee_id: 1, membre_id: 'm2' })
ajouter('idee_soutiens', { idee_id: 2, membre_id: 'm2' })
ajouter('idee_soutiens', { idee_id: 2, membre_id: 'm4' })

// ---------------------------------------------------------------- droits
const moi = () => T('membres').find((m) => m.id === MOI)!
const licenceEchue = (m: Ligne) => config.acces.roles_soumis_licence.includes(m.role) && !!m.fin_adhesion && m.fin_adhesion < auj
const droitsDe = (m: Ligne) => new Set(licenceEchue(m) ? [] : Object.entries(config.droits).filter(([, r]) => r.includes(m.role)).map(([k]) => k))
const mesDroits = () => droitsDe(moi())
const peutCanal = (m: Ligne, canal: string, mode: 'lire' | 'ecrire') => {
  const c = config.salon.canaux.find((x) => x.id === canal)
  if (!c || !c[mode].includes(m.role) || licenceEchue(m)) return false
  return !c.licences || c.licences.includes(m.type_licence) || droitsDe(m).has('salon.tous_canaux')
}
const nomCourt = (id: string | null) => {
  const g = id ? gens(id) : null
  return g ? `${g.prenom} ${g.nom}` : 'Quelqu’un'
}
const dateFr = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/')
/** Annonce automatique dans le canal Général (comme les triggers de la base) */
const annoncer = (texte: string) =>
  ajouter('messages', { canal: config.salon.canal_annonces, auteur: null, texte, systeme: true, cree_le: maintenant(), supprime: false })
class ErreurDemo {
  constructor(public message: string, public code = 'P0001') {}
}
const exiger = (droit: string) => {
  if (!mesDroits().has(droit)) throw new ErreurDemo('Droit insuffisant', '42501')
}

// ---------------------------------------------------------------- temps réel
const ecouteurs = new Map<string, Set<() => void>>()
const prevenir = () => setTimeout(() => ecouteurs.forEach((s) => s.forEach((f) => f())), 30)

/** Présences publiées dans Général : porteurs de clé et invités seulement (trigger annonce_presence) */
function annoncePresence(p: Ligne) {
  const m = T('membres').find((x) => x.id === p.membre_id)
  if (!m || p.statut !== 'oui') return
  const date = dateFr(T('seances').find((s) => s.id === p.seance_id)!.date)
  const plage = `le ${date} de ${String(p.arrivee).slice(0, 5)} à ${String(p.depart).slice(0, 5)}`
  if (config.droits['cles.prendre']!.includes(m.role)) annoncer(`🔑 ${nomCourt(m.id)} a la clé, ${plage}`)
  else if (m.role === 'invite') annoncer(`👋 Invité à accueillir : ${nomCourt(m.id)}, ${plage}`)
}

/** Ce que les triggers « annonce_auto » publient dans Général */
function annonceAuto(t: string, l: Ligne) {
  if (t === 'evenements')
    annoncer(`${l.type.startsWith('tournoi') ? '🏆 Nouveau tournoi' : '📅 Nouvel évènement'} : ${l.titre}, le ${dateFr(l.date)} (${l.lieu ?? 'Au club'})`)
  if (t === 'cours') annoncer(`🎯 Nouveau cours : ${l.titre}, le ${dateFr(l.date)} à ${String(l.debut).slice(0, 5).replace(':', ' h ')}`)
  if (t === 'annonces') annoncer(`🤝 ${nomCourt(l.cree_par)} : ${l.titre}`)
  if (t === 'taches') annoncer(`🧹 Nouvelle tâche à prendre : ${l.titre}`)
  if (t === 'idees') annoncer(`💡 Nouvelle idée : ${l.titre}`)
  if (t === 'signalements') annoncer(`⚠️ Signalement : ${l.titre}${l.emplacement ? ` (${l.emplacement})` : ''}`)
  if (t === 'seances') annoncer(`📅 Séance exceptionnelle le ${dateFr(l.date)} de ${String(l.debut).slice(0, 5)} à ${String(l.fin).slice(0, 5)}`)
  if (t === 'ouvertures' && l.type !== 'fermeture') annoncer(`🔑 ${nomCourt(l.membre_id)} ouvre la salle à ${String(l.heure).slice(0, 5)}`)
  if (t === 'ouvertures' && l.type === 'fermeture') annoncer(`🔑 ${nomCourt(l.membre_id)} fermera la salle à ${String(l.heure).slice(0, 5)}`)
}

// ---------------------------------------------------------------- requêtes
type Filtre = (l: Ligne) => boolean
class Requete implements PromiseLike<{ data: unknown; error: unknown }> {
  private filtres: Filtre[] = []
  private tri: [string, boolean, boolean][] = []
  private max = Infinity
  private unique: 'single' | 'maybe' | null = null
  private op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select'
  private valeur: Ligne | Ligne[] | null = null
  private retour = false
  constructor(private table: string) {}
  select() { if (this.op !== 'select') this.retour = true; return this }
  eq(c: string, v: unknown) { this.filtres.push((l) => l[c] === v); return this }
  neq(c: string, v: unknown) { this.filtres.push((l) => l[c] !== v); return this }
  gte(c: string, v: string) { this.filtres.push((l) => l[c] >= v); return this }
  lte(c: string, v: string) { this.filtres.push((l) => l[c] <= v); return this }
  in(c: string, v: unknown[]) { this.filtres.push((l) => v.includes(l[c])); return this }
  is(c: string, v: null) { this.filtres.push((l) => (l[c] ?? null) === v); return this }
  match(o: Ligne) { for (const [c, v] of Object.entries(o)) this.eq(c, v); return this }
  order(c: string, o?: { ascending?: boolean; nullsFirst?: boolean }) { this.tri.push([c, o?.ascending !== false, o?.nullsFirst ?? false]); return this }
  limit(n: number) { this.max = n; return this }
  single() { this.unique = 'single'; return this }
  maybeSingle() { this.unique = 'maybe'; return this }
  insert(v: Ligne | Ligne[]) { this.op = 'insert'; this.valeur = v; return this }
  upsert(v: Ligne) { this.op = 'upsert'; this.valeur = v; return this }
  update(v: Ligne) { this.op = 'update'; this.valeur = v; return this }
  delete() { this.op = 'delete'; return this }

  private lignes() {
    let r = T(this.table).filter((l) => this.filtres.every((f) => f(l)))
    for (const [c, asc, nf] of [...this.tri].reverse())
      r = [...r].sort((a, b) => {
        if (a[c] == null || b[c] == null) return a[c] == null && b[c] == null ? 0 : (a[c] == null ? -1 : 1) * (nf ? 1 : -1)
        return (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (asc ? 1 : -1)
      })
    return r
  }
  private enrichir(l: Ligne): Ligne {
    if (this.table !== 'seances') return l
    return {
      ...l,
      presences: T('presences').filter((p) => p.seance_id === l.id).map((p) => ({ ...p, membres: gens(p.membre_id) })),
      ouvertures: T('ouvertures').filter((o) => o.seance_id === l.id).map((o) => ({ ...o, membres: gens(o.membre_id) })),
    }
  }
  private controler(l: Ligne) {
    // quelques règles de la base, pour que la démo réagisse comme la vraie appli
    const t = this.table
    if (t === 'inscriptions_evenement') {
      const e = T('evenements').find((x) => x.id === l.evenement_id)
      if (e?.jauge && T(t).filter((x) => x.evenement_id === e.id).length >= e.jauge) throw new ErreurDemo(`Complet : ${e.jauge} places.`)
    }
    if (t === 'inscriptions_cours') {
      const c = T('cours').find((x) => x.id === l.cours_id)
      if (c?.places && T(t).filter((x) => x.cours_id === c.id).length >= c.places) throw new ErreurDemo('Cours complet.')
    }
    if (t === 'benevolats') {
      const c = T('creneaux_benevoles').find((x) => x.id === l.creneau_id)
      if (c && T(t).filter((x) => x.creneau_id === c.id).length >= c.places) throw new ErreurDemo('Ce créneau est déjà couvert.')
    }
    if (t === 'messages' && !peutCanal(moi(), l.canal, 'ecrire')) throw new ErreurDemo('Droit insuffisant', '42501')
    if (t === 'categories_taches') exiger('taches.categories')
    if (t === 'taches') exiger('taches.creer')
    if (t === 'seances') exiger('seances.exceptionnelles')
    if (t === 'ouvertures') exiger('cles.prendre')
  }
  private executer(): { data: unknown; error: unknown } {
    try {
      const t = this.table
      if (this.op === 'select') {
        let r = this.lignes().slice(0, this.max).map((l) => this.enrichir(l))
        if (t === 'messages') r = r.filter((m) => peutCanal(moi(), m.canal, 'lire'))
        if ((t === 'taches' || t === 'categories_taches') && !mesDroits().has('taches.prendre')) r = []
        if (t === 'membres') r = r.filter((m) => m.actif)
        if (this.unique === 'single' && !r[0]) return { data: null, error: new ErreurDemo('Introuvable') }
        return { data: structuredClone(this.unique ? r[0] ?? null : r), error: null }
      }
      if (this.op === 'insert') {
        const liste = (Array.isArray(this.valeur) ? this.valeur : [this.valeur!]).map((v) => {
          const l: Ligne = { ...v }
          const hh = (x: unknown) => `${String(x).slice(0, 5)}:00`
          if (t === 'seances') Object.assign(l, { debut: hh(l.debut), fin: hh(l.fin), annulee: false })
          if (t === 'ouvertures') Object.assign(l, { heure: hh(l.heure), ouverte_a: null })
          if (t === 'evenements') Object.assign(l, { debut: hh(l.debut), annule: false })
          if (t === 'creneaux_benevoles' || t === 'cours') Object.assign(l, { debut: hh(l.debut), fin: hh(l.fin), annule: false })
          if (['messages', 'annonces', 'idees', 'signalements'].includes(t)) l.cree_le = maintenant()
          if (t === 'signalements') Object.assign(l, { statut: 'ouvert', reponse: null })
          if (t === 'idees') Object.assign(l, { statut: 'proposee', reponse: null })
          if (t === 'taches') Object.assign(l, { statut: 'libre', pris_par: null, fait_le: null, duree_minutes: l.duree_minutes ?? null })
          if (t === 'messages') Object.assign(l, { supprime: false, systeme: false })
          if (t === 'categories_taches') Object.assign(l, { actif: true })
          const cles = CLES[t]
          if (cles && T(t).some((x) => cles.every((c) => x[c] === l[c]))) throw new ErreurDemo('Déjà fait.')
          this.controler(l)
          const ajoutee = ajouter(t, l)
          annonceAuto(t, ajoutee)
          return ajoutee
        })
        prevenir()
        const d = structuredClone(liste)
        return { data: this.retour ? (this.unique ? d[0] : d) : null, error: null }
      }
      if (this.op === 'upsert') {
        const v = { ...(this.valeur as Ligne) }
        const cles = CLES[t] ?? ['id']
        if (t === 'presences') Object.assign(v, { arrivee: `${String(v.arrivee).slice(0, 5)}:00`, depart: `${String(v.depart).slice(0, 5)}:00` })
        const existant = T(t).find((x) => cles.every((c) => x[c] === v[c]))
        if (existant) Object.assign(existant, v)
        else {
          const n = ajouter(t, { jeu: 'joue', ...v })
          if (t === 'presences') annoncePresence(n)
        }
        prevenir()
        return { data: null, error: null }
      }
      if (this.op === 'update') {
        if (t === 'categories_taches') exiger('taches.categories')
        if (t === 'messages' && this.lignes().some((m) => m.auteur !== MOI) && !mesDroits().has('salon.moderer')) return { data: null, error: null }
        for (const l of this.lignes()) Object.assign(l, this.valeur)
        prevenir()
        return { data: null, error: null }
      }
      const supprimer = new Set(this.lignes())
      db[t] = T(t).filter((l) => !supprimer.has(l))
      prevenir()
      return { data: null, error: null }
    } catch (e) {
      return { data: null, error: e }
    }
  }
  then<A, B>(ok?: ((v: { data: unknown; error: unknown }) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.executer()).then(ok, ko)
  }
}

// ---------------------------------------------------------------- fonctions (RPC)
const tache = (id: number) => T('taches').find((t) => t.id === id)!

const rpcs: Record<string, (a: Ligne) => unknown> = {
  mon_membre_id: () => MOI,
  mes_droits: () => [...mesDroits()],
  saison_courante: () => saison,
  enregistrer_abonnement: () => null,
  membres_notifies: () => { exiger('membres.inviter'); return T('membres').filter((m) => !['m3', 'm7'].includes(m.id)).map((m) => m.id) },
  retirer_message: (a) => {
    exiger('salon.moderer')
    const m = T('messages').find((x) => x.id === a.p_message)
    if (!m?.supprime) throw new ErreurDemo('Efface d’abord ce message.')
    db.messages = T('messages').filter((x) => x !== m)
  },
  tester_notification: () => ajouter('file_notifications', { type: 'test', statut: 'a_envoyer', cree_le: maintenant() }).id,
  maj_mon_profil: (a) => {
    Object.assign(T('membres').find((m) => m.id === MOI)!, { masquer_bilan: a.p_masquer_bilan })
  },
  noter_seance: (a) => {
    exiger('seances.note')
    const s = T('seances').find((x) => x.id === a.p_seance)!
    const note = String(a.p_note ?? '').trim() || null
    Object.assign(s, { note, note_maj_par: MOI, note_maj_le: maintenant() })
    if (note) annoncer(`📝 Mot du bureau pour la séance du ${dateFr(s.date)} : ${note.slice(0, 300)}`)
  },
  supprimer_seance: (a) => {
    exiger('seances.exceptionnelles')
    const s = T('seances').find((x) => x.id === a.p_seance)
    if (!s) throw new ErreurDemo('Séance introuvable')
    if (!s.exceptionnelle) throw new ErreurDemo('Seules les séances exceptionnelles se suppriment ; une soirée club s’annule.')
    db.presences = T('presences').filter((p) => p.seance_id !== s.id)
    db.ouvertures = T('ouvertures').filter((o) => o.seance_id !== s.id)
    db.seances = T('seances').filter((x) => x.id !== s.id)
    annoncer(`🗑️ Séance exceptionnelle du ${dateFr(s.date)} ${String(s.debut).slice(0, 5)}–${String(s.fin).slice(0, 5)} supprimée`)
  },
  j_ouvre_maintenant: (a) => {
    exiger('salle.ouvrir_maintenant')
    const heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
    ajouter('ouvertures', { seance_id: a.p_seance, membre_id: MOI, type: 'ouverture', heure: `${heure}:00`, ouverte_a: maintenant() })
  },
  prendre_tache: (a) => {
    exiger('taches.prendre')
    const t = tache(a.p_tache)
    if (t.statut !== 'libre') throw new ErreurDemo('Cette tâche est déjà prise.')
    Object.assign(t, { statut: 'prise', pris_par: MOI })
  },
  lacher_tache: (a) => {
    Object.assign(tache(a.p_tache), { statut: 'libre', pris_par: null })
  },
  finir_tache: (a) => {
    exiger('taches.prendre')
    const t = tache(a.p_tache)
    const par = a.p_par ?? MOI
    if (t.statut === 'prise' && t.pris_par !== MOI && t.pris_par !== par && !mesDroits().has('taches.creer'))
      throw new ErreurDemo('Cette tâche est prise par quelqu’un d’autre.')
    Object.assign(t, { statut: 'faite', pris_par: par, fait_le: maintenant(), duree_minutes: a.p_duree_minutes ?? t.duree_minutes })
    annoncer(`✅ ${nomCourt(par)} a fini : ${t.titre}${t.duree_minutes ? ` (${t.duree_minutes} min)` : ''}`)
  },
  modifier_tache_finie: (a) => {
    const t = tache(a.p_tache)
    if (t.statut !== 'faite') throw new ErreurDemo('Tâche finie introuvable')
    if (!(t.pris_par === MOI || t.cree_par === MOI || mesDroits().has('taches.creer'))) throw new ErreurDemo('Droit insuffisant', '42501')
    Object.assign(t, { duree_minutes: a.p_duree_minutes, pris_par: a.p_par ?? t.pris_par, commentaire: String(a.p_commentaire ?? '').trim() || null,
      modifie_par: MOI, modifie_le: maintenant() })
  },
  traiter_signalement: (a) => {
    exiger('signalements.valider')
    const s = T('signalements').find((x) => x.id === a.p_id)!
    Object.assign(s, { statut: a.p_statut, reponse: a.p_reponse || null })
    if (a.p_creer_tache && a.p_statut === 'valide')
      ajouter('taches', { titre: `Réparer : ${s.titre}`, categorie: 'maintenance_baby', description: s.description, echeance: null, statut: 'libre', pris_par: null, fait_le: null, duree_minutes: null })
  },
  bilan_ag: () => {
    exiger('bilan_ag.voir')
    return T('membres')
      .map((m) => {
        const faites = T('taches').filter((t) => t.statut === 'faite' && t.pris_par === m.id)
        const ouvertures = T('ouvertures').filter((o) => o.membre_id === m.id && T('seances').find((s) => s.id === o.seance_id)!.date <= auj).length
        const bens = T('benevolats').filter((b) => b.membre_id === m.id)
        const mnBen = bens.reduce((s, b) => {
          const c = T('creneaux_benevoles').find((x) => x.id === b.creneau_id)!
          const mn = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
          return s + mn(c.fin) - mn(c.debut)
        }, 0)
        const taches = faites.length
        const benevolats = bens.length
        return { membre: m.masquer_bilan ? 'Membre anonyme' : `${m.prenom} ${m.nom}`, taches, ouvertures, benevolats, total: taches + ouvertures + benevolats,
          minutes: faites.reduce((s, t) => s + (t.duree_minutes ?? 0), 0) + mnBen }
      })
      .filter((l) => l.total > 0)
      .sort((a, b) => b.minutes - a.minutes || b.total - a.total)
  },
  liste_membres: () => {
    exiger('membres.inviter')
    return T('membres')
      .map((m) => ({ ...m, delegations: [],
        identifiant: m.identifiant ?? (m.role === 'invite' ? null : slug(`${m.prenom}.${m.nom}`)),
      compte: m.role !== 'invite',
      seances_venues: T('presences').filter((p) => p.membre_id === m.id && T('seances').find((s) => s.id === p.seance_id)!.date <= auj).length }))
      .sort((a: Ligne, b: Ligne) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom))
  },
  changer_role: (a) => {
    exiger('membres.changer_role')
    const m = T('membres').find((x) => x.id === a.p_membre)!
    if (config.roles[m.role]?.unique) throw new ErreurDemo(`Pour quitter le rôle « ${m.role} », donnez-le à quelqu'un d'autre.`)
    if (config.roles[a.p_role]?.unique && moi().role !== a.p_role) throw new ErreurDemo('Seul le président actuel peut transmettre la présidence.')
    if (config.roles[a.p_role]?.unique) for (const x of T('membres').filter((y) => y.role === a.p_role)) x.role = 'bureau'
    m.role = a.p_role
    annoncer(`👤 ${nomCourt(m.id)} est maintenant « ${config.roles[a.p_role]?.libelle ?? a.p_role} »`)
  },
  valider_licence: (a) => {
    exiger('licences.ecrire')
    if (!['salle', 'essai'].includes(a.p_type) && !config.tarifs.licences.some((l) => l.id === a.p_type)) throw new ErreurDemo(`Type de licence inconnu : ${a.p_type}`)
    const m = T('membres').find((x) => x.id === a.p_membre)!
    Object.assign(m, { type_licence: a.p_type, fin_adhesion: finAdhesion, actif: true })
    if (!config.acces.statuts.includes(m.role)) m.role = config.acces.role_par_licence[a.p_type] ?? config.acces.role_par_licence.defaut!
    return finAdhesion
  },
  fin_saison: () => finAdhesion,
  activer_membre: (a) => {
    exiger('membres.changer_role')
    T('membres').find((m) => m.id === a.p_membre)!.actif = a.p_actif
  },
  creer_code_invitation: () => {
    exiger('membres.inviter')
    const code = Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
    ajouter('codes_invitation', { code, expire_le: new Date(Date.now() + 14 * 86_400_000).toISOString(), utilisations: 0 })
    return code
  },
  repondre_idee: (a) => {
    exiger('idees.repondre')
    Object.assign(T('idees').find((i) => i.id === a.p_idee)!, { statut: a.p_statut, reponse: a.p_reponse || null })
  },
  mes_donnees: () => ({ exporte_le: maintenant(), mode: 'démo', profil: T('membres').find((m) => m.id === MOI),
    presences: T('presences').filter((p) => p.membre_id === MOI), messages: T('messages').filter((m) => m.auteur === MOI) }),
  supprimer_mon_compte: () => {
    throw new ErreurDemo('En mode démo, le compte ne peut pas être supprimé.')
  },
}

const fichiers = new Map<string, string>()
const session = { user: { id: 'demo-user', is_anonymous: false }, access_token: 'demo' }

export const clientDemo = {
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async () => ({ error: null }),
    updateUser: async () => ({ data: {}, error: null }),
    signInAnonymously: async () => ({ error: null }),
    signOut: async () => {
      location.reload()
      return { error: null }
    },
  },
  from: (t: string) => new Requete(t),
  rpc: async (nom: string, args: Ligne = {}) => {
    try {
      const f = rpcs[nom]
      const data = f ? f(args) : null
      prevenir()
      return { data: data === undefined ? null : structuredClone(data), error: null }
    } catch (e) {
      return { data: null, error: e }
    }
  },
  channel: (nom: string) => {
    const canal = {
      nom,
      on: (_e: string, _f: unknown, cb: () => void) => {
        if (!ecouteurs.has(nom)) ecouteurs.set(nom, new Set())
        ecouteurs.get(nom)!.add(cb)
        return canal
      },
      subscribe: () => canal,
    }
    return canal
  },
  removeChannel: async (canal: { nom: string }) => {
    ecouteurs.delete(canal.nom)
  },
  storage: {
    from: () => ({
      upload: async (chemin: string, blob: Blob) => {
        fichiers.set(chemin, URL.createObjectURL(blob))
        return { data: { path: chemin }, error: null }
      },
      createSignedUrl: async (chemin: string) => ({ data: { signedUrl: fichiers.get(chemin) ?? '' }, error: null }),
    }),
  },
  functions: {
    invoke: async (nom: string, { body }: { body: Ligne }) => {
      if (nom !== 'inviter') return { data: null, error: null }
      const code = String(Math.floor(100000 + Math.random() * 900000))
      if (body.action === 'nouveau_code') {
        const m = T('membres').find((x) => x.id === body.membre_id)!
        m.identifiant ??= slug(`${m.prenom}.${m.nom}`)
        return { data: { identifiant: m.identifiant, code }, error: null }
      }
      const identifiant = slug(`${body.prenom}.${body.nom}`)
      const nouveau = ajouter('membres', { id: `m${Date.now()}`, prenom: body.prenom, nom: body.nom, identifiant, email: null, role: body.role, actif: true,
        masquer_bilan: false, type_licence: body.type_licence ?? null, fin_adhesion: body.type_licence ? finAdhesion : null, cree_le: maintenant() })
      if (body.role !== 'invite') annoncer(`👋 Bienvenue à ${nomCourt(nouveau.id)} !`)
      prevenir()
      return { data: { identifiant, code }, error: null }
    },
  },
}
