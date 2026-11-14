begin;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'pres@test.fr'),
  ('00000000-0000-0000-0000-0000000000f2', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-0000000000f3', 'lic@test.fr'),
  ('00000000-0000-0000-0000-0000000000f4', null);
insert into public.membres (id, user_id, prenom, nom, email, role, cree_le) values
  ('60000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'Paule', 'Pres', 'pres@test.fr', 'president', now()),
  ('60000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Bruno', 'Bureau', 'bureau@test.fr', 'bureau', now()),
  ('60000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f3', 'Lina', 'Lic', 'lic@test.fr', 'licencie', now()),
  ('60000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000f4', 'Vieux', 'Invite', null, 'invite', now() - interval '2 years');
insert into public.membres (id, prenom, nom, role, actif, fin_adhesion) values
  ('60000000-0000-0000-0000-0000000000f5', 'Parti', 'Depuis', 'licencie', false, current_date - interval '5 years');
insert into public.seances (id, date, debut, fin) overriding system value values (9001, current_date - interval '4 years', '18:00', '22:00');
insert into public.presences (seance_id, membre_id, statut, arrivee, depart) values (9001, '60000000-0000-0000-0000-0000000000f3', 'oui', '18:00', '22:00');

-- Cours
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select lives_ok($$ insert into public.cours (id, titre, niveau, date, debut, fin, places) overriding system value
  values (9101, 'La pissette', 'debutant', '2030-01-10', '18:00', '19:00', 1) $$, 'bureau : crée un cours');
select throws_ok($$ insert into public.cours (titre, niveau, date, debut, fin, places) values ('X', 'expert', '2030-01-10', '18:00', '19:00', 4) $$,
  null, null, 'niveau inconnu refusé');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select lives_ok($$ insert into public.inscriptions_cours (cours_id, membre_id) values (9101, '60000000-0000-0000-0000-0000000000f3') $$, 'licenciée : s''inscrit');
select throws_ok($$ insert into public.cours (titre, niveau, date, debut, fin, places) values ('Moi', 'debutant', '2030-01-10', '18:00', '19:00', 4) $$,
  '42501', null, 'licenciée : ne crée pas de cours');
-- Idées
select lives_ok($$ insert into public.idees (id, titre, cree_par) overriding system value values (9201, 'Une table de plus', '60000000-0000-0000-0000-0000000000f3') $$,
  'licenciée : propose une idée');
select throws_ok($$ select public.repondre_idee(9201, 'retenue', 'oui') $$, '42501', null, 'licenciée : ne répond pas');
-- Export
select is((public.mes_donnees() -> 'profil' ->> 'prenom'), 'Lina', 'export : mon profil');
select is(jsonb_array_length(public.mes_donnees() -> 'presences'), 1, 'export : mes présences');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select lives_ok($$ select public.repondre_idee(9201, 'retenue', 'Bonne idée') $$, 'bureau : retient l''idée');
reset role;

-- Le président ne peut pas supprimer son compte sans transmettre
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select throws_ok($$ select public.supprimer_mon_compte() $$, 'P0001', null, 'président : transmettre avant de partir');
select throws_ok($$ select public.purge_rgpd() $$, '42501', null, 'la purge ne se lance pas depuis l''appli');
reset role;

-- Purge (comme la tâche nocturne)
select lives_ok($$ select public.purge_rgpd() $$, 'purge nocturne');
select is((select prenom from public.membres where id = '60000000-0000-0000-0000-0000000000f4'), 'Ancien', 'invité ancien anonymisé');
select is((select prenom from public.membres where id = '60000000-0000-0000-0000-0000000000f5'), 'Ancien', 'membre parti depuis 5 ans anonymisé');
select is((select count(*)::int from public.presences where seance_id = 9001), 0, 'vieilles présences supprimées…');

-- Suppression de mon compte
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select public.supprimer_mon_compte();
reset role;
select ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000f3')
          and (select email from public.membres where id = '60000000-0000-0000-0000-0000000000f3') is null,
  'compte supprimé, fiche anonymisée');

select * from finish();
rollback;
