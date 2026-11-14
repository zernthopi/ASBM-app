import { useState, type FormEvent } from 'react'
import { useAnnuaire } from '../lib/annuaire.ts'
import { dateCourte } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

export type TypeAnnonce = 'partenaire' | 'covoiturage' | 'hebergement' | 'restaurant'
interface Annonce {
  id: number
  type: TypeAnnonce
  titre: string
  details: string | null
  places: number | null
  cree_par: string
  cree_le: string
  seance_id: number | null
  evenement_id: number | null
}
interface Participant { annonce_id: number; membre_id: string }

export const LIBELLES_ANNONCE: Record<TypeAnnonce, { titre: string; exemple: string; bouton: string }> = {
  partenaire: { titre: 'Cherche partenaire', exemple: 'Ex. cherche un gardien pour s’entraîner mercredi', bouton: 'Je suis partant' },
  covoiturage: { titre: 'Covoiturage', exemple: 'Ex. départ Castellane 17 h 30, 3 places', bouton: 'Je monte' },
  hebergement: { titre: 'Hébergement', exemple: 'Ex. appart 4 couchages près de la salle', bouton: 'Je dors là' },
  restaurant: { titre: 'Restaurant', exemple: 'Ex. pizzeria samedi soir 20 h', bouton: 'J’en suis' },
}

/** Annonces d'entraide, filtrées par types et éventuellement par évènement. */
export default function Annonces({ types, evenementId }: { types: TypeAnnonce[]; evenementId?: number }) {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const [erreur, setErreur] = useState<string | null>(null)
  const annonces = useDonnees<Annonce[]>(() => {
    let q = supabase.from('annonces').select('*').in('type', types).order('cree_le', { ascending: false }).limit(100)
    q = evenementId ? q.eq('evenement_id', evenementId) : q.is('evenement_id', null)
    return q
  }, [types.join(), evenementId])
  const participants = useDonnees<Participant[]>(() => supabase.from('annonce_participants').select('annonce_id, membre_id'))
  const de = (id: number) => (participants.donnees ?? []).filter((p) => p.annonce_id === id)

  const rejoindre = async (a: Annonce, oui: boolean) => {
    const ok = oui
      ? await tenter(() => supabase.from('annonce_participants').insert({ annonce_id: a.id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('annonce_participants').delete().match({ annonce_id: a.id, membre_id: membre!.id }), setErreur)
    if (ok) await participants.recharger()
  }
  const retirer = async (a: Annonce) => {
    if (window.confirm('Retirer cette annonce ?') && (await tenter(() => supabase.from('annonces').delete().eq('id', a.id), setErreur)))
      await annonces.recharger()
  }

  return (
    <div className="liste">
      {peut('deplacements.proposer') && <NouvelleAnnonce types={types} evenementId={evenementId} apres={annonces.recharger} />}
      {(erreur ?? annonces.erreur) && <p className="erreur">{erreur ?? annonces.erreur}</p>}
      {annonces.donnees?.length === 0 && <p className="vide">Aucune annonce pour l’instant.</p>}
      {annonces.donnees?.map((a) => {
        const liste = de(a.id)
        const jEnSuis = liste.some((p) => p.membre_id === membre?.id)
        const complet = a.places !== null && liste.length >= a.places
        return (
          <article key={a.id} className="ligne">
            <div className="ligne-haut">
              <span className="titre">{a.titre}</span>
              <span className="etiquette">{LIBELLES_ANNONCE[a.type].titre}</span>
            </div>
            {a.details && <span>{a.details}</span>}
            <span className="discret">
              {nom(a.cree_par, membre?.id)} · {dateCourte(a.cree_le)}
              {a.places !== null && ` · ${liste.length}/${a.places} place${a.places > 1 ? 's' : ''}`}
              {liste.length > 0 && ` · avec ${liste.map((p) => nom(p.membre_id, membre?.id)).join(', ')}`}
            </span>
            <div className="actions">
              {a.cree_par !== membre?.id && peut('presence.declarer') && (
                <button className={`petit-bouton${jEnSuis ? ' plein' : ''}`} aria-pressed={jEnSuis} disabled={!jEnSuis && complet}
                  onClick={() => rejoindre(a, !jEnSuis)}>
                  {jEnSuis ? 'Je me retire' : complet ? 'Complet' : LIBELLES_ANNONCE[a.type].bouton}
                </button>
              )}
              {(a.cree_par === membre?.id || peut('taches.creer')) && (
                <button className="petit-bouton" onClick={() => retirer(a)}>Retirer</button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}

function NouvelleAnnonce({ types, evenementId, apres }: { types: TypeAnnonce[]; evenementId?: number; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [ouvert, setOuvert] = useState(false)
  const [type, setType] = useState<TypeAnnonce>(types[0]!)
  const [titre, setTitre] = useState('')
  const [details, setDetails] = useState('')
  const [places, setPlaces] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  if (!ouvert) return <button className="bouton bouton-contour" onClick={() => setOuvert(true)}>+ Publier une annonce</button>
  async function publier(e: FormEvent) {
    e.preventDefault()
    const ok = await tenter(
      () => supabase.from('annonces').insert({ type, titre: titre.trim(), details: details.trim() || null, places: places ? Number(places) : null,
        evenement_id: evenementId ?? null, cree_par: membre?.id }),
      setErreur,
    )
    if (ok) {
      setTitre(''); setDetails(''); setPlaces(''); setOuvert(false)
      await apres()
    }
  }
  return (
    <form className="section formulaire" onSubmit={publier}>
      {types.length > 1 && (
        <div role="group" aria-label="Type d'annonce" className="choix" style={{ flexWrap: 'wrap' }}>
          {types.map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{LIBELLES_ANNONCE[t].titre}</button>)}
        </div>
      )}
      <input className="champ" required maxLength={120} placeholder={LIBELLES_ANNONCE[type].exemple} aria-label="Annonce" value={titre} onChange={(e) => setTitre(e.target.value)} />
      <textarea className="champ" maxLength={1000} placeholder="Détails (facultatif)" aria-label="Détails" value={details} onChange={(e) => setDetails(e.target.value)} />
      {type !== 'restaurant' && (
        <input className="champ" type="number" min={1} inputMode="numeric" placeholder="Places (facultatif)" aria-label="Places" value={places} onChange={(e) => setPlaces(e.target.value)} />
      )}
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={() => setOuvert(false)}>Annuler</button>
        <button className="bouton">Publier</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
