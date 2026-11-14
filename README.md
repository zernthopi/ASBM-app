# Appli ASBM

Appli du club de baby-foot ASBM (Marseille), à installer sur l'écran d'accueil du téléphone. Aucun paiement dans l'appli.

- **Soirées** : agenda, créneau avec horloges arrivée/départ et courbe d'affluence, clés (ouverture, renfort, fermeture, « j'ouvre maintenant »), séances exceptionnelles, notifications.
- **Vie du club** : tâches libres, signalements avec photo, salon par canaux, évènements et tournois (jauge, bénévoles, déplacements), entraide, bilan d'AG.
- **Bureau** : trésorerie (caisse, banque, avances, journal), licences et versements partiels, buvette et stock, membres et accès.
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
1. Créer un projet sur supabase.com, région **Europe West (Paris)**.
2. Authentication › Sign In / Providers :
   - Email : activé ; « Confirm email » désactivé ; longueur du code (OTP) **6** ; durée 900 s.
   - **Allow anonymous sign-ins** : activé (invités).
   - Sign-ups : laisser activé (les comptes sont créés par invitation ; l'appli n'en crée pas d'elle-même).
3. Authentication › Emails › Templates › **Magic Link** : sujet « Ton code de connexion ASBM », corps = contenu de `supabase/templates/code.html`.
4. Authentication › Emails › **SMTP Settings** : brancher Brevo (ci-dessous). Puis Authentication › Rate Limits : e-mails par heure → 100.
5. Authentication › URL Configuration : Site URL = adresse de l'appli (ex. `https://<compte>.github.io/asbm-app/`).

### 2. Brevo (envoi des codes de connexion, gratuit jusqu'à 300 e-mails/jour)
1. Créer un compte sur brevo.com, vérifier l'adresse d'expédition (ou mieux : le domaine du club).
2. Paramètres › SMTP & API › générer une clé SMTP.
3. Dans Supabase (SMTP Settings) : hôte `smtp-relay.brevo.com`, port `587`, identifiant et clé SMTP Brevo, expéditeur « ASBM ».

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

### 4. Notifications push
1. Générer les clés (une fois, sur ton ordinateur) : `npx @pushforge/builder generate-vapid-keys`.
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

Photos : le déploiement crée le bucket privé `photos` (signalements, tickets de caisse), limité à 3 Mo par fichier ;
les photos sont réduites sur le téléphone avant l'envoi.

### 5. Premier président
Dans Supabase › SQL Editor (une seule fois) :
```sql
insert into public.membres (prenom, nom, email, role) values ('Prénom', 'Nom', 'adresse@exemple.fr', 'president');
```
Puis Authentication › Users › « Add user » avec la même adresse (« Auto confirm »). Les autres membres sont invités depuis l'appli.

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
`.github/workflows/reveil.yml` interroge Supabase tous les 3 jours (sinon pause après 7 jours sans activité). GitHub suspend les tâches planifiées d'un dépôt public sans activité depuis 60 jours : la sauvegarde nocturne (dépôt privé `asbm-sauvegardes`) fait aussi office de réveil.
