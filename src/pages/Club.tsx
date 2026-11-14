import { Link } from 'react-router-dom'
import ReglagesNotifications from '../components/ReglagesNotifications.tsx'
import { config } from '../lib/config.ts'
import { useSession } from '../lib/session.tsx'

export default function Club() {
  const { membre, deconnecter } = useSession()
  const role = membre ? config.roles[membre.role as keyof typeof config.roles]?.libelle ?? membre.role : ''
  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Club</h1>
        <p>{config.club.nom}</p>
      </header>
      <div className="contenu">
        <section className="carte">
          <h2 className="dsp">Mon compte</h2>
          <p style={{ margin: 0 }}>{membre?.prenom} {membre?.nom} · {role}</p>
        </section>
        <ReglagesNotifications />
        <section className="carte">
          <Link to="/installer">Installer l'appli sur mon téléphone</Link>
        </section>
        <button className="bouton bouton-contour" onClick={() => void deconnecter()}>Me déconnecter</button>
      </div>
    </div>
  )
}
