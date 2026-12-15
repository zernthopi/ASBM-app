import { useId } from 'react'
import { couleurAffluence, type Fenetre, type Palier, type Tranche } from '../lib/affluence.ts'
import { enTexte } from '../lib/heures.ts'

interface Props {
  tranches: Tranche[]
  fenetre: Fenetre
  echelle: Palier[]
  officiel: { debut: number; fin: number }
  moi?: { a: number; d: number } | null
  /** Première arrivée / dernier départ d'un porteur de clé (salle ouverte / fermée) */
  cles?: { ouverture: number | null; fermeture: number | null; nomOuverture?: string | null; nomFermeture?: string | null }
  compact?: boolean
  resume: string
}

const r1 = (x: number) => Math.round(x * 10) / 10

/** Courbe d'affluence remplie d'un dégradé (échelle absolue commune à toutes les soirées). */
export default function CourbeAffluence({ tranches, fenetre, echelle, officiel, moi, cles, compact, resume }: Props) {
  const idGrad = useId().replace(/:/g, '')
  const W = 300
  const H = compact ? 56 : 110
  const HAUT = H - 6
  const duree = fenetre.t1 - fenetre.t0
  const n = tranches.length
  const max = Math.max(0, ...tranches.map((t) => t.tot))
  const yMax = Math.max(4, Math.ceil(max / 2) * 2)
  const x = (m: number) => r1(((m - fenetre.t0) / duree) * W)

  const pts = tranches.map((t, k) => [r1(((k + 0.5) / n) * W), r1(H - (t.tot / yMax) * HAUT)] as const)
  let courbe = ''
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1]!
    const [x1, y1] = pts[k]!
    const mx = r1((x0 + x1) / 2)
    courbe += ` C ${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`
  }
  const yDeb = pts[0]?.[1] ?? H
  const yFin = pts[pts.length - 1]?.[1] ?? H
  const xDeb = pts[0]?.[0] ?? 0
  const ligne = `M 0 ${yDeb} L ${xDeb} ${yDeb}${courbe} L ${W} ${yFin}`
  const aire = `M 0 ${H} L 0 ${yDeb} L ${xDeb} ${yDeb}${courbe} L ${W} ${yFin} L ${W} ${H} Z`
  const heures: number[] = []
  for (let h = fenetre.t0; h <= fenetre.t1; h += 60) heures.push(h)
  // n'afficher qu'une heure sur deux si la soirée est longue
  const etiquettes = heures.length > 7 ? heures.filter((_, i) => i % 2 === 0) : heures

  type Marque = { type: 'ouverture' | 'fermeture'; m: number; couleur: string; nom?: string | null }
  const marques: Marque[] = []
  if (!compact && cles) {
    if (cles.ouverture !== null) marques.push({ type: 'ouverture', m: cles.ouverture, couleur: '#1E8E4A', nom: cles.nomOuverture })
    if (cles.fermeture !== null) marques.push({ type: 'fermeture', m: cles.fermeture, couleur: '#C62828', nom: cles.nomFermeture })
  }
  const visibles = marques.filter((k) => k.m >= fenetre.t0 && k.m <= fenetre.t1)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {visibles.length > 0 && (
        <div style={{ position: 'relative', height: visibles.length > 1 ? 34 : 18, marginLeft: 30 }} aria-hidden="true">
          {visibles.map(({ type, m, couleur, nom }) => (
            <span key={type} className="marque-cle"
              style={{ left: `${(x(m) / W) * 100}%`, top: type === 'fermeture' && visibles.length > 1 ? 16 : 0, color: couleur, transform: `translateX(${x(m) / W > 0.85 ? '-100%' : x(m) / W < 0.15 ? '0' : '-50%'})` }}>
              🔑 {enTexte(m % 1440)}{nom ? ` ${nom}` : ''}
            </span>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6 }}>
        {!compact && (
          <div aria-hidden="true" className="axe-y" style={{ height: H }}>
            <span>{yMax}</span>
            <span>{yMax / 2}</span>
            <span>0</span>
          </div>
        )}
        <svg role="img" aria-label={resume} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }}>
          <defs>
            <linearGradient id={idGrad} x1="0" x2="1" y1="0" y2="0">
              {tranches.map((t, k) => (
                <stop key={k} offset={`${((k + 0.5) / n) * 100}%`} stopColor={couleurAffluence(t.tot, echelle)} />
              ))}
            </linearGradient>
          </defs>
          {!compact && <path d={`M 0 0.5 H ${W} M 0 ${H / 2} H ${W} M 0 ${H - 0.5} H ${W}`} stroke="#E1EBF3" strokeWidth="1" fill="none" />}
          <path d={aire} fill={`url(#${idGrad})`} />
          <path d={ligne} stroke="#0B1D3A" strokeWidth={compact ? 1.5 : 2} strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
          <path
            d={`M ${x(officiel.debut)} 0 V ${H} M ${x(officiel.fin)} 0 V ${H}`}
            stroke="#3F5470" strokeWidth="1" strokeDasharray="3 3" fill="none" vectorEffect="non-scaling-stroke"
          />
          {visibles.map(({ type, m, couleur }) => (
            <path key={type} data-cle={type} d={`M ${x(m)} 0 V ${H}`} stroke={couleur} strokeWidth="2.5"
              strokeDasharray={type === 'ouverture' ? '5 3' : undefined} fill="none" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
      {moi && !compact && (
        <div style={{ position: 'relative', height: visibles.length > 1 ? 34 : 18, marginLeft: 30 }} aria-hidden="true">
          <div style={{ position: 'absolute', top: 2, height: 4, left: `${(x(moi.a) / W) * 100}%`, width: `${((x(moi.d) - x(moi.a)) / W) * 100}%`, background: 'var(--marine)', borderRadius: 2 }} />
          <span style={{ position: 'absolute', top: 7, left: `${(x(moi.a) / W) * 100}%`, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>toi</span>
        </div>
      )}
      <div aria-hidden="true" className="axe-x" style={{ marginLeft: compact ? 0 : 30 }}>
        {etiquettes.map((h) => (
          <span key={h}>{enTexte(h % 1440).replace(/ \d+$/, '')}</span>
        ))}
      </div>
    </div>
  )
}
