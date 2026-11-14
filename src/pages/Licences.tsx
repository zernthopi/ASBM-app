import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte, euros, telechargerCsv, versCentimes } from '../lib/format.ts'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Adhesion {
  id: number; membre_id: string; saison: string; type: string; montant_centimes: number
  formulaire_signe: boolean; saisie_ffbf: boolean; autorisation_photo: boolean; note: string | null
}
interface Versement { id: number; adhesion_id: number; montant_centimes: number; moyen: string; date: string }

export const libelleType = (t: string) =>
  t === 'salle' ? 'Adhésion salle' : config.tarifs.licences.find((l) => l.id === t)?.libelle ?? t
const MOYENS: Record<string, string> = { especes: 'Espèces', cheque: 'Chèque', virement: 'Virement' }

/** Licences et adhésions salle : encaissé / attendu, versements partiels, dossier, relances. */
export default function Licences() {
  const saisonInitiale = useDonnees<string>(() => supabase.rpc('saison_courante'))
  const [choix, setChoix] = useState<string | null>(null)
  const saison = choix ?? saisonInitiale.donnees ?? ''
  const adhesions = useDonnees<Adhesion[]>(() => supabase.from('adhesions').select('*').eq('saison', saison), [saison])
  const versements = useDonnees<Versement[]>(() => supabase.from('versements').select('*').order('date'), [saison])
  const { nom, annuaire } = useAnnuaire()
  const [filtre, setFiltre] = useState<'tous' | 'a_relancer' | 'payees'>('tous')
  const [nouvelle, setNouvelle] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const paye = (a: Adhesion) => (versements.donnees ?? []).filter((v) => v.adhesion_id === a.id).reduce((s, v) => s + v.montant_centimes, 0)
  const liste = (adhesions.donnees ?? [])
    .map((a) => ({ a, paye: paye(a), reste: a.montant_centimes - paye(a) }))
    .sort((x, y) => nom(x.a.membre_id).localeCompare(nom(y.a.membre_id)))
  const visibles = liste.filter((l) => (filtre === 'tous' ? true : filtre === 'payees' ? l.reste === 0 : l.reste > 0))
  const attendu = liste.reduce((s, l) => s + l.a.montant_centimes, 0)
  const encaisse = liste.reduce((s, l) => s + l.paye, 0)
  const recharger = async () => { await Promise.all([adhesions.recharger(), versements.recharger()]) }
  const [an1] = saison.split('-').map(Number)

  return (
    <div className="ecran">
      <EnTete titre="Licences" sousTitre={saison ? `Saison ${saison}` : undefined} retour="/club" />
      <main className="contenu">
        {saison && (
          <div className="actions">
            <button className="petit-bouton" onClick={() => setChoix(`${an1! - 1}-${an1}`)}>← {an1! - 1}-{an1}</button>
            <button className="petit-bouton" onClick={() => setChoix(`${an1! + 1}-${an1! + 2}`)}>{an1! + 1}-{an1! + 2} →</button>
          </div>
        )}
        <div className="tuiles">
          <div className="tuile"><span className="discret">Encaissé</span><span className="chiffre">{euros(encaisse)}</span></div>
          <div className="tuile"><span className="discret">Attendu</span><span className="chiffre">{euros(attendu)}</span></div>
          <div className="tuile"><span className="discret">Adhérents</span><span className="chiffre">{liste.length}</span>
            <span className="discret">{liste.filter((l) => l.reste === 0).length} payées · {liste.filter((l) => l.reste > 0 && l.paye > 0).length} partielles</span></div>
        </div>
        <div role="group" aria-label="Filtre" className="choix">
          <button type="button" aria-pressed={filtre === 'tous'} onClick={() => setFiltre('tous')}>Tous</button>
          <button type="button" aria-pressed={filtre === 'a_relancer'} onClick={() => setFiltre('a_relancer')}>Reste à payer</button>
          <button type="button" aria-pressed={filtre === 'payees'} onClick={() => setFiltre('payees')}>Payées</button>
        </div>
        {!nouvelle && <button className="bouton bouton-contour" onClick={() => setNouvelle(true)}>+ Nouvelle adhésion</button>}
        {nouvelle && <NouvelleAdhesion saison={saison} dejaInscrits={liste.map((l) => l.a.membre_id)} annuaire={[...annuaire.values()]}
          fermer={() => setNouvelle(false)} apres={async () => { await recharger(); setNouvelle(false) }} />}
        {(erreur ?? adhesions.erreur) && <p className="erreur" role="alert">{erreur ?? adhesions.erreur}</p>}
        {adhesions.donnees && visibles.length === 0 && <p className="vide">Personne dans cette liste.</p>}
        <div className="liste">
          {visibles.map(({ a, paye: p, reste }) => (
            <details key={a.id} className="ligne">
              <summary>
                <div className="ligne-haut">
                  <span className="titre">{nom(a.membre_id)}</span>
                  <span className={`etiquette ${reste === 0 ? 'ok' : p > 0 ? 'attention' : ''}`}>
                    {reste === 0 ? 'Payée' : p > 0 ? `Reste ${euros(reste)}` : `À payer ${euros(reste)}`}
                  </span>
                </div>
                <span className="discret">{libelleType(a.type)} · {euros(a.montant_centimes)}{!a.formulaire_signe ? ' · formulaire manquant' : ''}</span>
              </summary>
              <FicheAdhesion a={a} versements={(versements.donnees ?? []).filter((v) => v.adhesion_id === a.id)} reste={reste}
                apres={recharger} setErreur={setErreur} />
            </details>
          ))}
        </div>
        {liste.length > 0 && (
          <button className="bouton bouton-contour" onClick={() => telechargerCsv(`licences-${saison}.csv`, [
            ['Membre', 'Type', 'Montant', 'Payé', 'Reste', 'Formulaire', 'FFBF', 'Photo'],
            ...liste.map((l) => [nom(l.a.membre_id), libelleType(l.a.type), l.a.montant_centimes / 100, l.paye / 100, l.reste / 100,
              l.a.formulaire_signe ? 'oui' : 'non', l.a.saisie_ffbf ? 'oui' : 'non', l.a.autorisation_photo ? 'oui' : 'non']),
          ])}>Exporter (tableur)</button>
        )}
      </main>
    </div>
  )
}

