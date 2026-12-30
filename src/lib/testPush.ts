/** Résultat du dernier « Tester appli fermée » : ce que dit le serveur, comparé à ce que le téléphone a reçu. */
export interface EnvoiTest { id: number; statut: string; cree_le: string }
export interface Reception { id?: number; envoye?: number; recu: number }
export type Verdict = { etat: 'attente' | 'ok' | 'retard' | 'bloque' | 'echec'; texte: string } | null

/** Au-delà, le téléphone a gardé la notification en attente (veille, économie de batterie) */
const DELAI_NORMAL_S = 60
const DELAI_ARRIVEE_S = 180

export function verdictTest(envoi: EnvoiTest | null, reception: Reception | null, maintenant = Date.now()): Verdict {
  if (!envoi) return null
  if (envoi.statut === 'echec' || envoi.statut === 'ignore')
    return { etat: 'echec', texte: 'L’envoi a échoué : désactive puis réactive les notifications sur ce téléphone.' }
  if (reception && reception.id === envoi.id) {
    const s = reception.envoye ? Math.max(0, Math.round((reception.recu - reception.envoye) / 1000)) : 0
    return s <= DELAI_NORMAL_S
      ? { etat: 'ok', texte: `Dernier test bien reçu par ce téléphone, ${s} s après l’envoi.` }
      : { etat: 'retard', texte: `Dernier test reçu ${Math.round(s / 60)} min après l’envoi : ton téléphone met l’appli en veille. Suis les étapes ci-dessous.` }
  }
  if ((maintenant - Date.parse(envoi.cree_le)) / 1000 < DELAI_ARRIVEE_S)
    return { etat: 'attente', texte: 'Test en route : ferme l’appli et éteins l’écran. La notification arrive dans les 2 minutes, reviens ensuite ici.' }
  return envoi.statut === 'envoye'
    ? { etat: 'bloque', texte: 'Dernier test envoyé, mais ce téléphone ne l’a pas reçu : il bloque l’appli en arrière-plan. Suis les étapes ci-dessous.' }
    : { etat: 'echec', texte: 'Le test n’est pas encore parti du serveur. Préviens le responsable informatique.' }
}

export async function lireReception(): Promise<Reception | null> {
  try {
    const r = await (await caches.open('asbm-push')).match(new URL('dernier-push-test', document.baseURI.split('#')[0]).href)
    return r ? ((await r.json()) as Reception) : null
  } catch {
    return null
  }
}
