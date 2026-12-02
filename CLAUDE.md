# CLAUDE.md – appli ASBM

Appli web installable (PWA) du club de baby-foot ASBM (Marseille) : soirées, clés, tâches, salon, trésorerie.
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
- [x] Bureau : trésorerie (journal immuable, caisse, dépôts, avances), licences (versements partiels, relances), buvette (vente, stock, inventaire), membres (accès, délégation, invitations, code du club)
- [x] Plus : cours techniques, boîte à idées
- [x] RGPD : purge nocturne, statistiques anonymes, export et suppression de compte, page « Tes données »

Tests : 123 pgTAP (droits, argent, RGPD), 14 Vitest, 13 parcours Playwright (mode démo).
Connexion (02/12) : plus d'e-mail ni de SMTP ; identifiant `prenom.nom` + code à 6 chiffres donné par le bureau ; anciens comptes : e-mail complet comme identifiant.
Pistes : classements FFBF, annulation de séance avec notification, rappel des bénévoles (evenements.rappel_benevoles_jours_avant), rappel des tâches (taches.rappel_tache_prise_heures_avant) — les réglages existent déjà dans la config.
