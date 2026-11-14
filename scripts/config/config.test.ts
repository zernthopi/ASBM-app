import { describe, expect, it } from 'vitest'
import { ConfigSchema } from './schema.ts'
import { chargerConfig, genererSql, normaliser } from './build.ts'

describe('asbm.config.yaml', () => {
  const c = chargerConfig()
  it('est valide', () => expect(c.version).toBe(1))
  it('développe « tous » et convertit en centimes', () => {
    const n = normaliser(c)
    expect(n.droits['seances.voir']).toHaveLength(Object.keys(c.roles).length)
    expect(n.tarifs.licences.find((l) => l.id === 'loisir')?.prix_centimes).toBe(7000)
    expect(n.tarifs.adhesion_salle_centimes).toBe(15000)
  })
  it('génère du SQL transactionnel', () => {
    const sql = genererSql(normaliser(c))
    expect(sql.startsWith('--')).toBe(true)
    expect(sql).toContain('begin;')
    expect(sql.trim().endsWith('commit;')).toBe(true)
  })
  it('refuse un rôle inconnu', () => {
    const faux = structuredClone(c) as Record<string, unknown> & typeof c
    faux.droits = { ...c.droits, 'cles.prendre': ['tresorier'] }
    const r = ConfigSchema.safeParse(faux)
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toContain('rôle inconnu')
  })
  it('refuse deux rôles uniques', () => {
    const faux = structuredClone(c)
    faux.roles.bureau = { libelle: 'Bureau', unique: true }
    expect(ConfigSchema.safeParse(faux).success).toBe(false)
  })
})
