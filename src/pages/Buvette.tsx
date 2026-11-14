import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { euros, versCentimes } from '../lib/format.ts'
import { compresserPhoto } from '../lib/images.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Produit { id: number; nom: string; prix_vente_centimes: number; prix_achat_centimes: number | null; seuil_alerte: number; stock: number; vendus_mois: number }

/** Buvette : vente d'un geste, stock, réassort (crée la sortie de trésorerie), inventaire. */
export default function Buvette() {
  const { peut } = useSession()
  const produits = useDonnees<Produit[]>(() => supabase.rpc('stock_buvette'))
  const [erreur, setErreur] = useState<string | null>(null)
  const [derniere, setDerniere] = useState<{ id: number; nom: string } | null>(null)
  const [ajout, setAjout] = useState<Produit | 'nouveau' | null>(null)
  const [inventaire, setInventaire] = useState(false)
  const liste = produits.donnees ?? []
  const bas = liste.filter((p) => p.stock <= p.seuil_alerte)
  const valeurStock = liste.reduce((s, p) => s + Math.max(0, p.stock) * (p.prix_achat_centimes ?? 0), 0)
  const ventesMois = liste.reduce((s, p) => s + p.vendus_mois * p.prix_vente_centimes, 0)

  async function vendre(p: Produit) {
    setErreur(null)
    const { data, error } = await supabase.rpc('vendre', { p_produit: p.id, p_quantite: 1, p_seance: null })
    if (error) return setErreur(messageErreur(error))
    setDerniere({ id: Number(data), nom: p.nom })
    await produits.recharger()
  }
  async function annulerDerniere() {
    if (derniere && (await tenter(() => supabase.rpc('annuler_vente', { p_vente: derniere.id }), setErreur))) {
      setDerniere(null)
      await produits.recharger()
    }
  }

  return (
    <div className="ecran">
      <EnTete titre="Buvette" sousTitre="Une vente = un appui sur « Vendu »" retour="/club" />
      <main className="contenu">
        {peut('buvette.stock') && (
          <div className="tuiles">
            <div className="tuile"><span className="discret">Ventes du mois</span><span className="chiffre">{euros(ventesMois)}</span></div>
            <div className="tuile"><span className="discret">Valeur du stock (achat)</span><span className="chiffre">{euros(valeurStock)}</span></div>
          </div>
        )}
        {bas.length > 0 && <p className="alerte" style={{ margin: 0 }}>Bientôt épuisé : {bas.map((p) => `${p.nom} (${p.stock})`).join(', ')}. Une tâche « Racheter » est créée.</p>}
        {derniere && (
          <div className="maj" role="status" style={{ position: 'static' }}>
            <span style={{ flex: 1 }}>1 × {derniere.nom} vendu, ajouté à la caisse.</span>
            <button className="bouton bouton-contour" style={{ color: 'white', borderColor: 'white' }} onClick={annulerDerniere}>Annuler</button>
          </div>
        )}
        {(erreur ?? produits.erreur) && <p className="erreur" role="alert">{erreur ?? produits.erreur}</p>}
        <section className="section">
          <h2 className="dsp">Produits</h2>
          {liste.length === 0 && <p className="discret" style={{ margin: 0 }}>Aucun produit. Ajoute le premier réassort.</p>}
          {liste.map((p) => (
            <div key={p.id} className="produit" style={{ borderTop: '1px solid #e1ebf3', paddingTop: 8 }}>
              <span className="nom"><b>{p.nom}</b> · {euros(p.prix_vente_centimes)}<br />
                <span className={p.stock <= p.seuil_alerte ? 'erreur' : 'discret'} style={{ fontSize: 13 }}>Stock : {p.stock}</span>
                {peut('buvette.stock') && p.prix_achat_centimes !== null && <span className="discret" style={{ fontSize: 13 }}> · achat {euros(p.prix_achat_centimes)}</span>}
              </span>
              {peut('buvette.stock') && <button className="petit-bouton" onClick={() => setAjout(p)} aria-label={`Réassort ${p.nom}`}>+ Stock</button>}
              {peut('buvette.vendre') && (
                <button className="petit-bouton plein" disabled={p.stock <= 0} onClick={() => vendre(p)} aria-label={`Vendu : ${p.nom}`}>Vendu</button>
              )}
            </div>
          ))}
        </section>
        {peut('buvette.stock') && (
          <div className="actions">
            <button className="bouton bouton-contour" onClick={() => setAjout('nouveau')}>+ Nouveau produit</button>
            <button className="bouton bouton-contour" onClick={() => setInventaire(!inventaire)}>Inventaire</button>
          </div>
        )}
        {ajout && <AjoutStock produit={ajout === 'nouveau' ? null : ajout} fermer={() => setAjout(null)}
          apres={async () => { await produits.recharger(); setAjout(null) }} />}
        {inventaire && <Inventaire produits={liste} apres={async () => { await produits.recharger(); setInventaire(false) }} />}
      </main>
    </div>
  )
}

