import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { aujourdhuiParis, enMinutes, enTexte } from '../lib/heures.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Cours { id: number; titre: string; niveau: string; description: string | null; date: string; debut: string; fin: string; places: number; animateur: string | null; annule: boolean }
const NIVEAUX: Record<string, string> = { debutant: 'Débutant', intermediaire: 'Intermédiaire', confirme: 'Confirmé' }
const h = (t: string) => enTexte(enMinutes(t.slice(0, 5)))

/** Cours techniques : inscription dans la limite des places. */
export default function CoursPage() {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const cours = useDonnees<Cours[]>(() => supabase.from('cours').select('*').gte('date', aujourdhuiParis()).order('date').order('debut'))
  const inscrits = useDonnees<{ cours_id: number; membre_id: string }[]>(() => supabase.from('inscriptions_cours').select('cours_id, membre_id'))
  const [creation, setCreation] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const de = (id: number) => (inscrits.donnees ?? []).filter((i) => i.cours_id === id)
  const sInscrire = async (c: Cours, oui: boolean) => {
    const ok = oui
      ? await tenter(() => supabase.from('inscriptions_cours').insert({ cours_id: c.id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('inscriptions_cours').delete().match({ cours_id: c.id, membre_id: membre!.id }), setErreur)
    if (ok) await inscrits.recharger()
  }
  return (
    <div className="ecran">
      <EnTete titre="Cours" sousTitre="Techniques et tactique, par niveau" retour="/club" />
      <main className="contenu">
        {peut('cours.creer') && !creation && <button className="bouton bouton-contour" onClick={() => setCreation(true)}>+ Nouveau cours</button>}
        {creation && <NouveauCours fermer={() => setCreation(false)} apres={async () => { await cours.recharger(); setCreation(false) }} />}
        {(erreur ?? cours.erreur) && <p className="erreur" role="alert">{erreur ?? cours.erreur}</p>}
        {cours.donnees?.length === 0 && <p className="vide">Aucun cours programmé.</p>}
        <div className="liste">
          {cours.donnees?.map((c) => {
            const qui = de(c.id)
            const moi = qui.some((i) => i.membre_id === membre?.id)
            const complet = qui.length >= c.places
            return (
              <article key={c.id} className="ligne">
                <div className="ligne-haut">
                  <span className="dsp" style={{ fontSize: 18 }}>{dateCourte(c.date)}</span>
                  <span className="titre">{c.titre}</span>
                  <span className="etiquette">{NIVEAUX[c.niveau] ?? c.niveau}</span>
                </div>
                <span className="discret">{c.annule ? 'Annulé · ' : ''}{h(c.debut)} – {h(c.fin)}{c.animateur ? ` · avec ${nom(c.animateur, membre?.id)}` : ''} · {qui.length}/{c.places} places</span>
                {c.description && <span>{c.description}</span>}
                {!c.annule && peut('cours.inscrire') && (
                  <div className="actions">
                    <button className={`petit-bouton${moi ? '' : ' plein'}`} disabled={!moi && complet} onClick={() => sInscrire(c, !moi)}>
                      {moi ? 'Me désinscrire' : complet ? 'Complet' : 'Je m’inscris'}
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
        {!peut('cours.inscrire') && <p className="discret">Les cours sont ouverts aux membres du club.</p>}
      </main>
    </div>
  )
}

function NouveauCours({ fermer, apres }: { fermer: () => void; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [titre, setTitre] = useState('')
  const [niveau, setNiveau] = useState(config.cours.niveaux[0]!)
  const [date, setDate] = useState(aujourdhuiParis())
  const [debut, setDebut] = useState('18:00')
  const [fin, setFin] = useState('19:00')
  const [places, setPlaces] = useState(String(config.cours.places_par_defaut))
  const [description, setDescription] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  async function creer(e: FormEvent) {
    e.preventDefault()
    if (await tenter(() => supabase.from('cours').insert({ titre: titre.trim(), niveau, date, debut, fin, places: Number(places),
      description: description.trim() || null, animateur: membre?.id, cree_par: membre?.id }), setErreur)) await apres()
  }
  return (
    <form className="section formulaire" onSubmit={creer}>
      <h2 className="dsp">Nouveau cours</h2>
      <input className="champ" required maxLength={120} placeholder="Ex. la pissette, le tir en snake" aria-label="Titre" value={titre} onChange={(e) => setTitre(e.target.value)} />
      <div className="deux-colonnes">
        <select className="champ" aria-label="Niveau" value={niveau} onChange={(e) => setNiveau(e.target.value)}>
          {config.cours.niveaux.map((n) => <option key={n} value={n}>{NIVEAUX[n] ?? n}</option>)}
        </select>
        <input className="champ" type="number" min={1} aria-label="Places" value={places} onChange={(e) => setPlaces(e.target.value)} />
        <input className="champ" type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="deux-colonnes">
          <input className="champ" type="time" step={900} aria-label="Début" value={debut} onChange={(e) => setDebut(e.target.value)} />
          <input className="champ" type="time" step={900} aria-label="Fin" value={fin} onChange={(e) => setFin(e.target.value)} />
        </div>
      </div>
      <textarea className="champ" maxLength={1000} placeholder="Contenu du cours" aria-label="Contenu" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Créer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
