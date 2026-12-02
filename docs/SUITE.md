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
Suivre le README, sections 1 à 5 (Supabase, connexion par identifiant, variables GitHub, notifications, premier président).
Dès que la variable `SUPABASE_URL` existe, le déploiement suivant publie la vraie appli.

## 3. Essayer en local
```bash
npm run demo        # appli avec données fictives : http://localhost:5173
npm run dev         # vraie appli (après avoir rempli .env.local)
npx vitest run      # calculs
npx playwright install chromium && npx playwright test   # parcours
```

## 4. Mettre en service progressivement
Toute l'appli est écrite. Dans `asbm.config.yaml`, la section `modules:` permet de n'ouvrir au club
qu'une partie à la fois (ex. d'abord `soirees`, puis `vie_du_club`, puis `bureau` et `plus`) :
passer une ligne à `false` masque les écrans correspondants, sans rien effacer.

Ordre conseillé :
1. Bêta avec le bureau et les porteurs de clés (2 semaines de soirées).
2. Tout le club : Soirées.
3. Vie du club, puis Bureau (après une revue des droits et de la caisse avec le skill `app-rights-money-review`).

## 5. Continuer avec Claude Code
Claude Code lit `CLAUDE.md` et les skills de `.claude/skills/` automatiquement. Exemples de demandes :
- « Ajoute le rappel des bénévoles 3 jours avant un évènement (réglage evenements.rappel_benevoles_jours_avant). »
- « Ajoute le rappel des tâches prises (taches.rappel_tache_prise_heures_avant). »
- « Fais une revue complète avec le skill app-rights-money-review, puis corrige. »
