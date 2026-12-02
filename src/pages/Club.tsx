import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import ReglagesNotifications from '../components/ReglagesNotifications.tsx'
import { config, moduleActif } from '../lib/config.ts'
import { euros, telecharger } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, modeDemo, supabase } from '../lib/supabase.ts'
import { useDonnees } from '../lib/useDonnees.ts'
import { libelleType } from './Licences.tsx'

function Lien({ to, titre, detail }: { to: string; titre: string; detail?: string }) {
  return (
    <Link to={to} className="lien-carte">
      <span>{titre}{detail && <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{detail}</span>}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  )
}

/** Club : mon compte, ma licence, accès aux outils selon mes droits, mes données. */
export default function Club() {
  const { membre, peut, deconnecter } = useSession()
  const [erreur, setErreur] = useState<string | null>(null)
  const role = membre ? config.roles[membre.role as keyof typeof config.roles]?.libelle ?? membre.role : ''
  const profil = useDonnees<{ masquer_bilan: boolean } | null>(
    () => supabase.from('membres').select('masquer_bilan').eq('id', membre?.id ?? '').maybeSingle(), [membre?.id])
  const licence = useDonnees<{ id: number; saison: string; type: string; montant_centimes: number }[]>(
    () => supabase.from('adhesions').select('id, saison, type, montant_centimes').eq('membre_id', membre?.id ?? '').order('saison', { ascending: false }).limit(1), [membre?.id])
  const versements = useDonnees<{ adhesion_id: number; montant_centimes: number }[]>(() => supabase.from('versements').select('adhesion_id, montant_centimes'))
  const l = licence.donnees?.[0]
  const reste = l ? l.montant_centimes - (versements.donnees ?? []).filter((v) => v.adhesion_id === l.id).reduce((s, v) => s + v.montant_centimes, 0) : 0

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
    if (!window.confirm('Supprimer ton compte ? Tes présences à venir, tes messages et tes photos sont effacés ; l’historique comptable du club reste, sans ton nom. C’est définitif.')) return
    const { error } = await supabase.rpc('supprimer_mon_compte')
    if (error) return setErreur(messageErreur(error))
    await deconnecter()
  }
  const bureau = [
    (peut('tresorerie.lire') || peut('caisse.cle')) && <Lien key="t" to="/tresorerie" titre="Trésorerie" detail="Caisse, banque, journal" />,
    peut('licences.ecrire') && <Lien key="l" to="/licences" titre="Licences" detail="Adhésions et versements" />,
    (peut('buvette.vendre') || peut('buvette.stock')) && <Lien key="b" to="/buvette" titre="Buvette" detail="Ventes et stock" />,
    peut('membres.inviter') && <Lien key="m" to="/membres" titre="Membres et accès" />,
    peut('bilan_ag.voir') && moduleActif('vie_du_club') && <Lien key="a" to="/bilan" titre="Bilan d'AG" />,
  ].filter(Boolean)

  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Club</h1>
        <p>{config.club.nom}</p>
      </header>
      <div className="contenu">
        <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 className="dsp">Mon compte</h2>
          <p style={{ margin: 0 }}>{membre?.prenom} {membre?.nom} · {role}</p>
          {l && (
            <p style={{ margin: 0 }} className={reste > 0 ? 'alerte' : 'discret'}>
              {libelleType(l.type)} {l.saison} : {reste > 0 ? `reste ${euros(reste)} à régler au bureau` : 'réglée ✓'}
            </p>
          )}
          {config.rgpd.bilan_ag_masquable && moduleActif('vie_du_club') && profil.donnees && (
            <label className="interrupteur"><span>Ne pas apparaître nommément au bilan d'AG</span>
              <input type="checkbox" role="switch" checked={profil.donnees.masquer_bilan} onChange={(e) => masquer(e.target.checked)} /></label>
          )}
        </section>

        {moduleActif('vie_du_club') && (
          <>
            <Lien to="/evenements" titre="Évènements et tournois" detail="Inscriptions, bénévoles, déplacements" />
            <Lien to="/entraide" titre="Entraide" detail="Partenaires et covoiturage" />
            {peut('signalements.creer') && <Lien to="/signaler" titre="Signaler un problème" detail="Table abîmée, matériel…" />}
          </>
        )}
        {moduleActif('plus') && (
          <>
            <Lien to="/cours" titre="Cours techniques" />
            <Lien to="/idees" titre="Boîte à idées" />
          </>
        )}
        {moduleActif('bureau') && bureau.length > 0 && (
          <>
            <h2 className="titre-semaine dsp">Bureau</h2>
            {bureau}
          </>
        )}

        <MonCode />
        <ReglagesNotifications />
        <Lien to="/installer" titre="Installer l'appli sur mon téléphone" />

        <h2 className="titre-semaine dsp">Mes données</h2>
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

/** Changer son code de connexion (6 chiffres ou plus) */
function MonCode() {
  const [ouvert, setOuvert] = useState(false)
  const [code, setCode] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [etat, setEtat] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const longueur = config.technique.connexion.longueur_code
  if (!ouvert) return <button className="petit-bouton" onClick={() => setOuvert(true)}>Changer mon code de connexion</button>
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
