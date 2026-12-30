# CLAUDE.md – appli ASBM

Appli web installable (PWA) du club de baby-foot ASBM (Marseille) : soirées, clés, tâches, salon, licences.
Skills du dépôt : `.claude/skills/asbm-club-app` (règles métier, à lire d'abord), `pwa-supabase-app-builder` (méthode), `app-rights-money-review` (revue avant fusion).

## Stack
React 18 + TypeScript strict + Vite 5 + vite-plugin-pwa · Supabase (Auth « identifiant + code » sans e-mail, comptes créés par le bureau via la fonction `inviter`, Postgres + RLS, Realtime, Storage, pg_cron, Edge Functions Deno) · GitHub Pages (HashRouter).

## Règles
- Interface en français, tutoiement, textes repris des maquettes `docs/maquettes/`.
- Toute variable métier ou tout droit : `asbm.config.yaml` + `scripts/config/schema.ts`. Jamais de rôle en dur.
- Chaque table : RLS + politiques + index + tests pgTAP dans la même modification.
- Argent en centimes entiers ; écritures financières par fonctions RPC journalisées, jamais supprimées.
- Heures : `Europe/Paris` ; pg_cron est en UTC.
- Migrations : nouveau fichier `supabase/migrations/AAAAMMJJHHMMSS_nom.sql`, compatible avec la version précédente de l'appli. Ne jamais modifier une migration déjà déployée.
- Pas de secret dans le dépôt (public). La clé `anon` est publique ; `service_role` seulement dans les Edge Functions.
- Pas de paiement dans l'appli.

## Vérifier avant de livrer
```
npm run config && npm run typecheck && npx vitest run && npm run build
CHROME_PATH=/usr/bin/google-chrome npx playwright test   # parcours en mode démo
PGURL=postgresql://postgres@localhost:54329/postgres scripts/db/test-local.sh   # ou : supabase db start && supabase test db
```

## Arborescence
- `asbm.config.yaml` – réglages du club ; `scripts/config/` – validation et génération
- `supabase/migrations/` – schéma, RLS, fonctions ; `supabase/tests/` – tests de droits ; `supabase/functions/` – Edge Functions
- `src/lib/` – logique (affluence, heures, session, config) ; `src/pages/` – écrans ; `src/components/`
- `docs/` – cahier des charges, plan, maquettes

## Avancement
- [x] Socle : config, rôles et droits, membres, journal, séances, présences, ouvertures, invités, connexion par code, accueil, installation, CI/CD, réveil
- [x] Soirées : Agenda, Créneau (horloges, courbe), clés, séances exceptionnelles, mode démo, tests Playwright
- [x] Notifications push : abonnements, préférences, file d'envoi, salle ouverte, alertes de clés (veille / jour même)
- [x] Vie du club : tâches, signalements (photos), salon (canaux, mentions), évènements et tournois (jauge, bénévoles, déplacement), entraide, bilan AG
- [x] Bureau : membres (accès, invitations, code du club), licences de la saison (`valider_licence`, accès coupé à la rentrée si non renouvelée)
- [x] Évolutions 15/12 : compta retirée (écrans, droits, config ; tables gardées en base), rôle Responsable informatique, onglet Paramètres, canaux Général/Compétitions/Bureau/Retours, annonces automatiques dans Général (`annonce_auto`), tâches avec durée et catégories en base (`categories_taches`), repères de clés sur la courbe, cours et évènements dans l'agenda
- [x] Séances (15/12 après-midi) : « je joue / je m'entraîne » (`presences.jeu`), mot du bureau (`noter_seance`, droit `seances.note`), suppression des séances exceptionnelles (`supprimer_seance`), rubrique clés retirée (porteurs repérés par leur présence, noms sur la courbe), invités à accueillir (pastille + annonce dans Général), tâches cachées aux invités, lien règles ITSF
- [x] Tournois (15/12) : page « Tous les tournois » (onglets Club / FFBF / ITSF / Résultats, filtres type, région, table, pays, joueurs du club) reprise du site asbm13.github.io ; `public/competitions.json` régénéré par `npm run competitions` (scripts/competitions, copie du collecteur du site) au déploiement et chaque matin ; agenda et accueil : tournois de la région (config `competitions`) + ITSF 250+ en France
- [x] Plus : cours techniques, boîte à idées
- [x] RGPD : purge nocturne, statistiques anonymes, export et suppression de compte, page « Tes données »

- [x] Annonces de présence différées (15/12) : `annonces_differees` + `publier_annonces_differees()` (pg_cron chaque minute), une seule annonce avec la dernière valeur `salon.delai_annonces_minutes` après la dernière modif

- [x] Modération du salon : droit `salon.moderer` (bureau), effacement de n'importe quel message (annonces auto comprises), journalisé ; `retirer_message` enlève aussi la mention « message effacé » (journal sans le texte), et un message effacé quitte la file des notifications

- [x] 30/12 : licence Essai (3 séances, rôle invité) ; statuts (président, bureau, informatique, clé) séparés de la licence (`acces.statuts`, `acces.role_par_licence`) ; tâches cachées à l'adhésion salle ; organigramme dans Club ; noms affichés « Prénom Nom » partout ; salon : suggestions @ et mention surlignée ; tâches : « faite par » au choix et correction des tâches finies (`modifier_tache_finie`, commentaire) ; push immédiats (déclencheur pg_net + `reserver_notifications`)

- [x] Push appli fermée (30/12) : abonnement perdu ou fait avec une ancienne clé VAPID recréé à l'ouverture (`src/lib/push.ts`), « Tester appli fermée » dans Paramètres (`tester_notification`, réception notée par `public/sw-push.js`, verdict `src/lib/testPush.ts`), aide batterie Android (Chrome reçoit, le WebAPK ASBM affiche : régler les deux) / Concentration iPhone, délai de la dernière vraie notification

- [x] Prévenir comme WhatsApp (30/12) : messages du salon (`salon_tout`) et annonces « clés et séances » (`annonces_salle`) notifiés par défaut, autres annonces au choix (`annonces_club`) ; type déduit par `_type_annonce` ; une notification regroupée par canal (`public/sw-push.js`) ; carte « Active les notifications » à l'accueil ; décompte des membres joignables (`membres_notifies`) ; envoi en parallèle

Tests : 205 pgTAP (droits, licences, salon, séances, annonces, modération, RGPD), 21 Vitest, 40 parcours Playwright (mode démo ; calendriers FFBF / ITSF fictifs via `e2e/competitions-fixture.ts`).
Connexion (02/12) : plus d'e-mail ni de SMTP ; identifiant `prenom.nom` + code à 6 chiffres donné par le bureau ; anciens comptes : e-mail complet comme identifiant.
Pistes : classements FFBF, annulation de séance avec notification, rappel des bénévoles (evenements.rappel_benevoles_jours_avant), rappel des tâches (taches.rappel_tache_prise_heures_avant) — les réglages existent déjà dans la config.
