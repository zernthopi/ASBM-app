import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { activerPush, etatPush, pushRefuse, type EtatPush } from '../lib/push.ts'
import { messageErreur } from '../lib/supabase.ts'

const CLE = 'asbm-push-plus-tard'
const PAUSE_JOURS = 3
const enPause = () => { try { return Number(localStorage.getItem(CLE) ?? 0) > Date.now() } catch { return false } }

/** Accueil : propose d'activer les notifications tant que ce téléphone ne les reçoit pas (sans ça, le membre rate tout appli fermée). */
export default function InviteNotifications() {
  const [etat, setEtat] = useState<EtatPush | null>(null)
  const [cache, setCache] = useState(() => enPause() || pushRefuse())
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => void etatPush().then(setEtat), [])
  if (cache || (etat !== 'a-activer' && etat !== 'refuse')) return null

  function plusTard() {
    try { localStorage.setItem(CLE, String(Date.now() + PAUSE_JOURS * 864e5)) } catch { /* navigation privée */ }
    setCache(true)
  }
  return (
    <section className="carte" aria-label="Activer les notifications" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderLeft: '4px solid var(--ambre)' }}>
      <strong>🔔 {etat === 'refuse' ? 'Tes notifications sont bloquées' : 'Active les notifications'}</strong>
      <span>Ouverture de la salle, clés, messages du salon : tu es prévenu même quand l’appli est fermée.</span>
      <div className="actions">
        {etat === 'a-activer'
          ? <button className="petit-bouton plein" onClick={() => void activerPush().then(setEtat).catch((e) => setErreur(messageErreur(e)))}>Activer</button>
          : <Link className="petit-bouton plein" to="/parametres">Comment faire</Link>}
        <button className="petit-bouton" onClick={plusTard}>Plus tard</button>
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </section>
  )
}
