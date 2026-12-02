/**
 * Faux client Supabase pour le mode démo (VITE_DEMO=1) : données fictives en mémoire,
 * pour essayer toute l'appli sur téléphone avant de brancher Supabase. Rien n'est envoyé nulle part.
 * Les règles importantes (stock, reste dû, places…) sont imitées ; la vraie sécurité est dans la base.
 */
import brut from '../config.generated.json'

type Ligne = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Cfg = {
  droits: Record<string, string[]>
  delegations: Record<string, { droits: string[] }>
  seances: { regulieres: { jour: number; debut: string; fin: string }[] }
  tarifs: { licences: { id: string; prix_centimes: number | null }[]; adhesion_salle_centimes: number | null; versements_partiels_max: number }
  buvette: { produits_depart: { nom: string; prix_vente_centimes: number }[] }
  club: { saison_debut: string }
  roles: Record<string, { unique?: boolean }>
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

// ---------------------------------------------------------------- données
const db: Record<string, Ligne[]> = {}
const ids: Record<string, number> = {}
const T = (t: string) => (db[t] ??= [])
const CLES: Record<string, string[]> = {
  presences: ['seance_id', 'membre_id'], signalement_votes: ['signalement_id', 'membre_id'],
  inscriptions_evenement: ['evenement_id', 'membre_id'], benevolats: ['creneau_id', 'membre_id'],
  annonce_participants: ['annonce_id', 'membre_id'], inscriptions_cours: ['cours_id', 'membre_id'],
  idee_soutiens: ['idee_id', 'membre_id'], preferences_notifications: ['membre_id', 'type'], membre_delegations: ['membre_id', 'delegation'],
}
function ajouter(t: string, l: Ligne): Ligne {
  const ligne = { ...l }
  if (!('id' in ligne) && !CLES[t]) ligne.id = ids[t] = (ids[t] ?? 0) + 1
  T(t).push(ligne)
  return ligne
}

const membres: [string, string, string, string][] = [
  [MOI, 'Thomas', 'Démo', ROLE], ['m1', 'Sophie', 'Lambert', 'licencie'], ['m2', 'Karim', 'Benali', 'cle_salle'],
  ['m3', 'Léa', 'Petit', 'invite'], ['m4', 'Marc', 'Durand', 'bureau'], ['m5', 'Nico', 'Thomas', 'licencie'],
  ['m6', 'Julie', 'Roux', ROLE === 'president' ? 'bureau' : 'president'], ['m7', 'Paul', 'Garcia', 'adherent'],
]
for (const [id, prenom, nom, role] of membres)
  ajouter('membres', { id, prenom, nom, role, actif: true, masquer_bilan: false, email: role === 'invite' ? null : `${prenom.toLowerCase()}@exemple.fr`,
    type_licence: null, fin_adhesion: null, cree_le: maintenant() })
const gens = (id: string) => {
  const m = T('membres').find((x) => x.id === id)
  return m ? { prenom: m.prenom, nom: m.nom } : null
}
const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.]+/g, '')
const nomDe = (id: string) => `${gens(id)?.prenom ?? 'Ancien'} ${gens(id)?.nom ?? 'membre'}`

// Séances (10 jours passés → 4 semaines à venir)
for (let k = -10; k < 28; k++) {
  const iso = decaler(k)
  const jour = ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
  for (const r of config.seances.regulieres.filter((x) => x.jour === jour))
    ajouter('seances', { date: iso, debut: `${r.debut}:00`, fin: `${r.fin}:00`, exceptionnelle: false, annulee: false, note: null })
}
const futures = T('seances').filter((s) => s.date >= auj)
const pres = (s: Ligne, membre_id: string, statut: string, a: string, d: string) =>
  ajouter('presences', { seance_id: s.id, membre_id, statut, arrivee: `${a}:00`, depart: `${d}:00` })
const ouv = (s: Ligne, membre_id: string, type: string, heure: string) =>
  ajouter('ouvertures', { seance_id: s.id, membre_id, type, heure: `${heure}:00`, ouverte_a: null })
