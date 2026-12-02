---
name: asbm-club-app
description: Contexte et règles métier de l'appli mobile de l'ASBM (club de baby-foot de Marseille) : écrans, charte, accréditations, affluence, clés, trésorerie, buvette, fichier config.
---

# Appli ASBM – contexte et règles métier

À utiliser pour toute tâche sur ce dépôt. Méthode technique : skill `pwa-supabase-app-builder`. Avant une fusion qui touche droits, argent ou données personnelles : skill `app-rights-money-review`.

## Sources (à lire avant de coder)
- `docs/app-mobile.md` (cahier des charges), `docs/plan-developpement.md` (stack, points cruciaux), `asbm.config.yaml` (droits et variables).
- `docs/maquettes/*.dc.html` : 19 écrans. Chaque écran = une route ; reprendre textes, ordre et états. Les noms et chiffres des maquettes sont des exemples.

## Contexte
- ~50 licenciés + invités ; pseudo = prénom et nom. Soirées lun/mer/ven 18 h – 22 h (config).
- **Aucun paiement dans l'appli** : on enregistre des versements, rien d'autre.

## Charte
- Couleurs : marine #0B1D3A, ciel #2AA9E0, ciel clair #8FD6F5, bleu #075A8F, doux #3F5470, surface #EEF6FB, ambre #FFE9B0 / texte #5C3800 (alertes). Variables CSS dans `src/styles.css`.
- Polices auto-hébergées (@fontsource, pas de Google Fonts) : Big Shoulders Display (titres, classe `.dsp`), Atkinson Hyperlegible Next (texte).
- Barre du bas : Accueil, Agenda, Salon, Tâches, Club (selon les modules actifs).
- Ton : **tutoiement**, phrases courtes (comme les maquettes). « 18 h » dans les textes, « 18:00 » dans les champs.

## Écrans
Accueil, Bienvenue, Agenda, Créneau, Tournoi, Tâches, Entraide, Club, Signaler, Salon, Cours, Bilan (AG), Déplacement, Idées, Évènements, Trésorerie, Licences, Buvette, Membres. Modules : soirees, vie_du_club, bureau, plus (`modules:` de la config).

## Accréditations
Président (unique ; tout, tournois officiels, compta) › Bureau (clé de caisse + clé de salle) › Clé de salle › Licencié › Adhésion salle (compétiteurs d'autres clubs) › Invité/essai (3 séances). Délégation « compta ». Matrice exacte : `droits:` de la config. Ne jamais coder un rôle en dur : `a_le_droit('<droit>')` en SQL, `peut('<droit>')` dans le front (affichage seulement ; la RLS décide).

## Connexion
- Membres : identifiant `prenom.nom` + code à 6 chiffres (`signInWithPassword` sur une adresse technique, `technique.connexion.modele_adresse`). Aucun e-mail envoyé. Comptes et nouveaux codes créés par la fonction `inviter` (actions `creer`, `nouveau_code`), code affiché une fois au bureau. Chacun change son code dans Club.
- Invités : connexion anonyme + `devenir_invite(prénom, nom, code du club)` ; code créé par le bureau (`creer_code_invitation`), affiché à la salle en QR code (`#/?code=XXXX`).

## Règles métier
**Présence et horloges** : « Je viens » / « Peut-être », arrivée **et** départ au quart d'heure (plage `horloges`, 16:00–23:45). Départ > arrivée (contrainte SQL). Alerte douce si arrivée avant l'ouverture prévue ou départ après la fermeture.

**Affluence** : `src/lib/affluence.ts` (testé). Par tranche de 15 min, oui = 1, peut-être = 0,5 ; présent si arrivée ≤ t < départ. Courbe remplie d'un dégradé ; **échelle absolue commune** (0, 2, 4, 6, 8+). Libellés d'heures en `white-space: nowrap`.

**Clés** : plusieurs ouvreurs (max config, trigger SQL), « J'ouvre à HH:MM », renfort, fermeture ; « J'ouvre la salle maintenant » (`j_ouvre_maintenant`) → notification à tous. Pas d'ouvreur la veille à 12 h → alerte aux porteurs de clés ; relance le jour même. Séances exceptionnelles : bureau.

**Tâches** : attribution libre, catégories de la config, historique pour le bilan d'AG (masquable par le membre).

**Signalements** : tout licencié signale (table, gravité, photo compressée), votes, validation bureau.

**Argent** : centimes entiers (`bigint`) ; la config est en euros, convertie au build. Tarifs : licence loisir 70 €, compétition 110 €, découverte (à compléter), adhésion salle 150 €. Versements partiels (max config), reste dû calculé. Mouvements jamais supprimés (écriture inverse). Buvette : « Vendu » = sortie de stock + recette ; « Ajouter au stock » = achat + mouvement de trésorerie dans la même fonction RPC.

**Membres** : 6 accréditations + délégation compta ; un seul président (trigger) ; transfert via `changer_role` ; tout est journalisé ; les anciens membres disparaissent de l'annuaire.

## Fichier config
`asbm.config.yaml` : vérifié par `scripts/config/schema.ts` (zod), généré par `npm run config` vers `src/config.generated.json` et `supabase/seed/config.sql`. Toute nouvelle variable métier va dans ce fichier (commentaire en français + valeur par défaut) et dans le schéma.

## Commandes
- `npm run dev` / `npm run build` / `npx vitest run`
- Base sans Docker : `PGURL=… scripts/db/test-local.sh` ; en CI : `supabase db start && supabase test db`.
