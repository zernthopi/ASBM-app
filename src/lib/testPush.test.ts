import { describe, expect, it } from 'vitest'
import { resumeReception, verdictTest } from './testPush.ts'

const t0 = Date.parse('2026-12-30T15:00:00Z')
const envoi = (statut: string) => ({ id: 7, statut, cree_le: new Date(t0).toISOString() })

describe('test de notification appli fermée', () => {
  it('aucun test : rien à dire', () => expect(verdictTest(null, null)).toBeNull())
  it('reçu vite', () => expect(verdictTest(envoi('envoye'), { id: 7, envoye: t0, recu: t0 + 4000 }, t0)?.etat).toBe('ok'))
  it('reçu seulement à la réouverture', () => {
    const v = verdictTest(envoi('envoye'), { id: 7, envoye: t0, recu: t0 + 12 * 60_000 }, t0)
    expect(v?.etat).toBe('retard')
    expect(v?.texte).toContain('12 min')
  })
  it('la réception d’un ancien test ne compte pas', () =>
    expect(verdictTest(envoi('envoye'), { id: 6, envoye: t0, recu: t0 }, t0 + 600_000)?.etat).toBe('bloque'))
  it('en route, puis jamais parti', () => {
    expect(verdictTest(envoi('a_envoyer'), null, t0 + 30_000)?.etat).toBe('attente')
    expect(verdictTest(envoi('a_envoyer'), null, t0 + 600_000)?.etat).toBe('echec')
  })
  it('dernière vraie notification : à l’heure ou gardée par le téléphone', () => {
    expect(resumeReception(null)).toBeNull()
    expect(resumeReception({ envoye: t0, recu: t0 + 3000 })).toContain('arrivée 3 s après')
    expect(resumeReception({ envoye: t0, recu: t0 + 40 * 60_000 })).toMatch(/40 min après.*en attente/)
    expect(resumeReception({ envoye: t0, recu: t0 + 3 * 3600_000 })).toContain('3 h après')
  })
  it('aucun appareil', () => expect(verdictTest(envoi('ignore'), null, t0)?.etat).toBe('echec'))
})
