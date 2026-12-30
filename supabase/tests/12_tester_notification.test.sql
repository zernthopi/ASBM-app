-- Test de notification demandé par un membre pour lui-même
begin;
select plan(7);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'x@t.fr'), ('00000000-0000-0000-0000-0000000000f2', 'y@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('94000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'Xav', 'Un', 'x@t.fr', 'xav.un', 'licencie'),
  ('94000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Yan', 'Deux', 'y@t.fr', 'yan.deux', 'licencie');

set local role anon;
select throws_ok($$ select public.tester_notification() $$, '42501', null, 'sans connexion : refusé');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select throws_like($$ select public.tester_notification() $$, 'Active d%', 'sans appareil abonné : message clair');
select public.enregistrer_abonnement('https://push.test/x', 'k', 'a', 'test');
select lives_ok($$ select public.tester_notification() $$, 'test accepté');
select throws_like($$ select public.tester_notification() $$, 'Un test est déjà%', 'un test par minute');
select is((select count(*)::int from public.file_notifications where type = 'test' and statut = 'a_envoyer' and envoyer_apres > now()), 1,
  'en file, envoyé un peu plus tard (même la nuit)');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select is((select count(*)::int from public.file_notifications), 0, 'les autres ne le voient pas');
reset role;
select is((select membre_id from public.file_notifications where type = 'test'), '94000000-0000-0000-0000-0000000000f1'::uuid, 'envoyé à lui-même');
select * from finish();
rollback;
