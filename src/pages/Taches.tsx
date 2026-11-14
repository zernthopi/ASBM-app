import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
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
}

const libelleCategorie = (id: string) => config.taches.categories.find((c) => c.id === id)?.libelle ?? id

/** Tâches : attribution libre (chacun prend ce qu'il peut), historique pour l'AG. */
export default function Taches() {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const [onglet, setOnglet] = useState<'libres' | 'miennes' | 'faites'>('libres')
  const [nouvelle, setNouvelle] = useState(false)
  const { donnees, erreur, recharger, setErreur } = useDonnees<Tache[]>(
    () => supabase.from('taches').select('*').neq('statut', 'annulee').order('echeance', { ascending: true, nullsFirst: false }).order('id', { ascending: false }).limit(300),
  )
  const taches = donnees ?? []
  const visibles = taches.filter((t) =>
    onglet === 'libres' ? t.statut === 'libre' || (t.statut === 'prise' && t.pris_par !== membre?.id)
      : onglet === 'miennes' ? t.statut === 'prise' && t.pris_par === membre?.id
        : t.statut === 'faite',
  )
  const nbMiennes = taches.filter((t) => t.statut === 'prise' && t.pris_par === membre?.id).length

  const agir = async (fn: string, id: number) => {
    if (await tenter(() => supabase.rpc(fn, { p_tache: id }), setErreur)) await recharger()
  }

  return (
    <div className="ecran">
      <EnTete titre="Tâches" sousTitre="Chacun prend ce qu'il peut : le bilan de l'AG compte tout." />
      <main className="contenu">
        <div role="group" aria-label="Filtre" className="choix">
          <button type="button" aria-pressed={onglet === 'libres'} onClick={() => setOnglet('libres')}>À prendre</button>
          <button type="button" aria-pressed={onglet === 'miennes'} onClick={() => setOnglet('miennes')}>Mes tâches{nbMiennes ? ` · ${nbMiennes}` : ''}</button>
          <button type="button" aria-pressed={onglet === 'faites'} onClick={() => setOnglet('faites')}>Faites</button>
        </div>
        {peut('taches.creer') && !nouvelle && (
          <button className="bouton bouton-contour" onClick={() => setNouvelle(true)}>+ Nouvelle tâche</button>
        )}
        {nouvelle && <NouvelleTache fermer={() => setNouvelle(false)} apres={recharger} />}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {donnees === null && !erreur && <p className="discret">Chargement…</p>}
        {donnees && visibles.length === 0 && (
          <p className="vide">{onglet === 'libres' ? 'Rien à prendre pour l’instant. Merci à tous !' : onglet === 'miennes' ? 'Tu n’as aucune tâche en cours.' : 'Aucune tâche faite.'}</p>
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
                {t.statut === 'libre' && 'Libre'}
                {t.statut === 'prise' && `Prise par ${nom(t.pris_par, membre?.id)}`}
                {t.statut === 'faite' && `Faite par ${nom(t.pris_par, membre?.id)}${t.fait_le ? ` le ${dateCourte(t.fait_le)}` : ''}`}
              </span>
              {peut('taches.prendre') && t.statut !== 'faite' && (
                <div className="actions">
                  {t.statut === 'libre' && <button className="petit-bouton plein" onClick={() => agir('prendre_tache', t.id)}>Je prends</button>}
                  {(t.statut === 'libre' || t.pris_par === membre?.id) && (
                    <button className="petit-bouton" onClick={() => agir('finir_tache', t.id)}>C'est fait</button>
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

function NouvelleTache({ fermer, apres }: { fermer: () => void; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [titre, setTitre] = useState('')
  const [categorie, setCategorie] = useState(config.taches.categories[0]!.id)
  const [echeance, setEcheance] = useState('')
  const [description, setDescription] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  async function creer(e: FormEvent) {
    e.preventDefault()
    const ok = await tenter(
      () => supabase.from('taches').insert({ titre: titre.trim(), categorie, echeance: echeance || null, description: description.trim() || null, cree_par: membre?.id }),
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
      <input className="champ" required maxLength={120} placeholder="Ex. racheter des gobelets" aria-label="Titre" value={titre} onChange={(e) => setTitre(e.target.value)} />
      <div className="deux-colonnes">
        <select className="champ" aria-label="Catégorie" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
          {config.taches.categories.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
        </select>
        <input className="champ" type="date" aria-label="Échéance" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
      </div>
      <textarea className="champ" maxLength={1000} placeholder="Détails (facultatif)" aria-label="Détails" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Créer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
