import { createContext, useContext, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import VignetteTable from '../components/VignetteTable.tsx'
import tablesInfo from '../data/tables.json'
import {
  classeCategorie, drapeau, GROUPES_FFBF, libelleCategorie, libelleTable, marquesPresentes, nomPays, parMois, place, plageDates,
  slugTable, urlLogo, useCompetitions, type Competitions, type Joueur, type Podium, type TournoiFfbf, type TournoiItsf,
} from '../lib/competitions.ts'
import { config } from '../lib/config.ts'
import { aujourdhuiParis } from '../lib/heures.ts'

type Onglet = 'club' | 'ffbf' | 'itsf' | 'resultats'
const ONGLETS: [Onglet, string][] = [['club', 'Club'], ['ffbf', 'FFBF'], ['itsf', 'ITSF'], ['resultats', 'Résultats']]

/** Tous les tournois : calendriers du club, FFBF et ITSF, résultats, avec les mêmes filtres que le site du club. */
export default function Tournois() {
  const [params, setParams] = useSearchParams()
  const onglet = (ONGLETS.some(([o]) => o === params.get('onglet')) ? params.get('onglet') : 'ffbf') as Onglet
  const { donnees, erreur } = useCompetitions()
  const majLe = donnees?.maj ? new Date(donnees.maj).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }) : null
  return (
    <div className="ecran">
      <EnTete titre="Tous les tournois" sousTitre="Calendriers FFBF et ITSF, résultats des joueurs du club" retour="/agenda" />
      <main className="contenu">
        <div role="tablist" aria-label="Tournois" className="choix">
          {ONGLETS.map(([id, libelle]) => (
            <button key={id} type="button" role="tab" aria-selected={onglet === id} aria-pressed={onglet === id}
              onClick={() => setParams({ onglet: id }, { replace: true })}>{libelle}</button>
          ))}
        </div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {!donnees && !erreur && <p className="discret">Chargement…</p>}
        <Logos.Provider value={donnees?.logos ?? {}}>
          {donnees && onglet === 'club' && <OngletClub d={donnees} />}
          {donnees && onglet === 'ffbf' && <OngletFfbf d={donnees} />}
          {donnees && onglet === 'itsf' && <OngletItsf d={donnees} />}
          {donnees && onglet === 'resultats' && <OngletResultats d={donnees} />}
        </Logos.Provider>
        {donnees && (
          <p className="discret" style={{ fontSize: 12, margin: 0 }}>
            Mise à jour {majLe ? `du ${majLe}` : 'quotidienne'} · sources : <a href={donnees.sources.ffbf} target="_blank" rel="noopener">FFBF (Coral)</a> et{' '}
            <a href={donnees.sources.itsf} target="_blank" rel="noopener">ITSF</a>. L’inscription aux tournois se fait sur Coral.
            <span className="credit-tables" style={{ display: 'block' }}>{tablesInfo.credit}</span>
          </p>
        )}
      </main>
    </div>
  )
}

// ---------------------------------------------------------------- filtres (boutons, comme sur le site)

function Filtres({ titre, valeur, options, onChange }: {
  titre: string; valeur: string; options: { id: string; libelle: string; nombre?: number; table?: string }[]; onChange: (v: string) => void
}) {
  return (
    <div className="filtres" role="group" aria-label={titre}>
      <span className="filtres-etiquette">{titre}</span>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={valeur === o.id} onClick={() => onChange(o.id)} className={o.table ? 'avec-vignette' : undefined}>
          {o.table && <VignetteTable nom={o.table} taille="filtre" />}{o.libelle}{o.nombre !== undefined && <span className="nums"> ({o.nombre})</span>}
        </button>
      ))}
    </div>
  )
}

const optionsTables = (liste: { table: string }[]) => [
  { id: 'tous', libelle: 'Toutes' },
  ...marquesPresentes(liste).map((m) => ({ id: m.slug, libelle: libelleTable(m.nom), nombre: m.nombre, table: m.nom })),
]

const Logos = createContext<Record<string, string>>({})

