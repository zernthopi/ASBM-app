/**
 * Faux client Supabase pour le mode démo (VITE_DEMO=1) : données fictives en mémoire,
 * pour essayer l'appli sur téléphone avant de brancher Supabase. Rien n'est envoyé nulle part.
 */
import brut from '../config.generated.json'

type Ligne = Record<string, unknown>
const config = brut as unknown as { droits: Record<string, string[]>; seances: { regulieres: { jour: number; debut: string; fin: string }[] } }

const ROLE_DEMO = (typeof localStorage !== 'undefined' && localStorage.getItem('demo-role')) || 'cle_salle'
const MOI = 'demo-moi'

const membres: Ligne[] = [
  { id: MOI, prenom: 'Thomas', nom: 'Démo', role: ROLE_DEMO, actif: true },
  { id: 'm1', prenom: 'Sophie', nom: 'Lambert', role: 'licencie', actif: true },
  { id: 'm2', prenom: 'Karim', nom: 'Benali', role: 'cle_salle', actif: true },
  { id: 'm3', prenom: 'Léa', nom: 'Petit', role: 'invite', actif: true },
  { id: 'm4', prenom: 'Marc', nom: 'Durand', role: 'bureau', actif: true },
  { id: 'm5', prenom: 'Nico', nom: 'Thomas', role: 'licencie', actif: true },
  { id: 'm6', prenom: 'Julie', nom: 'Roux', role: 'bureau', actif: true },
]
const gens = (id: string) => {
  const m = membres.find((x) => x.id === id)!
  return { prenom: m.prenom, nom: m.nom }
}

