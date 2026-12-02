-- Généré par scripts/config/build.ts à partir de asbm.config.yaml : ne pas modifier à la main.
begin;
insert into public.roles (id, libelle, unique_, ordre) values
  ('president', 'Président', true, 0),
  ('bureau', 'Bureau', false, 1),
  ('cle_salle', 'Clé de la salle', false, 2),
  ('licencie', 'Licencié', false, 3),
  ('adherent', 'Adhésion salle', false, 4),
  ('invite', 'Invité / essai', false, 5)
on conflict (id) do update set libelle = excluded.libelle, unique_ = excluded.unique_, ordre = excluded.ordre;
insert into public.droits (id) values ('seances.voir'), ('presence.declarer'), ('seances.exceptionnelles'), ('cles.prendre'), ('salle.ouvrir_maintenant'), ('salon.lire'), ('salon.ecrire'), ('taches.prendre'), ('taches.creer'), ('signalements.creer'), ('signalements.valider'), ('idees.proposer'), ('idees.repondre'), ('cours.inscrire'), ('cours.creer'), ('evenements.creer'), ('tournois.officiels.creer'), ('tournois.amicaux.creer'), ('deplacements.proposer'), ('bilan_ag.voir'), ('caisse.cle'), ('tresorerie.lire'), ('tresorerie.ecrire'), ('licences.ecrire'), ('buvette.vendre'), ('buvette.stock'), ('membres.inviter'), ('membres.changer_role'), ('config.voir') on conflict do nothing;
delete from public.role_droits;
delete from public.delegation_droits;
delete from public.droits where id not in ('seances.voir', 'presence.declarer', 'seances.exceptionnelles', 'cles.prendre', 'salle.ouvrir_maintenant', 'salon.lire', 'salon.ecrire', 'taches.prendre', 'taches.creer', 'signalements.creer', 'signalements.valider', 'idees.proposer', 'idees.repondre', 'cours.inscrire', 'cours.creer', 'evenements.creer', 'tournois.officiels.creer', 'tournois.amicaux.creer', 'deplacements.proposer', 'bilan_ag.voir', 'caisse.cle', 'tresorerie.lire', 'tresorerie.ecrire', 'licences.ecrire', 'buvette.vendre', 'buvette.stock', 'membres.inviter', 'membres.changer_role', 'config.voir');
insert into public.role_droits (role, droit) values
  ('president', 'seances.voir'),
  ('bureau', 'seances.voir'),
  ('cle_salle', 'seances.voir'),
  ('licencie', 'seances.voir'),
  ('adherent', 'seances.voir'),
  ('invite', 'seances.voir'),
  ('president', 'presence.declarer'),
  ('bureau', 'presence.declarer'),
  ('cle_salle', 'presence.declarer'),
  ('licencie', 'presence.declarer'),
  ('adherent', 'presence.declarer'),
  ('invite', 'presence.declarer'),
  ('president', 'seances.exceptionnelles'),
  ('bureau', 'seances.exceptionnelles'),
  ('president', 'cles.prendre'),
  ('bureau', 'cles.prendre'),
  ('cle_salle', 'cles.prendre'),
  ('president', 'salle.ouvrir_maintenant'),
  ('bureau', 'salle.ouvrir_maintenant'),
  ('cle_salle', 'salle.ouvrir_maintenant'),
  ('president', 'salon.lire'),
  ('bureau', 'salon.lire'),
  ('cle_salle', 'salon.lire'),
  ('licencie', 'salon.lire'),
  ('adherent', 'salon.lire'),
  ('invite', 'salon.lire'),
  ('president', 'salon.ecrire'),
  ('bureau', 'salon.ecrire'),
  ('cle_salle', 'salon.ecrire'),
  ('licencie', 'salon.ecrire'),
  ('adherent', 'salon.ecrire'),
  ('president', 'taches.prendre'),
  ('bureau', 'taches.prendre'),
  ('cle_salle', 'taches.prendre'),
  ('licencie', 'taches.prendre'),
  ('adherent', 'taches.prendre'),
  ('president', 'taches.creer'),
  ('bureau', 'taches.creer'),
  ('president', 'signalements.creer'),
  ('bureau', 'signalements.creer'),
  ('cle_salle', 'signalements.creer'),
  ('licencie', 'signalements.creer'),
  ('adherent', 'signalements.creer'),
  ('president', 'signalements.valider'),
  ('bureau', 'signalements.valider'),
  ('president', 'idees.proposer'),
  ('bureau', 'idees.proposer'),
  ('cle_salle', 'idees.proposer'),
  ('licencie', 'idees.proposer'),
  ('adherent', 'idees.proposer'),
  ('president', 'idees.repondre'),
  ('bureau', 'idees.repondre'),
  ('president', 'cours.inscrire'),
  ('bureau', 'cours.inscrire'),
  ('cle_salle', 'cours.inscrire'),
  ('licencie', 'cours.inscrire'),
  ('adherent', 'cours.inscrire'),
  ('president', 'cours.creer'),
  ('bureau', 'cours.creer'),
  ('president', 'evenements.creer'),
  ('bureau', 'evenements.creer'),
  ('president', 'tournois.officiels.creer'),
  ('president', 'tournois.amicaux.creer'),
  ('bureau', 'tournois.amicaux.creer'),
  ('president', 'deplacements.proposer'),
  ('bureau', 'deplacements.proposer'),
  ('cle_salle', 'deplacements.proposer'),
  ('licencie', 'deplacements.proposer'),
  ('adherent', 'deplacements.proposer'),
  ('president', 'bilan_ag.voir'),
  ('bureau', 'bilan_ag.voir'),
  ('president', 'caisse.cle'),
  ('bureau', 'caisse.cle'),
  ('president', 'tresorerie.lire'),
  ('bureau', 'tresorerie.lire'),
  ('president', 'tresorerie.ecrire'),
  ('president', 'licences.ecrire'),
  ('bureau', 'licences.ecrire'),
  ('president', 'buvette.vendre'),
  ('bureau', 'buvette.vendre'),
  ('cle_salle', 'buvette.vendre'),
  ('president', 'buvette.stock'),
  ('bureau', 'buvette.stock'),
  ('president', 'membres.inviter'),
  ('bureau', 'membres.inviter'),
  ('president', 'membres.changer_role'),
  ('president', 'config.voir');