/** Catégorie sur une ligne : logo officiel ITSF s'il existe, sinon pastille de couleur */
function Pastille({ categorie }: { categorie: string }) {
  const logo = urlLogo(useContext(Logos)[categorie])
  const [echec, setEchec] = useState(false)
  if (logo && !echec)
    return <img className="logo-categorie" src={logo} alt={libelleCategorie(categorie)} title={categorie} height={24} loading="lazy" onError={() => setEchec(true)} />
  return <span className={`pastille-cat cat-${classeCategorie(categorie)}`}>{libelleCategorie(categorie)}</span>
}

function CarteTournoi({ t, club, extra, sansTable }: { t: TournoiFfbf | TournoiItsf; club?: boolean; extra?: string; sansTable?: boolean }) {
  return (
    <li className={`tournoi${club ? ' tournoi-club' : ''}`}>
      <div className="tournoi-corps">
        <div className="tournoi-gauche">
          <VignetteTable nom={t.table || 'Other'} />
          {'info' in t && t.info && <a className="lien-info" href={t.info} target="_blank" rel="noopener">Dossier d’info</a>}
        </div>
        <div className="tournoi-texte">
          <div className="tournoi-haut">
            <span className="tournoi-date">{plageDates(t.debut, t.fin)}</span>
            <Pastille categorie={t.categorie} />
          </div>
          <span className="tournoi-nom">{t.lien ? <a href={t.lien} target="_blank" rel="noopener">{t.nom}</a> : t.nom}</span>
          <span className="discret">
            {drapeau(t.pays)} {[t.ville, t.pays !== 'FR' ? nomPays(t.pays) : ''].filter(Boolean).join(', ') || nomPays(t.pays)}
            {sansTable ? '' : ` · table ${libelleTable(t.table)}`}{extra ? ` · ${extra}` : ''}
          </span>
        </div>
      </div>
    </li>
  )
}