const auj = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date())
const seances: Ligne[] = []
let idSeance = 1
let idOuv = 1
for (let k = -3; k < 28; k++) {
  const d = new Date(`${auj}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + k)
  const iso = d.toISOString().slice(0, 10)
  const jour = ((d.getUTCDay() + 6) % 7) + 1
  for (const r of config.seances.regulieres.filter((x) => x.jour === jour))
    seances.push({ id: idSeance++, date: iso, debut: `${r.debut}:00`, fin: `${r.fin}:00`, exceptionnelle: false, annulee: false, note: null, presences: [], ouvertures: [] })
}
// Remplissage réaliste des deux prochaines séances
const futures = seances.filter((s) => (s.date as string) >= auj)
const pres = (s: Ligne, membre_id: string, statut: string, a: string, d: string) =>
  (s.presences as Ligne[]).push({ membre_id, statut, arrivee: `${a}:00`, depart: `${d}:00`, membres: gens(membre_id) })
const ouv = (s: Ligne, membre_id: string, type: string, heure: string) =>
  (s.ouvertures as Ligne[]).push({ id: idOuv++, membre_id, type, heure: `${heure}:00`, ouverte_a: null, membres: gens(membre_id) })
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
for (const s of seances.filter((x) => (x.date as string) < auj)) {
  pres(s, 'm1', 'oui', '18:00', '22:00'); pres(s, 'm2', 'oui', '18:00', '22:00'); ouv(s, 'm2', 'ouverture', '18:00')
}

const ecouteurs = new Set<() => void>()
const prevenir = () => setTimeout(() => ecouteurs.forEach((f) => f()), 50)

class Requete implements PromiseLike<{ data: unknown; error: unknown }> {
  private filtres: ((l: Ligne) => boolean)[] = []
  private tri: [string, boolean][] = []
  private max = Infinity
  private unique: 'single' | 'maybe' | null = null
  private op: 'select' | 'insert' | 'upsert' | 'delete' = 'select'
  private valeur: Ligne | null = null
  constructor(private table: string) {}
  select() { return this }
  eq(c: string, v: unknown) { this.filtres.push((l) => l[c] === v); return this }
  gte(c: string, v: string) { this.filtres.push((l) => (l[c] as string) >= v); return this }
  match(o: Ligne) { for (const [c, v] of Object.entries(o)) this.eq(c, v); return this }
  order(c: string, o?: { ascending?: boolean }) { this.tri.push([c, o?.ascending !== false]); return this }
  limit(n: number) { this.max = n; return this }
  single() { this.unique = 'single'; return this }
  maybeSingle() { this.unique = 'maybe'; return this }
  insert(v: Ligne) { this.op = 'insert'; this.valeur = v; return this }
  upsert(v: Ligne) { this.op = 'upsert'; this.valeur = v; return this }
  delete() { this.op = 'delete'; return this }

  private executer(): { data: unknown; error: unknown } {
    if (this.table === 'membres') {
      const r = membres.filter((l) => this.filtres.every((f) => f(l)))
      return { data: this.unique ? r[0] ?? null : r, error: null }
    }
    if (this.table === 'seances') {
      if (this.op === 'insert') {
        const s = { id: idSeance++, ...this.valeur, debut: `${this.valeur!.debut}:00`, fin: `${this.valeur!.fin}:00`, annulee: false, presences: [], ouvertures: [] }
        seances.push(s)
        return { data: { id: s.id }, error: null }
      }
      let r = seances.filter((l) => this.filtres.every((f) => f(l)))
      for (const [c, asc] of [...this.tri].reverse()) r = [...r].sort((a, b) => String(a[c]).localeCompare(String(b[c])) * (asc ? 1 : -1))
      r = r.slice(0, this.max)
      return { data: structuredClone(this.unique ? r[0] ?? null : r), error: null }
    }
    const v = this.valeur
    if (this.table === 'presences') {
      const tous = seances.flatMap((s) => (s.presences as Ligne[]).map((p) => ({ ...p, seance_id: s.id, _s: s }) as Ligne & { _s: Ligne }))
      if (this.op === 'delete')
        for (const p of tous.filter((l) => this.filtres.every((f) => f(l))))
          p._s.presences = (p._s.presences as Ligne[]).filter((x) => x.membre_id !== p.membre_id)
      if (this.op === 'upsert' && v) {
        const s = seances.find((x) => x.id === v.seance_id)!
        const liste = (s.presences as Ligne[]).filter((x) => x.membre_id !== v.membre_id)
        liste.push({ membre_id: v.membre_id, statut: v.statut, arrivee: `${v.arrivee}:00`, depart: `${v.depart}:00`, membres: gens(v.membre_id as string) })
        s.presences = liste
      }
      prevenir()
      return { data: null, error: null }
    }
    if (this.table === 'ouvertures') {
      if (this.op === 'insert' && v) {
        const s = seances.find((x) => x.id === v.seance_id)!
        ;(s.ouvertures as Ligne[]).push({ id: idOuv++, membre_id: v.membre_id, type: v.type, heure: `${v.heure}:00`, ouverte_a: null, membres: gens(v.membre_id as string) })
      }
      if (this.op === 'delete')
        for (const s of seances) s.ouvertures = (s.ouvertures as Ligne[]).filter((o) => !this.filtres.every((f) => f(o)))
      prevenir()
      return { data: null, error: null }
    }
    return { data: [], error: null }
  }
  then<A, B>(ok?: ((v: { data: unknown; error: unknown }) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.executer()).then(ok, ko)
  }
}

const session = { user: { id: 'demo-user', is_anonymous: false }, access_token: 'demo' }

export const clientDemo = {
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithOtp: async () => ({ error: null }),
    verifyOtp: async () => ({ error: null }),
    signInAnonymously: async () => ({ error: null }),
    signOut: async () => ({ error: null }),
  },
  from: (t: string) => new Requete(t),
  rpc: async (nom: string, args?: Ligne) => {
    if (nom === 'mon_membre_id') return { data: MOI, error: null }
    if (nom === 'mes_droits')
      return { data: Object.entries(config.droits).filter(([, r]) => r.includes(ROLE_DEMO)).map(([d]) => d), error: null }
    if (nom === 'j_ouvre_maintenant') {
      const s = seances.find((x) => x.id === args?.p_seance)!
      const heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
      ;(s.ouvertures as Ligne[]).push({ id: idOuv++, membre_id: MOI, type: 'ouverture', heure: `${heure}:00`, ouverte_a: new Date().toISOString(), membres: gens(MOI) })
      prevenir()
    }
    return { data: null, error: null }
  },
  channel: () => {
    const canal = {
      on: (_e: string, _f: unknown, cb: () => void) => { ecouteurs.add(cb); return canal },
      subscribe: () => canal,
    }
    return canal
  },
  removeChannel: async () => { ecouteurs.clear() },
  functions: { invoke: async () => ({ data: null, error: null }) },
}
