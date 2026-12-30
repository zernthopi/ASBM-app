import { flushSync } from 'react-dom'
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import EnTete from '../components/EnTete.tsx'
import { useAnnuaire } from '../lib/annuaire.ts'
import { effacerNotificationsCanal } from '../lib/push.ts'
import { nomAffiche } from '../lib/noms.ts'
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
  const [curseur, setCurseur] = useState(-1)
  const [choix, setChoix] = useState(0)
  const champ = useRef<HTMLTextAreaElement>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    const charger = () =>
      supabase.from('messages').select('*').eq('canal', id).order('cree_le', { ascending: false }).limit(100)
        .then(({ data, error }) => (error ? setErreur(messageErreur(error)) : setMessages(((data ?? []) as Message[]).reverse())))
    void charger()
    const abonnement = supabase
      .channel(`salon-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `canal=eq.${id}` }, () => void charger())
      // message retiré par le bureau : les suppressions ne se filtrent pas par canal
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, () => void charger())
      .subscribe()
    return () => void supabase.removeChannel(abonnement)
  }, [id])
  useEffect(() => {
    const lu = () => { if (document.visibilityState === 'visible') void effacerNotificationsCanal(id) }
    lu()
    document.addEventListener('visibilitychange', lu)
    return () => document.removeEventListener('visibilitychange', lu)
  }, [id, messages])
  useEffect(() => {
    // le service worker demande si ce canal est sous les yeux avant d'afficher une notification (public/sw-push.js)
    const repondre = (e: MessageEvent) => {
      if (e.data?.type === 'canal-affiche') e.ports[0]?.postMessage(document.visibilityState === 'visible' && e.data.url === `/salon/${id}`)
    }
    navigator.serviceWorker?.addEventListener('message', repondre)
    navigator.serviceWorker?.startMessages()
    return () => navigator.serviceWorker?.removeEventListener('message', repondre)
  }, [id])
  useEffect(() => {
    // bas de page (et non dernier message) : la zone de saisie et le menu recouvrent le bas de l'écran
    if (messages) window.scrollTo(0, document.documentElement.scrollHeight)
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

  /** Bureau : enlève aussi la mention « message effacé » */
  async function retirer(m: Message) {
    if (!window.confirm('Retirer aussi « message effacé » ? Il n’en restera rien dans le salon.')) return
    const { error } = await supabase.rpc('retirer_message', { p_message: m.id })
    if (error) setErreur(messageErreur(error))
    else setMessages((l) => l?.filter((x) => x.id !== m.id) ?? null)
  }

  // Suggestions en tapant « @ » : membres dont le prénom, le nom ou l'identifiant commence par ce qui suit
  const avant = curseur >= 0 ? texte.slice(0, curseur) : ''
  const enCours = /(?:^|\s)@([\p{L}\d._-]*)$/u.exec(avant)
  const sansAccent = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const suggestions = enCours
    ? [...annuaire.values()]
        .filter((f) => f.identifiant && f.id !== membre?.id && f.role !== 'invite')
        .filter((f) => {
          const q = sansAccent(enCours[1]!)
          return !q || [f.prenom, f.nom, f.identifiant!, `${f.prenom} ${f.nom}`].some((x) => sansAccent(x).startsWith(q))
        })
        .slice(0, 6)
    : []
  function mentionner(f: { identifiant: string | null }) {
    if (!enCours || !f.identifiant) return
    const debut = avant.length - enCours[1]!.length
    const nouveau = `${texte.slice(0, debut)}${f.identifiant} ${texte.slice(curseur)}`
    const pos = debut + f.identifiant.length + 1
    // tout de suite (et non à l'image suivante) : sinon le curseur recule sous les doigts si on tape vite
    flushSync(() => { setTexte(nouveau); setChoix(0) })
    champ.current?.focus()
    champ.current?.setSelectionRange(pos, pos)
    setCurseur(-1)
  }

  // Mentions : @prenom.nom (identifiant) ou @Prénom, affichées « @Prénom Nom » ; mises en avant si c'est moi
  const fiches = [...annuaire.values()]
  const parTerme = new Map<string, (typeof fiches)[number]>()
  for (const f of fiches) {
    if (f.identifiant) parTerme.set(f.identifiant.toLowerCase(), f)
    const memePrenom = fiches.filter((x) => x.prenom.toLowerCase() === f.prenom.toLowerCase())
    if (memePrenom.length === 1) parTerme.set(f.prenom.toLowerCase(), f) // @Prénom seulement s'il n'y a pas d'ambiguïté
  }
  const motifs = [...parTerme.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = motifs.length ? new RegExp(`@(${motifs.join('|')})(?![\\p{L}\\d_-]|\\.[\\p{L}\\d])`, 'giu') : null
  const mentionneMoi = (t: string) => !!re && [...t.matchAll(re)].some((m) => parTerme.get(m[1]!.toLowerCase())?.id === membre?.id)
  const rendre = (t: string) => {
    if (!re) return t
    const morceaux: (string | JSX.Element)[] = []
    let dernier = 0
    for (const m of t.matchAll(re)) {
      const f = parTerme.get(m[1]!.toLowerCase())
      morceaux.push(t.slice(dernier, m.index))
      morceaux.push(
        <span key={m.index} className={`mention${f?.id === membre?.id ? ' mention-moi' : ''}`} title={f?.identifiant ? `@${f.identifiant}` : undefined}>
          @{nomAffiche(f)}
        </span>,
      )
      dernier = m.index! + m[0].length
    }
    morceaux.push(t.slice(dernier))
    return morceaux.map((x, i) => (typeof x === 'string' ? <Fragment key={`t${i}`}>{x}</Fragment> : x))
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
          const pourMoi = !moi && !m.supprime && mentionneMoi(m.texte)
          return (
            <div key={m.id} className={`message${moi ? ' moi' : ''}${pourMoi ? ' pour-moi' : ''}`}>
              <span className="meta">{moi ? 'Toi' : nom(m.auteur)} · {dateHeure(m.cree_le)}</span>
              <div className="bulle">{m.supprime ? <i>message effacé</i> : rendre(m.texte)}</div>
              {(moi || moderateur) && !m.supprime && (
                <button className="lien-bouton" style={{ alignSelf: 'flex-end', fontSize: 12 }} onClick={() => effacer(m)}>Effacer</button>
              )}
              {moderateur && m.supprime && (
                <button className="lien-bouton" style={{ alignSelf: 'flex-end', fontSize: 12 }} onClick={() => retirer(m)}>Retirer</button>
              )}
            </div>
          )
        })}
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {peutEcrire ? (
        <form className="composer" onSubmit={envoyer}>
          {suggestions.length > 0 && (
            <ul className="suggestions" role="listbox" aria-label="Mentionner">
              {suggestions.map((f, i) => (
                <li key={f.id} role="option" aria-selected={i === choix}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => mentionner(f)}>
                    <b>{nomAffiche(f)}</b> <span className="discret">@{f.identifiant}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <textarea ref={champ} className="champ" rows={1} maxLength={2000} placeholder="Message… (@ pour mentionner)" aria-label="Message"
            value={texte} onChange={(e) => { setTexte(e.target.value); setCurseur(e.target.selectionStart ?? e.target.value.length) }}
            onSelect={(e) => setCurseur(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={(e) => {
              if (suggestions.length) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  setChoix((c) => (c + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length)
                  return
                }
                if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); mentionner(suggestions[choix] ?? suggestions[0]!); return }
                if (e.key === 'Escape') { setCurseur(-1); return }
              }
              if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void envoyer() }
            }} />
          <button className="bouton" disabled={!texte.trim()} aria-label="Envoyer">Envoyer</button>
        </form>
      ) : (
        <p className="discret">Lecture seule pour ton accréditation.</p>
      )}
    </>
  )
}
