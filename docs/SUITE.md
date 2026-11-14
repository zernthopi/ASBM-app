# Reprendre le projet sur ton ordinateur

## 1. Publier sur GitHub (une fois)
Le dossier contient déjà tout l'historique git et l'adresse du dépôt `zernthopi/asbm-app`.

```bash
cd asbm-app
npm install
git push -u origin main
```
Ou demande simplement à Claude Code : « pousse la branche main sur GitHub ».

Puis sur GitHub, dans le dépôt : **Settings › Pages › Source : GitHub Actions**.
Le déploiement se relance tout seul ; l'appli est ensuite en ligne sur
`https://zernthopi.github.io/asbm-app/` **en mode démo** (données fictives) tant que Supabase
n'est pas branché. Tu peux l'installer sur ton téléphone pour l'essayer.

## 2. Brancher Supabase et les e-mails
Suivre le README, sections 1 à 5 (Supabase, Brevo, variables GitHub, notifications, premier président).
Dès que la variable `SUPABASE_URL` existe, le déploiement suivant publie la vraie appli.

## 3. Essayer en local
```bash
npm run demo        # appli avec données fictives : http://localhost:5173
npm run dev         # vraie appli (après avoir rempli .env.local)
npx vitest run      # calculs
npx playwright install chromium && npx playwright test   # parcours
```

## 4. Continuer le développement avec Claude Code
Claude Code lit `CLAUDE.md` et les skills de `.claude/skills/` automatiquement.
Fait : socle, module Soirées, notifications push. À faire, un module à la fois (une demande de fusion chacun) :

| Ordre | Demande à copier dans Claude Code |
|---|---|
| 1 | « Code le module Vie du club : écrans Tâches, Signaler, Salon (canaux de la config, temps réel, mentions → notifications), Évènements avec bénévoles et jauge, Tournoi, Entraide/covoiturage et Bilan d'AG, d'après docs/maquettes et le skill asbm-club-app. Migrations + RLS + tests pgTAP + tests Playwright en mode démo (ajoute les données fictives dans src/demo/client-demo.ts). Active le module dans asbm.config.yaml seulement à la fin. » |
| 2 | « Code le module Bureau : Trésorerie, Licences (versements partiels), Buvette (vente, ajout au stock → mouvement de trésorerie dans la même fonction RPC), Membres (6 accréditations, délégation compta, invitation via la fonction inviter, code du club en QR). Montants en centimes, mouvements jamais supprimés. Puis lance le skill app-rights-money-review. » |
| 3 | « Code le module Plus : Cours techniques, Déplacements (covoiturage, hébergement, restaurant), Boîte à idées, Partenaires. » |
| 4 | « Ajoute le RGPD : purge nocturne selon rgpd.conservation, export de mes données et suppression de mon compte depuis l'écran Club, mention d'information à l'inscription. » |
| 5 | « Fais une revue complète avec le skill app-rights-money-review par un agent séparé, puis corrige. » |

Après chaque module : vérifier sur ton téléphone avec le mode démo, puis fusionner.
