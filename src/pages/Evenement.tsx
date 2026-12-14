import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import Annonces from '../components/Annonces.tsx'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { dateLongue, enMinutes, enTexte } from '../lib/heures.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'
import { TYPES_EVT, type Evenement as Evt } from './Evenements.tsx'

interface Creneau { id: number; libelle: string; debut: string; fin: string; places: number }
interface Benevolat { creneau_id: number; membre_id: string }
interface Inscription { membre_id: string }

const h = (t: string) => enTexte(enMinutes(t.slice(0, 5)))

/** Détail d'un évènement ou tournoi : qui y va (interne, ne remplace pas Coral), bénévoles, partenaires, déplacement. */
export default function Evenement() {
  const id = Number(useParams().id)
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const [erreur, setErreur] = useState<string | null>(null)
  const evt = useDonnees<Evt | null>(() => supabase.from('evenements').select('*').eq('id', id).maybeSingle(), [id])
  const inscrits = useDonnees<Inscription[]>(() => supabase.from('inscriptions_evenement').select('membre_id').eq('evenement_id', id), [id])
  const creneaux = useDonnees<Creneau[]>(() => supabase.from('creneaux_benevoles').select('*').eq('evenement_id', id).order('debut'), [id])
  const benevolats = useDonnees<Benevolat[]>(() => supabase.from('benevolats').select('creneau_id, membre_id'), [id])
  const e = evt.donnees
  const tournoi = !!e?.type.startsWith('tournoi')
  const jeViens = (inscrits.donnees ?? []).some((i) => i.membre_id === membre?.id)
  const nb = inscrits.donnees?.length ?? 0
  const complet = !!e?.jauge && nb >= e.jauge

  const inscrire = async (oui: boolean) => {
    const ok = oui
      ? await tenter(() => supabase.from('inscriptions_evenement').insert({ evenement_id: id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('inscriptions_evenement').delete().match({ evenement_id: id, membre_id: membre!.id }), setErreur)
    if (ok) await inscrits.recharger()
  }
  const benevole = async (c: Creneau, oui: boolean) => {
    const ok = oui
      ? await tenter(() => supabase.from('benevolats').insert({ creneau_id: c.id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('benevolats').delete().match({ creneau_id: c.id, membre_id: membre!.id }), setErreur)
    if (ok) await benevolats.recharger()
  }

  return (
    <div className="ecran">
      <EnTete titre={e?.titre ?? 'Évènement'} sousTitre={e ? `${TYPES_EVT[e.type]} · ${dateLongue(e.date)}` : undefined} retour="/evenements" />
      <main className="contenu">
        {evt.erreur && <p className="erreur">{evt.erreur}</p>}
        {e && (
          <>
            {e.annule && <p className="alerte">Évènement annulé.</p>}
            {tournoi && (
              <p className="alerte" role="note">
                L’inscription officielle au tournoi se fait sur <b>Coral</b> : cette page ne la remplace pas. Elle sert en interne au club,
                pour voir qui y va, trouver un partenaire ou covoiturer.
              </p>
            )}
            <section className="section">
              <span><b>{h(e.debut)}{e.fin ? ` – ${h(e.fin)}` : ''}</b> · {e.lieu}</span>
              {e.description && <span style={{ whiteSpace: 'pre-wrap' }}>{e.description}</span>}
              <span className="discret">
                {tournoi ? `${nb} membre${nb > 1 ? 's' : ''} du club y ${nb > 1 ? 'vont' : 'va'}` : `${nb} inscrit${nb > 1 ? 's' : ''}${e.jauge ? ` sur ${e.jauge} places` : ''}`}
              </span>
              {(inscrits.donnees ?? []).length > 0 && (
                <span className="discret">{(inscrits.donnees ?? []).map((i) => nom(i.membre_id, membre?.id)).join(', ')}</span>
              )}
              {!e.annule && peut('presence.declarer') && (
                <button className={`bouton${jeViens ? ' bouton-contour' : ''}`} disabled={!jeViens && complet} onClick={() => inscrire(!jeViens)}>
                  {tournoi ? (jeViens ? 'Je n’y vais plus' : 'J’y vais') : jeViens ? 'Me désinscrire' : complet ? 'Complet' : 'Je m’inscris'}
                </button>
              )}
            </section>

            <section className="section">
              <h2 className="dsp">Bénévoles</h2>
              {creneaux.donnees?.length === 0 && <p className="discret" style={{ margin: 0 }}>Pas de créneau de bénévoles pour l'instant.</p>}
              {creneaux.donnees?.map((c) => {
                const qui = (benevolats.donnees ?? []).filter((b) => b.creneau_id === c.id)
                const moi = qui.some((b) => b.membre_id === membre?.id)
                const plein = qui.length >= c.places
                return (
                  <div key={c.id} className="ligne-cle">
                    <span className="dsp" style={{ width: 'auto', fontSize: 16 }}>{h(c.debut)}–{h(c.fin)}</span>
                    <span style={{ flex: 1, fontSize: 14 }}>
                      <b>{c.libelle}</b> · {qui.length}/{c.places}
                      {qui.length > 0 && <span className="discret"> · {qui.map((b) => nom(b.membre_id, membre?.id)).join(', ')}</span>}
                    </span>
                    {peut('taches.prendre') && (
                      <button className={`petit-bouton${moi ? ' plein' : ''}`} disabled={!moi && plein} onClick={() => benevole(c, !moi)}>
                        {moi ? 'Inscrit ✓' : plein ? 'Couvert' : 'Je m’en occupe'}
                      </button>
                    )}
                  </div>
                )
              })}
              {peut('evenements.creer') && <NouveauCreneau evenementId={id} apres={creneaux.recharger} />}
            </section>

            {(tournoi || e.exterieur) && (
              <section className="section">
                <h2 className="dsp">{tournoi ? 'Partenaires et déplacement' : 'Déplacement'}</h2>
                <Annonces types={[...(tournoi ? (['partenaire'] as const) : []), 'covoiturage', ...(e.exterieur ? (['hebergement', 'restaurant'] as const) : [])]} evenementId={id} />
              </section>
            )}
          </>
        )}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </main>
    </div>
  )
}

function NouveauCreneau({ evenementId, apres }: { evenementId: number; apres: () => Promise<void> }) {
  const [ouvert, setOuvert] = useState(false)
  const [libelle, setLibelle] = useState('')
  const [debut, setDebut] = useState('10:00')
  const [fin, setFin] = useState('12:00')
  const [places, setPlaces] = useState('1')
  const [erreur, setErreur] = useState<string | null>(null)
  if (!ouvert) return <button className="petit-bouton" onClick={() => setOuvert(true)}>+ Créneau de bénévoles</button>
  async function ajouter(e: FormEvent) {
    e.preventDefault()
    if (await tenter(() => supabase.from('creneaux_benevoles').insert({ evenement_id: evenementId, libelle: libelle.trim(), debut, fin, places: Number(places) }), setErreur)) {
      setLibelle('')
      setOuvert(false)
      await apres()
    }
  }
  return (
    <form className="formulaire" onSubmit={ajouter}>
      <input className="champ" required placeholder="Ex. buvette, table de marque, déplacer les babies" aria-label="Créneau" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      <div className="deux-colonnes">
        <input className="champ" type="time" step={900} aria-label="Début" value={debut} onChange={(e) => setDebut(e.target.value)} />
        <input className="champ" type="time" step={900} aria-label="Fin" value={fin} onChange={(e) => setFin(e.target.value)} />
      </div>
      <input className="champ" type="number" min={1} aria-label="Places" value={places} onChange={(e) => setPlaces(e.target.value)} />
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={() => setOuvert(false)}>Annuler</button>
        <button className="bouton">Ajouter</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