function ListeParMois<T extends { debut: string; code: string }>({ liste, rendu, vide }: { liste: T[]; rendu: (t: T) => JSX.Element; vide: string }) {
  if (!liste.length) return <p className="vide">{vide}</p>
  return (
    <>
      {parMois(liste).map((g) => (
        <section key={g.mois} className="mois-tournois">
          <h2 className="titre-semaine dsp">{g.mois}</h2>
          <ul className="liste-tournois">{g.tournois.map(rendu)}</ul>
        </section>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- onglets

function OngletClub({ d }: { d: Competitions }) {
  const auj = aujourdhuiParis()
  const sigle = config.competitions.sigle_ffbf
  const duClub = (d.ffbf?.calendrier ?? []).filter((t) => t.organisateur.sigle === sigle)
  const aVenir = duClub.filter((t) => t.statut !== 'finished' && t.fin >= auj)
  const joues = duClub.filter((t) => !(t.statut !== 'finished' && t.fin >= auj)).reverse()
  return (
    <>
      <Link to="/evenements" className="lien-carte">
        <span>Qui y va du club ?<span className="discret" style={{ display: 'block', fontWeight: 400 }}>Partenaires, covoiturage, bénévoles (interne au club)</span></span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </Link>
      <h2 className="titre-semaine dsp">Organisés par l’{config.club.nom_court}</h2>
      {aVenir.length ? <ul className="liste-tournois">{aVenir.map((t) => <CarteTournoi key={t.code} t={t} club sansTable />)}</ul>
        : <p className="vide">Aucun tournoi du club au calendrier FFBF pour l’instant.</p>}
      {joues.length > 0 && (
        <>
          <h2 className="titre-semaine dsp">Déjà joués cette saison</h2>
          <ul className="liste-tournois">{joues.map((t) => <CarteTournoi key={t.code} t={t} club sansTable />)}</ul>
        </>
      )}
    </>
  )
}

function OngletFfbf({ d }: { d: Competitions }) {
  const auj = aujourdhuiParis()
  const { region_ffbf, libelle_region, sigle_ffbf } = config.competitions
  const aVenir = (d.ffbf?.calendrier ?? []).filter((t) => t.statut !== 'finished' && t.fin >= auj)
  const [type, setType] = useState('tous')
  const [zone, setZone] = useState('tous')
  const [table, setTable] = useState('tous')
  const visibles = aVenir.filter((t) => (type === 'tous' || t.groupe === type) && (zone === 'tous' || t.codeRegion === zone)
    && (table === 'tous' || slugTable(t.table) === table))
  return (
    <>
      <div className="barre-filtres">
        <Filtres titre="Type" valeur={type} onChange={setType}
          options={[{ id: 'tous', libelle: 'Tous', nombre: aVenir.length }, ...GROUPES_FFBF.map((g) => ({ id: g.id, libelle: g.libelle, nombre: aVenir.filter((t) => t.groupe === g.id).length }))]} />
        <Filtres titre="Zone" valeur={zone} onChange={setZone}
          options={[{ id: 'tous', libelle: 'Toute la France' }, { id: region_ffbf, libelle: `Région ${libelle_region}`, nombre: aVenir.filter((t) => t.codeRegion === region_ffbf).length }]} />
        <Filtres titre="Table" valeur={table} onChange={setTable} options={optionsTables(aVenir)} />
      </div>
      <p className="sr-only" aria-live="polite">{visibles.length} tournoi{visibles.length > 1 ? 's' : ''}</p>
      <ListeParMois liste={visibles} vide="Aucun tournoi ne correspond à ces filtres pour le moment."
        rendu={(t) => <CarteTournoi key={t.code} t={t} club={t.organisateur.sigle === sigle_ffbf} sansTable extra={t.codeRegion === region_ffbf ? libelle_region : t.region} />} />
    </>
  )
}

function OngletItsf({ d }: { d: Competitions }) {
  const cal = d.itsf?.calendrier ?? []
  const [pays, setPays] = useState('tous')
  const [table, setTable] = useState('tous')
  const visibles = cal.filter((t) => (pays === 'tous' || t.pays === pays) && (table === 'tous' || slugTable(t.table) === table))
  return (
    <>
      <div className="barre-filtres">
        <Filtres titre="Pays" valeur={pays} onChange={setPays}
          options={[{ id: 'tous', libelle: 'Tous', nombre: cal.length }, { id: 'FR', libelle: 'En France', nombre: cal.filter((t) => t.pays === 'FR').length }]} />
        <Filtres titre="Table" valeur={table} onChange={setTable} options={optionsTables(cal)} />
      </div>
      <p className="sr-only" aria-live="polite">{visibles.length} tournoi{visibles.length > 1 ? 's' : ''}</p>
      <ListeParMois liste={visibles} vide="Aucun tournoi ne correspond à ce filtre pour le moment." rendu={(t) => <CarteTournoi key={t.code} t={t} />} />
    </>
  )
}

function NomsJoueurs({ joueurs, club }: { joueurs: Joueur[]; club: Set<string> }) {
  return (
    <>
      {joueurs.map((j, i) => (
        <span key={i}>
          {i > 0 && ' / '}
          <span className={club.has(j[3]) ? 'joueur-club' : undefined}>{drapeau(j[2])} {`${j[0]} ${j[1]}`.trim() || nomPays(j[2])}</span>
        </span>
      ))}
    </>
  )
}

function OngletResultats({ d }: { d: Competitions }) {
  const [source, setSource] = useState('tous')
  const [table, setTable] = useState('tous')
  const codesClub = new Set((d.club?.joueurs ?? []).map((j) => j.code))
  // ITSF et FFBF fusionnés : un tournoi peut compter pour les deux circuits
  const fusion = new Map<string, { t: TournoiItsf & { epreuves: Podium[] }; sources: string[] }>()
  for (const t of d.itsf?.resultats ?? []) fusion.set(t.code, { t, sources: ['itsf'] })
  for (const t of d.ffbf?.resultats ?? []) {
    const deja = fusion.get(t.code)
    if (deja) deja.sources.push('ffbf')
    else fusion.set(t.code, { t, sources: ['ffbf'] })
  }
  const resultats = [...fusion.values()].sort((a, b) => b.t.fin.localeCompare(a.t.fin))
  const club = d.club?.resultats ?? []
  const okTable = (t: { table: string }) => table === 'tous' || slugTable(t.table) === table
  const podiums = source === 'club' ? [] : resultats.filter((r) => (source === 'tous' || r.sources.includes(source)) && okTable(r.t))
  const duClub = source === 'tous' || source === 'club' ? club.filter(okTable) : []
  const classements = club.flatMap((t) => t.epreuves.flatMap((e) => e.classements))
  return (
    <>
      <div className="barre-filtres">
        <Filtres titre="Source" valeur={source} onChange={setSource}
          options={[{ id: 'tous', libelle: 'Tous' }, { id: 'itsf', libelle: 'ITSF' }, { id: 'ffbf', libelle: 'FFBF' }, { id: 'club', libelle: 'Joueurs du club' }]} />
        <Filtres titre="Table" valeur={table} onChange={setTable} options={optionsTables([...resultats.map((r) => r.t), ...club])} />
      </div>
      {duClub.length > 0 && (
        <section className="section">
          <h2 className="dsp">Les joueurs de l’{config.club.nom_court} en compétition</h2>
          <div className="tuiles">
            <div className="tuile"><span className="chiffre">{classements.filter((c) => c.rang === 1).length}</span><span className="discret">victoires</span></div>
            <div className="tuile"><span className="chiffre">{classements.filter((c) => c.rang <= 3).length}</span><span className="discret">podiums</span></div>
          </div>
          {duClub.map((t) => (
            <article key={t.code} className="resultat resultat-club">
              <div className="tournoi-haut">
                <span className="tournoi-date">{plageDates(t.debut, t.fin)}</span>
                {t.categorie && <Pastille categorie={t.categorie} />}
              </div>
              <span className="tournoi-nom"><a href={t.lien} target="_blank" rel="noopener">{t.nom}</a></span>
              <span className="discret" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <VignetteTable nom={t.table || 'Other'} taille="filtre" />{drapeau(t.pays)} {t.ville || nomPays(t.pays)} · table {libelleTable(t.table)}
              </span>
              {t.epreuves.map((e) => (
                <div key={e.nom} className="epreuve">
                  <span className="epreuve-nom">{e.nom}{e.equipes ? <span className="discret"> · {e.equipes} équipes</span> : null}</span>
                  {e.classements.map((c, i) => (
                    <span key={i} className={`rang${c.rang <= 3 ? ' podium' : ''}`}><b>{place(c.rang)}</b> <NomsJoueurs joueurs={c.joueurs} club={codesClub} /></span>
                  ))}
                </div>
              ))}
            </article>
          ))}
        </section>
      )}
      {source === 'club' && duClub.length === 0 && <p className="vide">Aucun résultat récent pour les joueurs du club.</p>}
      {podiums.length > 0 && <h2 className="titre-semaine dsp">Podiums des derniers tournois</h2>}
      {podiums.map(({ t, sources }) => (
        <article key={t.code} className="resultat">
          <div className="tournoi-haut">
            <span className="tournoi-date">{plageDates(t.debut, t.fin)}</span>
            <Pastille categorie={t.categorie} />
          </div>
          <span className="tournoi-nom"><a href={t.lien} target="_blank" rel="noopener">{t.nom}</a></span>
          <span className="discret" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <VignetteTable nom={t.table || 'Other'} taille="filtre" />
            {drapeau(t.pays)} {t.ville || nomPays(t.pays)} · table {libelleTable(t.table)} · {sources.map((s) => s.toUpperCase()).join(' + ')}
          </span>
          {t.epreuves.map((e) => (
            <div key={e.nom} className="epreuve">
              <span className="epreuve-nom">{e.nom}</span>
              {e.podium.map((p, i) => <span key={i} className="rang podium"><b>{place(p.rang)}</b> <NomsJoueurs joueurs={p.joueurs} club={codesClub} /></span>)}
            </div>
          ))}
        </article>
      ))}
    </>
  )
}
