import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { config, moduleActif } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { fenetre, tranches } from '../lib/affluence.ts'
import CourbeAffluence from '../components/CourbeAffluence.tsx'
import { aujourdhuiParis, dateLongue, enMinutes, enTexte } from '../lib/heures.ts'
import { estInstallee, estIOS, useInstallation } from '../lib/installation.ts'
import { useSession } from '../lib/session.tsx'
import { clesDe, invitesAttendus, versPersonnes, type Gens } from '../lib/seances.ts'
import { dimanche, horaire, libelleGenre, useAutres, type AutreRendezVous } from '../lib/agenda.ts'
import InviteNotifications from '../components/InviteNotifications.tsx'
import LienRdv from '../components/LienRdv.tsx'
import { chargerCompetitions, libelleCategorie, tournoisAgenda } from '../lib/competitions.ts'
import { messageErreur, supabase } from '../lib/supabase.ts'

interface SeanceListe {
  id: number
  date: string
  debut: string
  fin: string
  exceptionnelle: boolean
  annulee: boolean
  note: string | null
  presences: { membre_id: string; statut: 'oui' | 'peut_etre'; arrivee: string; depart: string; membres: Gens | null }[]
  ouvertures: { type: string; heure: string; ouverte_a: string | null; membres: Gens | null }[]
}

const hhmm = (t: string) => t.slice(0, 5)

