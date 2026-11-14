import { NavLink } from 'react-router-dom'
import { moduleActif } from '../lib/config.ts'

const icones: Record<string, string> = {
  accueil: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  salon: 'M4 5h16v11H9l-5 4z',
  taches: 'M5 12l4 4 10-10',
  club: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v5M12 16h.01',
}

export default function BarreNav() {
  const liens = [
    { a: '/', nom: 'Accueil', icone: 'accueil', visible: true },
    { a: '/agenda', nom: 'Agenda', icone: 'agenda', visible: moduleActif('soirees') },
    { a: '/salon', nom: 'Salon', icone: 'salon', visible: moduleActif('vie_du_club') },
    { a: '/taches', nom: 'Tâches', icone: 'taches', visible: moduleActif('vie_du_club') },
    { a: '/club', nom: 'Club', icone: 'club', visible: true },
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