if (futures[0]) {
  pres(futures[0], 'm1', 'oui', '18:30', '21:00'); pres(futures[0], 'm2', 'oui', '19:00', '22:00')
  pres(futures[0], 'm3', 'oui', '19:00', '20:30'); pres(futures[0], 'm4', 'oui', '20:00', '22:00')
  pres(futures[0], 'm5', 'peut_etre', '20:30', '22:00')
  ouv(futures[0], 'm2', 'renfort', '19:00'); ouv(futures[0], 'm4', 'fermeture', '22:00')
}
if (futures[1]) {
  for (const [m, a, d] of [['m1', '18:00', '22:00'], ['m2', '18:00', '21:30'], ['m4', '18:30', '22:00'], ['m5', '19:00', '22:00'], ['m6', '18:00', '20:00']] as const)
    pres(futures[1], m, 'oui', a, d)
  ouv(futures[1], 'm6', 'ouverture', '18:00'); ouv(futures[1], 'm2', 'fermeture', '22:00')
}
for (const s of T('seances').filter((x) => x.date < auj)) {
  pres(s, 'm1', 'oui', '18:00', '22:00'); pres(s, 'm2', 'oui', '18:00', '22:00'); ouv(s, 'm2', 'ouverture', '18:00')
}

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
ajouter('taches', { titre: 'Racheter des gobelets', categorie: 'gobelets', description: null, echeance: decaler(5), evenement_id: null, statut: 'libre', pris_par: null, fait_le: null })
ajouter('taches', { titre: 'Nettoyer les barres des tables 1 à 4', categorie: 'nettoyage', description: 'Dégraissant dans le placard', echeance: null, evenement_id: null, statut: 'libre', pris_par: null, fait_le: null })
ajouter('taches', { titre: 'Courses pour l’Open', categorie: 'nourriture', description: 'Chips, gâteaux, eau', echeance: decaler(11), evenement_id: evtOpen.id, statut: 'prise', pris_par: 'm6', fait_le: null })
ajouter('taches', { titre: 'Sortir les poubelles', categorie: 'fermeture', description: null, echeance: null, evenement_id: null, statut: 'faite', pris_par: 'm2', fait_le: maintenant() })
ajouter('taches', { titre: 'Changer les balles usées', categorie: 'bricolage', description: null, echeance: null, evenement_id: null, statut: 'faite', pris_par: 'm1', fait_le: maintenant() })
ajouter('signalements', { titre: 'Barre des demis voilée', emplacement: 'Table 3', gravite: 'genant', description: 'Ça accroche en tournant', photo: null, statut: 'ouvert', cree_par: 'm1', cree_le: maintenant(), reponse: null })
ajouter('signalements', { titre: 'Poignée gardien qui tourne dans le vide', emplacement: 'Table 1', gravite: 'bloquant', description: null, photo: null, statut: 'valide', cree_par: 'm5', cree_le: maintenant(), reponse: 'Pièce commandée' })
ajouter('signalement_votes', { signalement_id: 1, membre_id: 'm2' })
ajouter('signalement_votes', { signalement_id: 1, membre_id: 'm4' })
const msg = (canal: string, auteur: string, texte: string, minutes: number) =>
  ajouter('messages', { canal, auteur, texte, cree_le: new Date(Date.now() - minutes * 60_000).toISOString(), supprime: false })
msg('general', 'm1', 'Qui vient ce soir ? Je cherche un avant pour une revanche 😄', 180)
msg('general', 'm2', 'Moi ! J’ouvre à 19 h si personne avant', 170)
msg('general', 'm4', '@Thomas tu peux ramener la clé de la caisse ?', 60)
msg('soirees', 'm6', 'Rappel : la salle ferme à 22 h pile vendredi.', 300)
msg('bureau', 'm6', 'Point trésorerie jeudi après la séance ?', 90)