function FicheAdhesion({ a, versements, reste, apres, setErreur }: {
  a: Adhesion; versements: Versement[]; reste: number; apres: () => Promise<void>; setErreur: (e: string | null) => void
}) {
  const [montant, setMontant] = useState('')
  const [moyen, setMoyen] = useState('especes')
  const [info, setInfo] = useState<string | null>(null)
  const max = config.tarifs.versements_partiels_max

  async function encaisser(e: FormEvent) {
    e.preventDefault()
    const c = montant ? versCentimes(montant) : reste
    if (!c) return setErreur('Montant invalide (ex. 35 ou 35,50)')
    if (await tenter(() => supabase.rpc('encaisser_versement', { p_adhesion: a.id, p_montant: c, p_moyen: moyen }), setErreur)) {
      setMontant('')
      await apres()
    }
  }
  const dossier = async (champ: 'formulaire_signe' | 'saisie_ffbf' | 'autorisation_photo') => {
    if (await tenter(() => supabase.from('adhesions').update({ [champ]: !a[champ] }).eq('id', a.id), setErreur)) await apres()
  }
  const relancer = async () => {
    if (await tenter(() => supabase.rpc('relancer_adhesion', { p_adhesion: a.id }), setErreur)) setInfo('Relance envoyée par notification.')
  }
  return (
    <div className="formulaire" style={{ marginTop: 8 }}>
      {versements.map((v) => (
        <div key={v.id} className="produit discret">
          <span className="nom">{dateCourte(v.date)} · {MOYENS[v.moyen] ?? v.moyen}</span><b>{euros(v.montant_centimes)}</b>
        </div>
      ))}
      {reste > 0 && versements.length < max && (
        <form className="formulaire" onSubmit={encaisser}>
          <div className="deux-colonnes">
            <input className="champ" inputMode="decimal" placeholder={`Solde : ${euros(reste)}`} aria-label="Montant du versement" value={montant} onChange={(e) => setMontant(e.target.value)} />
            <select className="champ" aria-label="Moyen" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
              {config.moyens_paiement.map((m) => <option key={m} value={m}>{MOYENS[m] ?? m}</option>)}
            </select>
          </div>
          <div className="actions">
            <button className="petit-bouton plein">Encaisser {montant ? '' : 'le solde'}</button>
            <button type="button" className="petit-bouton" onClick={relancer}>Relancer</button>
          </div>
          <span className="discret" style={{ fontSize: 12 }}>Versement {versements.length + 1} sur {max} possibles. Aucun paiement en ligne : on enregistre ce qui est reçu.</span>
        </form>
      )}
      {info && <p className="discret" role="status" style={{ margin: 0 }}>{info}</p>}
      <label className="interrupteur"><span>Formulaire signé (dans la caisse)</span><input type="checkbox" role="switch" checked={a.formulaire_signe} onChange={() => dossier('formulaire_signe')} /></label>
      <label className="interrupteur"><span>Saisie sur le site FFBF</span><input type="checkbox" role="switch" checked={a.saisie_ffbf} onChange={() => dossier('saisie_ffbf')} /></label>
      <label className="interrupteur"><span>Autorisation photo</span><input type="checkbox" role="switch" checked={a.autorisation_photo} onChange={() => dossier('autorisation_photo')} /></label>
    </div>
  )
}

