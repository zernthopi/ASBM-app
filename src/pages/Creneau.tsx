import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CourbeAffluence from '../components/CourbeAffluence.tsx'
import Horloge from '../components/Horloge.tsx'
import { fenetre as calcFenetre, plagePic, tranches as calcTranches, type Personne } from '../lib/affluence.ts'
import { config } from '../lib/config.ts'
import { aujourdhuiParis, enHHMM, enMinutes, enTexte } from '../lib/heures.ts'
import { fermeur, minutes, nomCourt, ouvreurs, porteurCle, salleOuverte, useSeance, type SeanceComplete } from '../lib/seances.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

type Venir = 'oui' | 'peut' | 'non'
const JOURS_COURTS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const MOIS_COURTS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']

export function titreCourt(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`)
  return `${JOURS_COURTS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_COURTS[d.getUTCMonth()]}`
}

export default function Creneau() {
  const id = Number(useParams().id)
  const { seance, erreur, recharger } = useSeance(id)
  return (
    <div className="ecran">
      <header className="entete-retour">
        <Link to="/agenda" aria-label="Retour à l'agenda">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </Link>
        <div style={{ flex: 1 }}>
          <h1 className="dsp">{seance ? titreCourt(seance.date) : 'Séance'}</h1>
          {seance && (
            <p>
              {seance.exceptionnelle ? 'Séance exceptionnelle' : 'Soirée club'} · horaires officiels{' '}
              {enTexte(minutes(seance.debut))} – {enTexte(minutes(seance.fin))}
            </p>
          )}
        </div>
      </header>
      <main className="contenu">
        {erreur && <p className="erreur">{erreur}</p>}
        {!seance && !erreur && <p className="discret">Chargement…</p>}
        {seance && <DetailSeance key={seance.id} seance={seance} recharger={recharger} />}
      </main>
    </div>
  )
}

function DetailSeance({ seance, recharger }: { seance: SeanceComplete; recharger: () => Promise<void> }) {
  const { membre, peut } = useSession()
  const h = config.horloges
  const MIN = enMinutes(h.heure_min)
  const MAX = enMinutes(h.heure_max)
  const PAS = h.pas_minutes
  const debut = minutes(seance.debut)
  const fin = minutes(seance.fin)
  const passee = seance.date < aujourdhuiParis()
  const aujourdhui = seance.date === aujourdhuiParis()
  const modifiable = !passee && !seance.annulee

  const mienne = seance.presences.find((p) => p.membre_id === membre?.id)
  const [venir, setVenir] = useState<Venir>(mienne ? (mienne.statut === 'oui' ? 'oui' : 'peut') : 'non')
  const [arr, setArr] = useState(mienne ? minutes(mienne.arrivee) : debut)
  const [dep, setDep] = useState(mienne ? minutes(mienne.depart) : fin)
  const [etat, setEtat] = useState<'' | 'enregistrement' | 'enregistre'>('')
  const [erreur, setErreur] = useState<string | null>(null)
  const aEnregistrer = useRef(false)

  // Enregistrement automatique 0,6 s après le dernier changement
  useEffect(() => {
    if (!aEnregistrer.current || !membre) return
    const t = setTimeout(async () => {
      aEnregistrer.current = false
      setEtat('enregistrement')
      setErreur(null)
      const { error } =
        venir === 'non'
          ? await supabase.from('presences').delete().match({ seance_id: seance.id, membre_id: membre.id })
          : await supabase.from('presences').upsert({
              seance_id: seance.id,
              membre_id: membre.id,
              statut: venir === 'oui' ? 'oui' : 'peut_etre',
              arrivee: enHHMM(arr),
              depart: enHHMM(dep),
              maj_le: new Date().toISOString(),
            })
      if (error) {
        setErreur(messageErreur(error))
        setEtat('')
      } else setEtat('enregistre')
    }, 600)
    return () => clearTimeout(t)
  }, [venir, arr, dep, membre, seance.id])

  const changer = (v: Venir, a = arr, d = dep) => {
    aEnregistrer.current = true
    setVenir(v)
    setArr(a)
    setDep(d)
  }
  const bougerArr = (a: number) => changer(venir, a, dep <= a ? Math.min(MAX, a + 60) : dep)
  const bougerDep = (d: number) => changer(venir, arr >= d ? Math.max(MIN, d - 60) : arr, d)

  // Courbe : les autres + mon choix en cours (aperçu immédiat)
  const viens = venir !== 'non'
  const autres = seance.presences.filter((p) => p.membre_id !== membre?.id)
  const personnes: Personne[] = [
    ...autres.map((p) => ({ statut: p.statut, a: minutes(p.arrivee), d: minutes(p.depart) })),
    ...(viens ? [{ statut: venir === 'oui' ? ('oui' as const) : ('peut_etre' as const), a: arr, d: dep }] : []),
  ]
  const { pas_minutes, poids_peut_etre, echelle } = config.affluence
  const f = calcFenetre(personnes, debut, fin)
  const ts = calcTranches(personnes, f, pas_minutes, poids_peut_etre)
  const p = plagePic(ts, pas_minutes)
  const texteJoueurs = (n: number) => `${n} joueur${n > 1 ? 's' : ''}`
  const pic = p
    ? `${texteJoueurs(p.tranche.surs)}${p.tranche.peut ? ` + ${p.tranche.peut} peut-être` : ''} de ${enTexte(p.debut)} à ${enTexte(p.fin)}`
    : 'personne d’annoncé pour l’instant'
  const croises = viens ? autres.filter((g) => minutes(g.arrivee) < dep && arr < minutes(g.depart)) : []

  // Clés
  const liste = ouvreurs(seance)
  const premier = liste[0] ?? null
  const ferme = fermeur(seance)
  const mesCles = seance.ouvertures.filter((o) => o.membre_id === membre?.id)
  const jOuvre = mesCles.find((o) => o.type !== 'fermeture')
  const jeFerme = mesCles.find((o) => o.type === 'fermeture')
  const ouverte = salleOuverte(seance, config.cles.ouverture_maintenant_valide_minutes)
  const heureOuvertureProposee = viens ? Math.min(arr, debut) : debut
  const heurePremier = premier ? minutes(premier.heure) : null
  const heureFermeture = ferme ? minutes(ferme.heure) : fin
  const alerteAvant = viens && (heurePremier === null ? arr < debut : arr < heurePremier) && !jOuvre
  const alerteApres = viens && dep > heureFermeture && !jeFerme

  async function action(fn: () => PromiseLike<{ error: unknown }>) {
    setErreur(null)
    const { error } = await fn()
    if (error) setErreur(messageErreur(error))
    await recharger() // sans attendre le temps réel
  }
  const prendre = (type: 'ouverture' | 'fermeture') => {
    if (!membre) return
    const heure = type === 'ouverture' ? heureOuvertureProposee : viens ? Math.max(dep, fin) : fin
    // prendre une clé, c'est venir : on aligne mes horaires
    if (type === 'ouverture' && (!viens || arr > heure)) changer('oui', heure, Math.max(viens ? dep : fin, heure + 60))
    if (type === 'fermeture' && (!viens || dep < heure)) changer('oui', viens ? arr : debut, heure)
    void action(() =>
      supabase.from('ouvertures').insert({
        seance_id: seance.id,
        membre_id: membre.id,
        type: type === 'fermeture' ? 'fermeture' : liste.length ? 'renfort' : 'ouverture',
        heure: enHHMM(heure),
      }),
    )
  }
  const lacher = (idOuverture: number) => void action(() => supabase.from('ouvertures').delete().eq('id', idOuverture))
  const ouvrirMaintenant = () => void action(() => supabase.rpc('j_ouvre_maintenant', { p_seance: seance.id }))

  // Porteurs de clé : première arrivée (salle ouverte) et dernier départ (fermeture)
  const jeSuisPorteur = porteurCle(membre?.role)
  const plagesCles = [
    ...autres.filter((g) => porteurCle(g.membres?.role)).map((g) => ({ a: minutes(g.arrivee), d: minutes(g.depart) })),
    ...(viens && jeSuisPorteur ? [{ a: arr, d: dep }] : []),
    ...seance.ouvertures.map((o) => (o.type === 'fermeture' ? { a: null, d: minutes(o.heure) } : { a: minutes(o.heure), d: null })),
  ]
  const arrivees = plagesCles.map((c) => c.a).filter((v): v is number => v !== null)
  const departs = plagesCles.map((c) => c.d).filter((v): v is number => v !== null)
  const cles = { ouverture: arrivees.length ? Math.min(...arrivees) : null, fermeture: departs.length ? Math.max(...departs) : null }

  const lignesCles = liste.map((o, i) => ({ o, note: i === 0 ? 'ouvre en premier' : 'ouvre en renfort' }))
  if (ferme) lignesCles.push({ o: ferme, note: 'ferme la salle' })

  const gens = [...seance.presences]
    .filter((g) => g.membre_id !== membre?.id)
    .map((g) => ({ id: g.membre_id, nom: nomCourt(g.membres), statut: g.statut, a: minutes(g.arrivee), d: minutes(g.depart), moi: false, cle: porteurCle(g.membres?.role) }))
  if (viens && membre) gens.push({ id: membre.id, nom: 'Toi', statut: venir === 'oui' ? 'oui' : 'peut_etre', a: arr, d: dep, moi: true, cle: jeSuisPorteur })
  gens.sort((x, y) => x.a - y.a || x.d - y.d)
  const duree = f.t1 - f.t0
  const noteDe = (gid: string, statut: string) => {
    const c = seance.ouvertures.filter((o) => o.membre_id === gid)
    if (c.some((o) => o.type === 'fermeture') && c.some((o) => o.type !== 'fermeture')) return 'ouvre et ferme'
    if (c.some((o) => o.type !== 'fermeture')) return `ouvre à ${enTexte(minutes(c.find((o) => o.type !== 'fermeture')!.heure))}`
    if (c.some((o) => o.type === 'fermeture')) return 'ferme la salle'
    return statut === 'peut_etre' ? 'peut-être' : ''
  }

  return (
    <>
      {seance.annulee && <p className="alerte">Séance annulée{seance.note ? ` : ${seance.note}` : '.'}</p>}
      {!seance.annulee && seance.note && <p className="alerte">{seance.note}</p>}

      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="dsp">Affluence prévue</h2>
          <span className="discret" style={{ fontSize: 12 }}>joueurs présents</span>
        </div>
        <CourbeAffluence
          tranches={ts} fenetre={f} echelle={echelle} officiel={{ debut, fin }}
          moi={viens ? { a: arr, d: dep } : null} cles={cles}
          resume={`Courbe d’affluence de ${enTexte(f.t0)} à ${enTexte(f.t1)}, pic : ${pic}`}
        />
        <span className="discret" style={{ fontSize: 12 }}>
          Pointillés gris : horaires officiels.{' '}
          {cles.ouverture !== null && <><span style={{ color: '#1E8E4A', fontWeight: 700 }}>🔑 vert</span> : salle ouverte à {enTexte(cles.ouverture)} (1er porteur de clé). </>}
          {cles.fermeture !== null && <><span style={{ color: '#C62828', fontWeight: 700 }}>🔑 rouge</span> : fermeture à {enTexte(cles.fermeture)} (dernier porteur de clé).</>}
          {cles.ouverture === null && ' Aucun porteur de clé annoncé pour l’instant.'}
        </span>
        <span style={{ fontSize: 14 }}><b>Pic</b> · {pic}</span>
        {viens && (
          <span style={{ fontSize: 14 }}>
            <b>Tu croiseras</b> ·{' '}
            {croises.length ? `${texteJoueurs(croises.length)} : ${croises.map((g) => g.membres?.prenom ?? 'ancien membre').join(', ')}` : 'personne pour l’instant'}
          </span>
        )}
        <div className="legende-affluence">
          <span>Calme</span>
          <div aria-hidden="true" style={{ background: `linear-gradient(90deg, ${echelle.map((e) => e.couleur).join(', ')})` }} />
          <span>{echelle[echelle.length - 1]!.personnes}+ joueurs</span>
        </div>
      </section>

      <section className="section">
        <h2 className="dsp">Tu viens ?</h2>
        <div role="group" aria-label="Tu viens ?" className="choix">
          {([['oui', 'Oui'], ['peut', 'Peut-être'], ['non', 'Non']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={venir === v} disabled={!modifiable} onClick={() => changer(v)}>{label}</button>
          ))}
        </div>
        {viens && (
          <>
            <div className="horloges">
              <Horloge titre="J'arrive à" valeur={arr} min={MIN} max={MAX - PAS} pas={PAS} onChange={bougerArr} />
              <Horloge titre="Je pars à" valeur={dep} min={MIN + PAS} max={MAX} pas={PAS} onChange={bougerDep} />
            </div>
            <span className="discret" style={{ fontSize: 13 }}>
              Au quart d'heure près, de {enTexte(MIN)} à {enTexte(MAX)}. Tu peux arriver avant {enTexte(debut)} ou rester après {enTexte(fin)} si un porteur de clé est là.
            </span>
          </>
        )}
        {alerteAvant && (
          <div role="status" className="alerte">
            À {enTexte(arr)}, la salle sera encore fermée :{' '}
            {premier
              ? `premier ouvreur prévu à ${enTexte(heurePremier!)} (${nomCourt(premier.membres)}).`
              : `personne n’a encore pris l’ouverture.`}
            {peut('cles.prendre') && ' Prends l’ouverture si tu as une clé.'}
          </div>
        )}
        {alerteApres && (
          <div role="status" className="alerte">
            {ferme ? `${nomCourt(ferme.membres)} ferme à ${enTexte(heureFermeture)}.` : `Fermeture prévue à ${enTexte(fin)}.`} Pour rester jusqu’à{' '}
            {enTexte(dep)}, vois avec {ferme ? 'lui ou elle' : 'un porteur de clé'}{peut('cles.prendre') ? ' ou prends la fermeture' : ''}.
          </div>
        )}
        <span className="enregistre" aria-live="polite">
          {etat === 'enregistrement' ? 'Enregistrement…' : etat === 'enregistre' ? 'Enregistré ✓' : passee ? 'Séance passée.' : ''}
        </span>
      </section>

      <section className="section">
        <h2 className="dsp">Les clés</h2>
        {ouverte && (
          <div role="status" className="salle-ouverte">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></svg>
            <span style={{ flex: 1 }}>
              <b>Salle ouverte</b> par {ouverte.membre_id === membre?.id ? 'toi' : nomCourt(ouverte.membres)} à{' '}
              {new Date(ouverte.ouverte_a!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}.
            </span>
          </div>
        )}
        <div>
          {!premier && !seance.annulee && (
            <div className="ligne-cle alerte" style={{ padding: '4px 10px' }}>
              <span className="dsp" style={{ color: 'inherit' }}>{enTexte(debut)}</span>
              <span style={{ flex: 1, fontSize: 14 }}><b>Ouverture</b> · personne pour l'instant</span>
            </div>
          )}
          {lignesCles.map(({ o, note }) => (
            <div key={o.id} className="ligne-cle">
              <span className="dsp">{enTexte(minutes(o.heure))}</span>
              <span style={{ flex: 1, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <b>{o.membre_id === membre?.id ? 'Toi' : nomCourt(o.membres)}</b>
                {note === 'ouvre en premier' ? <span className="badge">{note}</span> : <span>· {note}</span>}
              </span>
              {o.membre_id === membre?.id && modifiable && (
                <button className="bouton-icone" aria-label="Me retirer" onClick={() => lacher(o.id)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              )}
            </div>
          ))}
        </div>
        {peut('cles.prendre') && modifiable && (!jOuvre || !jeFerme) && (
          <div style={{ display: 'flex', gap: 8 }}>
            {!jOuvre && liste.length < config.cles.ouvreurs_max_par_seance && (
              <button className="bouton bouton-sombre" style={{ flex: 1, fontSize: 17 }} onClick={() => prendre('ouverture')}>
                J'ouvre à {enTexte(heureOuvertureProposee)}
              </button>
            )}
            {!ferme && (
              <button className="bouton bouton-contour" style={{ flex: 1, fontSize: 17 }} onClick={() => prendre('fermeture')}>Je ferme</button>
            )}
          </div>
        )}
        {peut('salle.ouvrir_maintenant') && aujourdhui && !seance.annulee && !ouverte && (
          <button className="bouton bouton-sombre" onClick={ouvrirMaintenant}>J'ouvre la salle maintenant</button>
        )}
        <span className="discret" style={{ fontSize: 12 }}>
          Boutons réservés aux porteurs de clés. Plusieurs personnes peuvent s'inscrire pour ouvrir, chacune à son heure.
        </span>
      </section>

      <section className="section" style={{ gap: 2 }}>
        <h2 className="dsp" style={{ marginBottom: 6 }}>Qui est là, et quand · {gens.length}</h2>
        {gens.length === 0 && <p className="discret" style={{ margin: 0 }}>Personne pour l'instant. Lance-toi !</p>}
        {gens.map((g) => (
          <div key={g.id} className="personne">
            <div className="personne-ligne">
              <span style={{ fontSize: 14, fontWeight: 700 }}>{g.nom}{g.cle && <span className="cle-tag" title="Porteur de clé" aria-label="porteur de clé"> 🔑</span>}</span>
              <span className="note">{noteDe(g.id, g.statut)}</span>
              <span className="plage">{enTexte(g.a)} – {enTexte(g.d)}</span>
            </div>
            <div className="frise" aria-hidden="true">
              <span
                style={{
                  left: `${((g.a - f.t0) / duree) * 100}%`,
                  width: `${((g.d - g.a) / duree) * 100}%`,
                  background: g.moi ? 'var(--ciel)' : g.statut === 'peut_etre' ? 'var(--ciel-clair)' : 'var(--bleu)',
                  boxShadow: g.moi ? 'inset 0 0 0 2px var(--marine)' : 'none',
                }}
              />
            </div>
          </div>
        ))}
      </section>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </>
  )
}
