# ASBM – Application mobile du club (proposition du 11/11/2026, mise à jour le soir même)

> **Mise à jour du 15/12/2026** : la comptabilité (trésorerie, caisse, buvette, versements, délégation « compta ») a été retirée de l'appli. Le bureau valide seulement la licence de la saison ; sans renouvellement, l'accès est coupé le 1er septembre. Nouveau rôle « Responsable informatique », onglet Paramètres, canaux Général / Compétitions / Bureau / Retours appli, annonces automatiques dans Général. Les passages ci-dessous sur l'argent sont historiques ; la référence à jour est `asbm.config.yaml` et `.claude/skills/asbm-club-app/SKILL.md`.

Maquettes : canevas « App ASBM – maquettes » (19 écrans, charte du site : marine #0B1D3A, ciel #2AA9E0, Big Shoulders Display + Atkinson Hyperlegible Next). Noms des joueurs et chiffres = exemples (dont cotisation + licence à 120 €, prix d'achat et de vente de la buvette) ; bureau en [Nom], tournoi extérieur en « Open [Ville] », entreprise en [Entreprise].

## Besoins (Thomas)
- Une appli pour ~50+ licenciés, plus des invités non licenciés (pseudo = prénom et nom)
- Rôles : voir « Accréditations » (6 niveaux, du président à l'invité)
- Gestion des clés de la salle par créneau (lun, mer, ven 18 h – 22 h) : qui ouvre, qui ferme
- Vue calendrier, « je viens » + heure d'arrivée
- Infos du club, prochains tournois, recherche de partenaires, venir au club, covoiturage, qui fait quoi
- Tâches courantes (ménage, bricolage, achats) et tâches de tournoi (Open Loisir : gobelets, nourriture, nettoyage, déplacement des babies…)
- Simple et intuitif
- Ajouts du 11/11 au soir :
  - les licenciés hors bureau peuvent proposer des points de maintenance
  - salon de discussion avec notifications sur mobile
  - choix de cours techniques
  - tâches : pas de roulement imposé, attribution libre ; statistiques de fin de saison pour l'AG (nombre de tâches faites et par qui)
  - s'inspirer du FTBM (Football de Table Bordeaux Mérignac) pour les fonctions oubliées
  - dans une séance : heure de départ en plus de l'heure d'arrivée, pour voir les recoupements ; barre d'affluence prévue en dégradé de couleur
  - reprises de l'appli du FTBM retenues : « J'ouvre la salle maintenant », plusieurs ouvreurs, séances exceptionnelles, page déplacement par tournoi extérieur, boîte à idées séparée, évènements avec bénévoles et jauge (l'accueil visible sans connexion n'est pas retenu)
  - outil de trésorerie pour le bureau : suivi des flux et des stocks ; total de la caisse au club et de son contenu (formulaires de licence et autres) ; paiement partiel d'une licence ; stock de coca, café, snacks
  - horaires de présence libres au quart d'heure (ex. 17 h – 22 h 45 au lieu de 18 h – 22 h) avec un choix en horloge ; affluence en courbe (nombre de joueurs en y) remplie du dégradé
  - le bureau peut ajouter des produits à la buvette (ex. Orangina) avec prix d'achat (repris dans les mouvements de trésorerie), prix de vente et quantité
  - 12/11 : pas de paiement dans l'appli ; 6 accréditations (président, bureau, clé salle hors bureau, licencié, adhérent salle d'un autre club, invité/essai)

## Écrans maquettés
Navigation du bas : Accueil, Agenda, Salon, Tâches, Club (les tournois et les cours passent par l'agenda et l'accueil ; l'espace bureau par Club).
1. Bienvenue : licencié (e-mail de licence) ou invité (prénom et nom)
2. Accueil : prochain créneau + alerte « ouverture à prendre » + barre d'affluence, prochain tournoi et avancement de l'orga, mes tâches, 6 raccourcis (partenaires, déplacements, évènements, cours, idées, venir au club) avec pastilles de nouveautés
3. Agenda semaine : créneaux, état des clés, courbe d'affluence remplie du dégradé par soirée (même échelle 0 à 10 joueurs pour toutes), séance exceptionnelle (dim. 14 h – 18 h, ajoutée par le bureau, « aucune ouverture prévue »), bouton « Ajouter une séance (bureau) », légende
4. Créneau (interactif) : courbe d'affluence (nombre de joueurs en ordonnée, aire remplie du dégradé de couleur, tranches de 15 min, « peut-être » compte pour 1/2), axe horaire qui s'élargit si quelqu'un vient avant 18 h ou part après 22 h, pointillés sur les horaires officiels, repère « toi », pic, « tu croiseras… » ; oui/peut-être/non ; deux horloges « J'arrive à » / « Je pars à » réglables à l'heure et au quart d'heure (16 h 00 – 23 h 45, ex. 17 h – 22 h 45) ; alertes si on arrive avant le premier ouvreur ou si on part après la fermeture ; clés : liste horodatée des ouvreurs (« ouvre en premier », renfort à 19 h, fermeture), « J'ouvre à … » / « Je ferme », puis « J'ouvre la salle maintenant » → bandeau « Salle ouverte » et notification aux inscrits ; frise « Qui est là, et quand »
5. Tournoi : onglets Infos / Organisation / Inscrits ; tâches Avant / Veille / Jour J / Après avec statuts Fait, Pris, « J'en suis n/N »
6. Tâches : attribution libre (« Je m'en occupe » → « C'est fait »), propositions des licenciés avec « Moi aussi », à prendre / en cours / faites, accès au bilan
7. Entraide : cherche partenaire (par tournoi), lien « Tournois à l'extérieur », covoiturage, accès sans voiture
8. Club : horaires, adresse et accès, bureau, porteurs de clés, contacts, accès « Espace bureau » (réservé au bureau), profil
9. Signaler : type (réparation, amélioration, achat, ménage), table 1–9 ou salle, doublons détectés (« Moi aussi »), photo, gravité ; validation par le bureau ; « table injouable » prévient les porteurs de clés
10. Salon (interactif) : canaux Général, Ce soir, Tournois, Covoit, Clés (privé) ; réglage des notifications par canal ; messages automatiques (ex. ouverture à prendre)
11. Cours techniques (interactif) : cours par geste et niveau, créneau, table, animateur, places, liste d'attente ; demandes de thèmes avec votes ; « donner un cours »
12. Bilan de saison : tâches faites, bénévoles, soirées ouvertes ; répartition par type ; « Merci à » (tâches + clés par personne) ; fréquentation ; export PDF et tableur ; chacun peut masquer son nom
13. Déplacement (interactif) : tournoi extérieur, joueurs du club qui y vont, « Je participe / Je ne participe plus » ; covoiturage (heure, lieu de départ, plan, places, « Réserver une place ») ; hébergement (« Ça m'intéresse ») ; restaurant ; « Proposer un trajet / un logement / un resto »
14. Boîte à idées (interactif) : proposer une idée, soutien (pouce + compteur), tri « les plus soutenues / récentes », statut donné par le bureau (Nouvelle, À l'étude, Retenue pour l'AG) ; renvoi vers Signaler pour le matériel
15. Évènements (interactif) : évènements avec besoin de bénévoles, bandeau « il manque N bénévoles », jauge, noms des bénévoles, « Je suis bénévole / Je me retire » ; lien vers les tâches du tournoi ; « Ajouter un évènement (bureau) »
16. Trésorerie (caisse : bureau ; banque, journal et exports : président ou délégation compta) : onglets Caisse / Licences / Buvette ; total de la caisse au club (espèces + chèques à déposer), écart au dernier comptage, « Compter la caisse », « Dépôt banque » ; contenu de la caisse (espèces, chèques, formulaires de licence papier à saisir sur la plateforme FFBF, tickets à rembourser, autre) ; solde bancaire saisi ; entrées/sorties du mois ; alertes licences et stock ; derniers mouvements (ventes buvette automatiques, versements de licence, achats liés aux tâches avec ticket) ; « + Entrée », « − Sortie », export du journal en tableur
17. Licences (bureau, interactif) : licences ASBM et adhésions salle (compétiteurs d'autres clubs), encaissé / attendu, répartition payées / partielles / à relancer ; fiche d'un licencié en paiement partiel : montant payé, reste, versements (date, moyen), « Encaisser un versement » (montant ou solde, espèces / chèque / virement), dossier (formulaire signé et où il est, saisie FFBF, autorisation photo) ; « Relancer » ; « Nouvelle adhésion »
18. Buvette (interactif) : ventes de la soirée (bouton « Vendu » par produit, ajoutées à la caisse à la fermeture) ; stock avec prix de vente, prix d'achat et seuil d'alerte (coca, ice tea, eau, café en dosettes, chips, barres) ; formulaire « Ajouter au stock » réservé au bureau : nouveau produit ou réassort d'un produit existant, quantité, prix d'achat unitaire, prix de vente unitaire, calcul de l'achat total et de la marge, « Payé avec » (caisse du club, compte bancaire, avancé par un membre → à rembourser), photo du ticket ; l'achat crée une sortie dans la trésorerie et s'affiche dans « Achats enregistrés en trésorerie » ; produits sous le seuil → tâche « Achats buvette » ; ventes / achats / solde du mois et valeur du stock au prix d'achat ; « Faire l'inventaire »
19. Membres et accès (président, interactif) : effectifs par accréditation ; fiche d'un membre avec choix de l'accréditation (6 niveaux), interrupteur « délégation compta » pour un membre du bureau, résumé de ce que le changement donne et retire, enregistrement tracé ; liste des membres avec badge ; invités avec compteur de séances d'essai et « Proposer l'adhésion »

Échelle de l'affluence (absolue, pour comparer les soirées) : 0 joueur #E1EBF3 → 2 #8FD6F5 → 4 #2AA9E0 → 6 #075A8F → 8 et plus #0B1D3A.

## Accréditations (définies par Thomas le 12/11)
1. **Président** : tous les accès, dont création des tournois officiels et compta.
2. **Bureau** : clé de la caisse + clé de la salle (et gestion courante du club).
3. **Clé de la salle** (hors bureau).
4. **Licencié** ASBM.
5. **Adhérent salle** : compétiteur licencié dans un autre club qui paie une adhésion pour s'entraîner à l'ASBM.
6. **Invité / essai**.

Pas de paiement dans l'appli : les versements sont enregistrés par le bureau.

| Fonction | Prés. | Bureau | Clé salle | Licencié | Adh. salle | Invité |
|---|---|---|---|---|---|---|
| Agenda, tournois, infos club, « je viens » + horaires | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Salon : canaux publics | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Partenaires, covoiturage, déplacements | ✓ | ✓ | ✓ | ✓ | ✓ | lecture |
| Cours techniques | ✓ | ✓ | ✓ | ✓ | ✓ | cours d'essai |
| Tâches, bénévolat, signalements, idées | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Clé de la salle : ouvrir / fermer, « J'ouvre maintenant », canal Clés | ✓ | ✓ | ✓ | – | – | – |
| Ventes buvette (bouton « Vendu ») | ✓ | ✓ | ✓ | – | – | – |
| Caisse : comptage, encaissement des versements, dépôt banque, achats et stock buvette | ✓ | ✓ | – | – | – | – |
| Licences et adhésions salle : suivi et relances | ✓ | ✓ | – | – | – | – |
| Gestion du club : valider signalements et idées, séances exceptionnelles, évènements, tâches, cours | ✓ | ✓ | – | – | – | – |
| Créer les tournois officiels | ✓ | – | – | – | – | – |
| Compta : banque, journal complet, exports, bilan financier d'AG | ✓ | délégation | – | – | – | – |
| Membres et accès : changer les accréditations, délégations | ✓ | – | – | – | – | – |

Hypothèses à confirmer : la compta peut être déléguée par le président à un membre du bureau (ex. trésorier) ; la clé de la salle hors bureau enregistre les ventes de la buvette ; l'adhérent salle peut prendre des tâches et être bénévole ; l'invité a 3 séances d'essai avant qu'on lui propose une adhésion.

Technique : un rôle par membre + des délégations (ex. « compta ») ; les règles RLS Supabase lisent une fonction `a_le_droit(droit)` ; chaque changement d'accès est journalisé (qui, quand, quoi) ; un seul président à la fois (donner ce rôle le transfère).

Règle clé : la veille à 12 h, alerte aux porteurs de clés si l'ouverture n'est pas prise.

## Idées tirées du FTBM (site babyfoot-ftbm.fr, appli FoosVision, articles)
- Annuaire des membres avec photo et classement national (points) → classements FFBF déjà récupérés par le site ASBM
- Tournois amateurs avec inscription en ligne ; Monster DYP en poules puis élimination, avec un 2e tableau pour les éliminés
- Séances d'essai avant adhésion → parcours invité « première venue »
- Champions du club qui aident les débutants aux entraînements → cours techniques
- Espace détente avec vente de balles, poignées, boissons → buvette / petit matériel
- Caméra par table, replays et direct YouTube (appli FoosVision) ; tableau de score
- Chantiers bénévoles le week-end pour la salle → journées travaux avec inscription
- Résultats du club et calendrier sur le site

## Appli « Vie du club » du FTBM (captures envoyées par Thomas le 11/11)
Accueil visible avant connexion (résumé : ouverture prévue, joueurs présents, tâches non pourvues), connexion prénom + mot de passe ; grand affichage de l'heure d'ouverture ; « J'ouvre la salle maintenant » et « M'inscrire pour ouvrir » à une autre heure (plusieurs ouvreurs, « ouvre en premier ») ; « Je viens » / « Je ne viens plus » ; séances hors jours habituels (ex. dimanche 14 h) ; boîte à idées avec votes, séparée des tâches ; salon en fils de discussion ; évènements (inter-entreprises, tournoi amateur) avec besoin de bénévoles et jauge ; tâches de tournoi avec nombre minimum de personnes, annotations, « apporter à manger » ; cours technique programmé par le bureau (date, heure, coach, places, thème) ; partenaire de double avec « Ça m'intéresse » et « J'ai trouvé / j'arrête » ; page déplacement par tournoi extérieur : covoiturage (adresse, heure, places, lien Maps), hébergement, restaurant.

## Options techniques
1. Appli existante (Spond, SportEasy) : gratuite ou presque, prête tout de suite ; pas de gestion fine des clés ni d'heures d'arrivée.
2. No-code (Glide) : rapide, mais publication payante (~19 $/mois, plan Explorer, jusqu'à 100 utilisateurs).
3. Sur mesure (recommandé) : PWA installable depuis le navigateur, hébergée sur GitHub Pages comme le site, base + comptes Supabase (gratuit, 50 000 utilisateurs actifs/mois ; projet mis en pause après 1 semaine sans activité → ping hebdo par GitHub Actions, surtout l'été). Coût 0 €, pas de stores, réutilise la charte et l'API FFBF du site.
   - Salon : Supabase Realtime (200 connexions simultanées en gratuit, assez pour le club)
   - Notifications : Web Push depuis une Edge Function Supabase ; Android et ordinateur directement, iPhone seulement si l'appli est ajoutée à l'écran d'accueil (iOS 16.4 et plus)
   - Bilan d'AG : chaque tâche terminée garde qui, quand et le type → comptage et export en fin de saison ; les créneaux de bénévolat des évènements et les ouvertures de salle comptent aussi
   - Affluence : chaque présence stocke arrivée + départ ; la barre est calculée par tranches de 15 min côté appli
   - Trésorerie : un journal unique de mouvements (date, montant, sens, moyen, lieu : caisse ou banque, catégorie, lien vers licence / tâche / vente / produit, photo du ticket) ; caisse = somme des mouvements « caisse », comparée au comptage ; paiements de licence = versements rattachés à une adhésion ; stock = stock initial − ventes + achats ; chaque ajout au stock = un mouvement de sortie (quantité × prix d'achat) rattaché au produit, selon la source (caisse, banque, avance d'un membre à rembourser). Données financières individuelles visibles seulement par le bureau (règles d'accès Supabase par rôle) ; export tableur pour le trésorier et l'AG
