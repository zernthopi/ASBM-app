import { useEffect, useState } from 'react'

/** iPhone/iPad (y compris iPadOS qui se présente comme un Mac) */
export const estIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Appli ouverte depuis l'écran d'accueil */
export const estInstallee = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Navigateur intégré à une autre appli (Facebook, Messenger, Instagram, Gmail…) : pas d'installation possible */
export const estNavigateurIntegre = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|; wv\)|GSA\//i.test(navigator.userAgent)

interface EvenementInstallation extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome (Android, ordinateur) propose l'installation par cet évènement : on le garde pour un bouton « Installer »
let invite: EvenementInstallation | null = null
const abonnes = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    invite = e as EvenementInstallation
    abonnes.forEach((f) => f())
  })
  window.addEventListener('appinstalled', () => {
    invite = null
    abonnes.forEach((f) => f())
  })
}

/** Bouton « Installer l'appli » quand le navigateur le permet (Chrome Android) */
export function useInstallation() {
  const [, maj] = useState(0)
  useEffect(() => {
    const f = () => maj((n) => n + 1)
    abonnes.add(f)
    return () => {
      abonnes.delete(f)
    }
  }, [])
  return {
    possible: invite !== null,
    installer: async () => {
      if (!invite) return false
      await invite.prompt()
      const { outcome } = await invite.userChoice
      invite = null
      abonnes.forEach((f) => f())
      return outcome === 'accepted'
    },
  }
}
