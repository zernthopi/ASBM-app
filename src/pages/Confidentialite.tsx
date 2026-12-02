import EnTete from '../components/EnTete.tsx'
import { config } from '../lib/config.ts'

/** Mention d'information (RGPD), alimentée par asbm.config.yaml */
export default function Confidentialite() {
  const c = config.rgpd.conservation
  return (
    <div className="ecran">
      <EnTete titre="Tes données" sousTitre="Ce que l'appli garde, et pourquoi" retour="/club" />
      <main className="contenu">
        <section className="carte" style={{ lineHeight: 1.5 }}>
          <p><b>Responsable :</b> {config.rgpd.responsable}, {config.club.nom}. Contact : {config.club.email_contact}.</p>
          <p><b>Pourquoi :</b> organiser la vie du club (soirées et clés de la salle, tâches, salon, évènements), suivre les adhésions et la trésorerie de l'association.</p>
          <p><b>Quoi :</b> prénom, nom, identifiant de connexion, accréditation, présences annoncées, messages, tâches, signalements et leurs photos, adhésions et versements. Aucune donnée bancaire : rien ne se paie dans l'appli.</p>
          <p><b>Qui y a accès :</b> les membres voient les prénoms, noms, présences et messages des canaux ouverts ; seuls le bureau et le trésorier voient les adhésions et l'argent. Les données sont hébergées dans l'Union européenne (Paris).</p>
          <p><b>Combien de temps :</b> {c.membre_apres_fin_adhesion_ans} ans après la fin de l'adhésion ; {c.invite_sans_adhesion_mois} mois pour un invité sans adhésion ;
            présences détaillées {c.presences_mois} mois (ensuite seulement des chiffres anonymes) ; messages {config.salon.messages_conserves_jours} jours ;
            photos de signalements {c.photos_signalements_mois} mois ; pièces comptables {c.pieces_comptables_ans} ans (obligation légale, sous forme anonymisée si tu pars).</p>
          <p><b>Tes droits :</b> accès, rectification, effacement, portabilité, opposition. Depuis l'écran Club : « Télécharger mes données » et « Supprimer mon compte ».
            Pour le reste, écris au bureau : réponse sous un mois. Tu peux aussi saisir la CNIL (cnil.fr).</p>
          {config.rgpd.bilan_ag_masquable && <p><b>Bilan d'AG :</b> tu peux demander à ne pas y apparaître nommément (écran Club).</p>}
        </section>
      </main>
    </div>
  )
}
