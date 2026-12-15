---
name: asbm-club-app
description: Contexte et règles métier de l'appli mobile de l'ASBM (club de baby-foot de Marseille) : écrans, charte, accréditations, affluence, clés, tâches, salon, licences, fichier config.
---

# Appli ASBM – contexte et règles métier

À utiliser pour toute tâche sur ce dépôt. Méthode technique : skill `pwa-supabase-app-builder`. Avant une fusion qui touche droits, argent ou données personnelles : skill `app-rights-money-review`.

## Sources (à lire avant de coder)
- `docs/app-mobile.md` (cahier des charges), `docs/plan-developpement.md` (stack, points cruciaux), `asbm.config.yaml` (droits et variables).
- `docs/maquettes/*.dc.html` : 19 écrans. Chaque écran = une route ; reprendre textes, ordre et états. Les noms et chiffres des maquettes sont des exemples.

## Contexte
- ~50 licenciés + invités ; pseudo = prénom et nom. Soirées lun/mer/ven 18 h – 22 h (config).
- **Aucun paiement ni comptabilité dans l'appli** (retirée le 15/12) : le bureau valide seulement la licence de la saison.

## Charte
- Couleurs : marine #0B1D3A, ciel #2AA9E0, ciel clair #8FD6F5, bleu #075A8F, doux #3F5470, surface #EEF6FB, ambre #FFE9B0 / texte #5C3800 (alertes). Variables CSS dans `src/styles.css`.
- Polices auto-hébergées (@fontsource, pas de Google Fonts) : Big Shoulders Display (titres, classe `.dsp`), Atkinson Hyperlegible Next (texte).
- Barre du bas : Accueil, Agenda, Salon, Tâches, Club, Paramètres (Mon compte, installer, bilan, notifications, données).
- Ton : **tutoiement**, phrases courtes (comme les maquettes). « 18 h » dans les textes, « 18:00 » dans les champs.

## Écrans
Accueil, Bienvenue, Agenda, Créneau, Tournoi, Tâches, Entraide, Club, Signaler, Salon, Cours, Bilan (AG), Déplacement, Idées, Évènements, Membres, Paramètres. Modules : soirees, vie_du_club, bureau, plus (`modules:` de la config).

