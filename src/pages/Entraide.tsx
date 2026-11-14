import Annonces from '../components/Annonces.tsx'
import EnTete from '../components/EnTete.tsx'

/** Entraide : trouver un partenaire d'entraînement, partager une voiture pour venir au club. */
export default function Entraide() {
  return (
    <div className="ecran">
      <EnTete titre="Entraide" sousTitre="Partenaires d'entraînement et covoiturage" retour="/club" />
      <main className="contenu">
        <Annonces types={['partenaire', 'covoiturage']} />
      </main>
    </div>
  )
}
