begin;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'pres@test.fr'),
  ('00000000-0000-0000-0000-0000000000d2', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-0000000000d3', 'lic@test.fr'),
  ('00000000-0000-0000-0000-0000000000d4', 'lic2@test.fr'),
  ('00000000-0000-0000-0000-0000000000d5', 'inv@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role) values
  ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'Paule', 'Pres', 'pres@test.fr', 'president'),
  ('40000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'Bruno', 'Bureau', 'bureau@test.fr', 'bureau'),
  ('40000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d3', 'Lina', 'Lic', 'lic@test.fr', 'licencie'),
  ('40000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000d4', 'Marc', 'Lic', 'lic2@test.fr', 'licencie'),
  ('40000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000d5', 'Ivan', 'Inv', 'inv@test.fr', 'invite');

-- ---------- Bureau : tâches et évènements ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select lives_ok($$ insert into public.taches (id, titre, categorie) overriding system value values (5001, 'Racheter des gobelets', 'gobelets') $$, 'bureau : crée une tâche');
select throws_ok($$ insert into public.taches (titre, categorie) values ('X', 'inconnue') $$, null, null, 'catégorie inconnue refusée');
select throws_ok($$ insert into public.evenements (type, titre, date, debut) values ('tournoi_officiel', 'Open', '2030-03-01', '10:00') $$,
  '42501', null, 'bureau : pas de tournoi officiel');
select lives_ok($$ insert into public.evenements (id, type, titre, date, debut, jauge) overriding system value values (6001, 'tournoi_amical', 'Amical', '2030-03-01', '10:00', 1) $$,
  'bureau : tournoi amical');
select lives_ok($$ insert into public.creneaux_benevoles (id, evenement_id, libelle, debut, fin, places) overriding system value values (7001, 6001, 'Buvette', '10:00', '12:00', 1) $$,
  'bureau : créneau de bénévoles');
reset role;

-- ---------- Licenciée ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select throws_ok($$ insert into public.taches (titre, categorie) values ('Moi', 'gobelets') $$, '42501', null, 'licenciée : ne crée pas de tâche');
select lives_ok($$ select public.prendre_tache(5001) $$, 'licenciée : prend la tâche');
update public.taches set statut = 'faite' where id = 5001;
select is((select statut from public.taches where id = 5001), 'prise', 'pas de modification directe');
select lives_ok($$ insert into public.inscriptions_evenement (evenement_id, membre_id) values (6001, '40000000-0000-0000-0000-0000000000d3') $$, 'inscription au tournoi');
select lives_ok($$ insert into public.benevolats (creneau_id, membre_id) values (7001, '40000000-0000-0000-0000-0000000000d3') $$, 'bénévole');
select lives_ok($$ insert into public.signalements (id, titre, gravite, cree_par) overriding system value values (8001, 'Barre table 3 voilée', 'genant', '40000000-0000-0000-0000-0000000000d3') $$,
  'licenciée : signale');
select throws_ok($$ select public.traiter_signalement(8001, 'valide', 'ok', true) $$, '42501', null, 'licenciée : ne valide pas');
select lives_ok($$ insert into public.messages (canal, auteur, texte) values ('general', '40000000-0000-0000-0000-0000000000d3', 'Salut @Marc, partie ce soir ?') $$, 'message dans Général');
select throws_ok($$ insert into public.messages (canal, auteur, texte) values ('bureau', '40000000-0000-0000-0000-0000000000d3', 'coucou') $$, '42501', null, 'canal Bureau interdit');
select is_empty($$ select * from public.messages where canal = 'bureau' $$, 'canal Bureau invisible');
select throws_ok($$ select * from public.bilan_ag('2029-09-01') $$, '42501', null, 'bilan réservé au bureau');
reset role;

-- ---------- Autre licencié : tâche déjà prise, tournoi complet ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4"}';
select throws_ok($$ select public.prendre_tache(5001) $$, 'P0001', null, 'tâche déjà prise');
select throws_ok($$ insert into public.inscriptions_evenement (evenement_id, membre_id) values (6001, '40000000-0000-0000-0000-0000000000d4') $$,
  'P0001', null, 'jauge pleine');
reset role;
select is((select count(*)::int from public.file_notifications where type = 'salon_mention' and membre_id = '40000000-0000-0000-0000-0000000000d4'), 1,
  'Marc est prévenu de la mention');

-- ---------- Invité : salon en lecture, pas de tâche ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d5"}';
select throws_ok($$ insert into public.messages (canal, auteur, texte) values ('general', '40000000-0000-0000-0000-0000000000d5', 'hello') $$, '42501', null,
  'invité : n''écrit pas dans Général');
reset role;

-- ---------- Bureau : valide le signalement → tâche ; bilan ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select lives_ok($$ select public.traiter_signalement(8001, 'valide', 'On s''en occupe', true) $$, 'bureau : valide et crée la tâche');
reset role;
update public.taches set statut = 'faite', fait_le = '2029-10-01' where id = 5001;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select is((select taches from public.bilan_ag('2029-09-01') where membre = 'Lina Lic'), 1, 'bilan : 1 tâche pour Lina');
reset role;

select * from finish();
rollback;
