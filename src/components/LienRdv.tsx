import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { AutreRendezVous } from '../lib/agenda.ts'

/** Lien d'un rendez-vous de l'agenda : page de l'appli, ou page officielle (Coral, ITSF) pour un tournoi hors club. */
export default function LienRdv({ a, className, style, children }: { a: AutreRendezVous; className: string; style?: React.CSSProperties; children: ReactNode }) {
  if (a.externe)
    return <a href={a.lien} target="_blank" rel="noopener" className={`${className} rdv-externe`} style={style}>{children}</a>
  return <Link to={a.lien} className={className} style={style}>{children}</Link>
}