## Accréditations
Président (unique, ne se transmet que par lui ; tout, tournois officiels) › Bureau (clé de salle, licences, catégories de tâches) › Responsable informatique (comptes, codes, accès sauf présidence ; pas de clé) › Clé de salle › Licencié › Adhésion salle (compétiteurs d'autres clubs) › Invité/essai (3 séances). Plus de délégation. Matrice exacte : `droits:` de la config. Ne jamais coder un rôle en dur : `a_le_droit('<droit>')` en SQL, `peut('<droit>')` dans le front (affichage seulement ; la RLS décide).

## Connexion
- Membres : identifiant `prenom.nom` + code à 6 chiffres (`signInWithPassword` sur une adresse technique, `technique.connexion.modele_adresse`). Aucun e-mail envoyé. Comptes et nouveaux codes créés par la fonction `inviter` (actions `creer`, `nouveau_code`), code affiché une fois au bureau. Chacun change son code dans Paramètres.
- Invités : connexion anonyme + `devenir_invite(prénom, nom, code du club)` ; code créé par le bureau (`creer_code_invitation`), affiché à la salle en QR code (`#/?code=XXXX`).

## Règles métier
**Présence et horloges** : « Je viens » / « Peut-être », arrivée **et** départ au quart d'heure (plage `horloges`, 16:00–23:45). Départ > arrivée (contrainte SQL). Alerte douce si arrivée avant l'ouverture prévue ou départ après la fermeture.

**Affluence** : `src/lib/affluence.ts` (testé). Par tranche de 15 min, oui = 1, peut-être = 0,5 ; présent si arrivée ≤ t < départ. Courbe remplie d'un dégradé ; **échelle absolue commune** (0, 2, 4, 6, 8+). Libellés d'heures en `white-space: nowrap`.

**Clés** : plusieurs ouvreurs (max config, trigger SQL), « J'ouvre à HH:MM », renfort, fermeture ; « J'ouvre la salle maintenant » (`j_ouvre_maintenant`) → notification à tous. Pas d'ouvreur la veille à 12 h → alerte aux porteurs de clés ; relance le jour même. Séances exceptionnelles : bureau.

**Tâches** : rotation des tâches ménagères ; onglets To-do / Mes tâches / Finies ; durée (config `taches.durees_minutes`) demandée à « C'est fait » (`finir_tache(p_tache, p_duree_minutes)`) ; catégories dans la table `categories_taches` (bureau : ajouter, renommer, masquer ; jamais supprimer) ; bilan d'AG en heures (masquable par le membre).

**Salon** : canaux de la config ; un canal peut être réservé à des types de licence (`licences: [competition]`), le droit `salon.tous_canaux` passe outre. Mentions `@prenom.nom` (identifiant) ou `@Prénom`. Chacun efface ses messages ; le droit `salon.moderer` (bureau) efface n'importe lequel, annonces automatiques comprises (journal `salon.effacement`). Tous les changements d'état publics (évènements, tournois, cours, annonces, tâches, signalements, idées, séances exceptionnelles, clés, nouveaux membres) sont publiés dans `salon.canal_annonces` par les triggers `annonce_auto` (messages `systeme`, sans auteur ni notification) ; pas les présences des non-porteurs de clé.

**Licences** : types `tarifs.licences` + `salle` ; `valider_licence` (droit `licences.ecrire`) met `fin_adhesion` à la fin de saison (31/08). Rôles de `acces.roles_soumis_licence` : si `fin_adhesion` est passée, `a_le_droit` renvoie faux et l'appli affiche « Licence à renouveler ». `fin_adhesion` vide = pas encore validé = pas bloqué.

**Clés sur la courbe** : plus de rubrique « Les clés ». Porteur de clé = rôle du droit `cles.prendre` (🔑 à côté du nom) ; trait vert pointillé à la première arrivée d'un porteur venant « oui » (salle ouverte), trait rouge au dernier départ (fermeture), avec le nom. Les alertes « aucune clé annoncée » (`alertes_cles`) regardent ces présences. Un porteur présent le jour même peut encore signaler « J'ouvre la salle maintenant » (notification salle ouverte).

**Séances** : chaque présence dit « je joue » ou « je m'entraîne, je ne joue pas » (`presences.jeu`). Mot du bureau (`seances.note`, 1000 car., `noter_seance`, droit `seances.note`) : annonce avant, retour après ; publié dans Général. Le bureau supprime une séance exceptionnelle (`supprimer_seance` : inscrits prévenus, annonce) ; une soirée club s'annule. Invités (rôle `invite`) : pastille « invité · à accueillir », bandeau sur la séance, badge dans l'agenda et à l'accueil, annonce dans Général ; pas d'accès aux tâches. Présences des porteurs de clé et des invités annoncées dans Général (`annonce_presence`), pas celles des autres ; ces annonces sont différées (`annonces_differees`, `salon.delai_annonces_minutes`, 5 min) : chaque modification repousse l'annonce et seule la dernière valeur est publiée ; ajout puis retrait avant l'échéance = rien.

**Tous les tournois** (`/tournois`) : mêmes données et filtres que la page Compétitions du site du club (api.tablesoccer.org, collecteur `scripts/competitions/core.mjs` = copie de celui du site, à garder identique). Fichier statique `public/competitions.json` régénéré au déploiement et chaque matin (workflow Déploiement, planifié) ; si l'API ne répond pas, les données précédentes restent. L'agenda et l'accueil montrent les tournois FFBF de `competitions.region_ffbf` et les ITSF ≥ `agenda_itsf_min` en France (lien vers la page officielle), sans doublon avec un tournoi du club le même jour.

**Tournois du club** : l'inscription officielle reste sur Coral ; l'appli dit « J'y vais » (interne), annonces partenaire + covoiturage (+ hébergement, resto si extérieur).

**Signalements** : tout licencié signale (table, gravité, photo compressée), votes, validation bureau.

**Argent** : plus d'écran ni de droit de compta. Les tables historiques (mouvements, ventes…) restent en base, jamais supprimées. Tarifs de la config pour information : licence loisir 70 €, compétition 110 €, découverte (à compléter), adhésion salle 150 €.

**Membres** : 7 accréditations ; un seul président (trigger) ; seul le président transmet la présidence (`changer_role`) ; licence choisie à la création (fonction `inviter`, `type_licence`) ; tout est journalisé ; les anciens membres disparaissent de l'annuaire.

## Fichier config
`asbm.config.yaml` : vérifié par `scripts/config/schema.ts` (zod), généré par `npm run config` vers `src/config.generated.json` et `supabase/seed/config.sql`. Toute nouvelle variable métier va dans ce fichier (commentaire en français + valeur par défaut) et dans le schéma.

## Commandes
- `npm run dev` / `npm run build` / `npx vitest run`
- Base sans Docker : `PGURL=… scripts/db/test-local.sh` ; en CI : `supabase db start && supabase test db`.
