import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CourbeAffluence from '../components/CourbeAffluence.tsx'
import { fenetre, tranches } from '../lib/affluence.ts'
import { config } from '../lib/config.ts'
import { aujourdhuiParis, enTexte } from '../lib/heures.ts'
import { CHAMPS_SEANCE, type SeanceComplete, clesDe, invitesAttendus, minutes, versPersonnes } from '../lib/seances.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'
import { titreCourt } from './Creneau.tsx'
import { horaire, libelleGenre, useAutres, type AutreRendezVous } from '../lib/agenda.ts'
import LienRdv from '../components/LienRdv.tsx'

/** Lundi de la semaine d'une date ISO */
function lundi(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

function titreSemaine(lun: string, lunAujourdhui: string) {
  const ecart = (new Date(lun).getTime() - new Date(lunAujourdhui).getTime()) / (7 * 86_400_000)
  if (ecart === 0) return 'Cette semaine'
  if (ecart === 1) return 'Semaine prochaine'
  return `Semaine du ${new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${lun}T00:00:00Z`))}`
}

export default function Agenda() {
  const { membre, peut } = useSession()
  const [seances, setSeances] = useState<SeanceComplete[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [miennes, setMiennes] = useState(false)
  const auj = aujourdhuiParis()
  const lunAuj = lundi(auj)

  useEffect(() => {
    supabase
      .from('seances')
      .select(CHAMPS_SEANCE)
      .gte('date', lunAuj)
      .order('date')
      .order('debut')
      .limit(60)
      .then(({ data, error }) => (error ? setErreur(messageErreur(error)) : setSeances(data as unknown as SeanceComplete[])))
  }, [lunAuj])

  const autres = useAutres(lunAuj)
  const visibles = (seances ?? []).filter((s) => !miennes || s.presences.some((p) => p.membre_id === membre?.id))
  type Element = { k: 'seance'; date: string; debut: number; s: SeanceComplete } | { k: 'autre'; date: string; debut: number; a: AutreRendezVous }
  const elements: Element[] = [
    ...visibles.map((s) => ({ k: 'seance' as const, date: s.date, debut: minutes(s.debut), s })),
    ...(miennes ? [] : autres.map((a) => ({ k: 'autre' as const, date: a.date, debut: a.debut, a }))),
  ].sort((x, y) => x.date.localeCompare(y.date) || x.debut - y.debut)
  const semaines = new Map<string, Element[]>()
  for (const e of elements) {
    const k = lundi(e.date)
    semaines.set(k, [...(semaines.get(k) ?? []), e])
  }
  const { pas_minutes, poids_peut_etre, echelle } = config.affluence

  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Agenda</h1>
        <p>Entraînements, cours, tournois du club, tournois {config.competitions.libelle_region} et ITSF en France</p>
      </header>
      <main className="contenu">
        <div role="group" aria-label="Filtre" className="choix">
          <button type="button" aria-pressed={!miennes} onClick={() => setMiennes(false)}>Toutes</button>
          <button type="button" aria-pressed={miennes} onClick={() => setMiennes(true)}>Où je vais</button>
        </div>
        {peut('seances.exceptionnelles') && (
          <Link to="/seance/nouvelle" className="bouton bouton-contour" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
            + Séance exceptionnelle
          </Link>
        )}
        <Link to="/tournois" className="lien-carte">
          <span>Tous les tournois<span className="discret" style={{ display: 'block', fontWeight: 400 }}>France et monde, filtres, résultats</span></span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        </Link>
        {erreur && <p className="erreur">{erreur}</p>}
        {seances === null && !erreur && <p className="discret">Chargement…</p>}
        {seances && elements.length === 0 && (
          <div className="carte">{miennes ? 'Tu n’es inscrit·e à aucune séance pour l’instant.' : 'Aucune séance prévue.'}</div>
        )}
        {[...semaines.entries()].map(([lun, liste]) => (
          <section key={lun} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 className="titre-semaine dsp">{titreSemaine(lun, lunAuj)}</h2>
            {liste.map((el) => {
              if (el.k === 'autre') {
                const a = el.a
                return (
                  <LienRdv key={a.cle} a={a} className={`carte-seance rdv-${a.genre}${a.date < auj ? ' passee' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                      <span className="dsp" style={{ fontSize: 20, lineHeight: 1 }}>{titreCourt(a.date).replace(/ \S+$/, '')}</span>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{horaire(a, enTexte)}</span>
                      <span className="badge" style={{ marginLeft: 'auto' }}>{a.categorie ?? libelleGenre[a.genre]}</span>
                    </div>
                    <span style={{ fontWeight: 700 }}>{a.annule ? `Annulé · ${a.titre}` : a.titre}</span>
                    {a.lieu && a.lieu !== 'Au club' && <span className="discret">{a.lieu}{a.externe ? ' · inscription sur Coral' : ''}</span>}
                  </LienRdv>
                )
              }
              const s = el.s
              const titre = titreCourt(s.date).replace(/ \S+$/, '')
              const cles = clesDe(s)
              const nbInvites = invitesAttendus(s.presences).length
              if (s.date < auj)
                return (
                  <Link key={s.id} to={`/seance/${s.id}`} className="carte-seance passee">
                    <span className="dsp" style={{ fontSize: 18, width: 64 }}>{titre}</span>
                    <span className="discret" style={{ flex: 1 }}>
                      Terminé · {s.presences.length} venus{cles.ouverture ? ` · ouvert par ${cles.ouverture.nom}` : ''}{s.note ? ' · 📝' : ''}
                    </span>
                  </Link>
                )
              const moi = s.presences.some((p) => p.membre_id === membre?.id)
              const personnes = versPersonnes(s.presences)
              const deb = minutes(s.debut)
              const fin = minutes(s.fin)
              const f = fenetre(personnes, deb, fin)
              const ts = tranches(personnes, f, pas_minutes, poids_peut_etre)
              return (
                <Link key={s.id} to={`/seance/${s.id}`} className={`carte-seance${moi ? ' moi' : ''}${s.exceptionnelle ? ' exceptionnelle' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                    <span className="dsp" style={{ fontSize: 26, lineHeight: 1 }}>{titre}</span>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{enTexte(deb)} – {enTexte(fin)}</span>
                    <span className="discret" style={{ marginLeft: 'auto' }}>
                      {s.annulee ? 'Annulée' : s.presences.length ? `${s.presences.length} annoncé${s.presences.length > 1 ? 's' : ''}` : 'personne pour l’instant'}
                    </span>
                  </div>
                  {(s.exceptionnelle || nbInvites > 0) && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {s.exceptionnelle && <span className="badge">Séance exceptionnelle</span>}
                      {nbInvites > 0 && !s.annulee && <span className="pastille-invite">👋 {nbInvites > 1 ? `${nbInvites} invités` : 'invité'} à accueillir</span>}
                    </div>
                  )}
                  {s.note && <span className="discret">📝 {s.note}</span>}
                  {!s.annulee && (
                    <div className={`info-cle${cles.ouverture ? '' : ' a-prendre'}`}>
                      <span style={{ flex: 1 }}>
                        {cles.ouverture ? <>🔑 <b>{cles.ouverture.nom}</b> ouvre à {enTexte(cles.ouverture.m)}</> : <b>Aucune clé annoncée</b>}
                        {cles.fermeture ? <> · <b>{cles.fermeture.nom}</b> ferme à {enTexte(cles.fermeture.m)}</> : ''}
                      </span>
                    </div>
                  )}
                  {!s.annulee && s.presences.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span className="discret" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>Affluence prévue</span>
                      <CourbeAffluence compact tranches={ts} fenetre={f} echelle={echelle} officiel={{ debut: deb, fin }}
                        resume={`Affluence prévue, ${s.presences.length} personnes annoncées`} />
                    </div>
                  )}
                </Link>
              )
            })}
          </section>
        ))}
      </main>
    </div>
  )
}
