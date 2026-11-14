interface Props {
  titre: string
  valeur: number // minutes depuis minuit
  min: number
  max: number
  pas: number
  onChange: (minutes: number) => void
}

const deux = (n: number) => String(n).padStart(2, '0')

function Fleche({ haut }: { haut: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={haut ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
    </svg>
  )
}

/** Horloge à deux tambours (heures / quarts d'heure), bornée entre min et max. */
export default function Horloge({ titre, valeur, min, max, pas, onChange }: Props) {
  const bouger = (delta: number) => onChange(Math.max(min, Math.min(max, valeur + delta)))
  const h = Math.floor(valeur / 60)
  const m = valeur % 60
  return (
    <div role="group" aria-label={`${titre} ${h} h ${deux(m)}`} className="horloge">
      <span className="horloge-titre">{titre}</span>
      <div className="horloge-tambours">
        <div className="tambour">
          <button type="button" aria-label={`${titre} : une heure plus tard`} onClick={() => bouger(60)} disabled={valeur + 60 > max}><Fleche haut /></button>
          <span className="dsp chiffres" aria-hidden="true">{deux(h)}</span>
          <button type="button" aria-label={`${titre} : une heure plus tôt`} onClick={() => bouger(-60)} disabled={valeur - 60 < min}><Fleche haut={false} /></button>
        </div>
        <span className="dsp" aria-hidden="true" style={{ fontSize: 30 }}>:</span>
        <div className="tambour">
          <button type="button" aria-label={`${titre} : ${pas} minutes plus tard`} onClick={() => bouger(pas)} disabled={valeur + pas > max}><Fleche haut /></button>
          <span className="dsp chiffres" aria-hidden="true">{deux(m)}</span>
          <button type="button" aria-label={`${titre} : ${pas} minutes plus tôt`} onClick={() => bouger(-pas)} disabled={valeur - pas < min}><Fleche haut={false} /></button>
        </div>
      </div>
    </div>
  )
}
