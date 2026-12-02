import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { config } from '../lib/config.ts'
import { enTexte, enMinutes } from '../lib/heures.ts'
import { adresseDeConnexion } from '../lib/connexion.ts'
import { messageErreur, supabase } from '../lib/supabase.ts'
import { useSession } from '../lib/session.tsx'

const JOURS = ['', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

/** Écran « Bienvenue » : identifiant + code donnés par le bureau (membres), ou entrée en invité (code du club). Aucun e-mail. */
export default function Bienvenue() {
  const { recharger, session } = useSession()
  const [params] = useSearchParams()
  const [identifiant, setIdentifiant] = useState('')
  const [code, setCode] = useState('')
  const [nomInvite, setNomInvite] = useState('')
  const [codeClub, setCodeClub] = useState(params.get('code') ?? '')
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const longueur = config.technique.connexion.longueur_code
  const s0 = config.seances.regulieres[0]

  async function connecter(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    setOccupe(true)
    const { error } = await supabase.auth.signInWithPassword({ email: adresseDeConnexion(identifiant), password: code })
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
        <form onSubmit={connecter} style={{ display: 'contents' }}>
          <label htmlFor="identifiant">Je suis membre {config.club.nom_court}</label>
          <input
            id="identifiant" className="champ" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required
            placeholder="Identifiant, ex. sophie.lambert" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)}
          />
          <input
            id="code" aria-label="Code" className="champ champ-code" type="password" inputMode="numeric" autoComplete="current-password" pattern="[0-9]*"
            maxLength={longueur} required placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <button className="bouton" disabled={occupe || !identifiant || code.length < longueur}>Me connecter</button>
          <span className="discret" style={{ marginTop: -6 }}>Identifiant et code te sont donnés par le bureau. Code oublié ? Demande-en un nouveau.</span>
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

        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <a href="#/installer" className="discret" style={{ fontSize: 13 }}>Installer l'appli sur mon téléphone</a>
        <a href="#/confidentialite" className="discret" style={{ fontSize: 13 }}>Tes données : ce que l'appli garde et pourquoi</a>
      </div>
    </main>
  )
}
