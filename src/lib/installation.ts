/** iPhone/iPad (y compris iPadOS qui se présente comme un Mac) */
export const estIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Appli ouverte depuis l'écran d'accueil */
export const estInstallee = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true
