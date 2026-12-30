import { Link } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import { config, moduleActif } from '../lib/config.ts'
import { useSession } from '../lib/session.tsx'

function Lien({ to, titre, detail }: { to: string; titre: string; detail?: string }) {
  return (
    <Link to={to} className="lien-carte">
      <span>{titre}{detail && <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{detail}</span>}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  )
}

const FLECHE = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>

function Externe({ href, titre, detail }: { href: string; titre: string; detail?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="lien-carte">
      <span>{titre}{detail && <span className="discret" style={{ display: 'block', fontWeight: 400 }}>{detail}</span>}</span>
      {FLECHE}
    </a>
  )
}

/** Pictogrammes génériques (mêmes que la page « Nos réseaux » du site), pas les logos des marques */
const PICTOS: Record<string, JSX.Element> = {
  site: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></>,
  bulle: <><path d="M4 5h16v11H10l-5 4v-4H4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  photo: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7l1.5-3h5L16 7" /><circle cx="12" cy="13.5" r="3.5" /></>,
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></>,
}
function Picto({ nom }: { nom: string }) {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PICTOS[nom]}</svg>
}

/** Club : la vie du club (tournois, cours, entraide, signalements, idées) et la gestion des membres. */
export default function Club() {
  const { peut } = useSession()
  return (
    <div className="ecran">
      <EnTete titre="Club" sousTitre={config.club.nom} />
      <div className="contenu">
        {moduleActif('vie_du_club') && (
          <>
            <Lien to="/organigramme" titre="Organigramme" detail="Bureau, clés et licenciés de la saison" />
            <Lien to="/tournois" titre="Tous les tournois et résultats" detail="Calendriers FFBF et ITSF, résultats des joueurs du club" />
            <Lien to="/evenements" titre="Tournois et évènements du club" detail="Qui y va, partenaires, covoiturage, bénévoles" />
            <Lien to="/entraide" titre="Entraide" detail="Partenaires d'entraînement et covoiturage" />
            {peut('signalements.creer') && <Lien to="/signaler" titre="Signaler un problème" detail="Table abîmée, matériel…" />}
          </>
        )}
        {moduleActif('plus') && (
          <>
            <Lien to="/cours" titre="Cours techniques" detail="Aussi visibles dans l'agenda" />
            <Lien to="/idees" titre="Boîte à idées" />
          </>
        )}
        <h2 className="titre-semaine dsp">L’{config.club.nom_court} en ligne</h2>
        <ul className="reseaux">
          <li>
            <a href={config.club.site_web} target="_blank" rel="noopener" className="reseau" title={config.club.site_web}>
              <span className="reseau-rond"><Picto nom="site" /></span>
              <span className="reseau-nom">Site</span>
            </a>
          </li>
          {config.club.reseaux.map((r) => (
            <li key={r.nom}>
              <a href={r.lien} target="_blank" rel="noopener" className="reseau" title={`${r.nom} · ${r.compte}`}>
                <span className={`reseau-rond${'image' in r && r.image ? ' avec-image' : ''}`}>
                  {'image' in r && r.image ? <img src={`${import.meta.env.BASE_URL}${r.image}`} alt="" width={60} height={60} /> : <Picto nom={r.icone} />}
                </span>
                <span className="reseau-nom">{r.nom}</span>
              </a>
            </li>
          ))}
        </ul>
        <h2 className="titre-semaine dsp">FFBF</h2>
        <Externe href={config.club.ffbf} titre="Site de la FFBF" detail="Fédération française de baby-foot : licences, règlements, actualités" />
        <Externe href={config.club.ffbf_appli} titre="L’appli de la FFBF" detail={config.club.ffbf_appli.replace(/^https?:\/\/|\/$/g, '')} />
        <h2 className="titre-semaine dsp">Coral · ITSF</h2>
        <Externe href={config.club.coral} titre="Coral" detail="Tournois FFBF et ITSF : inscriptions, résultats, classements" />
        <a href={config.club.coral_iphone} target="_blank" rel="noopener" className="discret" style={{ textAlign: 'right', fontSize: 13 }}>Coral sur iPhone (App Store) →</a>
        <Externe href={config.club.regles_itsf} titre="Règles officielles ITSF" detail="Dernière version, sur le site de la fédération internationale" />
        {(peut('membres.inviter') || (peut('bilan_ag.voir') && moduleActif('vie_du_club'))) && <h2 className="titre-semaine dsp">Gestion</h2>}
        {peut('membres.inviter') && <Lien to="/membres" titre="Membres et accès" detail="Comptes, codes, accréditations, licences" />}
        {peut('bilan_ag.voir') && moduleActif('vie_du_club') && <Lien to="/bilan" titre="Bilan d'AG" detail="Tâches, clés et heures de bénévolat" />}
      </div>
    </div>
  )
}
