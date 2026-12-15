import { NavLink } from 'react-router-dom'
import { moduleActif } from '../lib/config.ts'
import { useSession } from '../lib/session.tsx'

const icones: Record<string, string> = {
  accueil: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  salon: 'M4 5h16v11H9l-5 4z',
  taches: 'M5 12l4 4 10-10',
  club: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 3 0 6 2 6 5',
  parametres: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
}

export default function BarreNav() {
  const { peut } = useSession()
  const liens = [
    { a: '/', nom: 'Accueil', icone: 'accueil', visible: true },
    { a: '/agenda', nom: 'Agenda', icone: 'agenda', visible: moduleActif('soirees') },
    { a: '/salon', nom: 'Salon', icone: 'salon', visible: moduleActif('vie_du_club') },
    { a: '/taches', nom: 'Tâches', icone: 'taches', visible: moduleActif('vie_du_club') && peut('taches.prendre') },
    { a: '/club', nom: 'Club', icone: 'club', visible: true },
    { a: '/parametres', nom: 'Paramètres', icone: 'parametres', visible: true },
  ].filter((l) => l.visible)
  return (
    <nav className="nav" aria-label="Navigation principale">
      {liens.map((l) => (
        <NavLink key={l.a} to={l.a} end={l.a === '/'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={icones[l.icone]} />
          </svg>
          {l.nom}
        </NavLink>
      ))}
    </nav>
  )
}
