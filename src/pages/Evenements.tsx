import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import { aujourdhuiParis, enHHMM, enMinutes, enTexte } from '../lib/heures.ts'
import { dateCourte } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

export interface Evenement {
  id: number
  type: 'evenement' | 'tournoi_officiel' | 'tournoi_amical'
  titre: string
  date: string
  debut: string
  fin: string | null
  lieu: string
  exterieur: boolean
  description: string | null
  jauge: number | null
  annule: boolean
}
export const TYPES_EVT: Record<Evenement['type'], string> = {
  evenement: 'Évènement', tournoi_officiel: 'Tournoi officiel', tournoi_amical: 'Tournoi amical',
}

export default function Evenements() {
  const { peut } = useSession()
  const [creation, setCreation] = useState(false)
  const { donnees, erreur } = useDonnees<Evenement[]>(
    () => supabase.from('evenements').select('*').gte('date', aujourdhuiParis()).order('date').limit(50),
  )
  const inscrits = useDonnees<{ evenement_id: number }[]>(() => supabase.from('inscriptions_evenement').select('evenement_id'))
  const nb = (id: number) => (inscrits.donnees ?? []).filter((i) => i.evenement_id === id).length
  const peutCreer = peut('evenements.creer') || peut('tournois.amicaux.creer') || peut('tournois.officiels.creer')

  return (
    <div className="ecran">
      <EnTete titre="Évènements" sousTitre="Tournois, soirées spéciales, déplacements" retour="/club" />
      <main className="contenu">
        <p className="discret" style={{ margin: 0, fontSize: 13 }}>
          Les inscriptions officielles aux tournois restent sur Coral. Ici, c’est l’organisation interne du club : qui y va, partenaires, covoiturage.
        </p>
        <Link to="/tournois" className="lien-carte">
          <span>Tous les tournois et résultats<span className="discret" style={{ display: 'block', fontWeight: 400 }}>Calendriers FFBF et ITSF, filtres par région, type, table</span></span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        </Link>
        {peutCreer && !creation && <button className="bouton bouton-contour" onClick={() => setCreation(true)}>+ Nouvel évènement</button>}
        {creation && <NouvelEvenement fermer={() => setCreation(false)} />}
        {erreur && <p className="erreur">{erreur}</p>}
        {donnees?.length === 0 && <p className="vide">Aucun évènement prévu.</p>}
        <div className="liste">
          {donnees?.map((e) => (
            <Link key={e.id} to={`/evenement/${e.id}`} className="ligne" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="ligne-haut">
                <span className="dsp" style={{ fontSize: 20 }}>{dateCourte(e.date)}</span>
                <span className="titre">{e.titre}</span>
                <span className={`etiquette${e.type === 'tournoi_officiel' ? ' sombre' : ''}`}>{TYPES_EVT[e.type]}</span>
              </div>
              <span className="discret">
                {e.annule ? 'Annulé · ' : ''}{enTexte(enMinutes(e.debut.slice(0, 5)))} · {e.lieu}{e.exterieur ? ' (déplacement)' : ''} ·{' '}
                {e.type.startsWith('tournoi') ? `${nb(e.id)} du club y ${nb(e.id) > 1 ? 'vont' : 'va'}` : `${nb(e.id)} inscrit${nb(e.id) > 1 ? 's' : ''}${e.jauge ? ` / ${e.jauge}` : ''}`}
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  )
}

function NouvelEvenement({ fermer }: { fermer: () => void }) {
  const { membre, peut } = useSession()
  const nav = useNavigate()
  const types = (Object.keys(TYPES_EVT) as Evenement['type'][]).filter((t) =>
    t === 'tournoi_officiel' ? peut('tournois.officiels.creer') : t === 'tournoi_amical' ? peut('tournois.amicaux.creer') : peut('evenements.creer'),
  )
  const [type, setType] = useState(types[0]!)
  const [titre, setTitre] = useState('')
  const [date, setDate] = useState(aujourdhuiParis())
  const [debut, setDebut] = useState('10:00')
  const [lieu, setLieu] = useState('Au club')
  const [exterieur, setExterieur] = useState(false)
  const [jauge, setJauge] = useState('')
  const [description, setDescription] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function creer(ev: FormEvent) {
    ev.preventDefault()
    setErreur(null)
    const { data, error } = await supabase
      .from('evenements')
      .insert({ type, titre: titre.trim(), date, debut: enHHMM(enMinutes(debut)), lieu: lieu.trim() || 'Au club', exterieur,
        jauge: jauge ? Number(jauge) : null, description: description.trim() || null, cree_par: membre?.id })
      .select('id')
      .single()
    if (error) return void tenter(async () => ({ error }), setErreur)
    nav(`/evenement/${(data as { id: number }).id}`)
  }
  return (
    <form className="section formulaire" onSubmit={creer}>
      <h2 className="dsp">Nouvel évènement</h2>
      <select className="champ" aria-label="Type" value={type} onChange={(e) => setType(e.target.value as Evenement['type'])}>
        {types.map((t) => <option key={t} value={t}>{TYPES_EVT[t]}</option>)}
      </select>
      <input className="champ" required maxLength={120} placeholder="Titre, ex. Open Loisir de Marseille" aria-label="Titre" value={titre} onChange={(e) => setTitre(e.target.value)} />
      <div className="deux-colonnes">
        <input className="champ" type="date" required aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input className="champ" type="time" step={900} required aria-label="Heure" value={debut} onChange={(e) => setDebut(e.target.value)} />
      </div>
      <input className="champ" maxLength={120} placeholder="Lieu" aria-label="Lieu" value={lieu} onChange={(e) => setLieu(e.target.value)} />
      <label className="interrupteur"><span>Déplacement hors du club (covoiturage, hébergement…)</span>
        <input type="checkbox" role="switch" checked={exterieur} onChange={(e) => setExterieur(e.target.checked)} /></label>
      <input className="champ" type="number" min={1} inputMode="numeric" placeholder="Jauge (places, facultatif)" aria-label="Jauge" value={jauge} onChange={(e) => setJauge(e.target.value)} />
      <textarea className="champ" maxLength={2000} placeholder="Description" aria-label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Créer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
