import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { config, moduleActif } from '../lib/config.ts'
import { enMinutes, enTexte } from '../lib/heures.ts'
import { activerPush, desactiverPush, etatPush, type EtatPush } from '../lib/push.ts'
import { estIOS } from '../lib/installation.ts'
import { lireReception, resumeReception, verdictTest, type EnvoiTest, type Verdict } from '../lib/testPush.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

const TYPES: { type: string; libelle: string; visible: () => boolean }[] = [
  { type: 'salle_ouverte', libelle: 'La salle vient d’ouvrir', visible: () => moduleActif('soirees') },
  { type: 'annonces_salle', libelle: 'Clés et séances : qui a la clé, annulations, cours', visible: () => moduleActif('soirees') },
  { type: 'ouverture_a_prendre', libelle: 'Aucune clé annoncée pour une séance (porteurs de clés)', visible: () => moduleActif('soirees') },
  { type: 'seance_modifiee', libelle: 'Une séance où je viens est supprimée', visible: () => moduleActif('soirees') },
  { type: 'salon_mention', libelle: 'On me cite dans le salon', visible: () => moduleActif('vie_du_club') },
  { type: 'salon_tout', libelle: 'Tous les messages du salon', visible: () => moduleActif('vie_du_club') },
  { type: 'evenement_nouveau', libelle: 'Nouveau tournoi ou évènement', visible: () => moduleActif('vie_du_club') },
  { type: 'annonces_club', libelle: 'Autres annonces : tâches, covoiturage, inscriptions…', visible: () => moduleActif('vie_du_club') },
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

  const [derniere, setDerniere] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<Verdict>(null)

  // Résultat du dernier test (moins d'un jour), relu quand on revient dans l'appli
  useEffect(() => {
    if (etat !== 'actif') return
    const lire = async () => {
      const { data } = await supabase.from('file_notifications').select('id, statut, cree_le').eq('type', 'test')
        .gte('cree_le', new Date(Date.now() - 86_400_000).toISOString()).order('id', { ascending: false }).limit(1)
      setVerdict(verdictTest(((data ?? []) as EnvoiTest[])[0] ?? null, await lireReception()))
      setDerniere(resumeReception(await lireReception('autre')))
    }
    void lire()
    const minuterie = setInterval(() => void lire(), 10_000)
    const retour = () => { if (document.visibilityState === 'visible') void lire() }
    document.addEventListener('visibilitychange', retour)
    return () => { clearInterval(minuterie); document.removeEventListener('visibilitychange', retour) }
  }, [etat])

  async function tester() {
    setErreur(null)
    const { data, error } = await supabase.rpc('tester_notification')
    if (error) setErreur(messageErreur(error))
    else setVerdict(verdictTest({ id: data as number, statut: 'a_envoyer', cree_le: new Date().toISOString() }, null))
  }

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
      {etat === 'actif' && (
        <>
          <button className="bouton bouton-contour" disabled={verdict?.etat === 'attente'} onClick={() => void tester()}>Tester appli fermée</button>
          {verdict && (
            <p role="status" className={verdict.etat === 'ok' || verdict.etat === 'attente' ? 'discret' : 'alerte'} style={{ margin: 0 }}>
              {verdict.etat === 'ok' ? '✓ ' : ''}{verdict.texte}
            </p>
          )}
          {derniere && <p className="discret" style={{ margin: 0 }}>{derniere}</p>}
        </>
      )}
      <details open={verdict?.etat === 'retard' || verdict?.etat === 'bloque'} className="aide-notifications">
        <summary>Rien ne s’affiche quand l’appli est fermée ?</summary>
        {estIOS() ? (
          <ol>
            <li>Réglages → Notifications → ASBM : autorise les notifications, avec écran verrouillé et sons.</li>
            <li>Réglages → Concentration : vérifie qu’aucun mode ne les masque.</li>
          </ol>
        ) : (
          <ol>
            <li>Règle les deux applis, <b>ASBM et Chrome</b> : Chrome reçoit la notification, ASBM l’affiche.</li>
            <li>Réglages → Applications → ASBM → Batterie : « Sans restriction ». Pareil pour Chrome.</li>
            <li>Réglages → Applications → ASBM → Notifications : tout doit être activé. Pareil pour Chrome.</li>
            <li>Xiaomi, Oppo, OnePlus, Realme, Vivo, Huawei : autorise le « Lancement automatique » pour les deux.</li>
            <li>Dans les applis récentes, verrouille ASBM et Chrome (cadenas) au lieu de les balayer, et coupe l’économie d’énergie.</li>
          </ol>
        )}
        <p>Si tu as installé l’appli avec un autre navigateur, fais-le pour ce navigateur. Puis relance un test.</p>
      </details>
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
