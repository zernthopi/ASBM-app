import { config } from './config.ts'
import { aujourdhuiParis } from './heures.ts'
import type { Membre } from './session.tsx'

/** Libellé d'un type de licence (config tarifs.licences), ou « Adhésion salle » */
export const libelleLicence = (t: string | null | undefined) =>
  !t ? 'Pas de licence' : t === 'salle' ? 'Adhésion salle' : t === 'essai' ? `Essai (${config.invites.seances_essai} séances)`
    : config.tarifs.licences.find((l) => l.id === t)?.libelle ?? t

/** Le rôle de ce membre dépend-il d'une licence valide ? (config acces.roles_soumis_licence) */
export const soumisLicence = (role: string) => config.acces.roles_soumis_licence.includes(role)

/** Licence échue → plus d'accès (la base applique la même règle) */
export const licenceEchue = (m: Pick<Membre, 'role' | 'fin_adhesion'> | null) =>
  !!m && soumisLicence(m.role) && !!m.fin_adhesion && m.fin_adhesion < aujourdhuiParis()

/** Saison en cours, ex. « 2026-2027 », d'après club.saison_debut */
export function saisonCourante(jour = aujourdhuiParis()) {
  const an = Number(jour.slice(0, 4))
  return jour.slice(5) >= config.club.saison_debut ? `${an}-${an + 1}` : `${an - 1}-${an}`
}
