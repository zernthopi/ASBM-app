import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte, dateHeure, euros, libelleCategorie, telechargerCsv, versCentimes } from '../lib/format.ts'
import { aujourdhuiParis } from '../lib/heures.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Mouvement {
  id: number; date: string; montant_centimes: number; sens: 'entree' | 'sortie'; compte: string; moyen: string | null
  categorie: string; libelle: string; membre_avance: string | null; annule_mouvement: number | null; cree_par: string | null
}
interface Solde { compte: string; solde_centimes: number }
interface Avance { membre_id: string; nom: string; du_centimes: number }
interface Contenu { id: number; type: string; description: string; ajoute_le: string; ajoute_par: string | null }

const TYPES_CONTENU: Record<string, string> = { formulaire_licence: 'Formulaire de licence', cheque: 'Chèque', certificat_medical: 'Certificat médical', autre: 'Autre' }
const MOYENS: Record<string, string> = { especes: 'Espèces', cheque: 'Chèque', virement: 'Virement' }

/** Trésorerie du bureau : soldes, caisse, journal des mouvements (jamais modifiés : on annule par écriture inverse). */
export default function Tresorerie() {
  const { peut, membre } = useSession()
  const [erreur, setErreur] = useState<string | null>(null)
  const [panneau, setPanneau] = useState<'' | 'mouvement' | 'depot' | 'comptage' | 'contenu'>('')
  const soldes = useDonnees<Solde[]>(() => supabase.rpc('soldes'))
  const avances = useDonnees<Avance[]>(() => (peut('tresorerie.lire') ? supabase.rpc('avances_a_rembourser') : Promise.resolve({ data: [], error: null })))
  const journal = useDonnees<Mouvement[]>(() => supabase.from('mouvements').select('*').order('id', { ascending: false }).limit(200))
  const contenu = useDonnees<Contenu[]>(() => supabase.from('contenu_caisse').select('*').is('retire_le', null).order('ajoute_le', { ascending: false }))
  const { nom } = useAnnuaire()
  const toutRecharger = async () => {
    await Promise.all([soldes.recharger(), avances.recharger(), journal.recharger(), contenu.recharger()])
    setPanneau('')
  }
  const solde = (c: string) => soldes.donnees?.find((s) => s.compte === c)?.solde_centimes ?? 0
  const annules = new Set((journal.donnees ?? []).map((m) => m.annule_mouvement).filter(Boolean))

  const annuler = async (m: Mouvement) => {
    const motif = window.prompt(`Annuler « ${m.libelle} » (${euros(m.montant_centimes)}) ? Motif :`)
    if (motif === null) return
    if (await tenter(() => supabase.rpc('annuler_mouvement', { p_id: m.id, p_motif: motif }), setErreur)) await toutRecharger()
  }
  const rembourser = async (a: Avance) => {
    if (!window.confirm(`Rembourser ${euros(a.du_centimes)} à ${a.nom} depuis la caisse ?`)) return
    if (await tenter(() => supabase.rpc('rembourser_avance', { p_membre: a.membre_id, p_montant: a.du_centimes, p_compte: 'caisse', p_moyen: 'especes' }), setErreur))
      await toutRecharger()
  }
  const retirer = async (c: Contenu) => {
    if (await tenter(() => supabase.from('contenu_caisse').update({ retire_le: new Date().toISOString(), retire_par: membre?.id }).eq('id', c.id), setErreur))
      await contenu.recharger()
  }
  const exporter = () =>
    telechargerCsv(`tresorerie-${aujourdhuiParis()}.csv`, [
      ['N°', 'Date', 'Libellé', 'Catégorie', 'Compte', 'Moyen', 'Entrée (€)', 'Sortie (€)', 'Annule le n°'],
      ...(journal.donnees ?? []).map((m) => [m.id, m.date, m.libelle, libelleCategorie(m.categorie), m.compte, m.moyen,
        m.sens === 'entree' ? (m.montant_centimes / 100).toFixed(2).replace('.', ',') : '',
        m.sens === 'sortie' ? (m.montant_centimes / 100).toFixed(2).replace('.', ',') : '', m.annule_mouvement]),
    ])

  return (
    <div className="ecran">
      <EnTete titre="Trésorerie" sousTitre="Caisse, banque et journal" retour="/club" />
      <main className="contenu">
        <div className="tuiles">
          <div className="tuile"><span className="discret">Caisse</span><span className="chiffre">{euros(solde('caisse'))}</span></div>
          {peut('tresorerie.lire') && <div className="tuile"><span className="discret">Banque</span><span className="chiffre">{euros(solde('banque'))}</span></div>}
          {peut('tresorerie.lire') && solde('avances') > 0 && (
            <div className="tuile"><span className="discret">Avances à rembourser</span><span className="chiffre">{euros(solde('avances'))}</span></div>
          )}
        </div>
        <div className="actions">
          {peut('caisse.cle') && <button className="petit-bouton" onClick={() => setPanneau('comptage')}>Compter la caisse</button>}
          {peut('caisse.cle') && <button className="petit-bouton" onClick={() => setPanneau('depot')}>Dépôt en banque</button>}
          {peut('tresorerie.ecrire') && <button className="petit-bouton plein" onClick={() => setPanneau('mouvement')}>+ Mouvement</button>}
        </div>
        {panneau === 'mouvement' && <FormMouvement fermer={() => setPanneau('')} apres={toutRecharger} />}
        {panneau === 'depot' && <FormDepot solde={solde('caisse')} fermer={() => setPanneau('')} apres={toutRecharger} />}
        {panneau === 'comptage' && <FormComptage fermer={() => setPanneau('')} />}
        {(erreur ?? soldes.erreur) && <p className="erreur" role="alert">{erreur ?? soldes.erreur}</p>}

        {(avances.donnees ?? []).length > 0 && (
          <section className="section">
            <h2 className="dsp">Avances à rembourser</h2>
            {avances.donnees!.map((a) => (
              <div key={a.membre_id} className="produit">
                <span className="nom">{a.nom}</span><b>{euros(a.du_centimes)}</b>
                {peut('tresorerie.ecrire') && <button className="petit-bouton" onClick={() => rembourser(a)}>Rembourser</button>}
              </div>
            ))}
          </section>
        )}

        {peut('caisse.cle') && (
          <section className="section">
            <div className="ligne-haut"><h2 className="dsp titre">Dans la caisse</h2>
              <button className="petit-bouton" onClick={() => setPanneau(panneau === 'contenu' ? '' : 'contenu')}>+ Ajouter</button></div>
            {panneau === 'contenu' && <FormContenu apres={async () => { await contenu.recharger(); setPanneau('') }} />}
            {contenu.donnees?.length === 0 && <p className="discret" style={{ margin: 0 }}>Que de l'argent liquide.</p>}
            {contenu.donnees?.map((c) => (
              <div key={c.id} className="produit">
                <span className="nom"><b>{TYPES_CONTENU[c.type] ?? c.type}</b> · {c.description}<br />
                  <span className="discret">{nom(c.ajoute_par)} · {dateHeure(c.ajoute_le)}</span></span>
                <button className="petit-bouton" onClick={() => retirer(c)}>Retiré</button>
              </div>
            ))}
          </section>
        )}

        {peut('tresorerie.lire') && (
          <section className="section" style={{ gap: 0 }}>
            <div className="ligne-haut" style={{ marginBottom: 8 }}><h2 className="dsp titre">Journal</h2>
              <button className="petit-bouton" onClick={exporter}>Exporter</button></div>
            {journal.donnees?.length === 0 && <p className="discret">Aucun mouvement.</p>}
            {journal.donnees?.map((m) => (
              <div key={m.id} className="personne">
                <div className="personne-ligne">
                  <span style={{ fontSize: 14, fontWeight: 700, flex: 1, textDecoration: annules.has(m.id) ? 'line-through' : 'none' }}>{m.libelle}</span>
                  <span className={m.sens === 'entree' ? 'montant-entree' : 'montant-sortie'}>{m.sens === 'entree' ? '+' : '−'}{euros(m.montant_centimes)}</span>
                </div>
                <div className="personne-ligne">
                  <span className="note">{dateCourte(m.date)} · {libelleCategorie(m.categorie)} · {m.compte}{m.moyen ? ` · ${MOYENS[m.moyen] ?? m.moyen}` : ''}
                    {m.membre_avance ? ` · avancé par ${nom(m.membre_avance)}` : ''}</span>
                  {peut('tresorerie.ecrire') && !m.annule_mouvement && !annules.has(m.id) && (
                    <button className="lien-bouton" style={{ fontSize: 12 }} onClick={() => annuler(m)}>Annuler</button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  )
}

function FormMouvement({ fermer, apres }: { fermer: () => void; apres: () => Promise<void> }) {
  const [sens, setSens] = useState<'entree' | 'sortie'>('sortie')
  const [montant, setMontant] = useState('')
  const [libelle, setLibelle] = useState('')
  const [compte, setCompte] = useState('banque')
  const [moyen, setMoyen] = useState('virement')
  const [categorie, setCategorie] = useState(config.categories_mouvements[0]!)
  const [date, setDate] = useState(aujourdhuiParis())
  const [erreur, setErreur] = useState<string | null>(null)
  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    const c = versCentimes(montant)
    if (!c) return setErreur('Montant invalide (ex. 12,50)')
    if (await tenter(() => supabase.rpc('ajouter_mouvement', { p_date: date, p_montant: c, p_sens: sens, p_compte: compte, p_moyen: moyen, p_categorie: categorie, p_libelle: libelle, p_ticket: null }), setErreur))
      await apres()
  }
  return (
    <form className="section formulaire" onSubmit={enregistrer}>
      <h2 className="dsp">Nouveau mouvement</h2>
      <div role="group" aria-label="Sens" className="choix">
        <button type="button" aria-pressed={sens === 'entree'} onClick={() => setSens('entree')}>Entrée</button>
        <button type="button" aria-pressed={sens === 'sortie'} onClick={() => setSens('sortie')}>Sortie</button>
      </div>
      <input className="champ" required placeholder="Libellé, ex. subvention mairie" aria-label="Libellé" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      <div className="deux-colonnes">
        <input className="champ" required inputMode="decimal" placeholder="Montant (€)" aria-label="Montant" value={montant} onChange={(e) => setMontant(e.target.value)} />
        <input className="champ" type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select className="champ" aria-label="Compte" value={compte} onChange={(e) => setCompte(e.target.value)}>
          {config.comptes.map((c) => <option key={c} value={c}>{c === 'caisse' ? 'Caisse' : 'Banque'}</option>)}
        </select>
        <select className="champ" aria-label="Moyen" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
          {config.moyens_paiement.map((m) => <option key={m} value={m}>{MOYENS[m] ?? m}</option>)}
        </select>
      </div>
      <select className="champ" aria-label="Catégorie" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
        {config.categories_mouvements.map((c) => <option key={c} value={c}>{libelleCategorie(c)}</option>)}
      </select>
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Enregistrer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

function FormDepot({ solde, fermer, apres }: { solde: number; fermer: () => void; apres: () => Promise<void> }) {
  const [montant, setMontant] = useState('')
  const [moyen, setMoyen] = useState('especes')
  const [erreur, setErreur] = useState<string | null>(null)
  async function deposer(e: FormEvent) {
    e.preventDefault()
    const c = versCentimes(montant)
    if (!c) return setErreur('Montant invalide')
    if (c > solde) return setErreur(`La caisse ne contient que ${euros(solde)}.`)
    if (await tenter(() => supabase.rpc('deposer_banque', { p_montant: c, p_moyen: moyen }), setErreur)) await apres()
  }
  return (
    <form className="section formulaire" onSubmit={deposer}>
      <h2 className="dsp">Dépôt en banque</h2>
      <div className="deux-colonnes">
        <input className="champ" required inputMode="decimal" placeholder="Montant (€)" aria-label="Montant" value={montant} onChange={(e) => setMontant(e.target.value)} />
        <select className="champ" aria-label="Moyen" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
          <option value="especes">Espèces</option><option value="cheque">Chèques</option>
        </select>
      </div>
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Déposer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

function FormComptage({ fermer }: { fermer: () => void }) {
  const [montant, setMontant] = useState('')
  const [note, setNote] = useState('')
  const [ecart, setEcart] = useState<number | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  async function compter(e: FormEvent) {
    e.preventDefault()
    const c = versCentimes(montant)
    if (c === null) return setErreur('Montant invalide')
    const { data, error } = await supabase.rpc('compter_caisse', { p_montant: c, p_note: note || null })
    if (error) return void tenter(async () => ({ error }), setErreur)
    setEcart(Number(data))
  }
  return (
    <form className="section formulaire" onSubmit={compter}>
      <h2 className="dsp">Comptage de la caisse</h2>
      <input className="champ" required inputMode="decimal" placeholder="Argent compté (€)" aria-label="Montant compté" value={montant} onChange={(e) => setMontant(e.target.value)} />
      <input className="champ" placeholder="Note (facultatif)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      {ecart !== null && (
        <p className={ecart === 0 ? 'discret' : 'alerte'} role="status" style={{ margin: 0 }}>
          {ecart === 0 ? 'La caisse est juste ✓' : `Écart de ${euros(ecart)} par rapport au journal. Le comptage est enregistré ; rien n'est corrigé automatiquement.`}
        </p>
      )}
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Fermer</button>
        {ecart === null && <button className="bouton">Enregistrer</button>}
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

function FormContenu({ apres }: { apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [type, setType] = useState(config.contenu_caisse_types[0]!)
  const [description, setDescription] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  async function ajouter(e: FormEvent) {
    e.preventDefault()
    if (await tenter(() => supabase.from('contenu_caisse').insert({ type, description: description.trim(), ajoute_par: membre?.id }), setErreur)) await apres()
  }
  return (
    <form className="formulaire" onSubmit={ajouter}>
      <select className="champ" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
        {config.contenu_caisse_types.map((t) => <option key={t} value={t}>{TYPES_CONTENU[t] ?? t}</option>)}
      </select>
      <input className="champ" required placeholder="Ex. formulaire de Sophie L." aria-label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
      <button className="bouton">Ajouter</button>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
