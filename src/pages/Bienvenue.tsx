import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { config } from '../lib/config.ts'
import { enTexte, enMinutes } from '../lib/heures.ts'
import { messageErreur, supabase } from '../lib/supabase.ts'
import { useSession } from '../lib/session.tsx'

const JOURS = ['', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

/** Écran « Bienvenue » : connexion par code e-mail (licenciés) ou entrée en invité (code du club). */
export default function Bienvenue() {
  const { recharger, session } = useSession()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'choix' | 'code'>('choix')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [nomInvite, setNomInvite] = useState('')
  const [codeClub, setCodeClub] = useState(params.get('code') ?? '')
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const longueur = config.technique.connexion.longueur_code
  const s0 = config.seances.regulieres[0]

  async function envoyerCode(e?: FormEvent) {
    e?.preventDefault()
    setErreur(null)
    setOccupe(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false },
    })
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
    else setMode('code')
  }

  async function verifier(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    setOccupe(true)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'email' })
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
  }

  async function entrerInvite(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    const morceaux = nomInvite.trim().split(/\s+/)
    if (morceaux.length < 2) return setErreur('Indique ton prénom et ton nom.')
    setOccupe(true)
    try {
      // réutilise la session anonyme si un premier essai a échoué
      if (!session) {
        const { error } = await supabase.auth.signInAnonymously()
        if (error) throw error
      }
      const { error } = await supabase.rpc('devenir_invite', {
        p_prenom: morceaux[0],
        p_nom: morceaux.slice(1).join(' '),
        p_code: codeClub,
      })
      if (error) throw error
      await recharger()
    } catch (err) {
      setErreur(messageErreur(err))
    } finally {
      setOccupe(false)
    }
  }

  return (
    <main className="bienvenue">
      <div className="bienvenue-haut">
        <div className="pastille dsp" aria-hidden="true">{config.club.nom_court}</div>
        <h1 className="dsp">
          Baby-foot
          <br />
          Marseille
        </h1>
        <p>Créneaux, clés de la salle, tournois, tâches et covoiturage : toute la vie du club au même endroit.</p>
        <div className="jours">
          {config.seances.regulieres.map((s) => (
            <div key={s.jour} className="dsp">{JOURS[s.jour]}</div>
          ))}
        </div>
        {s0 && (
          <div className="dsp" style={{ color: 'var(--ciel-clair)', fontSize: 20 }}>
            {enTexte(enMinutes(s0.debut))} – {enTexte(enMinutes(s0.fin))}
          </div>
        )}
      </div>

      <div className="feuille">
        {mode === 'choix' && (
          <>
            <form onSubmit={envoyerCode} style={{ display: 'contents' }}>
              <label htmlFor="email">Je suis licencié·e {config.club.nom_court}</label>
              <input
                id="email" className="champ" type="email" inputMode="email" autoComplete="email" required
                placeholder="E-mail de ta licence" value={email} onChange={(e) => setEmail(e.target.value)}
              />
              <button className="bouton" disabled={occupe || !email}>Recevoir un code</button>
            </form>
            <div className="separateur" aria-hidden="true">ou</div>
            <form onSubmit={entrerInvite} style={{ display: 'contents' }}>
              <label htmlFor="pseudo">Venir en invité</label>
              <input
                id="pseudo" className="champ" type="text" autoComplete="name" required
                placeholder="Prénom et nom" value={nomInvite} onChange={(e) => setNomInvite(e.target.value)}
              />
              <span className="discret" style={{ marginTop: -6 }}>Ton pseudo, c'est ton nom : on te reconnaît à la salle.</span>
              <input
                aria-label="Code du club" className="champ" type="text" autoCapitalize="characters" required
                placeholder="Code du club (affiché à la salle)" value={codeClub} onChange={(e) => setCodeClub(e.target.value)}
              />
              <button className="bouton bouton-contour" disabled={occupe}>Entrer en invité</button>
            </form>
            <p className="discret" style={{ margin: 0 }}>
              En invité : planning, tournois, « je viens », partenaires et covoiturage. Les clés et les tâches sont réservées aux membres.
            </p>
          </>
        )}

        {mode === 'code' && (
          <form onSubmit={verifier} style={{ display: 'contents' }}>
            <label htmlFor="code">Code reçu par e-mail</label>
            <p className="discret" style={{ margin: 0 }}>Envoyé à {email}. Pense à regarder les indésirables.</p>
            <input
              id="code" className="champ champ-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
              maxLength={longueur} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <button className="bouton" disabled={occupe || code.length !== longueur}>Me connecter</button>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" className="lien-bouton" onClick={() => setMode('choix')}>Changer d'e-mail</button>
              <button type="button" className="lien-bouton" onClick={() => envoyerCode()} disabled={occupe}>Renvoyer un code</button>
            </div>
          </form>
        )}

        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <a href="#/installer" className="discret" style={{ fontSize: 13 }}>Installer l'appli sur mon téléphone</a>
        <a href="#/confidentialite" className="discret" style={{ fontSize: 13 }}>Tes données : ce que l'appli garde et pourquoi</a>
      </div>
    </main>
  )
}
