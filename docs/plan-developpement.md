# ASBM – Plan de développement de l'appli (12/11/2026, révisé le 14/11)

> **Mise à jour du 15/12/2026** : la comptabilité (trésorerie, caisse, buvette, versements, délégation « compta ») a été retirée de l'appli. Le bureau valide seulement la licence de la saison ; sans renouvellement, l'accès est coupé le 1er septembre. Nouveau rôle « Responsable informatique », onglet Paramètres, canaux Général / Compétitions / Bureau / Retours appli, annonces automatiques dans Général. Les passages ci-dessous sur l'argent sont historiques ; la référence à jour est `asbm.config.yaml` et `.claude/skills/asbm-club-app/SKILL.md`.

Base : cahier des charges `claude/app-mobile.md` et canevas « App ASBM – maquettes » (19 écrans).

## Solution retenue (proposée)
Appli web installable (PWA) + Supabase, hébergée gratuitement.

| Brique | Choix | Rôle |
|---|---|---|
| Interface | React + TypeScript + Vite, plugin PWA | écrans des maquettes, installable sur l'écran d'accueil |
| Comptes | Supabase Auth, **code à 6 chiffres reçu par e-mail** (pas de lien magique, voir points cruciaux) ; code d'invitation pour les invités ; envoi par un SMTP externe (Brevo ou Resend, gratuit) | pas de mot de passe à retenir |
| Données | Postgres Supabase, région **Paris (eu-west-3)** | toutes les données du club, dans l'UE |
| Droits | Row Level Security par accréditation (président, bureau, clé salle, licencié, adhérent salle, invité) + délégations | les finances individuelles ne sortent jamais hors bureau |
| Salon | Supabase Realtime | messages en direct |
| Photos | Supabase Storage | tickets, signalements |
| Alertes | pg_cron + Edge Functions + Web Push (VAPID) | « ouverture à prendre » la veille à 12 h, salle ouverte, tâches |
| Hébergement | GitHub Pages (dépôt public, routes en `#/…`) ou Cloudflare Pages (aperçu automatique de chaque modification) | 0 € |
| Réglages | fichier `asbm.config.yaml` dans le dépôt | droits et variables modifiables sans toucher au code |

Limites connues :
- Offre gratuite Supabase : pas de sauvegarde automatique (ni des fichiers Storage) → voir « Sauvegardes » ci-dessous.
- Projet gratuit mis en pause après 1 semaine sans activité → ping externe tous les 3 jours (voir points cruciaux).
- 2 projets actifs maximum en gratuit → un projet « test », un projet « prod ».
- iPhone : notifications seulement si l'appli est ajoutée à l'écran d'accueil (iOS 16.4+).
- Si un jour il faut être dans les stores : emballer la même appli avec Capacitor (compte Apple 99 $/an, Google 25 $ une fois). Pas nécessaire au départ.
- Passer au plan Pro Supabase (25 $/mois, sauvegardes quotidiennes, pas de pause) seulement si le club le décide.

Alternatives écartées : appli toute faite (Spond, SportEasy : pas de clés ni d'horaires fins), no-code (Glide : payant pour publier, courbe d'affluence et trésorerie difficiles), appli native React Native/Expo dès le départ (stores, frais, plus long).

