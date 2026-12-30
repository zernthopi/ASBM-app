import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { nomAffiche } from '../lib/noms.ts'
import { config } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

export interface Tache {
  id: number
  titre: string
  categorie: string
  description: string | null
  echeance: string | null
  evenement_id: number | null
  statut: 'libre' | 'prise' | 'faite' | 'annulee'
  pris_par: string | null
  fait_le: string | null
  duree_minutes: number | null
  cree_par: string | null
  commentaire: string | null
}
interface Categorie { id: string; libelle: string; ordre: number; actif: boolean }

/** « 90 » → « 1 h 30 », « 45 » → « 45 min » */
export function duree(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/** Tâches : rotation des tâches du club et temps bénévole (bilan pour la mairie). */
export default function Taches() {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const [onglet, setOnglet] = useState<'todo' | 'miennes' | 'finies'>('todo')
  const [nouvelle, setNouvelle] = useState(false)
  const [gestion, setGestion] = useState(false)
  const [aFinir, setAFinir] = useState<{ t: Tache; mode: 'finir' | 'modifier' } | null>(null)
  const { donnees, erreur, recharger, setErreur } = useDonnees<Tache[]>(
    () => supabase.from('taches').select('*').neq('statut', 'annulee').order('echeance', { ascending: true, nullsFirst: false }).order('id', { ascending: false }).limit(300),
  )
  const categories = useDonnees<Categorie[]>(() => supabase.from('categories_taches').select('*').order('ordre'))
  const libelleCategorie = (id: string) => categories.donnees?.find((c) => c.id === id)?.libelle ?? id
  const taches = donnees ?? []
  const visibles = taches.filter((t) =>
    onglet === 'todo' ? t.statut === 'libre' || (t.statut === 'prise' && t.pris_par !== membre?.id)
      : onglet === 'miennes' ? t.statut === 'prise' && t.pris_par === membre?.id
        : t.statut === 'faite',
  )
  const nbMiennes = taches.filter((t) => t.statut === 'prise' && t.pris_par === membre?.id).length
  if (!peut('taches.prendre'))
    return (
      <div className="ecran">
        <EnTete titre="Tâches" />
        <main className="contenu"><p className="alerte" role="alert">Tu n'as pas accès aux tâches : elles sont réservées aux membres du club.</p></main>
      </div>
    )

  const agir = async (fn: string, id: number) => {
    if (await tenter(() => supabase.rpc(fn, { p_tache: id }), setErreur)) await recharger()
  }

  return (
    <div className="ecran">
      <EnTete titre="Tâches" sousTitre="Pour faciliter la rotation des tâches ménagères et le bilan du temps consacré par les bénévoles au fonctionnement de l’asso (pour la mairie)." />
      <main className="contenu">
        <div role="group" aria-label="Filtre" className="choix">
          <button type="button" aria-pressed={onglet === 'todo'} onClick={() => setOnglet('todo')}>To-do</button>
          <button type="button" aria-pressed={onglet === 'miennes'} onClick={() => setOnglet('miennes')}>Mes tâches{nbMiennes ? ` · ${nbMiennes}` : ''}</button>
          <button type="button" aria-pressed={onglet === 'finies'} onClick={() => setOnglet('finies')}>Finies</button>
        </div>
        <div className="actions">
          {peut('taches.creer') && !nouvelle && <button className="bouton bouton-contour" onClick={() => setNouvelle(true)}>+ Nouvelle tâche</button>}
          {peut('taches.categories') && !gestion && <button className="petit-bouton" onClick={() => setGestion(true)}>Catégories</button>}
        </div>
        {gestion && <GestionCategories categories={categories.donnees ?? []} fermer={() => setGestion(false)} apres={categories.recharger} />}
        {nouvelle && <NouvelleTache categories={(categories.donnees ?? []).filter((c) => c.actif)} fermer={() => setNouvelle(false)} apres={recharger} />}
        {aFinir && <FormFin key={`${aFinir.mode}${aFinir.t.id}`} tache={aFinir.t} mode={aFinir.mode} fermer={() => setAFinir(null)} apres={async () => { setAFinir(null); await recharger() }} />}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {donnees === null && !erreur && <p className="discret">Chargement…</p>}
        {donnees && visibles.length === 0 && (
          <p className="vide">{onglet === 'todo' ? 'Rien à faire pour l’instant. Merci à tous !' : onglet === 'miennes' ? 'Tu n’as aucune tâche en cours.' : 'Aucune tâche finie.'}</p>
        )}
        <div className="liste">
          {visibles.map((t) => (
            <article key={t.id} className="ligne">
              <div className="ligne-haut">
                <span className="titre">{t.titre}</span>
                <span className="etiquette">{libelleCategorie(t.categorie)}</span>
              </div>
              {t.description && <span className="discret">{t.description}</span>}
              <span className="discret">
                {t.echeance && `Pour le ${dateCourte(t.echeance)} · `}
                {t.duree_minutes && `${t.statut === 'faite' ? '' : '≈ '}${duree(t.duree_minutes)} · `}
                {t.statut === 'libre' && 'Libre'}
                {t.statut === 'prise' && `Prise par ${nom(t.pris_par, membre?.id)}`}
                {t.statut === 'faite' && `Finie par ${nom(t.pris_par, membre?.id)}${t.fait_le ? ` le ${dateCourte(t.fait_le)}` : ''}`}
              </span>
              {t.statut === 'faite' && t.commentaire && <span className="commentaire-tache">💬 {t.commentaire}</span>}
              {t.statut === 'faite' && (t.pris_par === membre?.id || t.cree_par === membre?.id || peut('taches.creer')) && (
                <div className="actions">
                  <button className="petit-bouton" onClick={() => setAFinir({ t, mode: 'modifier' })}>Modifier</button>
                </div>
              )}
              {peut('taches.prendre') && t.statut !== 'faite' && (
                <div className="actions">
                  {t.statut === 'libre' && <button className="petit-bouton plein" onClick={() => agir('prendre_tache', t.id)}>Je prends</button>}
                  {(t.statut === 'libre' || t.pris_par === membre?.id || peut('taches.creer')) && (
                    <button className="petit-bouton" onClick={() => setAFinir({ t, mode: 'finir' })}>C'est fait</button>
                  )}
                  {t.statut === 'prise' && (t.pris_par === membre?.id || peut('taches.creer')) && (
                    <button className="petit-bouton" onClick={() => agir('lacher_tache', t.id)}>Libérer</button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}

/** Choix d'une durée (minutes) parmi config.taches.durees_minutes ; une durée hors liste reste proposée */
function ChoixDuree({ valeur, onChange, libelle }: { valeur: number | null; onChange: (v: number | null) => void; libelle: string }) {
  const presets = config.taches.durees_minutes as number[]
  const options = valeur && !presets.includes(valeur) ? [...presets, valeur].sort((a, b) => a - b) : presets
  return (
    <select className="champ" aria-label={libelle} value={valeur ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{libelle}</option>
      {options.map((d) => <option key={d} value={d}>{duree(d)}</option>)}
    </select>
  )
}

/** « 50 » → 50 min ; « 1h30 », « 1h », « 1,5h » → minutes */
export function lireDuree(x: string): number | null {
  const t = x.trim().toLowerCase().replace(',', '.')
  const hm = /^(\d+)\s*h\s*(\d{1,2})?$/.exec(t)
  const n = hm ? Number(hm[1]) * 60 + Number(hm[2] ?? 0) : /h$/.test(t) ? Math.round(Number(t.slice(0, -1)) * 60) : Math.round(Number(t))
  return Number.isFinite(n) && n >= 1 && n <= 1440 ? n : null
}

/** « C'est fait » (qui l'a faite, temps passé) ou correction d'une tâche finie (temps réel, qui, commentaire) */
function FormFin({ tache, mode, fermer, apres }: { tache: Tache; mode: 'finir' | 'modifier'; fermer: () => void; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const { annuaire } = useAnnuaire()
  const [minutes, setMinutes] = useState<number | null>(tache.duree_minutes)
  const [libre, setLibre] = useState('')
  const [par, setPar] = useState<string>(mode === 'modifier' ? (tache.pris_par ?? membre?.id ?? '') : membre?.id ?? '')
  const [commentaire, setCommentaire] = useState(tache.commentaire ?? '')
  const [erreur, setErreur] = useState<string | null>(null)
  const gens = [...annuaire.values()].filter((f) => f.role !== 'invite').sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr'))
  const temps = libre ? lireDuree(libre) : minutes
  async function valider(e: FormEvent) {
    e.preventDefault()
    const ok = mode === 'finir'
      ? await tenter(() => supabase.rpc('finir_tache', { p_tache: tache.id, p_duree_minutes: temps, p_par: par || null }), setErreur)
      : await tenter(() => supabase.rpc('modifier_tache_finie', { p_tache: tache.id, p_duree_minutes: temps, p_par: par || null, p_commentaire: commentaire }), setErreur)
    if (ok) await apres()
  }
  return (
    <form className="section formulaire" onSubmit={valider}>
      <h2 className="dsp">{mode === 'finir' ? `C'est fait : ${tache.titre}` : `Modifier : ${tache.titre}`}</h2>
      <label className="discret" htmlFor={`par-${tache.id}`}>Faite par</label>
      <select id={`par-${tache.id}`} className="champ" aria-label="Faite par" value={par} onChange={(e) => setPar(e.target.value)}>
        {gens.map((f) => <option key={f.id} value={f.id}>{f.id === membre?.id ? `Moi (${nomAffiche(f)})` : nomAffiche(f)}</option>)}
      </select>
      <span className="discret">Temps réellement passé{tache.duree_minutes && mode === 'finir' ? ` (estimé : ${duree(tache.duree_minutes)})` : ''} — compté dans le bilan des bénévoles :</span>
      <div className="deux-colonnes">
        <ChoixDuree valeur={minutes} onChange={(v) => { setMinutes(v); setLibre('') }} libelle="Temps passé" />
        <input className="champ" inputMode="decimal" aria-label="Autre durée en minutes" placeholder="ou saisir : 50, 1h30" value={libre}
          onChange={(e) => setLibre(e.target.value.replace(/[^\d.,h]/g, ''))} />
      </div>
      {mode === 'modifier' && (
        <textarea className="champ" maxLength={1000} rows={3} aria-label="Commentaire" placeholder="Commentaire (facultatif) : ce qui a pris du temps, ce qui reste à faire…"
          value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
      )}
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">{mode === 'finir' ? 'Valider' : 'Enregistrer'}</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

function NouvelleTache({ categories, fermer, apres }: { categories: Categorie[]; fermer: () => void; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [titre, setTitre] = useState('')
  const [categorie, setCategorie] = useState(categories[0]?.id ?? '')
  const [echeance, setEcheance] = useState('')
  const [minutes, setMinutes] = useState<number | null>(null)
  const [description, setDescription] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  async function creer(e: FormEvent) {
    e.preventDefault()
    const ok = await tenter(
      () => supabase.from('taches').insert({ titre: titre.trim(), categorie, echeance: echeance || null, duree_minutes: minutes,
        description: description.trim() || null, cree_par: membre?.id }),
      setErreur,
    )
    if (ok) {
      await apres()
      fermer()
    }
  }
  return (
    <form className="section formulaire" onSubmit={creer}>
      <h2 className="dsp">Nouvelle tâche</h2>
      <input className="champ" required maxLength={120} placeholder="Ex. nettoyer les barres des tables" aria-label="Titre" value={titre} onChange={(e) => setTitre(e.target.value)} />
      <div className="deux-colonnes">
        <select className="champ" aria-label="Catégorie" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
        </select>
        <ChoixDuree valeur={minutes} onChange={setMinutes} libelle="Durée estimée" />
      </div>
      <input className="champ" type="date" aria-label="Échéance" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
      <textarea className="champ" maxLength={1000} placeholder="Détails (facultatif)" aria-label="Détails" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton" disabled={!categorie}>Créer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

/** Le bureau ajoute, renomme ou désactive les catégories (jamais supprimées : l'historique les garde). */
function GestionCategories({ categories, fermer, apres }: { categories: Categorie[]; fermer: () => void; apres: () => Promise<void> }) {
  const [libelle, setLibelle] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const ajouter = async (e: FormEvent) => {
    e.preventDefault()
    const id = libelle.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    if (!id) return
    const ordre = Math.max(0, ...categories.map((c) => c.ordre)) + 1
    if (await tenter(() => supabase.from('categories_taches').insert({ id: /^[a-z]/.test(id) ? id : `c_${id}`, libelle: libelle.trim(), ordre }), setErreur)) {
      setLibelle('')
      await apres()
    }
  }
  const renommer = async (c: Categorie) => {
    const l = window.prompt('Nouveau nom', c.libelle)
    if (l && l.trim() && (await tenter(() => supabase.from('categories_taches').update({ libelle: l.trim() }).eq('id', c.id), setErreur))) await apres()
  }
  const basculer = async (c: Categorie) => {
    if (await tenter(() => supabase.from('categories_taches').update({ actif: !c.actif }).eq('id', c.id), setErreur)) await apres()
  }
  return (
    <section className="section">
      <h2 className="dsp">Catégories de tâches</h2>
      {categories.map((c) => (
        <div key={c.id} className="produit" style={{ opacity: c.actif ? 1 : 0.5 }}>
          <span className="nom">{c.libelle}</span>
          <button className="petit-bouton" onClick={() => renommer(c)}>Renommer</button>
          <button className="petit-bouton" onClick={() => basculer(c)}>{c.actif ? 'Masquer' : 'Réactiver'}</button>
        </div>
      ))}
      <form className="produit" onSubmit={ajouter}>
        <input className="champ nom" maxLength={40} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
        <button className="petit-bouton plein" disabled={!libelle.trim()}>Ajouter</button>
      </form>
      <button className="petit-bouton" onClick={fermer}>Fermer</button>
      {erreur && <p className="erreur">{erreur}</p>}
    </section>
  )
}
