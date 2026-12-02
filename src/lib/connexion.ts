import { config } from './config.ts'

/** Ce que le membre tape (« thomas.pichon ») → adresse technique du compte. Une adresse complète est gardée telle quelle. */
export function adresseDeConnexion(identifiant: string): string {
  const id = identifiant.trim().toLowerCase()
  if (id.includes('@')) return id
  return config.technique.connexion.modele_adresse.replace('{id}', id).toLowerCase()
}
