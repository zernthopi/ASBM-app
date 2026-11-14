---
name: app-rights-money-review
description: Audit an app's access rights (Supabase RLS), money handling and GDPR before release: test every role against every table, check cash/stock invariants, data retention and backups.
---

# Revue droits, argent et données personnelles

Avant chaque mise en service ou fusion qui touche une migration, une politique, une fonction RPC, un montant ou une donnée personnelle. De préférence par un agent qui n'a pas écrit le code.

## Droits
1. `select tablename from pg_tables where schemaname='public' and not rowsecurity` doit être vide. Vues : `security_invoker = true`. Fonctions `security definer` : `search_path = ''`. Buckets Storage : politiques.
2. Comparer la matrice rôle × droit du fichier config avec `role_droits`, et rôle × table × opération avec les politiques.
3. Tests pgTAP par rôle (`set local role authenticated; set local request.jwt.claims = '{"sub":"…"}'`) : lecture, création, modification, suppression ; données d'un autre membre ; `anon`.
4. Pièges : un membre qui change son rôle ou sa délégation ; invité au-delà des séances d'essai ; membre désactivé ; deux présidents ; canal privé du salon via Realtime ; fichiers accessibles par URL publique.
5. Aucun secret dans `dist`.

## Argent
- Centimes entiers ; pas de `float`.
- Invariants : solde caisse = Σ entrées − Σ sorties ; reste dû = tarif − Σ versements ≥ 0 ; stock = Σ achats − Σ ventes ≥ 0 ; chaque achat a exactement un mouvement (même transaction) ; mouvements jamais supprimés ni modifiés (écriture inverse) ; écart de caisse affiché, jamais corrigé en silence.
- Auteur + horodatage sur chaque écriture ; exports égaux à l'écran.

## RGPD
- Mention d'information, registre des traitements, minimisation.
- Purge nocturne selon les durées de la config (testée sur données datées).
- Export et suppression de son compte depuis l'appli ; demandes sous un mois.
- Hébergement UE ; sauvegardes chiffrées, clés chez deux personnes.

## Exploitation
Sauvegarde < 48 h, restauration testée ce trimestre, réveil vert, code de connexion reçu.

## Rapport
Par constat : gravité (bloquant / à corriger / remarque), fichier:ligne, scénario concret, correction, test ajouté. Pas de mise en service avec un bloquant ouvert.
