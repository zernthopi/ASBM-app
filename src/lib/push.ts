import { supabase } from './supabase.ts'
import { estInstallee, estIOS } from './installation.ts'

const cleVapid = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export type EtatPush = 'indisponible' | 'installer-iphone' | 'refuse' | 'a-activer' | 'actif'

function versUint8(base64url: string) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export async function etatPush(): Promise<EtatPush> {
  if (!cleVapid || !('serviceWorker' in navigator)) return 'indisponible'
  if (estIOS() && !estInstallee()) return 'installer-iphone' // iOS : notifications seulement depuis l'écran d'accueil
  if (!('PushManager' in window) || !('Notification' in window)) return 'indisponible'
  if (Notification.permission === 'denied') return 'refuse'
  const reg = await navigator.serviceWorker.ready
  const abo = await reg.pushManager.getSubscription()
  return abo && Notification.permission === 'granted' ? 'actif' : 'a-activer'
}

// Choix de ce téléphone : permet de recréer un abonnement perdu sans réabonner quelqu'un qui a désactivé
const CLE_CHOIX = 'asbm-push'
const lireChoix = () => { try { return localStorage.getItem(CLE_CHOIX) } catch { return null } }
const noterChoix = (v: 'oui' | 'non') => { try { localStorage.setItem(CLE_CHOIX, v) } catch { /* navigation privée */ } }

/** Ce téléphone a coupé les notifications exprès : ne plus les proposer */
export const pushRefuse = () => lireChoix() === 'non'

/** Abonnement valable de ce téléphone : recréé s'il a disparu ou s'il a été fait avec une ancienne clé du club */
async function abonner(reg: ServiceWorkerRegistration) {
  const cle = versUint8(cleVapid!)
  const abo = await reg.pushManager.getSubscription()
  if (abo) {
    const sienne = abo.options.applicationServerKey
    if (!sienne || memesOctets(new Uint8Array(sienne), cle)) return abo
    await abo.unsubscribe()
  }
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle })
}
const memesOctets = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])

async function enregistrer(abo: PushSubscription) {
  const j = abo.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await supabase.rpc('enregistrer_abonnement', {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys.p256dh,
    p_auth: j.keys.auth,
    p_appareil: navigator.userAgent,
  })
  if (error) throw error
}

/** Demande l'autorisation (doit suivre un geste de l'utilisateur, ex. un bouton). */
export async function activerPush(): Promise<EtatPush> {
  if ((await etatPush()) === 'indisponible') return 'indisponible'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'refuse' : 'a-activer'
  const reg = await navigator.serviceWorker.ready
  await enregistrer(await abonner(reg))
  noterChoix('oui')
  return 'actif'
}

/** À chaque ouverture : renouvelle l'abonnement, et le recrée si le téléphone l'a perdu. Silencieux en cas d'échec. */
export async function rafraichirPush() {
  try {
    const etat = await etatPush()
    const perdu = etat === 'a-activer' && Notification.permission === 'granted' && lireChoix() === 'oui'
    if (etat !== 'actif' && !perdu) return
    await enregistrer(await abonner(await navigator.serviceWorker.ready))
    noterChoix('oui')
  } catch {
    /* rien : réessayé à la prochaine ouverture */
  }
}

/** Retire de l'écran les notifications d'un canal qu'on est en train de lire (même étiquette que public/sw-push.js) */
export async function effacerNotificationsCanal(canal: string) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    for (const n of (await reg?.getNotifications({ tag: `asbm-salon-${canal}` })) ?? []) n.close()
  } catch {
    /* notifications indisponibles sur cet appareil */
  }
}

export async function desactiverPush() {
  noterChoix('non')
  const reg = await navigator.serviceWorker.ready
  const abo = await reg.pushManager.getSubscription()
  if (abo) {
    await supabase.from('abonnements_push').delete().eq('endpoint', abo.endpoint)
    await abo.unsubscribe()
  }
}
