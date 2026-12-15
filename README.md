# Appli ASBM

Appli du club de baby-foot ASBM (Marseille), à installer sur l'écran d'accueil du téléphone. Aucun paiement dans l'appli.

- **Soirées** : accueil (semaine en cours + prochain tournoi), agenda (séances, cours, tournois, évènements), créneau avec horloges arrivée/départ et courbe d'affluence (repères 🔑 d'ouverture et de fermeture par les porteurs de clé), clés (ouverture, renfort, fermeture, « j'ouvre maintenant »), séances exceptionnelles, notifications.
- **Vie du club** : tâches (To-do / Mes tâches / Finies, durée, catégories éditables par le bureau), signalements avec photo, salon (Général, Compétitions, Bureau, Retours appli ; mentions @prenom.nom ; annonces automatiques dans Général), évènements et tournois (interne au club : ne remplace pas Coral ; partenaires, covoiturage, bénévoles), entraide, bilan d'AG en heures de bénévolat.
- **Bureau** : membres et accès (dont « Responsable informatique »), licences de la saison (découverte, loisir, compétition, adhésion salle) : sans renouvellement validé par le bureau, l'accès est coupé le 1er septembre. Plus de comptabilité dans l'appli (les anciennes écritures restent en base, intactes).
- **Plus** : cours techniques, boîte à idées.
- **RGPD** : purge automatique, export et suppression de son compte.

**Démarrage rapide : voir [docs/SUITE.md](docs/SUITE.md)** (publication, mode démo, suite du développement).

## Modifier les réglages du club
Tout est dans [`asbm.config.yaml`](asbm.config.yaml) : droits par accréditation, horaires, affluence, tarifs, notifications, durées de conservation, modules visibles.
1. Ouvrir le fichier sur GitHub, cliquer sur le crayon, modifier.
2. « Commit changes » → la vérification automatique signale toute erreur (en français).
3. Une fois la modification sur `main`, la base et l'appli sont mises à jour automatiquement.

Qui a quel rôle se règle dans l'appli (écran Membres), pas dans ce fichier.

## Mise en route (une seule fois)

### 1. Supabase (gratuit)
1. Créer un projet sur supabase.com (région Europe). À la création : décocher « Automatically expose new tables », cocher « Enable automatic RLS ».
2. Authentication › Sign In / Providers :
   - **Email** : activé, « Confirm email » **désactivé**. Il sert seulement de support aux comptes « identifiant + code » : **aucun e-mail n'est envoyé**, pas besoin de SMTP.
   - **Allow anonymous sign-ins** : activé (invités).
3. Authentication › URL Configuration : Site URL = adresse de l'appli (ex. `https://<compte>.github.io/asbm-app/`).

### 2. Connexion des membres : identifiant + code
- Le bureau ajoute chaque membre dans l'appli (Club › Membres et accès › Ajouter un membre) : l'appli crée l'identifiant (`prenom.nom`) et un **code à 6 chiffres**, affichés une fois, à donner en main propre ou par SMS.
- Code oublié : fiche du membre › « Nouveau code ». Chacun peut changer son code dans Club › « Changer mon code ».
- L'adresse technique du compte Supabase est construite par `technique.connexion.modele_adresse` dans `asbm.config.yaml`. Si Supabase la refuse (« email address invalid »), remplacer par une adresse à toi avec un `+`, ex. `monadresse+{id}@gmail.com`.

### 3. GitHub
Settings › Pages › Source : **GitHub Actions**.

Settings › Secrets and variables › Actions :

| Type | Nom | Valeur |
|---|---|---|
| Variable | `SUPABASE_URL` | Supabase › Project Settings › API › Project URL |
| Variable | `SUPABASE_ANON_KEY` | même page, clé `anon` / publishable (publique) |
| Variable | `SUPABASE_PROJECT_REF` | identifiant du projet (dans l'URL) |
| Secret | `SUPABASE_DB_URL` | Connect › **Session pooler** (avec le mot de passe de la base) |
| Secret | `SUPABASE_ACCESS_TOKEN` | supabase.com › Account › Access Tokens |

Ensuite, chaque modification fusionnée sur `main` déploie la base (migrations + config) puis l'appli.

### Tournois FFBF / ITSF
Rien à configurer : au déploiement et chaque matin (vers 6 h), `npm run competitions` récupère les calendriers et résultats
sur l'API publique api.tablesoccer.org (comme le site asbm13.github.io) et les met dans `public/competitions.json`.
Région de l'agenda, niveau ITSF minimum et horizon : section `competitions` de `asbm.config.yaml`.

### 4. Notifications push
1. Générer les clés (une fois, sur ton ordinateur) : `npx @pushforge/builder vapid`.
   Garde la clé privée (JSON) pour toi : elle ne va jamais dans le dépôt.
2. GitHub › Variables : `VAPID_PUBLIC_KEY` = clé publique.
3. Supabase › Edge Functions › Secrets :
   - `VAPID_PRIVATE_JWK` = clé privée (JSON complet)
   - `VAPID_CONTACT` = `mailto:` + e-mail du club
   - `SECRET_CRON` = une longue valeur aléatoire (ex. `openssl rand -hex 32`)
4. Supabase › SQL Editor (une fois) :
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'url_projet');
   select vault.create_secret('<même valeur que SECRET_CRON>', 'secret_cron');
   ```
5. Database › Extensions : vérifier que `pg_cron` et `pg_net` sont activées (sinon les activer, puis relancer le déploiement).
6. Le même `SECRET_CRON` sert à la fonction `maintenance` (effacement nocturne des photos purgées).

Photos : le déploiement crée le bucket privé `photos` (signalements), limité à 3 Mo par fichier ;
les photos sont réduites sur le téléphone avant l'envoi.

### 5. Premier président (une seule fois)
Supabase › SQL Editor :
```sql
insert into public.membres (prenom, nom, identifiant, email, role)
values ('Prénom', 'Nom', 'prenom.nom', 'prenom.nom@membres.asbm-marseille.fr', 'president');
```
(l'adresse = `modele_adresse` avec `{id}` remplacé par l'identifiant). Puis Authentication › Users › Add user › Create new user :
même adresse, un mot de passe de 6 chiffres, « Auto Confirm User » coché. Connexion dans l'appli : identifiant `prenom.nom` + ce code.

**Ancien compte créé avec un vrai e-mail** : se connecter en tapant l'e-mail complet comme identifiant. Pour lui donner un code sans e-mail :
```sql
update auth.users set encrypted_password = extensions.crypt('123456', extensions.gen_salt('bf'))
where email = 'ton.adresse@exemple.fr';   -- puis changer ce code dans Club › Changer mon code
```

## Développement
```
cp .env.example .env.local     # renseigner l'URL et la clé anon
npm install
npm run dev                    # http://localhost:5173
npx vitest run                 # calculs et config
npm run build
```
Tests de la base : `supabase db start && supabase test db` (Docker), ou sans Docker avec un Postgres 16 + pgTAP : `PGURL=… scripts/db/test-local.sh`.

## Réveil du projet gratuit
`.github/workflows/reveil.yml` interroge Supabase tous les 2 jours (un projet gratuit est mis en pause après 7 jours sans activité).
Si le projet est déjà en pause : Supabase › le projet › **Restore project** (quelques minutes), puis Actions › Réveil Supabase › Run workflow pour vérifier.
GitHub prévient par e-mail si le réveil échoue, et suspend les tâches planifiées d'un dépôt public sans activité depuis 60 jours : relancer « Run workflow » de temps en temps, ou faire un commit.
