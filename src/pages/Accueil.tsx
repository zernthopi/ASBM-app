import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { config, moduleActif } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { courbeAffluence, couleurAffluence, pic } from '../lib/affluence.ts'
import { aujourdhuiParis, dateLongue, enMinutes, enTexte } from '../lib/heures.ts'
import { estInstallee, estIOS, useInstallation } from '../lib/installation.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

interface SeanceListe {
  id: number
  date: string
  debut: string
  fin: string
  exceptionnelle: boolean
  annulee: boolean
  presences: { membre_id: string; statut: 'oui' | 'peut_etre'; arrivee: string; depart: string }[]
  ouvertures: { type: string; heure: string; ouverte_a: string | null }[]
}

const hhmm = (t: string) => t.slice(0, 5)

export default function Accueil() {
  const { membre } = useSession()
  const installation = useInstallation()
  const [seances, setSeances] = useState<SeanceListe[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('seances')
      .select('id, date, debut, fin, exceptionnelle, annulee, presences(membre_id, statut, arrivee, depart), ouvertures(type, heure, ouverte_a)')
      .gte('date', aujourdhuiParis())
      .order('date')
      .order('debut')
      .limit(3)
      .then(({ data, error }) => {
        if (error) setErreur(messageErreur(error))
        else setSeances(data as unknown as SeanceListe[])
      })
  }, [])

  const [mesTaches, setMesTaches] = useState<{ id: number; titre: string }[]>([])
  const [evenement, setEvenement] = useState<{ id: number; titre: string; date: string } | null>(null)
  useEffect(() => {
    if (!moduleActif('vie_du_club') || !membre) return
    void supabase.from('taches').select('id, titre').eq('statut', 'prise').eq('pris_par', membre.id).limit(5)
      .then(({ data }) => setMesTaches((data ?? []) as { id: number; titre: string }[]))
    void supabase.from('evenements').select('id, titre, date').gte('date', aujourdhuiParis()).eq('annule', false).order('date').limit(1)
      .then(({ data }) => setEvenement(((data ?? []) as { id: number; titre: string; date: string }[])[0] ?? null))
  }, [membre])

  const { pas_minutes, poids_peut_etre, echelle } = config.affluence
  const max = echelle[echelle.length - 1]!.personnes

  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Salut {membre?.prenom ?? ''}</h1>
        <p>{config.club.nom_court} · prochaines soirées</p>
      </header>
      <div className="contenu">
        {installation.possible && !estInstallee() && (
          <button className="alerte" style={{ border: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => void installation.installer()}>
            Installer l'appli sur ce téléphone (icône + notifications) →
          </button>
        )}
        {estIOS() && !estInstallee() && (
          <Link to="/installer" className="alerte" style={{ textDecoration: 'none' }}>
            Ajoute l'appli à ton écran d'accueil pour recevoir les notifications →
          </Link>
        )}
        {evenement && (
          <Link to={`/evenement/${evenement.id}`} className="lien-carte" style={{ background: 'var(--ciel)', borderColor: 'var(--ciel)' }}>
            <span><span className="dsp" style={{ display: 'block', fontSize: 15 }}>{dateCourte(evenement.date)}</span>
              <span className="dsp" style={{ fontSize: 22 }}>{evenement.titre}</span></span>
          </Link>
        )}
        {mesTaches.length > 0 && (
          <Link to="/taches" className="lien-carte">
            <span>Mes tâches en cours · {mesTaches.length}
              <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{mesTaches.map((t) => t.titre).join(' · ')}</span></span>
          </Link>
        )}
        {erreur && <p className="erreur">{erreur}</p>}
        {seances === null && !erreur && <p className="discret">Chargement…</p>}
        {seances?.length === 0 && <div className="carte">Aucune séance prévue pour l'instant.</div>}
        {seances?.map((s) => {
          const points = courbeAffluence(
            s.presences.map((p) => ({ statut: p.statut, arrivee: hhmm(p.arrivee), depart: hhmm(p.depart) })),
            hhmm(s.debut), hhmm(s.fin), pas_minutes, poids_peut_etre,
          )
          const p = pic(points)
          const moi = s.presences.find((x) => x.membre_id === membre?.id)
          const ouvreur = s.ouvertures.filter((o) => o.type !== 'fermeture').sort((a, b) => a.heure.localeCompare(b.heure))[0]
          const [, mois, jour] = s.date.split('-')
          return (
            <Link key={s.id} to={`/seance/${s.id}`} className="carte" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="seance">
                <div className="seance-date dsp" aria-hidden="true">
                  <strong>{jour}</strong>{mois}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700 }}>{dateLongue(s.date).replace(/^./, (c) => c.toUpperCase())}</div>
                  <div className="discret">
                    {s.annulee ? 'Annulée' : `${enTexte(enMinutes(hhmm(s.debut)))} – ${enTexte(enMinutes(hhmm(s.fin)))}`}
                    {s.exceptionnelle && ' · séance exceptionnelle'}
                  </div>
                  <div className="discret">
                    {s.presences.filter((x) => x.statut === 'oui').length} viennent
                    {s.presences.some((x) => x.statut === 'peut_etre') &&
                      `, ${s.presences.filter((x) => x.statut === 'peut_etre').length} peut-être`}
                    {moi && ` · toi : ${enTexte(enMinutes(hhmm(moi.arrivee)))} – ${enTexte(enMinutes(hhmm(moi.depart)))}`}
                  </div>
                </div>
              </div>
              <div className="jauge" aria-label={`Affluence maximale prévue : ${p?.valeur ?? 0} personnes`}>
                <span style={{ width: `${Math.min(100, ((p?.valeur ?? 0) / max) * 100)}%`, background: couleurAffluence(p?.valeur ?? 0, echelle) }} />
              </div>
              {!s.annulee && (
                <p className={ouvreur ? 'discret' : 'alerte'} style={{ margin: '8px 0 0' }}>
                  {ouvreur ? `Clé : ouverture prévue à ${enTexte(enMinutes(hhmm(ouvreur.heure)))}` : 'Personne n’a encore pris l’ouverture.'}
                </p>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
