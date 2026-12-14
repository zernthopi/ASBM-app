import { useState } from 'react'
import EnTete from '../components/EnTete.tsx'
import { config } from '../lib/config.ts'
import { telechargerCsv } from '../lib/format.ts'
import { aujourdhuiParis } from '../lib/heures.ts'
import { supabase } from '../lib/supabase.ts'
import { useDonnees } from '../lib/useDonnees.ts'

interface Ligne { membre: string; taches: number; ouvertures: number; benevolats: number; total: number; minutes: number }
const heures = (mn: number) => (mn / 60).toLocaleString('fr-FR', { maximumFractionDigits: 1 })

function debutSaison(annee: number) {
  return `${annee}-${config.club.saison_debut}`
}

/** Bilan d'AG et de la mairie : temps bénévole et actions par membre pendant la saison (les membres peuvent rester anonymes). */
export default function Bilan() {
  const auj = aujourdhuiParis()
  const anneeCourante = auj.slice(5) >= config.club.saison_debut ? Number(auj.slice(0, 4)) : Number(auj.slice(0, 4)) - 1
  const [annee, setAnnee] = useState(anneeCourante)
  const { donnees, erreur } = useDonnees<Ligne[]>(() => supabase.rpc('bilan_ag', { p_debut: debutSaison(annee) }), [annee])
  const lignes = donnees ?? []
  const totaux = lignes.reduce((t, l) => ({ taches: t.taches + l.taches, ouvertures: t.ouvertures + l.ouvertures, benevolats: t.benevolats + l.benevolats, minutes: t.minutes + l.minutes }),
    { taches: 0, ouvertures: 0, benevolats: 0, minutes: 0 })
  const saison = `${annee}-${annee + 1}`

  return (
    <div className="ecran">
      <EnTete titre="Bilan d'AG" sousTitre={`Saison ${saison}`} retour="/club" />
      <main className="contenu">
        <div className="actions">
          <button className="petit-bouton" onClick={() => setAnnee(annee - 1)}>← {annee - 1}-{annee}</button>
          <button className="petit-bouton" disabled={annee >= anneeCourante} onClick={() => setAnnee(annee + 1)}>{annee + 1}-{annee + 2} →</button>
        </div>
        <div className="tuiles">
          <div className="tuile"><span className="chiffre">{heures(totaux.minutes)} h</span><span className="discret">de bénévolat (tâches + créneaux)</span></div>
          <div className="tuile"><span className="chiffre">{totaux.taches}</span><span className="discret">tâches faites</span></div>
          <div className="tuile"><span className="chiffre">{totaux.ouvertures}</span><span className="discret">ouvertures de salle</span></div>
          <div className="tuile"><span className="chiffre">{totaux.benevolats}</span><span className="discret">créneaux de bénévolat</span></div>
        </div>
        <p className="discret" style={{ margin: 0, fontSize: 13 }}>Heures : durées saisies à la fin des tâches et créneaux de bénévolat des évènements. Les ouvertures de salle sont comptées à part.</p>
        {erreur && <p className="erreur">{erreur}</p>}
        {donnees && lignes.length === 0 && <p className="vide">Rien d'enregistré pour cette saison.</p>}
        {lignes.length > 0 && (
          <>
            <table className="tableau">
              <thead><tr><th>Membre</th><th className="nombre">Tâches</th><th className="nombre">Clés</th><th className="nombre">Bénév.</th><th className="nombre">Heures</th><th className="nombre">Total</th></tr></thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i}><td>{l.membre}</td><td className="nombre">{l.taches}</td><td className="nombre">{l.ouvertures}</td><td className="nombre">{l.benevolats}</td><td className="nombre">{heures(l.minutes)}</td><td className="nombre"><b>{l.total}</b></td></tr>
                ))}
              </tbody>
            </table>
            <button className="bouton bouton-contour" onClick={() => telechargerCsv(`bilan-ag-${saison}.csv`,
              [['Membre', 'Tâches', 'Ouvertures', 'Bénévolats', 'Heures de bénévolat', 'Total actions'], ...lignes.map((l) => [l.membre, l.taches, l.ouvertures, l.benevolats, heures(l.minutes), l.total])])}>
              Exporter (tableur)
            </button>
          </>
        )}
      </main>
    </div>
  )
}
