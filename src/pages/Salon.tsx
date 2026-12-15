import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateHeure } from '../lib/format.ts'
import { useSession, type Membre } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'

interface Message { id: number; canal: string; auteur: string | null; texte: string; cree_le: string; supprime: boolean; systeme?: boolean }
type Canal = (typeof config.salon.canaux)[number] & { licences?: string[] }

/** Canal accessible ? rôle (asbm.config.yaml) + type de licence pour les canaux réservés (ex. Compétitions) */
function accessible(c: Canal, mode: 'lire' | 'ecrire', m: Pick<Membre, 'role' | 'type_licence'> | null, tousCanaux: boolean) {
  if (!m || !c[mode].includes(m.role)) return false
  return !c.licences || tousCanaux || (!!m.type_licence && c.licences.includes(m.type_licence))
}

/** Canaux que je peux lire (même règle que la base) */
export function mesCanaux(m: Pick<Membre, 'role' | 'type_licence'> | null, tousCanaux = false) {
  return (config.salon.canaux as Canal[]).filter((c) => accessible(c, 'lire', m, tousCanaux))
}

export default function Salon() {
  const { canal } = useParams()
  const { membre, peut } = useSession()
  const tous = peut('salon.tous_canaux')
  const canaux = mesCanaux(membre, tous)
  const actif = canaux.find((c) => c.id === canal) ?? canaux[0]
  if (!actif) return <p className="contenu alerte">Aucun canal accessible.</p>
  return (
    <div className="ecran">
      <EnTete titre="Salon" sousTitre={actif.libelle} />
      <main className="contenu" style={{ gap: 8 }}>
        <nav aria-label="Canaux" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {canaux.map((c) => (
            <Link key={c.id} to={`/salon/${c.id}`} className={`etiquette${c.id === actif.id ? ' sombre' : ''}`}
              aria-current={c.id === actif.id ? 'page' : undefined} style={{ fontSize: 14, padding: '8px 12px', textDecoration: 'none' }}>
              {c.libelle}
            </Link>
          ))}
        </nav>
        {actif.licences && <p className="discret" style={{ margin: 0, fontSize: 13 }}>Réservé aux licences {actif.licences.join(', ')} et au bureau.</p>}
        <FilCanal key={actif.id} id={actif.id} peutEcrire={accessible(actif, 'ecrire', membre, tous)} />
      </main>
    </div>
  )
}

function FilCanal({ id, peutEcrire }: { id: string; peutEcrire: boolean }) {
  const { membre, peut } = useSession()
  const moderateur = peut('salon.moderer')
  const { nom, annuaire } = useAnnuaire()
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const fin = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const charger = () =>
      supabase.from('messages').select('*').eq('canal', id).order('cree_le', { ascending: false }).limit(100)
        .then(({ data, error }) => (error ? setErreur(messageErreur(error)) : setMessages(((data ?? []) as Message[]).reverse())))
    void charger()
    const abonnement = supabase
      .channel(`salon-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `canal=eq.${id}` }, () => void charger())
      .subscribe()
    return () => void supabase.removeChannel(abonnement)
  }, [id])
  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length])

  async function envoyer(e?: FormEvent) {
    e?.preventDefault()
    if (!membre || !texte.trim()) return
    const t = texte
    setTexte('')
    const { error } = await supabase.from('messages').insert({ canal: id, auteur: membre.id, texte: t.trim() })
    if (error) {
      setTexte(t)
      setErreur(messageErreur(error))
    } else {
      const { data } = await supabase.from('messages').select('*').eq('canal', id).order('cree_le', { ascending: false }).limit(100)
      setMessages(((data ?? []) as Message[]).reverse())
    }
  }
  async function effacer(m: Message) {
    const autre = m.auteur !== membre?.id
    if (!window.confirm(autre ? `Effacer ce message${m.systeme ? ' automatique' : ` de ${nom(m.auteur)}`} pour tout le monde ?` : 'Effacer ce message ?')) return
    const { error } = await supabase.from('messages').update({ supprime: true }).eq('id', m.id)
    if (error) setErreur(messageErreur(error))
    else setMessages((l) => l?.map((x) => (x.id === m.id ? { ...x, supprime: true } : x)) ?? null)
  }

  // met en valeur les @prenom.nom (identifiant complet) puis les @Prénom connus
  const rendre = (t: string) => {
    const termes = [...annuaire.values()].flatMap((f) => [f.identifiant, f.prenom]).filter((x): x is string => !!x)
    if (!termes.length) return t
    const motifs = [...new Set(termes)].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    const re = new RegExp(`(@(?:${motifs.join('|')}))(?![\\p{L}\\d_-]|\\.[\\p{L}\\d])`, 'giu')
    return t.split(re).map((morceau, i) => (i % 2 ? <span key={i} className="mention">{morceau}</span> : <Fragment key={i}>{morceau}</Fragment>))
  }

  return (
    <>
      {messages === null && !erreur && <p className="discret">Chargement…</p>}
      {messages?.length === 0 && <p className="vide">Aucun message. Lance la conversation !</p>}
      <div className="liste" style={{ gap: 10 }}>
        {messages?.map((m) => {
          if (m.systeme) {
            if (m.supprime) return null
            return (
              <div key={m.id} className="message-systeme" role="note">
                <span>{m.texte}</span>
                <span className="meta">
                  {dateHeure(m.cree_le)}
                  {moderateur && <> · <button className="lien-bouton" style={{ fontSize: 11 }} onClick={() => effacer(m)}>Effacer</button></>}
                </span>
              </div>
            )
          }
          const moi = m.auteur === membre?.id
          return (
            <div key={m.id} className={`message${moi ? ' moi' : ''}`}>
              <span className="meta">{moi ? 'Toi' : nom(m.auteur)} · {dateHeure(m.cree_le)}</span>
              <div className="bulle">{m.supprime ? <i>message effacé</i> : rendre(m.texte)}</div>
              {(moi || moderateur) && !m.supprime && (
                <button className="lien-bouton" style={{ alignSelf: 'flex-end', fontSize: 12 }} onClick={() => effacer(m)}>Effacer</button>
              )}
            </div>
          )
        })}
        <div ref={fin} />
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {peutEcrire ? (
        <form className="composer" onSubmit={envoyer}>
          <textarea className="champ" rows={1} maxLength={2000} placeholder="Message… (@prenom.nom)" aria-label="Message"
            value={texte} onChange={(e) => setTexte(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void envoyer() } }} />
          <button className="bouton" disabled={!texte.trim()} aria-label="Envoyer">Envoyer</button>
        </form>
      ) : (
        <p className="discret">Lecture seule pour ton accréditation.</p>
      )}
    </>
  )
}
