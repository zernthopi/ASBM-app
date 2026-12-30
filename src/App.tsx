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
import Parametres from './pages/Parametres.tsx'
import { licenceEchue } from './lib/licence.ts'
import Installer from './pages/Installer.tsx'
import Taches from './pages/Taches.tsx'
import Signaler from './pages/Signaler.tsx'
import Salon from './pages/Salon.tsx'
import Evenements from './pages/Evenements.tsx'
import Tournois from './pages/Tournois.tsx'
import Organigramme from './pages/Organigramme.tsx'
import Evenement from './pages/Evenement.tsx'
import Entraide from './pages/Entraide.tsx'
import Bilan from './pages/Bilan.tsx'
import Membres from './pages/Membres.tsx'
import CoursPage from './pages/Cours.tsx'
import Idees from './pages/Idees.tsx'
import Confidentialite from './pages/Confidentialite.tsx'
import { moduleActif } from './lib/config.ts'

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
        <Route path="/confidentialite" element={<Confidentialite />} />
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
  if (licenceEchue(membre))
    return (
      <div className="contenu" style={{ paddingTop: 40 }}>
        <h1 className="dsp" style={{ margin: 0 }}>Licence à renouveler</h1>
        <p className="alerte">
          Ta licence n'a pas été renouvelée pour cette saison : l'accès à l'appli est suspendu. Reprends ta licence auprès du bureau,
          il réactivera ton accès dans la foulée.
        </p>
        <button className="bouton bouton-contour" onClick={() => void deconnecter()}>Me déconnecter</button>
      </div>
    )
  return (
    <>
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/seance/nouvelle" element={<NouvelleSeance />} />
        <Route path="/seance/:id" element={<Creneau />} />
        <Route path="/tournois" element={<Tournois />} />
        <Route path="/organigramme" element={<Organigramme />} />
        {moduleActif('vie_du_club') && (
          <>
            <Route path="/salon" element={<Salon />} />
            <Route path="/salon/:canal" element={<Salon />} />
            <Route path="/taches" element={<Taches />} />
            <Route path="/signaler" element={<Signaler />} />
            <Route path="/evenements" element={<Evenements />} />
            <Route path="/evenement/:id" element={<Evenement />} />
            <Route path="/entraide" element={<Entraide />} />
            <Route path="/bilan" element={<Bilan />} />
          </>
        )}
        {moduleActif('bureau') && (
          <>
            <Route path="/membres" element={<Membres />} />
          </>
        )}
        {moduleActif('plus') && (
          <>
            <Route path="/cours" element={<CoursPage />} />
            <Route path="/idees" element={<Idees />} />
          </>
        )}
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/club" element={<Club />} />
        <Route path="/parametres" element={<Parametres />} />
        <Route path="/installer" element={<Installer />} />
        <Route path="*" element={<Bientot titre="Page introuvable" />} />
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
