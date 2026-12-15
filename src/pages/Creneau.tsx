import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CourbeAffluence from '../components/CourbeAffluence.tsx'
import Horloge from '../components/Horloge.tsx'
import { fenetre as calcFenetre, plagePic, tranches as calcTranches, type Personne } from '../lib/affluence.ts'
import { config } from '../lib/config.ts'
import { aujourdhuiParis, enHHMM, enMinutes, enTexte } from '../lib/heures.ts'
import { estInvite, minutes, nomCourt, porteurCle, salleOuverte, useSeance, type SeanceComplete } from '../lib/seances.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

type Venir = 'oui' | 'peut' | 'non'
type Jeu = 'joue' | 'entrainement'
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
  const [jeu, setJeu] = useState<Jeu>(mienne?.jeu ?? 'joue')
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
              jeu,
              maj_le: new Date().toISOString(),
            })
      if (error) {
        setErreur(messageErreur(error))
        setEtat('')
      } else setEtat('enregistre')
    }, 600)
    return () => clearTimeout(t)
  }, [venir, arr, dep, jeu, membre, seance.id])

  const changer = (v: Venir, a = arr, d = dep) => {
    aEnregistrer.current = true
    setVenir(v)
    setArr(a)
    setDep(d)
  }
  const changerJeu = (j: Jeu) => {
    aEnregistrer.current = true
    setJeu(j)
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

  const ouverte = salleOuverte(seance, config.cles.ouverture_maintenant_valide_minutes)
  const navigate = useNavigate()

  async function action(fn: () => PromiseLike<{ error: unknown }>) {
    setErreur(null)
    const { error } = await fn()
    if (error) setErreur(messageErreur(error))
    await recharger() // sans attendre le temps réel
  }
  const ouvrirMaintenant = () => void action(() => supabase.rpc('j_ouvre_maintenant', { p_seance: seance.id }))
  async function supprimer() {
    if (!window.confirm('Supprimer cette séance exceptionnelle ? Les inscrits seront prévenus.')) return
    setErreur(null)
    const { error } = await supabase.rpc('supprimer_seance', { p_seance: seance.id })
    if (error) setErreur(messageErreur(error))
    else navigate('/agenda')
  }

  // Porteurs de clé : première arrivée (salle ouverte) et dernier départ (fermeture)
  const jeSuisPorteur = porteurCle(membre?.role)
  // (seuls les « oui » comptent : un « peut-être » n'ouvre pas la salle ; les anciennes ouvertures restent prises en compte)
  type Cle = { a: number | null; d: number | null; nom: string }
  const plagesCles: Cle[] = [
    ...autres.filter((g) => porteurCle(g.membres?.role) && g.statut === 'oui').map((g) => ({ a: minutes(g.arrivee), d: minutes(g.depart), nom: nomCourt(g.membres) })),
    ...(venir === 'oui' && jeSuisPorteur ? [{ a: arr, d: dep, nom: 'toi' }] : []),
    ...seance.ouvertures.map((o) => (o.type === 'fermeture'
      ? { a: null, d: minutes(o.heure), nom: nomCourt(o.membres) } : { a: minutes(o.heure), d: null, nom: nomCourt(o.membres) })),
  ]
  const premiereCle = plagesCles.filter((c) => c.a !== null).sort((x, y) => x.a! - y.a!)[0] ?? null
  const derniereCle = plagesCles.filter((c) => c.d !== null).sort((x, y) => y.d! - x.d!)[0] ?? null
  const cles = {
    ouverture: premiereCle?.a ?? null, fermeture: derniereCle?.d ?? null,
    nomOuverture: premiereCle?.nom ?? null, nomFermeture: derniereCle?.nom ?? null,
  }
  const alerteAvant = viens && !jeSuisPorteur && (cles.ouverture === null ? arr < debut : arr < cles.ouverture)
  const alerteApres = viens && !jeSuisPorteur && cles.fermeture !== null && dep > cles.fermeture
  const invites = seance.presences.filter((g) => estInvite(g.membres?.role) && g.membre_id !== membre?.id)

  const gens = [...seance.presences]
    .filter((g) => g.membre_id !== membre?.id)
    .map((g) => ({ id: g.membre_id, nom: nomCourt(g.membres), statut: g.statut, a: minutes(g.arrivee), d: minutes(g.depart), moi: false,
      cle: porteurCle(g.membres?.role), invite: estInvite(g.membres?.role), jeu: g.jeu ?? 'joue' }))
  if (viens && membre)
    gens.push({ id: membre.id, nom: 'Toi', statut: venir === 'oui' ? 'oui' : 'peut_etre', a: arr, d: dep, moi: true, cle: jeSuisPorteur, invite: estInvite(membre.role), jeu })
  gens.sort((x, y) => x.a - y.a || x.d - y.d)
  const duree = f.t1 - f.t0
  return (
    <>
      {seance.annulee && <p className="alerte">Séance annulée.</p>}
      {ouverte && (
        <div role="status" className="salle-ouverte">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></svg>
          <span style={{ flex: 1 }}>
            <b>Salle ouverte</b> par {ouverte.membre_id === membre?.id ? 'toi' : nomCourt(ouverte.membres)} à{' '}
            {new Date(ouverte.ouverte_a!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}.
          </span>
        </div>
      )}
      {invites.length > 0 && !seance.annulee && (
        <p className="alerte alerte-invite" role="note">
          👋 <b>Invité{invites.length > 1 ? 's' : ''} à accueillir</b> :{' '}
          {invites.map((g) => `${nomCourt(g.membres)} (${enTexte(minutes(g.arrivee))}${g.statut === 'peut_etre' ? ', peut-être' : ''})`).join(', ')}.
          Montre-lui la salle et propose-lui une partie !
        </p>
      )}
      <MotDuBureau seance={seance} recharger={recharger} />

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
          {cles.ouverture !== null && <><span style={{ color: '#1E8E4A', fontWeight: 700 }}>🔑 vert</span> : salle ouverte à {enTexte(cles.ouverture)} par {cles.nomOuverture} · </>}
          {cles.fermeture !== null && <><span style={{ color: '#C62828', fontWeight: 700 }}>🔑 rouge</span> : fermeture à {enTexte(cles.fermeture)} par {cles.nomFermeture}</>}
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
            <div role="group" aria-label="Pour faire quoi ?" className="choix">
              <button type="button" aria-pressed={jeu === 'joue'} disabled={!modifiable} onClick={() => changerJeu('joue')}>Je joue</button>
              <button type="button" aria-pressed={jeu === 'entrainement'} disabled={!modifiable} onClick={() => changerJeu('entrainement')}>Je m'entraîne, je ne joue pas</button>
            </div>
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
            {cles.ouverture !== null
              ? `premier porteur de clé à ${enTexte(cles.ouverture)} (${cles.nomOuverture}).`
              : `aucun porteur de clé n’a encore dit qu’il venait.`}
          </div>
        )}
        {alerteApres && (
          <div role="status" className="alerte">
            Le dernier porteur de clé ({cles.nomFermeture}) part à {enTexte(cles.fermeture!)}. Pour rester jusqu’à {enTexte(dep)}, vois avec lui ou elle.
          </div>
        )}
        {jeSuisPorteur && peut('salle.ouvrir_maintenant') && aujourdhui && !seance.annulee && !ouverte && (
          <button className="bouton bouton-sombre" onClick={ouvrirMaintenant}>🔑 J'ouvre la salle maintenant</button>
        )}
        <span className="enregistre" aria-live="polite">
          {etat === 'enregistrement' ? 'Enregistrement…' : etat === 'enregistre' ? 'Enregistré ✓' : passee ? 'Séance passée.' : ''}
        </span>
      </section>

      <section className="section" style={{ gap: 2 }}>
        <h2 className="dsp" style={{ marginBottom: 6 }}>Qui est là, et quand · {gens.length}</h2>
        {gens.length === 0 && <p className="discret" style={{ margin: 0 }}>Personne pour l'instant. Lance-toi !</p>}
        {gens.map((g) => (
          <div key={g.id} className="personne">
            <div className="personne-ligne">
              <span style={{ fontSize: 14, fontWeight: 700 }}>{g.nom}{g.cle && <span className="cle-tag" title="Porteur de clé" aria-label="porteur de clé"> 🔑</span>}</span>
              {g.invite && <span className="pastille-invite">invité · à accueillir</span>}
              <span className="note">
                {g.jeu === 'entrainement' ? 's’entraîne seul' : 'joue'}
                {g.statut === 'peut_etre' ? ' · peut-être' : ''}
              </span>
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
      {seance.exceptionnelle && peut('seances.exceptionnelles') && (
        <button className="bouton bouton-contour bouton-danger" onClick={() => void supprimer()}>Supprimer cette séance exceptionnelle</button>
      )}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </>
  )
}

/** Mot du bureau : annonce avant la séance (ex. invité à accueillir), retour après. Seul le bureau l'écrit. */
function MotDuBureau({ seance, recharger }: { seance: SeanceComplete; recharger: () => Promise<void> }) {
  const { peut } = useSession()
  const [edition, setEdition] = useState(false)
  const [texte, setTexte] = useState(seance.note ?? '')
  const [erreur, setErreur] = useState<string | null>(null)
  const peutEcrire = peut('seances.note')
  if (!seance.note && !peutEcrire) return null
  async function enregistrer() {
    setErreur(null)
    const { error } = await supabase.rpc('noter_seance', { p_seance: seance.id, p_note: texte })
    if (error) return setErreur(messageErreur(error))
    setEdition(false)
    await recharger()
  }
  const passee = seance.date < aujourdhuiParis()
  return (
    <section className="section mot-bureau" aria-label="Mot du bureau">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h2 className="dsp">📝 Mot du bureau</h2>
        {peutEcrire && !edition && (
          <button className="petit-bouton" onClick={() => { setTexte(seance.note ?? ''); setEdition(true) }}>{seance.note ? 'Modifier' : passee ? 'Ajouter un retour' : 'Ajouter'}</button>
        )}
      </div>
      {!edition && seance.note && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{seance.note}</p>}
      {!edition && !seance.note && <p className="discret" style={{ margin: 0, fontSize: 13 }}>Une annonce pour cette séance (invité à accueillir, consigne…) ou un retour après coup. Visible par tous, publiée dans Général.</p>}
      {edition && (
        <div className="formulaire">
          <textarea className="champ" aria-label="Mot du bureau" maxLength={1000} rows={4} value={texte} onChange={(e) => setTexte(e.target.value)}
            placeholder={passee ? 'Retour sur la séance : présents, ambiance, matériel…' : 'Ex. une invitée vient à 19 h, accueillez-la !'} />
          <div className="actions">
            <button type="button" className="bouton bouton-contour" onClick={() => setEdition(false)}>Annuler</button>
            <button type="button" className="bouton" onClick={() => void enregistrer()}>Enregistrer</button>
          </div>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </section>
  )
}