## Fichier de configuration (`asbm.config.yaml`)
Tous les paramètres d'accès et variables d'ajustement sont dans un seul fichier YAML à la racine du dépôt, commenté en français :
- accréditations, délégation « compta » et **matrice des 29 droits** (qui peut prendre une clé, écrire dans le salon, voir la trésorerie…) ;
- séances régulières, fermetures, plage et pas des horloges, échelle d'affluence, poids du « peut-être » ;
- clés : nombre d'ouvreurs, heure de l'alerte (veille 12 h), relance du jour ;
- invités (3 séances d'essai), catégories de tâches, canaux du salon et leurs droits, gravités des signalements ;
- modules activés (Soirées, Vie du club, Bureau, Plus) ;
- tarifs, moyens de paiement, catégories de trésorerie, contenu de caisse, seuil de stock bas ;
- notifications par défaut et plage de silence ; durées de conservation RGPD ; compression des photos.

Ce qui n'y est pas : les secrets (dans les secrets GitHub/Supabase) et l'attribution des rôles aux personnes (écran Membres, journalisée).

Fonctionnement :
1. modification du fichier sur GitHub (même depuis le téléphone) → demande de fusion ;
2. la CI vérifie le fichier (schéma zod : rôles connus, heures valides, un seul président…) et refuse s'il est faux ;
3. à la fusion, un script génère `supabase/seed/config.sql` et met à jour les tables `parametres` et `role_droits` (RLS lit ces tables via `a_le_droit()`, car Postgres ne peut pas lire un fichier) ; le front lit le même fichier au build ;
4. redéploiement automatique. Un test vérifie que la matrice en base = le fichier.

## Points cruciaux (vérifiés le 14/11/2026)
| # | Point | Risque | Parade retenue |
|---|---|---|---|
| 1 | **Connexion sur iPhone** | une appli ajoutée à l'écran d'accueil ne partage pas sa session avec Safari : le lien magique connecte Safari, pas l'appli | code à 6 chiffres saisi dans l'appli (même fonction Supabase `signInWithOtp`, modèle d'e-mail avec `{{ .Token }}`) |
| 2 | **E-mails de connexion** | le service d'envoi intégré à Supabase est limité à quelques e-mails par heure et réservé à l'équipe du projet | SMTP externe gratuit (Brevo ou Resend) au nom du club, domaine authentifié (SPF/DKIM) ; relever la limite d'envoi dans Authentication › Rate Limits ; suivi des liens désactivé |
| 3 | **Mise en pause** | projet gratuit en pause après 7 jours sans activité ; une tâche planifiée interne ne réveille pas un projet déjà en pause | ping externe (GitHub Actions) tous les 3 jours sur une petite requête ; alerte si échec |
| 4 | **Notifications iPhone** | seulement si l'appli est sur l'écran d'accueil (iOS 16.4+) ; abonnements qui disparaissent parfois | écran d'aide à l'installation ; réabonnement à chaque ouverture ; nettoyage des abonnements expirés (codes 404/410) |
| 5 | **Envoi des notifications** | la librairie Node `web-push` ne marche pas dans les Edge Functions (Deno) | `@pushforge/builder` ; file d'envoi en table + pg_cron chaque minute + 3 essais |
| 6 | **Heures** | pg_cron tourne en UTC ; heure d'été/hiver | tâche chaque minute ou chaque heure qui compare l'heure de Paris en SQL (`now() at time zone 'Europe/Paris'`), jamais d'horaire UTC figé ; dates stockées en `timestamptz` |
| 7 | **Droits (RLS)** | une politique oubliée = données de tout le club lisibles | RLS activé sur toutes les tables (test qui échoue sinon) ; `(select auth.uid())` ; fonctions `security definer` avec `search_path = ''` ; index sur les colonnes des politiques ; tests par rôle |
| 8 | **Argent** | erreurs d'arrondi, écritures modifiées après coup | montants en centimes entiers ; mouvements jamais effacés (annulation par écriture inverse) ; journal de qui a fait quoi |
| 9 | **Hébergement GitHub Pages** | dépôt public obligatoire en gratuit ; pas de redirection pour les adresses internes d'une appli | aucun secret dans le dépôt (seule la clé publique Supabase côté navigateur) ; routes en `#/…` (HashRouter) ; `base` Vite réglé |
| 10 | **Limites gratuites** | 1 Go de fichiers, 50 Mo par fichier, pas de redimensionnement d'images côté Supabase en gratuit, 200 connexions temps réel simultanées, 10 Edge Functions | photos compressées sur le téléphone (WebP 1600 px) ; une seule connexion temps réel par appareil ; au plus 4 Edge Functions |
| 11 | **Mises à jour de l'appli** | un téléphone garde une vieille version en cache | bandeau « Nouvelle version – recharger » (service worker en mode prompt) ; migrations compatibles avec la version précédente |
| 12 | **RGPD** | données de ~50 personnes, dont argent et présences | mention d'information à l'inscription ; registre des traitements ; durées de conservation (fichier config) avec purge nocturne ; export et suppression de son compte depuis l'appli ; accès compta limité |

## Développement en une fois (« one shot »)
Avec Claude Code, l'appli complète (19 écrans) peut être écrite en une seule session longue, à partir des maquettes, du cahier des charges, de ce plan et du fichier config. Préalables :
- organisation GitHub du club avec le dépôt `asbm-app` (public) et `asbm-sauvegardes` (privé) ;
- projets Supabase « test » et « prod » (Paris), compte SMTP (Brevo/Resend) au nom du club ;
- clés VAPID générées, secrets renseignés dans GitHub et Supabase.

Déroulé : socle (config, schéma, RLS, auth par code) → tests de droits → écrans par lot (Soirées, Vie du club, Bureau, Plus) → tests de bout en bout → déploiement sur « test ». La mise en service reste progressive : bêta avec le bureau et les porteurs de clés, puis tout le club.

## Organisation
- **Pas de paiement dans l'appli** (décision de Thomas, 12/11) : les versements sont seulement enregistrés par le bureau (espèces, chèque, virement).
- **Comptes au nom du club**, pas à titre personnel : e-mail du club propriétaire de l'organisation GitHub, du projet Supabase, du nom de domaine éventuel. Au moins 2 administrateurs (dev + un membre du bureau). L'appli doit survivre à un changement de bureau ou de développeur.
- **Dépôt GitHub** : une issue par écran des maquettes (copie d'écran + critères d'acceptation), étiquettes par phase, README + schéma de données.
- **Boucle de travail avec Claude Code** :
  1. choisir une issue ;
  2. branche dédiée ; Claude Code écrit le code, la migration SQL et les tests à partir de la maquette ;
  3. demande de fusion → aperçu en ligne → test sur téléphone (iPhone + Android) ;
  4. fusion → déploiement automatique ; migrations appliquées sur « test » puis « prod ».
- **Migrations versionnées** (Supabase CLI) ; jamais de modification à la main en prod.
- **Tests** : tests de droits (un licencié ne lit pas la trésorerie, un invité ne prend pas de clé…), tests de bout en bout Playwright sur les parcours clés (je viens + heures, prendre l'ouverture, encaisser un versement, vendre à la buvette).
- **Bêta-testeurs** : bureau + porteurs de clés (~8 personnes) avant chaque ouverture à tous.

## Phases de mise en service (le code est écrit en une fois ; ces phases règlent l'ouverture aux membres et les essais)
| Phase | Durée | Contenu | Livrable |
|---|---|---|---|
| 0. Cadrage | 1–2 sem. | validation par le bureau : rôles et droits, données conservées et durée, vrais tarifs, porteurs de clés ; information des membres (RGPD) | cahier des charges signé, issues créées |
| 1. Socle | 1 week-end | dépôt, Supabase test/prod (Paris), auth + rôles + invités, charte du site, déploiement, sauvegardes | appli vide installable, connexion |
| 2. V1 « Soirées » | 2–3 sem. (dont 1–2 sem. d'essai en vraies soirées) | accueil, agenda, créneau (horloges, courbe d'affluence), clés et « j'ouvre maintenant », séances exceptionnelles, notifications | **mise en service réelle** pour tout le club |
| 3. V2 « Vie du club » | 2–3 sem. | tâches libres + signalements + bilan AG, salon, évènements et tournois avec bénévoles | fin de la gestion par messages éparpillés |
| 4. V3 « Bureau » | 2 sem. | trésorerie, licences et paiements partiels, buvette et stock, exports tableur ; tests de droits renforcés | prêt pour l'AG |
| 5. V4 « Plus » | au fil de l'eau | cours, déplacements, boîte à idées, partenaires, classements FFBF | — |

Révisé le 14/11 : le code des phases 1 à 5 est écrit d'un bloc (voir « Développement en une fois ») ; les fonctions des phases suivantes sont livrées masquées et activées au fil des essais. Total jusqu'à V3 : environ 1 mois et demi, fixé par les essais et les décisions du bureau. Révisé le 13/11 : la première estimation (3 à 4 mois) comptait un rythme de développement classique. Avec Claude Code, l'écriture du code n'est plus le facteur limitant ; ce qui fixe le calendrier : les décisions du bureau, les essais sur téléphones et en vraies soirées (3 par semaine), la relecture des droits d'accès et des calculs de caisse, et le temps disponible le soir.

## Sauvegardes
- Dépôt **privé** `asbm-sauvegardes` dans l'organisation GitHub du club, séparé du code (le dépôt du site et de l'appli peut rester public pour GitHub Pages).
- `sauvegarde.yml` : chaque nuit (2 h 17 UTC), GitHub Actions exporte rôles, structure et données avec la CLI Supabase (`supabase db dump`, méthode documentée par Supabase), via la chaîne **Session pooler** (les machines GitHub n'ont pas d'IPv6), compresse, **chiffre avec age** et commite dans `base/` ; l'historique git garde chaque version. Échec → e-mail de GitHub.
- `sauvegarde-photos.yml` : le 1er du mois, copie de tous les buckets Storage par l'accès S3 de Supabase (rclone), archive chiffrée publiée en release `photos-AAAA-MM`.
- Clés age : au moins deux personnes du bureau (ex. trésorier + développeur), clés privées gardées hors ligne ; clés publiques dans le secret `AGE_RECIPIENTS`.
- Restauration : déchiffrer, puis `psql` (rôles, structure, `session_replication_role = replica`, données) dans un projet vide ; essai sur le projet « test » une fois par trimestre. Procédure complète dans le README du dépôt.

## Lancement
- QR code affiché à la salle + message Facebook.
- Guide d'une page : iPhone (Safari → Partager → « Sur l'écran d'accueil », indispensable pour les notifications), Android (« Installer l'appli »).
- Démo de 5 min lors d'une soirée ; un canal « Retours appli » dans le salon.

## Schéma de données (première version)
membres (rôle, licence, masquer_bilan) · seances (date, début/fin officiels, exceptionnelle) · presences (membre, séance, arrivée, départ, statut oui/peut-être) · ouvertures (séance, membre, heure, type ouverture/renfort/fermeture, ouverte_a) · taches (type, statut, pris_par, fait_le, tournoi/évènement) · signalements (table, gravité, photo, votes, validé) · messages (canal, auteur) · evenements + benevolats · tournois + deplacements (trajets, logements, réservations) · cours + inscriptions · idees + soutiens · adhesions + versements · mouvements (date, montant, sens, moyen, caisse/banque, catégorie, lien, ticket) · produits + ventes + achats_stock · comptages_caisse · contenu_caisse · parametres + role_droits + delegations (copiés depuis le fichier config) · abonnements_push + file_notifications · journal (changements de rôle, mouvements).
