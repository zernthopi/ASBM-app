import { useRegisterSW } from 'virtual:pwa-register/react'

/** Bandeau « Nouvelle version » : l'appli ne se met pas à jour en plein usage. */
export default function MiseAJour() {
  const {
    needRefresh: [aRafraichir],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // vérifie les mises à jour toutes les heures quand l'appli reste ouverte
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000)
    },
  })
  if (!aRafraichir) return null
  return (
    <div className="maj" role="status">
      <span style={{ flex: 1 }}>Nouvelle version de l'appli disponible.</span>
      <button className="bouton" onClick={() => updateServiceWorker(true)}>Recharger</button>
    </div>
  )
}
