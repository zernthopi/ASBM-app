/** « 18:30 » → 1110 (minutes depuis minuit) */
export function enMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) throw new Error(`heure invalide : ${hhmm}`)
  return h * 60 + m
}

/** 1110 → « 18:30 » */
export function enHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 1110 → « 18 h 30 » ; 1080 → « 18 h » (pour les textes) */
export function enTexte(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}

/** Valeurs possibles d'une horloge : de min à max, par pas. */
export function crans(minHHMM: string, maxHHMM: string, pas: number): number[] {
  const out: number[] = []
  for (let t = enMinutes(minHHMM); t <= enMinutes(maxHHMM); t += pas) out.push(t)
  return out
}

/** Date du jour à Marseille, au format AAAA-MM-JJ. */
export function aujourdhuiParis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(maintenant)
}

/** « 2026-11-16 » → « lundi 16 novembre » */
export function dateLongue(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )
}
