---
name: pwa-supabase-app-builder
description: Build a complete installable web app (PWA, React + Supabase) in one session from mockups and a spec: config file, schema, RLS, auth by email code, push, cron, backups, deploy.
---

# Construire une PWA React + Supabase

## Ordre de construction
1. Config d'abord (YAML + schéma zod + génération JSON/SQL). Postgres ne lit pas de fichier : la base reçoit une copie.
2. Schéma + RLS dans la même migration que chaque table.
3. Auth par code e-mail, invitations.
4. Tests de droits (pgTAP) avant les écrans.
5. Écrans par module, derrière `config.modules.<nom>`.
6. Notifications, cron, purges RGPD.
7. CI/CD, sauvegardes, réveil.

## RLS
- `enable row level security` sur toutes les tables (un test le vérifie).
- `(select auth.uid())` et `(select fonction())` dans les politiques.
- Fonctions `security definer` : `set search_path = ''`, noms qualifiés ; `revoke execute … from public, anon` puis `grant` ciblé.
- Index sur chaque colonne utilisée dans une politique.
- Politiques par opération, `with check` sur insert/update.
- Colonnes sensibles (e-mail) : `grant select (colonnes)` + fonction réservée.
- Écritures sensibles (rôles, argent) : uniquement par fonctions RPC qui vérifient le droit et journalisent.
- Jamais la clé `service_role` dans le front ni dans le dépôt.

## Connexion
- Pas de lien magique : sur iPhone, l'appli installée ne partage pas sa session avec Safari. Code : `signInWithOtp({ email, options: { shouldCreateUser: false } })` puis `verifyOtp({ email, token, type: 'email' })` ; modèle d'e-mail avec `{{ .Token }}`.
- SMTP externe obligatoire (Brevo, Resend) ; domaine authentifié ; limite relevée dans Authentication › Rate Limits.

## Notifications push
- Abonnement par appareil, renouvelé à chaque ouverture ; iOS : seulement appli installée (16.4+).
- Envoi depuis une Edge Function : `npm:@pushforge/builder` (pas `web-push`, incompatible Deno) ; file d'envoi en table + pg_cron + 3 essais ; supprimer l'abonnement sur 404/410 ; respecter la plage de silence.

## Heures
- pg_cron est en UTC : tâche fréquente qui compare `now() at time zone 'Europe/Paris'` aux heures de la config ; envois idempotents.
- `timestamptz` pour les instants ; `time` + date locale pour les horaires de séance.

## Offre gratuite
- Pause après 7 jours sans activité → ping externe tous les 3 jours (fonction `ping()` accordée à `anon`). GitHub désactive les tâches planifiées d'un dépôt public inactif depuis 60 jours.
- 1 Go de fichiers, 50 Mo par fichier, pas de transformation d'images → compression sur le téléphone.
- 200 connexions Realtime, 10 Edge Functions, 2 projets actifs.
- Pas de sauvegarde automatique → dump nocturne chiffré (age) dans un dépôt privé, via le Session pooler.

## Front
- HashRouter sur GitHub Pages, `base` Vite réglé, service worker en mode prompt + bandeau de mise à jour.
- Migrations compatibles avec la version N-1.
- Cibles tactiles ≥ 44 px, champs à 16 px (pas de zoom iOS), contraste AA.

## Terminé quand
Types, Vitest, `supabase test db`, build passent en CI ; aucune table sans RLS ; connexion par code testée sur iPhone installé ; notification reçue sur iPhone et Android ; sauvegarde et réveil verts ; README à jour.