export default function Accueil() {
  const { membre, peut } = useSession()
  const installation = useInstallation()
  const [seances, setSeances] = useState<SeanceListe[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('seances')
      .select('id, date, debut, fin, exceptionnelle, annulee, note, presences(membre_id, statut, arrivee, depart, membres(prenom, nom, role)), ouvertures(type, heure, ouverte_a, membres(prenom, nom, role))')
      .gte('date', aujourdhuiParis())
      .order('date')
      .order('debut')
      .limit(8)
      .then(({ data, error }) => {
        if (error) setErreur(messageErreur(error))
        else setSeances(data as unknown as SeanceListe[])
      })
  }, [])

  const [mesTaches, setMesTaches] = useState<{ id: number; titre: string }[]>([])
  const [tournoi, setTournoi] = useState<{ id: number; titre: string; date: string; lieu: string } | null>(null)
  const [externe, setExterne] = useState<{ nom: string; debut: string; ville: string; lien: string; categorie: string } | null>(null)
  useEffect(() => {
    if (!moduleActif('vie_du_club') || !membre) return
    if (peut('taches.prendre'))
      void supabase.from('taches').select('id, titre').eq('statut', 'prise').eq('pris_par', membre.id).limit(5)
      .then(({ data }) => setMesTaches((data ?? []) as { id: number; titre: string }[]))
    void supabase.from('evenements').select('id, titre, date, lieu').in('type', ['tournoi_officiel', 'tournoi_amical'])
      .gte('date', aujourdhuiParis()).eq('annule', false).order('date').limit(1)
      .then(({ data }) => setTournoi(((data ?? []) as { id: number; titre: string; date: string; lieu: string }[])[0] ?? null))
  }, [membre])
  // Prochain tournoi de la région ou ITSF en France (calendrier FFBF / ITSF), s'il passe avant celui du club
  useEffect(() => {
    const du = aujourdhuiParis()
    const au = new Date(Date.now() + config.competitions.agenda_jours * 864e5).toISOString().slice(0, 10)
    chargerCompetitions().then((c) => setExterne(tournoisAgenda(c, du, au)[0] ?? null)).catch(() => setExterne(null))
  }, [])

  // Semaine en cours : séances jusqu'à dimanche (sinon les 2 prochaines), cours et évènements de la semaine
  const auj = aujourdhuiParis()
  const finSemaine = dimanche(auj)
  const autres = useAutres(auj, finSemaine).filter((a) => !a.annule)
  const cetteSemaine = (seances ?? []).filter((s) => s.date <= finSemaine)
  const aAfficher = cetteSemaine.length ? cetteSemaine : (seances ?? []).slice(0, 2)
  const fil: ({ k: 'seance'; date: string; debut: number; s: SeanceListe } | { k: 'autre'; date: string; debut: number; a: AutreRendezVous })[] = [
    ...aAfficher.map((s) => ({ k: 'seance' as const, date: s.date, debut: enMinutes(hhmm(s.debut)), s })),
    ...autres.map((a) => ({ k: 'autre' as const, date: a.date, debut: a.debut, a })),
  ].sort((x, y) => x.date.localeCompare(y.date) || x.debut - y.debut)

  const { pas_minutes, poids_peut_etre, echelle } = config.affluence

  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Salut {membre?.prenom ?? ''}</h1>
        <p>{config.club.nom_court} · prochains événements / entraînements</p>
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
        <InviteNotifications />
        {mesTaches.length > 0 && (
          <Link to="/taches" className="lien-carte">
            <span>Mes tâches en cours · {mesTaches.length}
              <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{mesTaches.map((t) => t.titre).join(' · ')}</span></span>
          </Link>
        )}
        {erreur && <p className="erreur">{erreur}</p>}
        {seances === null && !erreur && <p className="discret">Chargement…</p>}
        {seances !== null && (
          <h2 className="titre-semaine dsp">{cetteSemaine.length || autres.length ? 'Cette semaine' : 'Prochains entraînements'}</h2>
        )}
        {seances !== null && fil.length === 0 && <div className="carte">Rien de prévu pour l'instant.</div>}
        {fil.map((item) => {
          if (item.k === 'autre') {
            const a = item.a
            const [, mois, jour] = a.date.split('-')
            return (
              <LienRdv key={a.cle} a={a} className={`carte rdv-${a.genre}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="seance">
                  <div className="seance-date dsp" aria-hidden="true"><strong>{jour}</strong>{mois}</div>
                  <div style={{ flex: 1 }}>
                    <span className="badge">{a.categorie ?? libelleGenre[a.genre]}</span>
                    <div style={{ fontWeight: 700, marginTop: 4 }}>{a.titre}</div>
                    <div className="discret">
                      {dateLongue(a.date).replace(/^./, (c) => c.toUpperCase())} · {horaire(a, enTexte)}
                      {a.lieu && a.lieu !== 'Au club' ? ` · ${a.lieu}` : ''}
                    </div>
                  </div>
                </div>
              </LienRdv>
            )
          }
          const s = item.s
          const deb = enMinutes(hhmm(s.debut))
          const finS = enMinutes(hhmm(s.fin))
          const personnes = versPersonnes(s.presences)
          const fen = fenetre(personnes, deb, finS)
          const ts = tranches(personnes, fen, pas_minutes, poids_peut_etre)
          const nbOui = s.presences.filter((x) => x.statut === 'oui').length
          const nbPeut = s.presences.length - nbOui
          const moi = s.presences.find((x) => x.membre_id === membre?.id)
          const cles = clesDe(s)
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
                  {invitesAttendus(s.presences).length > 0 && !s.annulee && (
                    <span className="pastille-invite" style={{ display: 'inline-block', margin: '4px 0' }}>👋 invité à accueillir</span>
                  )}
                  {s.note && <div className="discret">📝 {s.note}</div>}
                  {moi && <div className="discret">Toi : {enTexte(enMinutes(hhmm(moi.arrivee)))} – {enTexte(enMinutes(hhmm(moi.depart)))}</div>}
                </div>
                {!s.annulee && (
                  <div className="nb-presents" aria-label={`${nbOui} présent${nbOui > 1 ? 's' : ''}${nbPeut ? `, ${nbPeut} peut-être` : ''}`}>
                    <span className="dsp chiffre-presents">{nbOui}</span>
                    <span className="discret">présent{nbOui > 1 ? 's' : ''}</span>
                    {nbPeut > 0 && <span className="discret">+ {nbPeut} peut-être</span>}
                  </div>
                )}
              </div>
              {!s.annulee && s.presences.length > 0 && (
                <CourbeAffluence compact tranches={ts} fenetre={fen} echelle={echelle} officiel={{ debut: deb, fin: finS }}
                  resume={`Affluence prévue, ${nbOui} présents`} />
              )}
              {!s.annulee && (
                <p className={cles.ouverture ? 'discret' : 'alerte'} style={{ margin: '8px 0 0' }}>
                  {cles.ouverture
                    ? `🔑 ${cles.ouverture.nom} ouvre à ${enTexte(cles.ouverture.m)}${cles.fermeture ? ` · ${cles.fermeture.nom} ferme à ${enTexte(cles.fermeture.m)}` : ''}`
                    : 'Aucun porteur de clé annoncé pour l’instant.'}
                </p>
              )}
            </Link>
          )
        })}
        {externe && (!tournoi || externe.debut < tournoi.date) && (
          <>
            <h2 className="titre-semaine dsp">Prochain tournoi</h2>
            <a href={externe.lien || '#/tournois'} target="_blank" rel="noopener" className="lien-carte" style={{ background: 'var(--ciel)', borderColor: 'var(--ciel)' }}>
              <span><span className="dsp" style={{ display: 'block', fontSize: 15 }}>{dateCourte(externe.debut)}{externe.ville ? ` · ${externe.ville}` : ''} · {libelleCategorie(externe.categorie)}</span>
                <span className="dsp" style={{ fontSize: 22 }}>{externe.nom}</span></span>
            </a>
            <Link to="/tournois" className="discret" style={{ textAlign: 'right' }}>Tous les tournois →</Link>
          </>
        )}
        {tournoi && !(externe && externe.debut < tournoi.date) && (
          <>
            <h2 className="titre-semaine dsp">Prochain tournoi</h2>
            <Link to={`/evenement/${tournoi.id}`} className="lien-carte" style={{ background: 'var(--ciel)', borderColor: 'var(--ciel)' }}>
              <span><span className="dsp" style={{ display: 'block', fontSize: 15 }}>{dateCourte(tournoi.date)}{tournoi.lieu && tournoi.lieu !== 'Au club' ? ` · ${tournoi.lieu}` : ''}</span>
                <span className="dsp" style={{ fontSize: 22 }}>{tournoi.titre}</span></span>
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
