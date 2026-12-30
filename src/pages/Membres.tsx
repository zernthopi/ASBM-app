import { useEffect, useState, type FormEvent } from 'react'
import qrcode from 'qrcode-generator'
import EnTete from '../components/EnTete.tsx'
import { chargerAnnuaire } from '../lib/annuaire.ts'
import { config } from '../lib/config.ts'
import { dateCourte } from '../lib/format.ts'
import { aujourdhuiParis } from '../lib/heures.ts'
import { libelleLicence, licenceEchue, saisonCourante, soumisLicence } from '../lib/licence.ts'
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
function droitsDe(role: string) {
  return new Set(Object.entries(config.droits).filter(([, rs]) => (rs as string[]).includes(role)).map(([k]) => k))
}
const RESUMES: [string, string][] = [
  ['cles.prendre', 'prendre les clés'], ['licences.ecrire', 'valider les licences'], ['taches.creer', 'créer des tâches'],
  ['tournois.officiels.creer', 'créer les tournois officiels'], ['membres.inviter', 'créer des comptes et des codes'],
  ['membres.changer_role', 'changer les accès'], ['salon.ecrire', 'écrire dans le salon'], ['bilan_ag.voir', 'voir le bilan d’AG'],
]
/** Décompte des licenciés : « n découverte, m loisir, x compétition, a adhérent » */
const TYPES_DECOMPTE: [string, string][] = [
  ...config.tarifs.licences.map((l) => [l.id, l.libelle.replace(/^Licence /i, '')] as [string, string]),
  ['salle', 'adhérent'],
]
const TYPES_LICENCE: [string, string][] = [
  ['essai', `Essai (${config.invites.seances_essai} séances)`],
  ...config.tarifs.licences.map((l) => [l.id, l.libelle] as [string, string]),
  ['salle', 'Adhésion salle'],
]
/** Statuts donnés par le bureau, en plus de la licence (président, bureau, responsable informatique, clé de la salle) */
const STATUTS = config.acces.statuts as string[]
const estStatut = (role: string) => STATUTS.includes(role)
/** Rôle d'un membre sans statut, d'après sa licence (config acces.role_par_licence) */
function roleSelonLicence(type: string | null | undefined, roleActuel?: string) {
  const r = config.acces.role_par_licence
  if (type === 'essai') return r.essai
  if (type === 'salle') return r.salle
  if (type) return r.defaut
  return roleActuel && !estStatut(roleActuel) ? roleActuel : r.defaut
}