// Bureau : trésorerie, licences, buvette
function mvt(montant: number, sens: string, compte: string, moyen: string | null, categorie: string, libelle: string, extra: Ligne = {}) {
  return ajouter('mouvements', { date: auj, montant_centimes: montant, sens, compte, moyen, categorie, libelle, membre_avance: null,
    annule_mouvement: null, ticket: null, cree_par: MOI, cree_le: maintenant(), ...extra })
}
mvt(42000, 'entree', 'banque', 'virement', 'subventions', 'Subvention mairie 13004')
mvt(8500, 'entree', 'caisse', 'especes', 'divers', 'Fond de caisse')
for (const p of config.buvette.produits_depart)
  ajouter('produits', { nom: p.nom, prix_vente_centimes: p.prix_vente_centimes, prix_achat_centimes: Math.round(p.prix_vente_centimes * 0.45), seuil_alerte: 5, actif: true })
ajouter('produits', { nom: 'Orangina', prix_vente_centimes: 150, prix_achat_centimes: 60, seuil_alerte: 5, actif: true })
for (const p of T('produits')) {
  const q = p.nom === 'Orangina' ? 6 : 24
  const m = mvt(p.prix_achat_centimes * q, 'sortie', 'caisse', 'especes', 'achats_stock', `Achat ${q} × ${p.nom}`)
  ajouter('achats_stock', { produit_id: p.id, quantite: q, prix_achat_unitaire_centimes: p.prix_achat_centimes, paye_avec: 'caisse', avance_par: null, mouvement_id: m.id, cree_le: maintenant() })
}
function vente(produit: Ligne, q: number) {
  const m = mvt(produit.prix_vente_centimes * q, 'entree', 'caisse', 'especes', 'buvette', `Vente ${q} × ${produit.nom}`)
  return ajouter('ventes', { produit_id: produit.id, quantite: q, prix_unitaire_centimes: produit.prix_vente_centimes, seance_id: null, mouvement_id: m.id,
    annulee: false, vendu_par: MOI, cree_le: maintenant() })
}
vente(T('produits')[0]!, 3)
vente(T('produits')[1]!, 5)
const libLicence = (type: string) => (brut as unknown as { tarifs: { licences: { id: string; libelle: string }[] } }).tarifs.licences.find((l) => l.id === type)?.libelle ?? 'Adhésion salle'
const prixLicence = (type: string) => (type === 'salle' ? config.tarifs.adhesion_salle_centimes : config.tarifs.licences.find((l) => l.id === type)?.prix_centimes) ?? 0
function adhesion(membre_id: string, type: string, verses: [number, string][]) {
  const a = ajouter('adhesions', { membre_id, saison, type, montant_centimes: prixLicence(type), formulaire_signe: verses.length > 0, saisie_ffbf: verses.length > 1,
    autorisation_photo: true, note: null })
  for (const [montant, moyen] of verses) {
    const m = mvt(montant, 'entree', moyen === 'virement' ? 'banque' : 'caisse', moyen, 'licences', `${libLicence(type)} ${saison} – ${nomDe(membre_id)}`)
    ajouter('versements', { adhesion_id: a.id, montant_centimes: montant, moyen, date: auj, mouvement_id: m.id })
  }
}
adhesion('m1', 'competition', [[11000, 'virement']])
adhesion('m2', 'loisir', [[3500, 'cheque'], [3500, 'especes']])
adhesion('m4', 'competition', [[5000, 'cheque']])
adhesion('m5', 'loisir', [])
adhesion('m7', 'salle', [[7500, 'especes']])
adhesion(MOI, 'competition', [[6000, 'cheque']])
ajouter('contenu_caisse', { type: 'formulaire_licence', description: 'Formulaire de Nico T. (à compléter)', membre_id: 'm5', ajoute_le: maintenant(), ajoute_par: 'm6', retire_le: null })
ajouter('contenu_caisse', { type: 'cheque', description: 'Chèque licence Marc Durand – 50,00 €', membre_id: 'm4', ajoute_le: maintenant(), ajoute_par: 'm6', retire_le: null })
ajouter('codes_invitation', { code: 'ASBM2026', expire_le: new Date(Date.now() + 10 * 86_400_000).toISOString(), utilisations: 3 })

