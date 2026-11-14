import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Horloge from '../components/Horloge.tsx'
import { config } from '../lib/config.ts'
import { aujourdhuiParis, enHHMM, enMinutes } from '../lib/heures.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

/** Séance exceptionnelle (bureau) : tournoi, stage, soirée en plus… */
export default function NouvelleSeance() {
  const { membre, peut } = useSession()
  const nav = useNavigate()
  const [date, setDate] = useState(aujourdhuiParis())
  const [debut, setDebut] = useState(14 * 60)
  const [fin, setFin] = useState(18 * 60)
  const [note, setNote] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const MIN = Math.min(enMinutes(config.horloges.heure_min), 8 * 60)
  const MAX = enMinutes(config.horloges.heure_max)

  if (!peut('seances.exceptionnelles')) return <p className="contenu alerte">Réservé au bureau.</p>

  async function creer(e: FormEvent) {
    e.preventDefault()
    setOccupe(true)
    setErreur(null)
    const { data, error } = await supabase
      .from('seances')
      .insert({ date, debut: enHHMM(debut), fin: enHHMM(fin), exceptionnelle: true, note: note.trim() || null, creee_par: membre?.id })
      .select('id')
      .single()
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
    else nav(`/seance/${data.id}`)
  }

  return (
    <div className="ecran">
      <header className="entete-retour">
        <Link to="/agenda" aria-label="Retour à l'agenda">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </Link>
        <h1 className="dsp" style={{ flex: 1 }}>Séance exceptionnelle</h1>
      </header>
      <form className="contenu" onSubmit={creer}>
        <section className="section">
          <label htmlFor="date">Date</label>
          <input id="date" className="champ" type="date" required min={aujourdhuiParis()} value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="horloges">
            <Horloge titre="Début" valeur={debut} min={MIN} max={MAX - 60} pas={config.horloges.pas_minutes} onChange={(v) => { setDebut(v); if (fin <= v) setFin(v + 60) }} />
            <Horloge titre="Fin" valeur={fin} min={MIN + 60} max={MAX} pas={config.horloges.pas_minutes} onChange={(v) => { setFin(v); if (debut >= v) setDebut(v - 60) }} />
          </div>
          <label htmlFor="note">Précision (facultatif)</label>
          <input id="note" className="champ" maxLength={300} placeholder="Ex. veille de l'Open : déplacement des babies" value={note} onChange={(e) => setNote(e.target.value)} />
        </section>
        <button className="bouton" disabled={occupe}>Créer la séance</button>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </form>
    </div>
  )
}
