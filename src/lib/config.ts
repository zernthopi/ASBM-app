import brut from '../config.generated.json'
import type { ConfigNormalisee } from '../../scripts/config/build.ts'

/** Configuration du club (générée depuis asbm.config.yaml au build). */
export const config = brut as unknown as ConfigNormalisee

export type Module = keyof ConfigNormalisee['modules']
export const moduleActif = (m: Module) => config.modules[m]

export const euros = (centimes: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(centimes / 100)