insert into public.delegations (id, libelle) values ('compta', 'Compta (trésorier)') on conflict (id) do update set libelle = excluded.libelle;
insert into public.delegation_droits (delegation, droit) values ('compta', 'tresorerie.lire'), ('compta', 'tresorerie.ecrire'), ('compta', 'licences.ecrire'), ('compta', 'buvette.stock');
delete from public.delegations where id not in ('compta');
-- un rôle retiré du fichier mais encore attribué fait échouer la synchro (clé étrangère) : c'est voulu
delete from public.roles where id not in ('president', 'bureau', 'cle_salle', 'licencie', 'adherent', 'invite');
insert into public.parametres (cle, valeur)
select key, value from jsonb_each($cfg${"version":1,"modules":{"soirees":true,"vie_du_club":true,"bureau":true,"plus":true},"club":{"nom":"ASBM – Association Sportive de Baby-foot de Marseille","nom_court":"ASBM","fuseau":"Europe/Paris","adresse_salle":"à compléter","email_contact":"à compléter (e-mail du club)","saison_debut":"09-01"},"roles":{"president":{"libelle":"Président","unique":true},"bureau":{"libelle":"Bureau"},"cle_salle":{"libelle":"Clé de la salle"},"licencie":{"libelle":"Licencié"},"adherent":{"libelle":"Adhésion salle"},"invite":{"libelle":"Invité / essai"}},"delegations":{"compta":{"libelle":"Compta (trésorier)","droits":["tresorerie.lire","tresorerie.ecrire","licences.ecrire","buvette.stock"]}},"droits":{"seances.voir":["president","bureau","cle_salle","licencie","adherent","invite"],"presence.declarer":["president","bureau","cle_salle","licencie","adherent","invite"],"seances.exceptionnelles":["president","bureau"],"cles.prendre":["president","bureau","cle_salle"],"salle.ouvrir_maintenant":["president","bureau","cle_salle"],"salon.lire":["president","bureau","cle_salle","licencie","adherent","invite"],"salon.ecrire":["president","bureau","cle_salle","licencie","adherent"],"taches.prendre":["president","bureau","cle_salle","licencie","adherent"],"taches.creer":["president","bureau"],"signalements.creer":["president","bureau","cle_salle","licencie","adherent"],"signalements.valider":["president","bureau"],"idees.proposer":["president","bureau","cle_salle","licencie","adherent"],"idees.repondre":["president","bureau"],"cours.inscrire":["president","bureau","cle_salle","licencie","adherent"],"cours.creer":["president","bureau"],"evenements.creer":["president","bureau"],"tournois.officiels.creer":["president"],"tournois.amicaux.creer":["president","bureau"],"deplacements.proposer":["president","bureau","cle_salle","licencie","adherent"],"bilan_ag.voir":["president","bureau"],"caisse.cle":["president","bureau"],"tresorerie.lire":["president","bureau"],"tresorerie.ecrire":["president"],"licences.ecrire":["president","bureau"],"buvette.vendre":["president","bureau","cle_salle"],"buvette.stock":["president","bureau"],"membres.inviter":["president","bureau"],"membres.changer_role":["president"],"config.voir":["president"]},"seances":{"regulieres":[{"jour":1,"debut":"18:00","fin":"22:00"},{"jour":3,"debut":"18:00","fin":"22:00"},{"jour":5,"debut":"18:00","fin":"22:00"}],"generer_semaines_a_l_avance":8,"fermetures":[{"du":"2026-12-24","au":"2027-01-02","motif":"Fêtes"}]},"horloges":{"heure_min":"16:00","heure_max":"23:45","pas_minutes":15,"arrivee_par_defaut":"debut_officiel","depart_par_defaut":"fin_officielle"},"affluence":{"pas_minutes":15,"poids_peut_etre":0.5,"echelle":[{"personnes":0,"couleur":"#E1EBF3"},{"personnes":2,"couleur":"#8FD6F5"},{"personnes":4,"couleur":"#2AA9E0"},{"personnes":6,"couleur":"#075A8F"},{"personnes":8,"couleur":"#0B1D3A"}]},"cles":{"ouvreurs_max_par_seance":3,"alerte_ouverture_non_prise":{"veille_a":"12:00"},"relance_jour_meme_a":"16:00","ouverture_maintenant_valide_minutes":240},"invites":{"seances_essai":3,"code_invitation_valide_jours":14},"taches":{"categories":[{"id":"gobelets","libelle":"Gobelets / vaisselle"},{"id":"nourriture","libelle":"Nourriture / courses"},{"id":"nettoyage","libelle":"Nettoyage"},{"id":"babies","libelle":"Déplacer les babies"},{"id":"fermeture","libelle":"Fermeture / poubelles"},{"id":"bricolage","libelle":"Bricolage / réparation"},{"id":"achats","libelle":"Achats buvette"}],"rappel_tache_prise_heures_avant":3},"signalements":{"gravites":["info","genant","bloquant"],"votes_pour_remonter":3,"photo_max_mo":2},"salon":{"canaux":[{"id":"general","libelle":"Général","ecrire":["president","bureau","cle_salle","licencie","adherent"],"lire":["president","bureau","cle_salle","licencie","adherent","invite"]},{"id":"soirees","libelle":"Soirées","ecrire":["president","bureau","cle_salle","licencie","adherent"],"lire":["president","bureau","cle_salle","licencie","adherent","invite"]},{"id":"covoit","libelle":"Covoiturage","ecrire":["president","bureau","cle_salle","licencie","adherent"],"lire":["president","bureau","cle_salle","licencie","adherent","invite"]},{"id":"bureau","libelle":"Bureau","lire":["president","bureau"],"ecrire":["president","bureau"]},{"id":"retours","libelle":"Retours appli","ecrire":["president","bureau","cle_salle","licencie","adherent","invite"],"lire":["president","bureau","cle_salle","licencie","adherent","invite"]}],"messages_conserves_jours":365},"evenements":{"rappel_benevoles_jours_avant":3},"cours":{"niveaux":["debutant","intermediaire","confirme"],"places_par_defaut":8},"entraide":{"annonces_conservees_jours":30},"tarifs":{"licences":[{"id":"loisir","libelle":"Licence loisir","prix_centimes":7000},{"id":"competition","libelle":"Licence compétition","prix_centimes":11000},{"id":"decouverte","libelle":"Licence découverte","prix_centimes":null}],"adhesion_salle_centimes":15000,"versements_partiels_max":3},"moyens_paiement":["especes","cheque","virement"],"comptes":["caisse","banque"],"categories_mouvements":["licences","buvette","achats_stock","tournois","materiel","subventions","transferts","remboursements","divers"],"contenu_caisse_types":["formulaire_licence","cheque","certificat_medical","autre"],"buvette":{"alerte_stock_bas":5,"produits_depart":[{"nom":"Coca","prix_vente_centimes":150},{"nom":"Café","prix_vente_centimes":50},{"nom":"Snacks","prix_vente_centimes":100}]},"notifications":{"par_defaut":{"ouverture_a_prendre":["president","bureau","cle_salle"],"salle_ouverte":["president","bureau","cle_salle","licencie","adherent","invite"],"salon_mention":["president","bureau","cle_salle","licencie","adherent","invite"],"salon_tout":[],"tache_rappel":["president","bureau","cle_salle","licencie","adherent","invite"],"signalement_nouveau":["president","bureau"],"evenement_nouveau":["president","bureau","cle_salle","licencie","adherent","invite"],"licence_relance":["president","bureau","cle_salle","licencie","adherent","invite"]},"silence":{"de":"23:00","a":"08:00"}},"rgpd":{"responsable":"Président de l'ASBM","conservation":{"membre_apres_fin_adhesion_ans":3,"invite_sans_adhesion_mois":6,"presences_mois":24,"photos_signalements_mois":12,"pieces_comptables_ans":10},"bilan_ag_masquable":true},"technique":{"images":{"largeur_max_px":1600,"qualite_webp":0.8},"connexion":{"mode":"identifiant","longueur_code":6,"modele_adresse":"{id}@membres.asbm-marseille.fr"},"keepalive_jours":3}}$cfg$::jsonb) where key in ('version', 'modules', 'club', 'seances', 'horloges', 'affluence', 'cles', 'invites', 'taches', 'signalements', 'salon', 'evenements', 'cours', 'entraide', 'tarifs', 'moyens_paiement', 'comptes', 'categories_mouvements', 'contenu_caisse_types', 'buvette', 'notifications', 'rgpd', 'technique')
on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
delete from public.parametres where cle not in ('version', 'modules', 'club', 'seances', 'horloges', 'affluence', 'cles', 'invites', 'taches', 'signalements', 'salon', 'evenements', 'cours', 'entraide', 'tarifs', 'moyens_paiement', 'comptes', 'categories_mouvements', 'contenu_caisse_types', 'buvette', 'notifications', 'rgpd', 'technique');
-- produits de départ de la buvette (ajoutés une seule fois, ensuite gérés dans l'appli)
insert into public.produits (nom, prix_vente_centimes)
select p ->> 'nom', (p ->> 'prix_vente_centimes')::bigint from jsonb_array_elements(public.param('buvette') -> 'produits_depart') p
on conflict (nom) do nothing;
commit;
