-- Canal Compétitions, mentions @prenom.nom, annonces publiques, catégories et durée des tâches, bilan en heures
begin;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'b@test.fr'), ('00000000-0000-0000-0000-0000000000f2', 'c@test.fr'),
  ('00000000-0000-0000-0000-0000000000f3', 'l@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role, type_licence) values
  ('80000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'Bea', 'Bureau', 'b@test.fr', 'bea.bureau', 'bureau', null),
  ('80000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Carl', 'Compet', 'c@test.fr', 'carl.compet', 'licencie', 'competition'),
  ('80000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f3', 'Lou', 'Loisir', 'l@test.fr', 'lou.loisir', 'licencie', 'loisir');

-- ---------- Compétitions ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select ok(not public.peut_canal('competitions', 'lire'), 'licence loisir : pas de canal Compétitions');
select throws_ok($$ insert into public.messages (canal, auteur, texte) values ('competitions', '80000000-0000-0000-0000-0000000000f3', 'hello') $$,
  '42501', null, 'licence loisir : n''y écrit pas');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select ok(public.peut_canal('competitions', 'ecrire'), 'licence compétition : canal Compétitions');
select lives_ok($$ insert into public.messages (canal, auteur, texte) values ('general', '80000000-0000-0000-0000-0000000000f2', 'Partie ce soir @lou.loisir ?') $$,
  'message avec mention @prenom.nom');
reset role;
select is((select count(*)::int from public.file_notifications where type = 'salon_mention' and membre_id = '80000000-0000-0000-0000-0000000000f3'), 1,
  'la mention @prenom.nom prévient la bonne personne');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select ok(public.peut_canal('competitions', 'lire'), 'bureau : voit Compétitions');
reset role;

-- ---------- Catégories ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select throws_ok($$ insert into public.categories_taches (id, libelle) values ('jardin', 'Jardin') $$, '42501', null, 'licencié : ne crée pas de catégorie');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select lives_ok($$ insert into public.categories_taches (id, libelle, ordre) values ('evenementiel', 'Évènementiel', 7) $$, 'bureau : ajoute une catégorie');
select lives_ok($$ update public.categories_taches set libelle = 'Ménage' where id = 'nettoyage' $$, 'bureau : renomme une catégorie');
select lives_ok($$ insert into public.taches (id, titre, categorie, duree_minutes) overriding system value values (9501, 'Passer l''aspirateur', 'nettoyage', 30) $$,
  'bureau : tâche avec durée estimée');
reset role;
select is((select count(*)::int from public.messages where systeme and texte like '%Nouvelle tâche : Passer l''aspirateur%'), 1,
  'annonce publique de la nouvelle tâche dans Général');

-- ---------- Durée réelle et bilan ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select throws_ok($$ select public.finir_tache(9501, 0) $$, 'P0001', null, 'durée invalide refusée');
select lives_ok($$ select public.finir_tache(9501, 45) $$, 'fini en 45 min');
reset role;
select is((select duree_minutes from public.taches where id = 9501), 45, 'durée réelle enregistrée');
select is((select count(*)::int from public.messages where systeme and texte like '%a fini : Passer l''aspirateur (45 min)%'), 1, 'annonce : tâche finie avec la durée');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select is((select minutes from public.bilan_ag(public.fin_saison() - 364) where membre = 'Lou Loisir'), 45, 'bilan : 45 min pour Lou');
reset role;

-- ---------- Les annonces ne sont pas écrites par les membres ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select throws_ok($$ insert into public.messages (canal, auteur, texte, systeme) values ('general', null, 'faux message', true) $$, '42501', null,
  'personne ne peut écrire une fausse annonce');
reset role;

select * from finish();
rollback;
