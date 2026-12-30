-- Licence essai et statuts, tâches faites par un autre et corrigées, réservation des notifications
begin;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'b@t.fr'), ('00000000-0000-0000-0000-0000000000d2', 'l@t.fr'),
  ('00000000-0000-0000-0000-0000000000d3', 'm@t.fr'), ('00000000-0000-0000-0000-0000000000d4', 'a@t.fr'),
  ('00000000-0000-0000-0000-0000000000d5', 'c@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('93000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'Bea', 'Bureau', 'b@t.fr', 'bea.b', 'bureau'),
  ('93000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'Leo', 'Lic', 'l@t.fr', 'leo.l', 'licencie'),
  ('93000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d3', 'Max', 'Lic', 'm@t.fr', 'max.l', 'licencie'),
  ('93000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000d4', 'Ada', 'Salle', 'a@t.fr', 'ada.s', 'adherent'),
  ('93000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000d5', 'Cle', 'Porteur', 'c@t.fr', 'cle.p', 'cle_salle');

-- ---------- Licences ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select lives_ok($$ select public.valider_licence('93000000-0000-0000-0000-0000000000d3', 'essai') $$, 'bureau : licence essai');
select lives_ok($$ select public.valider_licence('93000000-0000-0000-0000-0000000000d5', 'essai') $$, 'essai pour un porteur de clé');
reset role;
select is((select role from public.membres where identifiant = 'max.l'), 'invite', 'sans statut, essai → invité (3 séances)');
select is((select role from public.membres where identifiant = 'cle.p'), 'cle_salle', 'le statut clé n''est pas touché par la licence');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select lives_ok($$ select public.valider_licence('93000000-0000-0000-0000-0000000000d3', 'loisir') $$, 'puis licence loisir');
reset role;
select is((select role from public.membres where identifiant = 'max.l'), 'licencie', 'loisir → licencié');

-- ---------- Tâches : pas pour l'adhésion salle ----------
insert into public.taches (id, titre, categorie, statut, cree_par) overriding system value values
  (98001, 'Nettoyer les barres', 'nettoyage', 'libre', '93000000-0000-0000-0000-0000000000d1'),
  (98002, 'Racheter des balles', 'courses', 'prise', '93000000-0000-0000-0000-0000000000d1');
update public.taches set pris_par = '93000000-0000-0000-0000-0000000000d3' where id = 98002;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4"}';
select is((select count(*)::int from public.taches), 0, 'adhésion salle : ne voit pas les tâches');
reset role;

-- ---------- Faite par quelqu'un d'autre ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select lives_ok($$ select public.finir_tache(98001, 45, '93000000-0000-0000-0000-0000000000d3') $$, 'Léo dit que Max l''a faite');
select throws_ok($$ select public.finir_tache(98002, 30, '93000000-0000-0000-0000-0000000000d2') $$, 'P0001', null,
  'pas une tâche prise par un autre');
reset role;
select is((select pris_par from public.taches where id = 98001), '93000000-0000-0000-0000-0000000000d3'::uuid, 'attribuée à Max');

-- ---------- Corriger une tâche finie ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select throws_ok($$ select public.modifier_tache_finie(98001, 90, null, 'x') $$, '42501', null, 'ni auteur ni créateur : refusé');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select lives_ok($$ select public.modifier_tache_finie(98001, 90, null, 'Plus long que prévu : dégraissant fini') $$, 'Max corrige sa tâche');
reset role;
select is((select duree_minutes from public.taches where id = 98001), 90, 'durée réelle enregistrée');
select is((select commentaire from public.taches where id = 98001), 'Plus long que prévu : dégraissant fini', 'commentaire enregistré');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select lives_ok($$ select public.modifier_tache_finie(98001, 90, '93000000-0000-0000-0000-0000000000d2', 'Fait à deux') $$, 'bureau : change qui l''a faite');
reset role;

-- ---------- Notifications : un lot réservé n'est pas repris ----------
insert into public.file_notifications (membre_id, type, titre, corps) values ('93000000-0000-0000-0000-0000000000d2', 'test', 'T', 'C');
select is((select count(*)::int from public.reserver_notifications(10)), 1, 'lot réservé');
select is((select count(*)::int from public.reserver_notifications(10)), 0, 'pas réservé deux fois');

select * from finish();
rollback;
