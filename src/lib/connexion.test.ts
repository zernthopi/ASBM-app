import { describe, expect, it } from 'vitest'
import { adresseDeConnexion } from './connexion.ts'

describe('connexion par identifiant', () => {
  it('construit l’adresse technique', () => {
    expect(adresseDeConnexion(' Thomas.Pichon ')).toMatch(/^thomas\.pichon@/)
  })
  it('garde une adresse complète (anciens comptes)', () => {
    expect(adresseDeConnexion('moi@exemple.fr')).toBe('moi@exemple.fr')
  })
})
