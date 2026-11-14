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
  const abo =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versUint8(cleVapid!) }))
  await enregistrer(abo)
  return 'actif'
}

/** À chaque ouverture : renouvelle l'abonnement (iOS en perd parfois). Silencieux en cas d'échec. */
export async function rafraichirPush() {
  try {
    if ((await etatPush()) !== 'actif') return
    const reg = await navigator.serviceWorker.ready
    let abo = await reg.pushManager.getSubscription()
    if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versUint8(cleVapid!) })
    await enregistrer(abo)
  } catch {
    /* rien : réessayé à la prochaine ouverture */
  }
}

export async function desactiverPush() {
  const reg = await navigator.serviceWorker.ready
  const abo = await reg.pushManager.getSubscription()
  if (abo) {
    await supabase.from('abonnements_push').delete().eq('endpoint', abo.endpoint)
    await abo.unsubscribe()
  }
}
