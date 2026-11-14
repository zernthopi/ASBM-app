import { useEffect, useState, type FormEvent } from 'react'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { compresserPhoto } from '../lib/images.ts'
import { useSession } from '../lib/session.tsx'
import { supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Signalement {
  id: number
  titre: string
  description: string | null
  emplacement: string | null
  gravite: string
  photo: string | null
  statut: 'ouvert' | 'valide' | 'resolu' | 'rejete'
  cree_par: string | null
  cree_le: string
  reponse: string | null
}
interface Vote { signalement_id: number; membre_id: string }

const GRAVITES: Record<string, string> = { info: 'Pour info', genant: 'Gênant', bloquant: 'Table inutilisable' }
const STATUTS: Record<string, [string, string]> = {
  ouvert: ['À regarder', 'attention'], valide: ['Pris en charge', 'sombre'], resolu: ['Réparé', 'ok'], rejete: ['Classé', ''],
}

export default function Signaler() {
  const { membre, peut } = useSession()
  const { nom } = useAnnuaire()
  const sig = useDonnees<Signalement[]>(() => supabase.from('signalements').select('*').order('cree_le', { ascending: false }).limit(100))
  const votes = useDonnees<Vote[]>(() => supabase.from('signalement_votes').select('signalement_id, membre_id'))
  const [erreur, setErreur] = useState<string | null>(null)
  const recharger = async () => {
    await Promise.all([sig.recharger(), votes.recharger()])
  }
  const nbVotes = (id: number) => (votes.donnees ?? []).filter((v) => v.signalement_id === id).length
  const jAiVote = (id: number) => (votes.donnees ?? []).some((v) => v.signalement_id === id && v.membre_id === membre?.id)
  const seuil = config.signalements.votes_pour_remonter

  const voter = async (id: number) => {
    const ok = jAiVote(id)
      ? await tenter(() => supabase.from('signalement_votes').delete().match({ signalement_id: id, membre_id: membre!.id }), setErreur)
      : await tenter(() => supabase.from('signalement_votes').insert({ signalement_id: id, membre_id: membre!.id }), setErreur)
    if (ok) await votes.recharger()
  }
  const traiter = async (id: number, statut: string, creerTache: boolean) => {
    const reponse = statut === 'rejete' ? window.prompt('Pourquoi ? (visible par tous)') ?? '' : ''
    if (await tenter(() => supabase.rpc('traiter_signalement', { p_id: id, p_statut: statut, p_reponse: reponse, p_creer_tache: creerTache }), setErreur))
      await recharger()
  }
  const liste = [...(sig.donnees ?? [])].sort(
    (a, b) => Number(a.statut !== 'ouvert') - Number(b.statut !== 'ouvert') || nbVotes(b.id) - nbVotes(a.id),
  )

  return (
    <div className="ecran">
      <EnTete titre="Signaler" sousTitre="Une table qui grince, une poignée cassée : dis-le au bureau." retour="/club" />
      <main className="contenu">
        {peut('signalements.creer') && <NouveauSignalement apres={recharger} />}
        {(erreur || sig.erreur) && <p className="erreur" role="alert">{erreur ?? sig.erreur}</p>}
        <h2 className="titre-semaine dsp">Signalements</h2>
        {sig.donnees?.length === 0 && <p className="vide">Rien à signaler : tout roule.</p>}
        <div className="liste">
          {liste.map((s) => {
            const [libStatut, classe] = STATUTS[s.statut]!
            return (
              <article key={s.id} className="ligne">
                <div className="ligne-haut">
                  <span className="titre">{s.titre}</span>
                  <span className={`etiquette ${classe}`}>{libStatut}</span>
                </div>
                <span className="discret">
                  {GRAVITES[s.gravite] ?? s.gravite}{s.emplacement ? ` · ${s.emplacement}` : ''} · {nom(s.cree_par, membre?.id)}, {dateCourte(s.cree_le)}
                </span>
                {s.description && <span>{s.description}</span>}
                {s.photo && <Photo chemin={s.photo} />}
                {s.reponse && <span className="discret"><b>Bureau :</b> {s.reponse}</span>}
                <div className="actions">
                  {s.statut === 'ouvert' && (
                    <button className={`petit-bouton${jAiVote(s.id) ? ' plein' : ''}`} aria-pressed={jAiVote(s.id)} onClick={() => voter(s.id)}>
                      Moi aussi · {nbVotes(s.id)}{nbVotes(s.id) >= seuil ? ' ▲' : ''}
                    </button>
                  )}
                  {peut('signalements.valider') && s.statut === 'ouvert' && (
                    <>
                      <button className="petit-bouton plein" onClick={() => traiter(s.id, 'valide', true)}>Valider + tâche</button>
                      <button className="petit-bouton" onClick={() => traiter(s.id, 'rejete', false)}>Classer</button>
                    </>
                  )}
                  {peut('signalements.valider') && s.statut === 'valide' && (
                    <button className="petit-bouton" onClick={() => traiter(s.id, 'resolu', false)}>Réparé</button>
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

function Photo({ chemin }: { chemin: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    void supabase.storage.from('photos').createSignedUrl(chemin, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null))
  }, [chemin])
  return url ? <img src={url} alt="Photo du signalement" style={{ width: '100%', borderRadius: 8, maxHeight: 280, objectFit: 'cover' }} /> : null
}

function NouveauSignalement({ apres }: { apres: () => Promise<void> }) {
  const { membre } = useSession()
  const [titre, setTitre] = useState('')
  const [emplacement, setEmplacement] = useState('')
  const [gravite, setGravite] = useState(config.signalements.gravites[1] ?? config.signalements.gravites[0]!)
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [envoye, setEnvoye] = useState(false)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!membre) return
    setOccupe(true)
    setErreur(null)
    let chemin: string | null = null
    if (photo) {
      const blob = await compresserPhoto(photo)
      if (blob.size > config.signalements.photo_max_mo * 1024 * 1024) {
        setOccupe(false)
        return setErreur('Photo trop lourde, même réduite.')
      }
      chemin = `signalements/${membre.id}/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`
      const { error } = await supabase.storage.from('photos').upload(chemin, blob, { contentType: blob.type })
      if (error) {
        setOccupe(false)
        return setErreur(`Photo non envoyée : ${error.message}`)
      }
    }
    const ok = await tenter(
      () => supabase.from('signalements').insert({ titre: titre.trim(), emplacement: emplacement.trim() || null, gravite,
        description: description.trim() || null, photo: chemin, cree_par: membre.id }),
      setErreur,
    )
    setOccupe(false)
    if (ok) {
      setTitre(''); setEmplacement(''); setDescription(''); setPhoto(null); setEnvoye(true)
      await apres()
    }
  }

  return (
    <form className="section formulaire" onSubmit={envoyer}>
      <h2 className="dsp">Nouveau signalement</h2>
      <input className="champ" required maxLength={120} placeholder="Quoi ? Ex. barre des gardiens voilée" aria-label="Quoi ?" value={titre} onChange={(e) => { setTitre(e.target.value); setEnvoye(false) }} />
      <input className="champ" maxLength={60} placeholder="Où ? Ex. table 3" aria-label="Où ?" value={emplacement} onChange={(e) => setEmplacement(e.target.value)} />
      <div role="group" aria-label="Gravité" className="choix">
        {config.signalements.gravites.map((g) => (
          <button key={g} type="button" aria-pressed={gravite === g} onClick={() => setGravite(g)}>{GRAVITES[g] ?? g}</button>
        ))}
      </div>
      <textarea className="champ" maxLength={1000} placeholder="Détails (facultatif)" aria-label="Détails" value={description} onChange={(e) => setDescription(e.target.value)} />
      <label className="petit-bouton" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {photo ? `Photo : ${photo.name.slice(0, 24)}` : 'Ajouter une photo'}
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      </label>
      <button className="bouton" disabled={occupe}>{occupe ? 'Envoi…' : 'Envoyer au bureau'}</button>
      {envoye && <p role="status" className="discret" style={{ margin: 0 }}>Merci, le bureau est prévenu.</p>}
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}
