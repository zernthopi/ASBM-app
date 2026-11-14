import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { rafraichirPush } from './lib/push.ts'
import BarreNav from './components/BarreNav.tsx'
import MiseAJour from './components/MiseAJour.tsx'
import { supabaseConfigure } from './lib/supabase.ts'
import { useSession } from './lib/session.tsx'
import Accueil from './pages/Accueil.tsx'
import Agenda from './pages/Agenda.tsx'
import Creneau from './pages/Creneau.tsx'
import NouvelleSeance from './pages/NouvelleSeance.tsx'
import Bienvenue from './pages/Bienvenue.tsx'
import Bientot from './pages/Bientot.tsx'
import Club from './pages/Club.tsx'
import Installer from './pages/Installer.tsx'

function Contenu() {
  const { chargement, session, membre, deconnecter } = useSession()
  useEffect(() => {
    if (membre) void rafraichirPush()
  }, [membre])
  if (!supabaseConfigure)
    return (
      <div className="contenu">
        <p className="alerte">
          Appli non reliée à Supabase : renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (voir README).
        </p>
      </div>
    )
  if (chargement) return <p className="contenu discret">Chargement…</p>
  if (!session || !membre)
    return (
      <Routes>
        <Route path="/installer" element={<Installer />} />
        <Route
          path="*"
          element={
            session && !session.user.is_anonymous ? (
              <div className="contenu">
                <p className="alerte">Ton compte n'est relié à aucune fiche membre. Contacte le bureau.</p>
                <button className="bouton bouton-contour" onClick={() => void deconnecter()}>Me déconnecter</button>
              </div>
            ) : (
              <Bienvenue />
            )
          }
        />
      </Routes>
    )
  return (
    <>
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/seance/nouvelle" element={<NouvelleSeance />} />
        <Route path="/seance/:id" element={<Creneau />} />
        <Route path="/salon" element={<Bientot titre="Salon" />} />
        <Route path="/taches" element={<Bientot titre="Tâches" />} />
        <Route path="/club" element={<Club />} />
        <Route path="/installer" element={<Installer />} />
        <Route path="*" element={<Accueil />} />
      </Routes>
      <BarreNav />
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Contenu />
      <MiseAJour />
    </HashRouter>
  )
}
