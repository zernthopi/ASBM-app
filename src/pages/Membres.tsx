import { useEffect, useState, type FormEvent } from 'react'
import qrcode from 'qrcode-generator'
import EnTete from '../components/EnTete.tsx'
import { chargerAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'
import { messageErreur, supabase } from '../lib/supabase.ts'
import { tenter, useDonnees } from '../lib/useDonnees.ts'

interface Membre {
  id: string; prenom: string; nom: string; identifiant: string | null; email: string | null; compte: boolean; role: string; actif: boolean
  delegations: string[]; type_licence: string | null; fin_adhesion: string | null; seances_venues: number; cree_le: string
}
const roles = Object.entries(config.roles) as [string, { libelle: string; unique?: boolean }][]
const libelleRole = (r: string) => config.roles[r as keyof typeof config.roles]?.libelle ?? r

/** Ce que chaque accréditation permet (lisible), d'après la matrice des droits */
function droitsDe(role: string, delegations: string[]) {
  const d = new Set(Object.entries(config.droits).filter(([, rs]) => rs.includes(role)).map(([k]) => k))
  for (const dl of delegations) for (const k of config.delegations[dl as keyof typeof config.delegations]?.droits ?? []) d.add(k)
  return d
}
const RESUMES: [string, string][] = [
  ['cles.prendre', 'prendre les clés'], ['caisse.cle', 'tenir la caisse'], ['tresorerie.ecrire', 'faire la compta'],
  ['licences.ecrire', 'gérer les licences'], ['buvette.vendre', 'vendre à la buvette'], ['taches.creer', 'créer des tâches'],
  ['tournois.officiels.creer', 'créer les tournois officiels'], ['membres.changer_role', 'changer les accès'], ['salon.ecrire', 'écrire dans le salon'],
]

/** Membres et accès : accréditations (président), délégation compta, invitations, code du club. */
export default function Membres() {
  const { peut, membre: moi } = useSession()
  const liste = useDonnees<Membre[]>(() => supabase.rpc('liste_membres'))
  const [ouvert, setOuvert] = useState<string | null>(null)
  const [filtre, setFiltre] = useState('tous')
  const [inviter, setInviter] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const membres = liste.donnees ?? []
  const actifs = membres.filter((m) => m.actif)
  const visibles = membres.filter((m) => (filtre === 'tous' ? m.actif : filtre === 'inactifs' ? !m.actif : m.actif && m.role === filtre))
  const recharger = async () => { await liste.recharger(); await chargerAnnuaire(true) }

  return (
    <div className="ecran">
      <EnTete titre="Membres" sousTitre={`${actifs.length} membres actifs`} retour="/club" />
      <main className="contenu">
        <div className="tuiles">
          {roles.map(([id, r]) => (
            <button key={id} className="tuile" style={{ cursor: 'pointer', textAlign: 'left', borderColor: filtre === id ? 'var(--marine)' : undefined }}
              aria-pressed={filtre === id} onClick={() => setFiltre(filtre === id ? 'tous' : id)}>
              <span className="chiffre">{actifs.filter((m) => m.role === id).length}</span><span className="discret">{r.libelle}</span>
            </button>
          ))}
        </div>
        <div className="actions">
          <button className="petit-bouton plein" onClick={() => setInviter(!inviter)}>+ Ajouter un membre</button>
          <button className="petit-bouton" aria-pressed={filtre === 'inactifs'} onClick={() => setFiltre(filtre === 'inactifs' ? 'tous' : 'inactifs')}>Anciens</button>
        </div>
        {inviter && <Invitation apres={recharger} />}
        <CodeClub />
        {(erreur ?? liste.erreur) && <p className="erreur" role="alert">{erreur ?? liste.erreur}</p>}
        <div className="liste">
          {visibles.map((m) => (
            <div key={m.id} className="ligne">
              <button className="ligne-haut" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }}
                aria-expanded={ouvert === m.id} onClick={() => setOuvert(ouvert === m.id ? null : m.id)}>
                <span className="titre">{m.prenom} {m.nom}{m.id === moi?.id ? ' (toi)' : ''}</span>
                <span className={`etiquette${m.role === 'president' || m.role === 'bureau' ? ' sombre' : ''}`}>{libelleRole(m.role)}</span>
                {m.delegations.includes('compta') && <span className="etiquette ok">compta</span>}
              </button>
              <span className="discret">
                {m.identifiant ? `Identifiant : ${m.identifiant}` : m.role === 'invite' ? 'invité (code du club)' : 'pas encore de code'}{m.role === 'invite' ? ` · ${m.seances_venues}/${config.invites.seances_essai} séances d'essai` : ''}
                {m.fin_adhesion ? ` · adhésion jusqu'au ${dateCourte(m.fin_adhesion)}` : ''}
              </span>
              {ouvert === m.id && m.role !== 'invite' && <NouveauCode m={m} apres={recharger} />}
              {ouvert === m.id && peut('membres.changer_role') && <FicheAcces m={m} estMoi={m.id === moi?.id} apres={recharger} setErreur={setErreur} />}
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}

function FicheAcces({ m, estMoi, apres, setErreur }: { m: Membre; estMoi: boolean; apres: () => Promise<void>; setErreur: (e: string | null) => void }) {
  const [role, setRole] = useState(m.role)
  const [compta, setCompta] = useState(m.delegations.includes('compta'))
  const avant = droitsDe(m.role, m.delegations)
  const apresChgt = droitsDe(role, compta ? ['compta'] : [])
  const gagne = RESUMES.filter(([d]) => apresChgt.has(d) && !avant.has(d)).map(([, l]) => l)
  const perd = RESUMES.filter(([d]) => avant.has(d) && !apresChgt.has(d)).map(([, l]) => l)
  const changeUnique = config.roles[role as keyof typeof config.roles]?.unique && role !== m.role

  async function enregistrer() {
    if (changeUnique && !window.confirm(`${m.prenom} devient ${libelleRole(role)}. Le titulaire actuel passe au bureau. Continuer ?`)) return
    if (role !== m.role && !(await tenter(() => supabase.rpc('changer_role', { p_membre: m.id, p_role: role }), setErreur))) return
    if (compta !== m.delegations.includes('compta') &&
        !(await tenter(() => supabase.rpc('changer_delegation', { p_membre: m.id, p_delegation: 'compta', p_accorder: compta }), setErreur))) return
    await apres()
  }
  const activer = async () => {
    if (await tenter(() => supabase.rpc('activer_membre', { p_membre: m.id, p_actif: !m.actif }), setErreur)) await apres()
  }
  return (
    <div className="formulaire" style={{ marginTop: 6 }}>
      <div role="radiogroup" aria-label="Accréditation" className="liste" style={{ gap: 4 }}>
        {roles.map(([id, r]) => (
          <label key={id} className="interrupteur" style={{ minHeight: 40 }}>
            <span>{r.libelle}</span>
            <input type="radio" name={`role-${m.id}`} checked={role === id} disabled={estMoi && !!config.roles[m.role as keyof typeof config.roles]?.unique}
              onChange={() => setRole(id)} style={{ width: 22, height: 22 }} />
          </label>
        ))}
      </div>
      {(role === 'bureau' || role === 'president') && (
        <label className="interrupteur"><span>Délégation compta (trésorier)</span>
          <input type="checkbox" role="switch" checked={compta} onChange={(e) => setCompta(e.target.checked)} /></label>
      )}
      {(gagne.length > 0 || perd.length > 0) && (
        <p className="alerte" style={{ margin: 0 }}>
          {gagne.length > 0 && <>Pourra : {gagne.join(', ')}. </>}{perd.length > 0 && <>Ne pourra plus : {perd.join(', ')}.</>}
        </p>
      )}
      <div className="actions">
        <button className="petit-bouton plein" disabled={role === m.role && compta === m.delegations.includes('compta')} onClick={enregistrer}>Enregistrer</button>
        {!estMoi && <button className="petit-bouton" onClick={activer}>{m.actif ? 'Désactiver' : 'Réactiver'}</button>}
      </div>
      <span className="discret" style={{ fontSize: 12 }}>Chaque changement est enregistré (qui, quand, quoi).</span>
    </div>
  )
}

/** Identifiant et code à donner en main propre (affichés une seule fois) */
function CarteCode({ identifiant, code, nom }: { identifiant: string; code: string; nom: string }) {
  const texte = `Appli ASBM – ${nom}\nIdentifiant : ${identifiant}\nCode : ${code}`
  return (
    <div className="alerte" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: 0 }}>
      <b>À donner à {nom} (affiché une seule fois)</b>
      <span>Identifiant : <b style={{ fontSize: 18 }}>{identifiant}</b></span>
      <span>Code : <b className="dsp" style={{ fontSize: 26, letterSpacing: '0.15em' }}>{code}</b></span>
      <div className="actions">
        <button type="button" className="petit-bouton" onClick={() => void navigator.clipboard?.writeText(texte)}>Copier</button>
        {'share' in navigator && (
          <button type="button" className="petit-bouton" onClick={() => void navigator.share({ text: texte }).catch(() => undefined)}>Envoyer (SMS…)</button>
        )}
      </div>
    </div>
  )
}

function NouveauCode({ m, apres }: { m: Membre; apres: () => Promise<void> }) {
  const [resultat, setResultat] = useState<{ identifiant: string; code: string } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  async function generer() {
    if (m.compte && !window.confirm(`Remplacer le code de ${m.prenom} ? L'ancien ne marchera plus.`)) return
    setErreur(null)
    const { data, error } = await supabase.functions.invoke('inviter', { body: { action: 'nouveau_code', membre_id: m.id } })
    const r = data as { identifiant?: string; code?: string; erreur?: string } | null
    if (error || r?.erreur || !r?.code) return setErreur(r?.erreur ?? messageErreur(error))
    setResultat({ identifiant: r.identifiant ?? '', code: r.code })
    await apres()
  }
  return (
    <div className="formulaire" style={{ marginTop: 6 }}>
      {resultat ? <CarteCode identifiant={resultat.identifiant} code={resultat.code} nom={m.prenom} /> : (
        <button className="petit-bouton" onClick={generer}>{m.compte ? 'Nouveau code (oubli)' : 'Créer son code de connexion'}</button>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  )
}

function Invitation({ apres }: { apres: () => Promise<void> }) {
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [role, setRole] = useState('licencie')
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [resultat, setResultat] = useState<{ identifiant: string; code: string; nom: string } | null>(null)
  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setOccupe(true)
    setErreur(null)
    const { data, error } = await supabase.functions.invoke('inviter', { body: { action: 'creer', prenom, nom, role } })
    setOccupe(false)
    const r = data as { identifiant?: string; code?: string; erreur?: string } | null
    if (error || r?.erreur || !r?.code) return setErreur(r?.erreur ?? messageErreur(error))
    setResultat({ identifiant: r.identifiant ?? '', code: r.code, nom: prenom })
    setPrenom('')
    setNom('')
    await apres()
  }
  return (
    <form className="section formulaire" onSubmit={envoyer}>
      <h2 className="dsp">Ajouter un membre</h2>
      {resultat && <CarteCode {...resultat} />}
      <div className="deux-colonnes">
        <input className="champ" required placeholder="Prénom" aria-label="Prénom" value={prenom} onChange={(e) => setPrenom(e.target.value)} />
        <input className="champ" required placeholder="Nom" aria-label="Nom" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <select className="champ" aria-label="Accréditation" value={role} onChange={(e) => setRole(e.target.value)}>
        {roles.filter(([id, r]) => !r.unique && id !== 'invite').map(([id, r]) => <option key={id} value={id}>{r.libelle}</option>)}
      </select>
      <span className="discret" style={{ fontSize: 12 }}>Pas d'e-mail : l'appli crée un identifiant et un code à 6 chiffres à lui donner en main propre (ou par SMS).</span>
      <button className="bouton" disabled={occupe}>{occupe ? 'Création…' : 'Créer le compte'}</button>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  )
}

/** Code du club pour les invités (affiché en QR code à la salle) */
function CodeClub() {
  const [code, setCode] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const codes = useDonnees<{ code: string; expire_le: string; utilisations: number }[]>(
    () => supabase.from('codes_invitation').select('code, expire_le, utilisations').order('expire_le', { ascending: false }).limit(1),
  )
  useEffect(() => {
    const c = codes.donnees?.[0]
    if (c && new Date(c.expire_le) > new Date()) setCode(c.code)
  }, [codes.donnees])
  const lien = code ? `${location.origin}${location.pathname}#/?code=${code}` : ''
  const svg = (() => {
    if (!lien) return ''
    const qr = qrcode(0, 'M')
    qr.addData(lien)
    qr.make()
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })
  })()
  const nouveau = async () => {
    const { data, error } = await supabase.rpc('creer_code_invitation')
    if (error) setErreur(messageErreur(error))
    else setCode(String(data))
  }
  return (
    <details className="ligne">
      <summary className="ligne-haut"><span className="titre">Code du club (invités)</span><span className="etiquette">{code ?? '—'}</span></summary>
      <div className="formulaire" style={{ marginTop: 8 }}>
        {code ? (
          <>
            <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} aria-label={`QR code du code ${code}`} />
            <p style={{ margin: 0, textAlign: 'center' }} className="dsp">{code}</p>
            <span className="discret" style={{ fontSize: 12 }}>À afficher à la salle : scanner le QR code ouvre l'appli avec le code déjà rempli.
              Valable {config.invites.code_invitation_valide_jours} jours.</span>
          </>
        ) : <span className="discret">Aucun code valide.</span>}
        <button className="petit-bouton" onClick={nouveau}>Nouveau code</button>
        {erreur && <p className="erreur">{erreur}</p>}
      </div>
    </details>
  )
}
