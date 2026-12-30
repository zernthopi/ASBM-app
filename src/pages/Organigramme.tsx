import EnTete from '../components/EnTete.tsx'
import { config } from '../lib/config.ts'
import { aujourdhuiParis } from '../lib/heures.ts'
import { libelleLicence } from '../lib/licence.ts'
import { nomAffiche } from '../lib/noms.ts'
import { supabase } from '../lib/supabase.ts'
import { useDonnees } from '../lib/useDonnees.ts'

interface Fiche { id: string; prenom: string; nom: string; role: string; type_licence: string | null; fin_adhesion: string | null }

const libelleRole = (r: string) => (config.roles as Record<string, { libelle: string }>)[r]?.libelle ?? r
/** Ordre des licences : compétition, loisir, découverte, adhésion salle, essai */
const ORDRE_LICENCES = [...[...config.tarifs.licences].map((l) => l.id).reverse(), 'salle', 'essai']
const tri = (a: Fiche, b: Fiche) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr')

/** Organigramme : statuts du club (président, bureau, informatique, clés) puis licenciés de la saison par type de licence. */
export default function Organigramme() {
  const { donnees, erreur } = useDonnees<Fiche[]>(
    () => supabase.from('membres').select('id, prenom, nom, role, type_licence, fin_adhesion').eq('actif', true).order('prenom'),
  )
  const auj = aujourdhuiParis()
  const membres = donnees ?? []
  const enCours = (m: Fiche) => !!m.type_licence && !(m.fin_adhesion && m.fin_adhesion < auj)
  const statuts = (config.acces.statuts as string[]).map((r) => ({ r, gens: membres.filter((m) => m.role === r).sort(tri) })).filter((g) => g.gens.length)
  const parLicence = ORDRE_LICENCES.map((t) => ({ t, gens: membres.filter((m) => enCours(m) && m.type_licence === t).sort(tri) })).filter((g) => g.gens.length)
  const licencies = parLicence.filter((g) => g.t !== 'essai').reduce((n, g) => n + g.gens.length, 0)

  return (
    <div className="ecran">
      <EnTete titre="Organigramme" sousTitre={`${config.club.nom_court} · saison en cours`} retour="/club" />
      <main className="contenu">
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {!donnees && !erreur && <p className="discret">Chargement…</p>}
        {donnees && (
          <>
            <section className="organigramme" aria-label="Statuts">
              {statuts.map(({ r, gens }) => (
                <div key={r} className={`orga-niveau orga-${r}`}>
                  <h2 className="dsp">{libelleRole(r)}{gens.length > 1 ? ` · ${gens.length}` : ''}</h2>
                  <ul className="orga-gens">
                    {gens.map((m) => (
                      <li key={m.id} className="orga-carte">
                        <span className="orga-nom">{nomAffiche(m)}</span>
                        <span className={`orga-licence lic-${m.type_licence ?? 'aucune'}`}>{enCours(m) ? libelleLicence(m.type_licence) : 'Licence à renouveler'}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
            <h2 className="titre-semaine dsp">Licenciés · {licencies}</h2>
            {parLicence.map(({ t, gens }) => (
              <section key={t} className="section orga-licences">
                <h3 className="dsp">{libelleLicence(t)} · {gens.length}</h3>
                <ul className="orga-liste">
                  {gens.map((m) => (
                    <li key={m.id}>
                      <span>{nomAffiche(m)}</span>
                      {(config.acces.statuts as string[]).includes(m.role) && <span className="etiquette sombre">{libelleRole(m.role)}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {parLicence.length === 0 && <p className="vide">Aucune licence validée pour cette saison pour l’instant.</p>}
          </>
        )}
      </main>
    </div>
  )
}
