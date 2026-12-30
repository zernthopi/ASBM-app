/** Affichage uniforme des noms : « Prénom Nom » (jamais l'identifiant prenom.nom ni une initiale). */
const majuscule = (mot: string) => mot.replace(/(^|[\s'’-])(\p{Ll})/gu, (_, sep: string, l: string) => sep + l.toUpperCase())

export function nomAffiche(p: { prenom: string; nom: string } | null | undefined, repli = 'Ancien membre') {
  if (!p) return repli
  return `${majuscule(p.prenom.trim())} ${majuscule(p.nom.trim())}`.trim() || repli
}
