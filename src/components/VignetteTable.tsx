import tables from '../data/tables.json'
import { libelleTable } from '../lib/competitions.ts'

type Marque = { image?: string; texte?: string; illustration?: boolean; modele?: string }
const DIMS = { filtre: [36, 27], liste: [72, 54] } as const

/** Vignette de la table d'une marque (comme sur le site du club) : visuel, mot (« MULTI ») ou illustration générique.
 *  Décorative : le nom de la table est toujours écrit à côté. */
export default function VignetteTable({ nom, taille = 'liste' }: { nom: string | null | undefined; taille?: keyof typeof DIMS }) {
  const m = ((tables.marques as Record<string, Marque>)[nom || ''] ?? (tables.defaut as Marque))
  const [l, h] = DIMS[taille]
  const titre = `Table ${libelleTable(nom || '')}${m.modele && m.modele !== nom ? ` ${m.modele}` : ''}`
  if (m.texte)
    return <span className={`vignette-table vignette-${taille} vignette-texte`} aria-hidden="true" title={titre}><span>{m.texte}</span></span>
  return (
    <span className={`vignette-table vignette-${taille}${m.illustration ? ' vignette-illustration' : ''}`} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}${m.image}`} width={l} height={h} alt="" title={titre} loading="lazy" decoding="async" />
    </span>
  )
}