// Plus
ajouter('cours', { titre: 'La pissette pour débuter', niveau: 'debutant', description: 'Prise de balle et tir de base.', date: decaler(4), debut: '18:00:00', fin: '19:00:00', places: 6, animateur: 'm4', annule: false })
ajouter('cours', { titre: 'Relances et passes à la 5', niveau: 'intermediaire', description: null, date: decaler(9), debut: '18:00:00', fin: '19:00:00', places: 4, animateur: 'm2', annule: false })
ajouter('inscriptions_cours', { cours_id: 1, membre_id: 'm1' })
ajouter('inscriptions_cours', { cours_id: 2, membre_id: 'm5' })
ajouter('idees', { titre: 'Un tableau des scores dans la salle', texte: 'Pour les matchs en 10 points', statut: 'proposee', reponse: null, cree_par: 'm5', cree_le: maintenant() })
ajouter('idees', { titre: 'Une soirée débutants par mois', texte: null, statut: 'retenue', reponse: 'On teste en janvier', cree_par: 'm1', cree_le: maintenant() })
ajouter('idee_soutiens', { idee_id: 1, membre_id: 'm2' })
ajouter('idee_soutiens', { idee_id: 2, membre_id: 'm2' })
ajouter('idee_soutiens', { idee_id: 2, membre_id: 'm4' })

// ---------------------------------------------------------------- droits
const mesDroits = () => {
  const role = T('membres').find((m) => m.id === MOI)!.role
  const d = new Set(Object.entries(config.droits).filter(([, r]) => r.includes(role)).map(([k]) => k))
  for (const l of T('membre_delegations').filter((x) => x.membre_id === MOI)) for (const k of config.delegations[l.delegation]?.droits ?? []) d.add(k)
  return d
}
class ErreurDemo {
  constructor(public message: string, public code = 'P0001') {}
}
const exiger = (droit: string) => {
  if (!mesDroits().has(droit)) throw new ErreurDemo('Droit insuffisant', '42501')
}

