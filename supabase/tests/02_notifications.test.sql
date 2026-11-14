begin;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'cle@test.fr'),
  ('00000000-0000-0000-0000-0000000000c2', 'lic@test.fr'),
  ('00000000-0000-0000-0000-0000000000c3', 'lic2@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role) values
  ('30000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'Karim', 'Clé', 'cle@test.fr', 'cle_salle'),
  ('30000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'Sophie', 'Lic', 'lic@test.fr', 'licencie'),
  ('30000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3', 'Nico', 'Lic', 'lic2@test.fr', 'licencie');
insert into public.seances (id, date, debut, fin) overriding system value values (3001, public.maintenant_paris()::date, '18:00', '22:00');
insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (3001, '30000000-0000-0000-0000-0000000000c2', 'oui', '18:00', '22:00');

-- Défauts du fichier config
select ok(public.veut_notification('30000000-0000-0000-0000-0000000000c1', 'ouverture_a_prendre'), 'clé : alerte d''ouverture par défaut');
select ok(not public.veut_notification('30000000-0000-0000-0000-0000000000c2', 'ouverture_a_prendre'), 'licencié : pas d''alerte de clé');
select ok(not public.veut_notification('30000000-0000-0000-0000-0000000000c2', 'salon_tout'), 'salon : tous les messages désactivé par défaut');

-- Préférences et abonnement
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
insert into public.preferences_notifications (membre_id, type, actif) values ('30000000-0000-0000-0000-0000000000c3', 'salle_ouverte', false);
select lives_ok($$ select public.enregistrer_abonnement('https://push.exemple/1', 'cle', 'secret', 'iPhone') $$, 'abonnement de cet appareil');
select throws_ok($$ insert into public.preferences_notifications (membre_id, type, actif) values ('30000000-0000-0000-0000-0000000000c2', 'salle_ouverte', false) $$,
  '42501', null, 'ne règle pas les préférences d''un autre');
reset role;

-- « J'ouvre la salle maintenant » → file d'envoi
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select public.j_ouvre_maintenant(3001);
select throws_ok($$ select public.enfiler_notification('30000000-0000-0000-0000-0000000000c2', 'salle_ouverte', 'x', 'y') $$,
  '42501', null, 'la file ne se remplit pas depuis l''appli');
reset role;
select is((select count(*)::int from public.file_notifications where type = 'salle_ouverte' and membre_id = '30000000-0000-0000-0000-0000000000c2'), 1,
  'l''inscrit est prévenu');
select is((select count(*)::int from public.file_notifications where type = 'salle_ouverte' and membre_id in
  ('30000000-0000-0000-0000-0000000000c1', '30000000-0000-0000-0000-0000000000c3')), 0,
  'ni celui qui ouvre, ni celui qui a désactivé');

select lives_ok($$ select public.alertes_cles() $$, 'alertes de clés : s''exécute sans erreur');
select * from finish();
rollback;