/** Membres et accès : comptes et codes, accréditations, licences de la saison, code du club. */
export default function Membres() {
  const { peut, membre: moi } = useSession()
  const liste = useDonnees<Membre[]>(() => supabase.rpc('liste_membres'))
  const notifies = useDonnees<string[]>(() => supabase.rpc('membres_notifies'))
  const joignable = (m: Membre) => !notifies.donnees || notifies.donnees.includes(m.id)
  const [ouvert, setOuvert] = useState<string | null>(null)
  const [filtre, setFiltre] = useState('tous')
  const [inviter, setInviter] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const membres = liste.donnees ?? []
  const actifs = membres.filter((m) => m.actif)
  // Licenciés : tous les membres actifs avec une licence en cours, quel que soit leur rôle (clé, bureau…)
  const licencies = actifs.filter((m) => m.type_licence && m.type_licence !== 'essai' && !(m.fin_adhesion && m.fin_adhesion < aujourdhuiParis()))
  const enEssai = actifs.filter((m) => m.type_licence === 'essai' || m.role === 'invite').length
  const aRenouveler = actifs.filter((m) => m.type_licence && m.fin_adhesion && m.fin_adhesion < aujourdhuiParis()).length
  const visibles = membres.filter((m) =>
    filtre === 'tous' ? m.actif
      : filtre === 'inactifs' ? !m.actif
      : filtre === 'sans-notif' ? m.actif && !joignable(m)
        : filtre.startsWith('lic:') ? licencies.includes(m) && m.type_licence === filtre.slice(4)
          : m.actif && m.role === filtre)
  const recharger = async () => { await liste.recharger(); await chargerAnnuaire(true) }

  return (
    <div className="ecran">
      <EnTete titre="Membres" sousTitre={`${actifs.length} membres actifs`} retour="/club" />
      <main className="contenu">
        <h2 className="titre-semaine dsp">Rôles</h2>
        <div className="tuiles">
          {roles.map(([id, r]) => (
            <button key={id} className="tuile" style={{ cursor: 'pointer', textAlign: 'left', borderColor: filtre === id ? 'var(--marine)' : undefined }}
              aria-pressed={filtre === id} onClick={() => setFiltre(filtre === id ? 'tous' : id)}>
              <span className="chiffre">{actifs.filter((m) => m.role === id).length}</span><span className="discret">{r.libelle}</span>
            </button>
          ))}
        </div>
        <h2 className="titre-semaine dsp">Licenciés · {licencies.length}</h2>
        <div className="tuiles">
          {TYPES_DECOMPTE.map(([id, libelle]) => (
            <button key={id} className="tuile" style={{ cursor: 'pointer', textAlign: 'left', borderColor: filtre === `lic:${id}` ? 'var(--marine)' : undefined }}
              aria-pressed={filtre === `lic:${id}`} onClick={() => setFiltre(filtre === `lic:${id}` ? 'tous' : `lic:${id}`)}>
              <span className="chiffre">{licencies.filter((m) => m.type_licence === id).length}</span><span className="discret">{libelle}</span>
            </button>
          ))}
        </div>
        {enEssai > 0 && <p className="discret" style={{ margin: 0, fontSize: 13 }}>+ {enEssai} en essai ({config.invites.seances_essai} séances), non compté{enEssai > 1 ? 's' : ''} dans les licenciés.</p>}
        {aRenouveler > 0 && <p className="discret" style={{ margin: 0, fontSize: 13 }}>{aRenouveler} licence{aRenouveler > 1 ? 's' : ''} échue{aRenouveler > 1 ? 's' : ''}, non comptée{aRenouveler > 1 ? 's' : ''}.</p>}
        {notifies.donnees && (
          <button className="lien-carte" style={{ font: 'inherit', textAlign: 'left', cursor: 'pointer', width: '100%' }} aria-pressed={filtre === 'sans-notif'}
            onClick={() => setFiltre(filtre === 'sans-notif' ? 'tous' : 'sans-notif')}>
            <span>🔔 {actifs.filter(joignable).length} sur {actifs.length} reçoivent les notifications
              <span className="discret" style={{ display: 'block', fontWeight: 400 }}>
                {filtre === 'sans-notif' ? 'Liste de ceux qui ne les ont pas activées · tout afficher' : 'Voir ceux qui ne les ont pas activées'}
              </span></span>
          </button>
        )}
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
                {licenceEchue(m) && <span className="etiquette attention">licence échue</span>}
              </button>
              <span className="discret">
                {m.identifiant ? `Identifiant : ${m.identifiant}` : m.role === 'invite' ? 'invité (code du club)' : 'pas encore de code'}{m.role === 'invite' ? ` · ${m.seances_venues}/${config.invites.seances_essai} séances d'essai` : ''}
                {m.role !== 'invite' && ` · ${libelleLicence(m.type_licence)}${m.fin_adhesion ? ` jusqu'au ${dateCourte(m.fin_adhesion)}` : soumisLicence(m.role) ? ' (à valider)' : ''}`}
              </span>
              {ouvert === m.id && m.role !== 'invite' && <NouveauCode m={m} apres={recharger} />}
              {ouvert === m.id && peut('licences.ecrire') && <FicheLicence m={m} apres={recharger} />}
              {ouvert === m.id && peut('membres.changer_role') && <FicheAcces m={m} estMoi={m.id === moi?.id} apres={recharger} setErreur={setErreur} />}
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}

/** Licence de la saison : sans validation, l'accès est coupé à la rentrée suivante (config acces.roles_soumis_licence). */
function FicheLicence({ m, apres }: { m: Membre; apres: () => Promise<void> }) {
  const saison = saisonCourante()
  const [type, setType] = useState(m.type_licence ?? config.tarifs.licences[0]!.id)
  const [erreur, setErreur] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  async function valider() {
    setErreur(null)
    const { data, error } = await supabase.rpc('valider_licence', { p_membre: m.id, p_type: type, p_saison: saison })
    if (error) return setErreur(messageErreur(error))
    setOk(`Licence ${libelleLicence(type)} validée jusqu'au ${dateCourte(String(data))}.`)
    await apres()
  }
  return (
    <div className="formulaire" style={{ marginTop: 6 }}>
      <span style={{ fontWeight: 700 }}>Licence {saison}</span>
      <div className="produit">
        <select className="champ nom" aria-label="Type de licence" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES_LICENCE.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
        </select>
        <button className="petit-bouton plein" onClick={valider}>Valider</button>
      </div>
      {soumisLicence(m.role) && (
        <span className="discret" style={{ fontSize: 12 }}>Sans licence validée pour la saison, l'accès à l'appli est coupé le 1er septembre.</span>
      )}
      {ok && <p className="discret" role="status" style={{ margin: 0 }}>{ok}</p>}
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  )
}

function FicheAcces({ m, estMoi, apres, setErreur }: { m: Membre; estMoi: boolean; apres: () => Promise<void>; setErreur: (e: string | null) => void }) {
  const [statut, setStatut] = useState(estStatut(m.role) ? m.role : '')
  const role = statut || roleSelonLicence(m.type_licence, m.role)
  const { membre: moi } = useSession()
  const avant = droitsDe(m.role)
  const apresChgt = droitsDe(role)
  const gagne = RESUMES.filter(([d]) => apresChgt.has(d) && !avant.has(d)).map(([, l]) => l)
  const perd = RESUMES.filter(([d]) => avant.has(d) && !apresChgt.has(d)).map(([, l]) => l)
  const changeUnique = config.roles[role as keyof typeof config.roles]?.unique && role !== m.role

  async function enregistrer() {
    if (changeUnique && !window.confirm(`${m.prenom} devient ${libelleRole(role)}. Le titulaire actuel passe au bureau. Continuer ?`)) return
    if (role !== m.role && !(await tenter(() => supabase.rpc('changer_role', { p_membre: m.id, p_role: role }), setErreur))) return
    await apres()
  }
  const activer = async () => {
    if (await tenter(() => supabase.rpc('activer_membre', { p_membre: m.id, p_actif: !m.actif }), setErreur)) await apres()
  }
  return (
    <div className="formulaire" style={{ marginTop: 6 }}>
      <span style={{ fontWeight: 700 }}>Statut <span className="discret" style={{ fontWeight: 400, fontSize: 12 }}>(en plus de la licence)</span></span>
      <div role="radiogroup" aria-label="Statut" className="liste" style={{ gap: 4 }}>
        <label className="interrupteur" style={{ minHeight: 40 }}>
          <span>Aucun <span className="discret" style={{ fontSize: 12 }}>· {libelleRole(roleSelonLicence(m.type_licence, m.role))} selon sa licence</span></span>
          <input type="radio" name={`statut-${m.id}`} checked={statut === ''} disabled={!!config.roles[m.role as keyof typeof config.roles]?.unique}
            onChange={() => setStatut('')} style={{ width: 22, height: 22 }} />
        </label>
        {STATUTS.map((id) => {
          const r = config.roles[id as keyof typeof config.roles] as { libelle: string; unique?: boolean }
          return (
            <label key={id} className="interrupteur" style={{ minHeight: 40 }}>
              <span>{r.libelle}</span>
              <input type="radio" name={`statut-${m.id}`} checked={statut === id}
                disabled={(estMoi && !!config.roles[m.role as keyof typeof config.roles]?.unique)
                  || (!!config.roles[m.role as keyof typeof config.roles]?.unique && !estMoi)
                  || (!!r.unique && moi?.role !== id)}
                onChange={() => setStatut(id)} style={{ width: 22, height: 22 }} />
            </label>
          )
        })}
      </div>
      {(gagne.length > 0 || perd.length > 0) && (
        <p className="alerte" style={{ margin: 0 }}>
          {gagne.length > 0 && <>Pourra : {gagne.join(', ')}. </>}{perd.length > 0 && <>Ne pourra plus : {perd.join(', ')}.</>}
        </p>
      )}
      <div className="actions">
        <button className="petit-bouton plein" disabled={role === m.role} onClick={enregistrer}>Enregistrer</button>
        {!estMoi && <button className="petit-bouton" onClick={activer}>{m.actif ? 'Désactiver' : 'Réactiver'}</button>}
      </div>
      <span className="discret" style={{ fontSize: 12 }}>Chaque changement est enregistré (qui, quand, quoi).</span>
    </div>
  )
}

/** Identifiant et code à donner en main propre (affichés une seule fois) */
/** Adresse de l'appli (là où elle est publiée), pour le message d'invitation */
const urlAppli = () => new URL(import.meta.env.BASE_URL, location.origin).href

function CarteCode({ identifiant, code, nom }: { identifiant: string; code: string; nom: string }) {
  const url = urlAppli()
  const texte = `Appli ${config.club.nom_court} – ${nom}\nOuvre : ${url}\nIdentifiant : ${identifiant}\nCode : ${code}\nPuis « Installer l'appli » pour l'avoir sur ton écran d'accueil.`
  return (
    <div className="alerte" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: 0 }}>
      <b>À donner à {nom} (affiché une seule fois)</b>
      <span>Appli : <b style={{ wordBreak: 'break-all' }}>{url}</b></span>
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
  const [statut, setStatut] = useState('')
  const [licence, setLicence] = useState(config.tarifs.licences.find((l) => l.id === 'loisir')?.id ?? config.tarifs.licences[0]!.id)
  const role = statut || roleSelonLicence(licence)
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [resultat, setResultat] = useState<{ identifiant: string; code: string; nom: string } | null>(null)
  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setOccupe(true)
    setErreur(null)
    const { data, error } = await supabase.functions.invoke('inviter', { body: { action: 'creer', prenom, nom, role, type_licence: licence || null } })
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
      <select className="champ" aria-label="Licence" value={licence} onChange={(e) => setLicence(e.target.value)}>
        {TYPES_LICENCE.map(([id, l]) => <option key={id} value={id}>{l}{id === 'essai' ? '' : ` ${saisonCourante()}`}</option>)}
        <option value="">Pas de licence</option>
      </select>
      <select className="champ" aria-label="Statut" value={statut} onChange={(e) => setStatut(e.target.value)}>
        <option value="">Aucun statut</option>
        {STATUTS.filter((id) => !config.roles[id as keyof typeof config.roles]?.unique).map((id) => (
          <option key={id} value={id}>{config.roles[id as keyof typeof config.roles]?.libelle}</option>
        ))}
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