// ---------------------------------------------------------------- temps réel
const ecouteurs = new Map<string, Set<() => void>>()
const prevenir = () => setTimeout(() => ecouteurs.forEach((s) => s.forEach((f) => f())), 30)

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
      if (c && T(t).filter((x) => x.cours_id === c.id).length >= c.places) throw new ErreurDemo('Cours complet.')
    }
    if (t === 'benevolats') {
      const c = T('creneaux_benevoles').find((x) => x.id === l.creneau_id)
      if (c && T(t).filter((x) => x.creneau_id === c.id).length >= c.places) throw new ErreurDemo('Ce créneau est déjà couvert.')
    }
    if (t === 'messages' && l.canal === 'bureau' && !mesDroits().has('caisse.cle')) throw new ErreurDemo('Droit insuffisant', '42501')
    if (t === 'taches') exiger('taches.creer')
    if (t === 'seances') exiger('seances.exceptionnelles')
    if (t === 'ouvertures') exiger('cles.prendre')
  }
  private executer(): { data: unknown; error: unknown } {
    try {
      const t = this.table
      if (this.op === 'select') {
        let r = this.lignes().slice(0, this.max).map((l) => this.enrichir(l))
        if (t === 'mouvements' && !mesDroits().has('tresorerie.lire')) r = []
        if (t === 'messages') r = r.filter((m) => m.canal !== 'bureau' || mesDroits().has('caisse.cle'))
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
          if (t === 'taches') Object.assign(l, { statut: 'libre', pris_par: null, fait_le: null })
          if (t === 'messages') l.supprime = false
          if (t === 'contenu_caisse') Object.assign(l, { ajoute_le: maintenant(), retire_le: null })
          const cles = CLES[t]
          if (cles && T(t).some((x) => cles.every((c) => x[c] === l[c]))) throw new ErreurDemo('Déjà fait.')
          this.controler(l)
          return ajouter(t, l)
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
        else ajouter(t, v)
        prevenir()
        return { data: null, error: null }
      }
      if (this.op === 'update') {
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
const stock = (id: number) =>
  T('achats_stock').filter((a) => a.produit_id === id).reduce((s, a) => s + a.quantite, 0) -
  T('ventes').filter((v) => v.produit_id === id && !v.annulee).reduce((s, v) => s + v.quantite, 0) +
  T('inventaires').filter((i) => i.produit_id === id).reduce((s, i) => s + i.ecart, 0)
const soldeCompte = (c: string) => T('mouvements').filter((m) => m.compte === c).reduce((s, m) => s + (m.sens === 'entree' ? 1 : -1) * m.montant_centimes, 0)
const tache = (id: number) => T('taches').find((t) => t.id === id)!

const rpcs: Record<string, (a: Ligne) => unknown> = {
  mon_membre_id: () => MOI,
  mes_droits: () => [...mesDroits()],
  saison_courante: () => saison,
  enregistrer_abonnement: () => null,
  maj_mon_profil: (a) => {
    Object.assign(T('membres').find((m) => m.id === MOI)!, { masquer_bilan: a.p_masquer_bilan })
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
    if (t.statut === 'prise' && t.pris_par !== MOI) throw new ErreurDemo('Cette tâche est prise par quelqu’un d’autre.')
    Object.assign(t, { statut: 'faite', pris_par: t.pris_par ?? MOI, fait_le: maintenant() })
  },
  traiter_signalement: (a) => {
    exiger('signalements.valider')
    const s = T('signalements').find((x) => x.id === a.p_id)!
    Object.assign(s, { statut: a.p_statut, reponse: a.p_reponse || null })
    if (a.p_creer_tache && a.p_statut === 'valide')
      ajouter('taches', { titre: `Réparer : ${s.titre}`, categorie: 'bricolage', description: s.description, echeance: null, statut: 'libre', pris_par: null, fait_le: null })
  },
  bilan_ag: () => {
    exiger('bilan_ag.voir')
    return T('membres')
      .map((m) => {
        const taches = T('taches').filter((t) => t.statut === 'faite' && t.pris_par === m.id).length
        const ouvertures = T('ouvertures').filter((o) => o.membre_id === m.id && T('seances').find((s) => s.id === o.seance_id)!.date <= auj).length
        const benevolats = T('benevolats').filter((b) => b.membre_id === m.id).length
        return { membre: m.masquer_bilan ? 'Membre anonyme' : `${m.prenom} ${m.nom}`, taches, ouvertures, benevolats, total: taches + ouvertures + benevolats }
      })
      .filter((l) => l.total > 0)
      .sort((a, b) => b.total - a.total)
  },
  soldes: () => {
    if (!mesDroits().has('tresorerie.lire') && !mesDroits().has('caisse.cle')) throw new ErreurDemo('Droit insuffisant', '42501')
    return [{ compte: 'caisse', solde_centimes: soldeCompte('caisse') }, { compte: 'banque', solde_centimes: soldeCompte('banque') },
      { compte: 'avances', solde_centimes: -soldeCompte('avance') }]
  },
  avances_a_rembourser: () => {
    const par = new Map<string, number>()
    for (const m of T('mouvements').filter((x) => x.compte === 'avance'))
      par.set(m.membre_avance, (par.get(m.membre_avance) ?? 0) + (m.sens === 'sortie' ? 1 : -1) * m.montant_centimes)
    return [...par].filter(([, v]) => v > 0).map(([id, v]) => ({ membre_id: id, nom: nomDe(id), du_centimes: v }))
  },
  ajouter_mouvement: (a) => {
    exiger('tresorerie.ecrire')
    mvt(a.p_montant, a.p_sens, a.p_compte, a.p_moyen, a.p_categorie, a.p_libelle, { date: a.p_date })
  },
  annuler_mouvement: (a) => {
    exiger('tresorerie.ecrire')
    const m = T('mouvements').find((x) => x.id === a.p_id)!
    if (m.annule_mouvement || T('mouvements').some((x) => x.annule_mouvement === m.id)) throw new ErreurDemo('Déjà annulé.')
    mvt(m.montant_centimes, m.sens === 'entree' ? 'sortie' : 'entree', m.compte, m.moyen, m.categorie, `Annulation : ${m.libelle}`,
      { annule_mouvement: m.id, membre_avance: m.membre_avance })
  },
  deposer_banque: (a) => {
    exiger('caisse.cle')
    mvt(a.p_montant, 'sortie', 'caisse', a.p_moyen, 'transferts', 'Dépôt en banque')
    mvt(a.p_montant, 'entree', 'banque', a.p_moyen, 'transferts', 'Dépôt de la caisse')
  },
  rembourser_avance: (a) => {
    exiger('tresorerie.ecrire')
    mvt(a.p_montant, 'sortie', a.p_compte, a.p_moyen, 'remboursements', `Remboursement avance ${nomDe(a.p_membre)}`, { membre_avance: a.p_membre })
    mvt(a.p_montant, 'entree', 'avance', null, 'remboursements', `Avance remboursée à ${nomDe(a.p_membre)}`, { membre_avance: a.p_membre })
  },
  compter_caisse: (a) => {
    exiger('caisse.cle')
    return a.p_montant - soldeCompte('caisse')
  },
  creer_adhesion: (a) => {
    exiger('licences.ecrire')
    const prix = a.p_type === 'salle' ? config.tarifs.adhesion_salle_centimes : config.tarifs.licences.find((l) => l.id === a.p_type)?.prix_centimes
    if (prix == null) throw new ErreurDemo(`Tarif « ${a.p_type} » à compléter dans asbm.config.yaml.`)
    if (T('adhesions').some((x) => x.membre_id === a.p_membre && x.saison === a.p_saison)) throw new ErreurDemo('Déjà une adhésion cette saison.')
    const m = T('membres').find((x) => x.id === a.p_membre)!
    if (m.role === 'invite') m.role = a.p_type === 'salle' ? 'adherent' : 'licencie'
    return ajouter('adhesions', { membre_id: a.p_membre, saison: a.p_saison, type: a.p_type, montant_centimes: prix, formulaire_signe: false,
      saisie_ffbf: false, autorisation_photo: false, note: null }).id
  },
  encaisser_versement: (a) => {
    exiger('licences.ecrire')
    const ad = T('adhesions').find((x) => x.id === a.p_adhesion)!
    const vs = T('versements').filter((v) => v.adhesion_id === ad.id)
    const reste = ad.montant_centimes - vs.reduce((s, v) => s + v.montant_centimes, 0)
    if (a.p_montant > reste) throw new ErreurDemo(`Le versement dépasse le reste dû (${(reste / 100).toFixed(2)} €).`)
    if (vs.length >= config.tarifs.versements_partiels_max) throw new ErreurDemo('Nombre maximum de versements atteint.')
    const m = mvt(a.p_montant, 'entree', a.p_moyen === 'virement' ? 'banque' : 'caisse', a.p_moyen, 'licences', `${libLicence(ad.type)} ${ad.saison} – ${nomDe(ad.membre_id)}`)
    if (a.p_moyen === 'cheque')
      ajouter('contenu_caisse', { type: 'cheque', description: `Chèque licence ${nomDe(ad.membre_id)} – ${(a.p_montant / 100).toFixed(2)} €`,
        membre_id: ad.membre_id, ajoute_le: maintenant(), ajoute_par: MOI, retire_le: null })
    return ajouter('versements', { adhesion_id: ad.id, montant_centimes: a.p_montant, moyen: a.p_moyen, date: auj, mouvement_id: m.id }).id
  },
  relancer_adhesion: () => exiger('licences.ecrire'),
  stock_buvette: () => {
    if (!mesDroits().has('buvette.vendre') && !mesDroits().has('buvette.stock')) throw new ErreurDemo('Droit insuffisant', '42501')
    return T('produits')
      .filter((p) => p.actif)
      .map((p) => ({ ...p, stock: stock(p.id), vendus_mois: T('ventes').filter((v) => v.produit_id === p.id && !v.annulee).reduce((s, v) => s + v.quantite, 0) }))
      .sort((a: Ligne, b: Ligne) => a.nom.localeCompare(b.nom))
  },
  vendre: (a) => {
    exiger('buvette.vendre')
    const p = T('produits').find((x) => x.id === a.p_produit)!
    if (stock(p.id) < a.p_quantite) throw new ErreurDemo(`Plus de « ${p.nom} » en stock.`)
    const v = vente(p, a.p_quantite)
    if (stock(p.id) <= p.seuil_alerte && !T('taches').some((t) => t.titre === `Racheter : ${p.nom}` && t.statut !== 'faite'))
      ajouter('taches', { titre: `Racheter : ${p.nom}`, categorie: 'achats', description: null, echeance: null, statut: 'libre', pris_par: null, fait_le: null })
    return v.id
  },
  annuler_vente: (a) => {
    const v = T('ventes').find((x) => x.id === a.p_vente)!
    v.annulee = true
    mvt(v.prix_unitaire_centimes * v.quantite, 'sortie', 'caisse', 'especes', 'buvette', `Annulation vente n° ${v.id}`, { annule_mouvement: v.mouvement_id })
  },
  ajouter_stock: (a) => {
    exiger('buvette.stock')
    let p = T('produits').find((x) => x.id === a.p_produit)
    if (!p) p = ajouter('produits', { nom: a.p_nom, prix_vente_centimes: a.p_prix_vente, prix_achat_centimes: a.p_prix_achat, seuil_alerte: 5, actif: true })
    else Object.assign(p, { prix_vente_centimes: a.p_prix_vente, prix_achat_centimes: a.p_prix_achat })
    const m = mvt(a.p_prix_achat * a.p_quantite, 'sortie', a.p_paye_avec, a.p_paye_avec === 'caisse' ? 'especes' : a.p_paye_avec === 'banque' ? 'virement' : null,
      'achats_stock', `Achat ${a.p_quantite} × ${p.nom}`, { membre_avance: a.p_paye_avec === 'avance' ? a.p_avance_par : null })
    for (const t of T('taches').filter((x) => x.titre === `Racheter : ${p!.nom}` && x.statut !== 'faite'))
      Object.assign(t, { statut: 'faite', pris_par: MOI, fait_le: maintenant() })
    return ajouter('achats_stock', { produit_id: p.id, quantite: a.p_quantite, prix_achat_unitaire_centimes: a.p_prix_achat, paye_avec: a.p_paye_avec,
      avance_par: a.p_avance_par, mouvement_id: m.id }).id
  },
  faire_inventaire: (a) => {
    exiger('buvette.stock')
    const ecart = a.p_stock_compte - stock(a.p_produit)
    if (ecart) ajouter('inventaires', { produit_id: a.p_produit, ecart })
    return ecart
  },
  liste_membres: () => {
    exiger('membres.inviter')
    return T('membres')
      .map((m) => ({ ...m, delegations: T('membre_delegations').filter((d) => d.membre_id === m.id).map((d) => d.delegation),
        identifiant: m.identifiant ?? (m.role === 'invite' ? null : slug(`${m.prenom}.${m.nom}`)),
      compte: m.role !== 'invite',
      seances_venues: T('presences').filter((p) => p.membre_id === m.id && T('seances').find((s) => s.id === p.seance_id)!.date <= auj).length }))
      .sort((a: Ligne, b: Ligne) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom))
  },
  changer_role: (a) => {
    exiger('membres.changer_role')
    const m = T('membres').find((x) => x.id === a.p_membre)!
    if (config.roles[m.role]?.unique) throw new ErreurDemo(`Pour quitter le rôle « ${m.role} », donnez-le à quelqu'un d'autre.`)
    if (config.roles[a.p_role]?.unique) for (const x of T('membres').filter((y) => y.role === a.p_role)) x.role = 'bureau'
    m.role = a.p_role
  },
  changer_delegation: (a) => {
    exiger('membres.changer_role')
    db.membre_delegations = T('membre_delegations').filter((d) => !(d.membre_id === a.p_membre && d.delegation === a.p_delegation))
    if (a.p_accorder) ajouter('membre_delegations', { membre_id: a.p_membre, delegation: a.p_delegation })
  },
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
      ajouter('membres', { id: `m${Date.now()}`, prenom: body.prenom, nom: body.nom, identifiant, email: null, role: body.role, actif: true,
        masquer_bilan: false, cree_le: maintenant() })
      return { data: { identifiant, code }, error: null }
    },
  },
}
