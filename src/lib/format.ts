/** « 12,5 » ou « 12.50 » → 1250 centimes ; null si invalide */
export function versCentimes(saisie: string): number | null {
  const t = saisie.trim().replace(/\s|€/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  return Math.round(Number(t) * 100)
}

export const euros = (centimes: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(centimes / 100)

export const dateCourte = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))

export const dateHeure = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso))

/** Télécharge un tableau en CSV (séparateur « ; » pour Excel en français) */
export function telechargerCsv(nom: string, lignes: (string | number | null)[][]) {
  const csv = lignes
    .map((l) => l.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\r\n')
  telecharger(nom, '﻿' + csv, 'text/csv;charset=utf-8')
}

export function telecharger(nom: string, contenu: string, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const CATEGORIES: Record<string, string> = {
  licences: 'Licences', buvette: 'Buvette', achats_stock: 'Achats buvette', tournois: 'Tournois', materiel: 'Matériel',
  subventions: 'Subventions', transferts: 'Transferts', remboursements: 'Remboursements', divers: 'Divers',
}
export const libelleCategorie = (c: string) => CATEGORIES[c] ?? c
