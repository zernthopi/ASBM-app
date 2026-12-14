import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import ReglagesNotifications from '../components/ReglagesNotifications.tsx'
import { config, moduleActif } from '../lib/config.ts'
import { dateCourte, telecharger } from '../lib/format.ts'
import { libelleLicence, licenceEchue, soumisLicence } from '../lib/licence.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, modeDemo, supabase } from '../lib/supabase.ts'
import { useDonnees } from '../lib/useDonnees.ts'

function Lien({ to, titre, detail }: { to: string; titre: string; detail?: string }) {
  return (
    <Link to={to} className="lien-carte">
      <span>{titre}{detail && <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{detail}</span>}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  )
}

/** Paramètres : mon compte, mon code, installation, bilan, notifications, données. */
export default function Parametres() {
  const { membre, deconnecter } = useSession()
  const [erreur, setErreur] = useState<string | null>(null)
  const role = membre ? config.roles[membre.role as keyof typeof config.roles]?.libelle ?? membre.role : ''
  const profil = useDonnees<{ masquer_bilan: boolean } | null>(
    () => supabase.from('membres').select('masquer_bilan').eq('id', membre?.id ?? '').maybeSingle(), [membre?.id])

  const masquer = async (v: boolean) => {
    if (!membre) return
    const { error } = await supabase.rpc('maj_mon_profil', { p_prenom: membre.prenom, p_nom: membre.nom, p_masquer_bilan: v })
    if (error) setErreur(messageErreur(error))
    else await profil.recharger()
  }
  const exporter = async () => {
    const { data, error } = await supabase.rpc('mes_donnees')
    if (error) return setErreur(messageErreur(error))
    telecharger('mes-donnees-asbm.json', JSON.stringify(data, null, 2), 'application/json')
  }
  const supprimer = async () => {
    if (!window.confirm('Supprimer ton compte ? Tes présences à venir, tes messages et tes photos sont effacés. C’est définitif.')) return
    const { error } = await supabase.rpc('supprimer_mon_compte')
    if (error) return setErreur(messageErreur(error))
    await deconnecter()
  }

  return (
    <div className="ecran">
      <EnTete titre="Paramètres" />
      <div className="contenu">
        <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 className="dsp">Mon compte</h2>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{membre?.prenom} {membre?.nom}</span>
          {membre?.identifiant && <span>Identifiant : <b>{membre.identifiant}</b></span>}
          <span>Statut : <b>{role}</b></span>
          {membre && membre.role !== 'invite' && (
            <span className={licenceEchue(membre) ? 'alerte' : undefined}>
              Licence : <b>{libelleLicence(membre.type_licence)}</b>
              {membre.fin_adhesion ? ` · valable jusqu'au ${dateCourte(membre.fin_adhesion)}` : soumisLicence(membre.role) ? ' · à faire valider par le bureau' : ''}
            </span>
          )}
        </section>

        <MonCode />
        <Lien to="/installer" titre="Installer l'appli" detail="Icône sur l'écran d'accueil et notifications" />

        {config.rgpd.bilan_ag_masquable && moduleActif('vie_du_club') && profil.donnees && (
          <section className="carte">
            <label className="interrupteur" style={{ borderTop: 0 }}><span>Ne pas apparaître nommément au bilan d'AG</span>
              <input type="checkbox" role="switch" checked={profil.donnees.masquer_bilan} onChange={(e) => masquer(e.target.checked)} /></label>
          </section>
        )}

        <ReglagesNotifications />

        <h2 className="titre-semaine dsp">Données</h2>
        <Lien to="/confidentialite" titre="Ce que l'appli garde" detail="Durées, accès, tes droits" />
        <div className="actions">
          <button className="petit-bouton" onClick={exporter}>Télécharger mes données</button>
          <button className="petit-bouton" onClick={supprimer}>Supprimer mon compte</button>
        </div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}

        {modeDemo && (
          <section className="carte formulaire">
            <h2 className="dsp">Mode démo</h2>
            <span className="discret">Données fictives. Essaie l'appli avec une autre accréditation :</span>
            <select className="champ" aria-label="Accréditation de démonstration" value={membre?.role}
              onChange={(e) => { try { localStorage.setItem('demo-role', e.target.value) } catch { /* ignoré */ } location.reload() }}>
              {Object.entries(config.roles).map(([id, r]) => <option key={id} value={id}>{r.libelle}</option>)}
            </select>
          </section>
        )}
        <button className="bouton bouton-contour" onClick={() => void deconnecter()}>Me déconnecter</button>
      </div>
    </div>
  )
}

function MonCode() {
  const [ouvert, setOuvert] = useState(false)
  const [code, setCode] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [etat, setEtat] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const longueur = config.technique.connexion.longueur_code
  if (!ouvert) return <button className="petit-bouton" style={{ alignSelf: "flex-start" }} onClick={() => setOuvert(true)}>Changer mon code de connexion</button>
  async function changer(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    if (code !== confirmation) return setErreur('Les deux codes ne sont pas identiques.')
    if (/^(\d)\1+$/.test(code) || '0123456789'.includes(code)) return setErreur('Choisis un code moins évident.')
    const { error } = await supabase.auth.updateUser({ password: code })
    if (error) return setErreur(messageErreur(error))
    setEtat('Code changé ✓')
    setCode('')
    setConfirmation('')
  }
  return (
    <form className="carte formulaire" onSubmit={changer}>
      <h2 className="dsp">Mon code</h2>
      <input className="champ champ-code" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" minLength={longueur} maxLength={10}
        required aria-label="Nouveau code" placeholder="Nouveau code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      <input className="champ champ-code" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" minLength={longueur} maxLength={10}
        required aria-label="Confirmer le code" placeholder="Encore une fois" value={confirmation} onChange={(e) => setConfirmation(e.target.value.replace(/\D/g, ''))} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={() => setOuvert(false)}>Fermer</button>
        <button className="bouton" disabled={code.length < longueur}>Changer</button>
      </div>
      {etat && <p className="discret" role="status" style={{ margin: 0 }}>{etat}</p>}
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