function NouvelleAdhesion({ saison, dejaInscrits, annuaire, fermer, apres }: {
  saison: string; dejaInscrits: string[]; annuaire: { id: string; prenom: string; nom: string }[]; fermer: () => void; apres: () => Promise<void>
}) {
  const candidats = annuaire.filter((m) => !dejaInscrits.includes(m.id))
  const [membre, setMembre] = useState(candidats[0]?.id ?? '')
  const [type, setType] = useState(config.tarifs.licences[0]!.id)
  const [erreur, setErreur] = useState<string | null>(null)
  const prix = type === 'salle' ? config.tarifs.adhesion_salle_centimes : config.tarifs.licences.find((l) => l.id === type)?.prix_centimes ?? null
  async function creer(e: FormEvent) {
    e.preventDefault()
    if (await tenter(() => supabase.rpc('creer_adhesion', { p_membre: membre, p_type: type, p_saison: saison }), setErreur)) await apres()
  }
  return (
    <form className="section formulaire" onSubmit={creer}>
      <h2 className="dsp">Nouvelle adhésion {saison}</h2>
      {candidats.length === 0 ? <p className="discret">Tout le monde a déjà une adhésion. Invite d'abord la personne (écran Membres).</p> : (
        <select className="champ" aria-label="Membre" value={membre} onChange={(e) => setMembre(e.target.value)}>
          {candidats.map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}
        </select>
      )}
      <select className="champ" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
        {config.tarifs.licences.map((l) => <option key={l.id} value={l.id}>{l.libelle}{l.prix_centimes !== null ? ` · ${euros(l.prix_centimes)}` : ' · tarif à compléter'}</option>)}
        <option value="salle">Adhésion salle (autre club){config.tarifs.adhesion_salle_centimes !== null ? ` · ${euros(config.tarifs.adhesion_salle_centimes)}` : ''}</option>
      </select>
      {prix === null && <p className="alerte" style={{ margin: 0 }}>Tarif à compléter dans asbm.config.yaml.</p>}
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton" disabled={!membre || prix === null}>Créer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
