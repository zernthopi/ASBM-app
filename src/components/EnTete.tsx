import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** En-tête d'écran : avec flèche de retour si `retour` est donné. */
export default function EnTete({ titre, sousTitre, retour, action }: { titre: string; sousTitre?: string; retour?: string; action?: ReactNode }) {
  if (!retour)
    return (
      <header className="entete">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <h1 className="dsp">{titre}</h1>
            {sousTitre && <p>{sousTitre}</p>}
          </div>
          {action}
        </div>
      </header>
    )
  return (
    <header className="entete-retour">
      <Link to={retour} aria-label="Retour">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      </Link>
      <div style={{ flex: 1 }}>
        <h1 className="dsp">{titre}</h1>
        {sousTitre && <p>{sousTitre}</p>}
      </div>
      {action}
    </header>
  )
}
