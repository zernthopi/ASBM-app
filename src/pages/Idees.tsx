import { useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { dateCourte } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Idee { id: number; titre: string; texte: string | null; statut: 'proposee' | 'retenue' | 'faite' | 'ecartee'; reponse: string | null; cree_par: string | null; cree_le: string }
const STATUTS: Record<Idee['statut'], [string, string]> = { proposee: ['Proposée', ''], retenue: ['Retenue', 'sombre'], faite: ['Faite', 'ok'], ecartee: ['Écartée', ''] }

/** Boîte à idées : proposer, soutenir ; le bureau répond. */
export default function Idees() {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const idees = useDonnees<Idee[]>(() => supabase.from('idees').select('*').order('cree_le', { ascending: false }))
  const soutiens = useDonnees<{ idee_id: number; membre_id: string }[]>(() => supabase.from('idee_soutiens').select('idee_id, membre_id'))
  const [titre, setTitre] = useState('')
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const nb = (id: number) => (soutiens.donnees ?? []).filter((s) => s.idee_id === id).length
  const moi = (id: number) => (soutiens.donnees ?? []).some((s) => s.idee_id === id && s.membre_id === membre?.id)
  const liste = [...(idees.donnees ?? [])].sort((a, b) => Number(a.statut === 'ecartee') - Number(b.statut === 'ecartee') || nb(b.id) - nb(a.id))

  async function proposer(e: FormEvent) {
    e.preventDefault()
    if (await tenter(() => supabase.from('idees').insert({ titre: titre.trim(), texte: texte.trim() || null, cree_par: membre?.id }), setErreur)) {
      setTitre(''); setTexte('')
      await idees.recharger()
    }
  }
  const soutenir = async (i: Idee) => {
    const ok = moi(i.id)
      ? await tenter(() => supabase.from('idee_soutiens').delete().match({ idee_id: i.id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('idee_soutiens').insert({ idee_id: i.id, membre_id: membre!.id }), setErreur)
    if (ok) await soutiens.recharger()
  }
  const repondre = async (i: Idee, statut: Idee['statut']) => {
    const reponse = window.prompt('Réponse du bureau (visible par tous, facultatif)', i.reponse ?? '')
    if (reponse === null) return
    if (await tenter(() => supabase.rpc('repondre_idee', { p_idee: i.id, p_statut: statut, p_reponse: reponse }), setErreur)) await idees.recharger()
  }

  return (
    <div className="ecran">
      <EnTete titre="Idées" sousTitre="Pour améliorer le club" retour="/club" />
      <main className="contenu">
        {peut('idees.proposer') && (
          <form className="section formulaire" onSubmit={proposer}>
            <h2 className="dsp">Proposer</h2>
            <input className="champ" required maxLength={120} placeholder="Ton idée en une phrase" aria-label="Idée" value={titre} onChange={(e) => setTitre(e.target.value)} />
            <textarea className="champ" maxLength={1000} placeholder="Explique (facultatif)" aria-label="Détails" value={texte} onChange={(e) => setTexte(e.target.value)} />
            <button className="bouton" disabled={!titre.trim()}>Proposer</button>
          </form>
        )}
        {(erreur ?? idees.erreur) && <p className="erreur" role="alert">{erreur ?? idees.erreur}</p>}
        {idees.donnees?.length === 0 && <p className="vide">Pas encore d'idée. Lance-toi !</p>}
        <div className="liste">
          {liste.map((i) => {
            const [lib, classe] = STATUTS[i.statut]
            return (
              <article key={i.id} className="ligne">
                <div className="ligne-haut"><span className="titre">{i.titre}</span><span className={`etiquette ${classe}`}>{lib}</span></div>
                {i.texte && <span>{i.texte}</span>}
                <span className="discret">{nom(i.cree_par, membre?.id)} · {dateCourte(i.cree_le)}</span>
                {i.reponse && <span className="discret"><b>Bureau :</b> {i.reponse}</span>}
                <div className="actions">
                  {peut('idees.proposer') && (
                    <button className={`petit-bouton${moi(i.id) ? ' plein' : ''}`} aria-pressed={moi(i.id)} onClick={() => soutenir(i)}>+1 · {nb(i.id)}</button>
                  )}
                  {peut('idees.repondre') && i.statut !== 'faite' && (
                    <>
                      {i.statut !== 'retenue' && <button className="petit-bouton" onClick={() => repondre(i, 'retenue')}>Retenir</button>}
                      {i.statut === 'retenue' && <button className="petit-bouton" onClick={() => repondre(i, 'faite')}>C'est fait</button>}
                      {i.statut !== 'ecartee' && <button className="petit-bouton" onClick={() => repondre(i, 'ecartee')}>Écarter</button>}
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </main>
    </div>
  )
}
