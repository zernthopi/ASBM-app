import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { config, moduleActif } from '../lib/config.ts'
import { enMinutes, enTexte } from '../lib/heures.ts'
import { activerPush, desactiverPush, etatPush, type EtatPush } from '../lib/push.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

const TYPES: { type: string; libelle: string; visible: () => boolean }[] = [
  { type: 'salle_ouverte', libelle: 'La salle vient d’ouvrir', visible: () => moduleActif('soirees') },
  { type: 'ouverture_a_prendre', libelle: 'Aucune clé annoncée pour une séance (porteurs de clés)', visible: () => moduleActif('soirees') },
  { type: 'seance_modifiee', libelle: 'Une séance où je viens est supprimée', visible: () => moduleActif('soirees') },
  { type: 'salon_mention', libelle: 'On me cite dans le salon', visible: () => moduleActif('vie_du_club') },
  { type: 'salon_tout', libelle: 'Tous les messages du salon', visible: () => moduleActif('vie_du_club') },
  { type: 'tache_rappel', libelle: 'Rappel des tâches que j’ai prises', visible: () => moduleActif('vie_du_club') },
  { type: 'signalement_nouveau', libelle: 'Nouveau signalement (bureau)', visible: () => moduleActif('vie_du_club') },
]

export default function ReglagesNotifications() {
  const { membre } = useSession()
  const [etat, setEtat] = useState<EtatPush | null>(null)
  const [prefs, setPrefs] = useState<Record<string, boolean>>({})
  const [erreur, setErreur] = useState<string | null>(null)
  const parDefaut = config.notifications.par_defaut as Record<string, string[]>

  useEffect(() => {
    void etatPush().then(setEtat)
    void supabase
      .from('preferences_notifications')
      .select('type, actif')
      .then(({ data }) => setPrefs(Object.fromEntries((data ?? []).map((p: { type: string; actif: boolean }) => [p.type, p.actif]))))
  }, [])

  const actif = (t: string) => prefs[t] ?? (membre ? (parDefaut[t] ?? []).includes(membre.role) : false)

  async function basculer(t: string) {
    if (!membre) return
    const v = !actif(t)
    setPrefs((p) => ({ ...p, [t]: v }))
    const { error } = await supabase.from('preferences_notifications').upsert({ membre_id: membre.id, type: t, actif: v })
    if (error) setErreur(messageErreur(error))
  }

  async function activer() {
    setErreur(null)
    try {
      setEtat(await activerPush())
    } catch (e) {
      setErreur(messageErreur(e))
    }
  }

  return (
    <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 className="dsp">Notifications</h2>
      {etat === 'installer-iphone' && (
        <p className="alerte" style={{ margin: 0 }}>
          Sur iPhone, les notifications ne marchent que dans l'appli installée. <Link to="/installer">Comment l'installer</Link>
        </p>
      )}
      {etat === 'indisponible' && <p className="discret" style={{ margin: 0 }}>Notifications non disponibles sur cet appareil pour l'instant.</p>}
      {etat === 'refuse' && (
        <p className="alerte" style={{ margin: 0 }}>Notifications bloquées : autorise-les pour l'appli dans les réglages du téléphone.</p>
      )}
      {etat === 'a-activer' && <button className="bouton" onClick={activer}>Activer sur ce téléphone</button>}
      {etat === 'actif' && (
        <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Activées sur ce téléphone ✓</span>
          <button className="lien-bouton" onClick={() => void desactiverPush().then(() => setEtat('a-activer'))}>Désactiver</button>
        </p>
      )}
      {TYPES.filter((t) => t.visible()).map((t) => (
        <label key={t.type} className="interrupteur">
          <span>{t.libelle}</span>
          <input type="checkbox" role="switch" checked={actif(t.type)} onChange={() => void basculer(t.type)} />
        </label>
      ))}
      <span className="discret" style={{ fontSize: 12 }}>
        Pas de notification entre {enTexte(enMinutes(config.notifications.silence.de))} et {enTexte(enMinutes(config.notifications.silence.a))} : elles arrivent le matin.
      </span>
      {erreur && <p className="erreur">{erreur}</p>}
    </section>
  )
}