function AjoutStock({ produit, fermer, apres }: { produit: Produit | null; fermer: () => void; apres: () => Promise<void> }) {
  const { membre } = useSession()
  const { annuaire } = useAnnuaire()
  const [nom, setNom] = useState('')
  const [quantite, setQuantite] = useState('')
  const [achat, setAchat] = useState(produit?.prix_achat_centimes != null ? (produit.prix_achat_centimes / 100).toFixed(2).replace('.', ',') : '')
  const [vente, setVente] = useState(produit ? (produit.prix_vente_centimes / 100).toFixed(2).replace('.', ',') : '')
  const [payeAvec, setPayeAvec] = useState<'caisse' | 'banque' | 'avance'>('caisse')
  const [avancePar, setAvancePar] = useState(membre?.id ?? '')
  const [ticket, setTicket] = useState<File | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const q = Number(quantite) || 0
  const pa = versCentimes(achat)
  const pv = versCentimes(vente)

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!q || pa === null || pv === null) return setErreur('Quantité et prix requis (ex. 0,60)')
    let chemin: string | null = null
    if (ticket && membre) {
      const blob = await compresserPhoto(ticket)
      chemin = `tickets/${membre.id}/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`
      const { error } = await supabase.storage.from('photos').upload(chemin, blob, { contentType: blob.type })
      if (error) return setErreur(`Ticket non envoyé : ${error.message}`)
    }
    if (await tenter(() => supabase.rpc('ajouter_stock', {
      p_produit: produit?.id ?? null, p_nom: produit ? produit.nom : nom.trim(), p_quantite: q, p_prix_achat: pa, p_prix_vente: pv,
      p_paye_avec: payeAvec, p_avance_par: payeAvec === 'avance' ? avancePar : null, p_ticket: chemin, p_seuil: null,
    }), setErreur)) await apres()
  }
  return (
    <form className="section formulaire" onSubmit={enregistrer}>
      <h2 className="dsp">{produit ? `Réassort : ${produit.nom}` : 'Ajouter au stock'}</h2>
      {!produit && <input className="champ" required maxLength={60} placeholder="Produit, ex. Orangina" aria-label="Produit" value={nom} onChange={(e) => setNom(e.target.value)} />}
      <input className="champ" required type="number" min={1} inputMode="numeric" placeholder="Quantité" aria-label="Quantité" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
      <div className="deux-colonnes">
        <input className="champ" required inputMode="decimal" placeholder="Prix d'achat unitaire (€)" aria-label="Prix d'achat unitaire" value={achat} onChange={(e) => setAchat(e.target.value)} />
        <input className="champ" required inputMode="decimal" placeholder="Prix de vente (€)" aria-label="Prix de vente" value={vente} onChange={(e) => setVente(e.target.value)} />
      </div>
      {q > 0 && pa !== null && pv !== null && (
        <span className="discret">Achat total : <b>{euros(q * pa)}</b> · marge prévue : {euros(q * (pv - pa))}</span>
      )}
      <div role="group" aria-label="Payé avec" className="choix">
        <button type="button" aria-pressed={payeAvec === 'caisse'} onClick={() => setPayeAvec('caisse')}>Caisse</button>
        <button type="button" aria-pressed={payeAvec === 'banque'} onClick={() => setPayeAvec('banque')}>Banque</button>
        <button type="button" aria-pressed={payeAvec === 'avance'} onClick={() => setPayeAvec('avance')}>Avancé</button>
      </div>
      {payeAvec === 'avance' && (
        <select className="champ" aria-label="Avancé par" value={avancePar} onChange={(e) => setAvancePar(e.target.value)}>
          {[...annuaire.values()].map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}
        </select>
      )}
      <label className="petit-bouton" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {ticket ? 'Ticket ajouté ✓' : 'Photo du ticket (facultatif)'}
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => setTicket(e.target.files?.[0] ?? null)} />
      </label>
      <span className="discret" style={{ fontSize: 12 }}>L'achat est enregistré dans la trésorerie ({config.comptes.join(' / ')} ou avance à rembourser).</span>
      <div className="actions">
        <button type="button" className="bouton bouton-contour" onClick={fermer}>Annuler</button>
        <button className="bouton">Enregistrer</button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

function Inventaire({ produits, apres }: { produits: Produit[]; apres: () => Promise<void> }) {
  const [comptes, setComptes] = useState<Record<number, string>>({})
  const [erreur, setErreur] = useState<string | null>(null)
  async function valider(e: FormEvent) {
    e.preventDefault()
    for (const p of produits) {
      const v = comptes[p.id]
      if (v === undefined || v === '') continue
      const ok = await tenter(() => supabase.rpc('faire_inventaire', { p_produit: p.id, p_stock_compte: Number(v), p_note: 'inventaire' }), setErreur)
      if (!ok) return
    }
    await apres()
  }
  return (
    <form className="section formulaire" onSubmit={valider}>
      <h2 className="dsp">Inventaire</h2>
      <span className="discret">Compte ce qu'il y a vraiment ; les écarts sont enregistrés.</span>
      {produits.map((p) => (
        <div key={p.id} className="produit">
          <span className="nom">{p.nom} <span className="discret">(théorique {p.stock})</span></span>
          <input className="champ" style={{ width: 90 }} type="number" min={0} inputMode="numeric" aria-label={`Stock compté ${p.nom}`}
            value={comptes[p.id] ?? ''} onChange={(e) => setComptes({ ...comptes, [p.id]: e.target.value })} />
        </div>
      ))}
      <button className="bouton">Valider l'inventaire</button>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
