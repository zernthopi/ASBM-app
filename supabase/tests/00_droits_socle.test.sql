-- Tests des droits du socle (pgTAP). Lancés par `supabase test db` en CI,
-- ou par scripts/db/test-local.sh sur un Postgres nu.
begin;
select plan(32);

-- ---------- Données de test (en super-utilisateur) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'pres@test.fr'),
  ('00000000-0000-0000-0000-000000000002', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-000000000003', 'cle@test.fr'),
  ('00000000-0000-0000-0000-000000000004', 'lic@test.fr'),
  ('00000000-0000-0000-0000-000000000005', 'inv@test.fr'),
  ('00000000-0000-0000-0000-000000000006', 'ancien@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role, actif) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Paule', 'Président', 'pres@test.fr', 'president', true),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'Bruno', 'Bureau', 'bureau@test.fr', 'bureau', true),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'Clé', 'Salle', 'cle@test.fr', 'cle_salle', true),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'Lina', 'Licenciée', 'lic@test.fr', 'licencie', true),
  ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005', 'Ivan', 'Invité', 'inv@test.fr', 'invite', true),
  ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000006', 'Ancien', 'Membre', 'ancien@test.fr', 'bureau', false);
insert into public.seances (id, date, debut, fin) overriding system value values
  (1001, '2030-01-07', '18:00', '22:00'), (1002, '2030-01-09', '18:00', '22:00'),
  (1003, '2030-01-11', '18:00', '22:00'), (1004, '2030-01-14', '18:00', '22:00');

-- 1. Toutes les tables publiques ont la RLS
select is_empty($$ select tablename from pg_tables where schemaname = 'public' and not rowsecurity $$,
  'RLS activée sur toutes les tables');

select is((select string_agg(p.proname::text, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype),
  'ping', 'anon ne peut appeler que ping()');
select is_empty($$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c collate "C" like 'search_path=%') $$,
  'toutes les fonctions security definer fixent search_path');

-- 2. La matrice en base correspond au fichier config (échantillon)
select ok(exists (select 1 from public.role_droits where role = 'president' and droit = 'tournois.officiels.creer'), 'président : tournois officiels');
select ok(not exists (select 1 from public.role_droits where role = 'bureau' and droit = 'tournois.officiels.creer'), 'bureau : pas de tournoi officiel');
select is_empty($$ select droit from public.role_droits where droit like 'tresorerie.%' or droit like 'buvette.%' or droit = 'caisse.cle' $$,
  'compta retirée : personne n''a de droit de trésorerie, caisse ou buvette');

-- ---------- Anonyme ----------
set local role anon;
select throws_ok($$ select * from public.membres $$, '42501', null, 'anon : pas d''accès aux membres');
select is((select public.ping()), 1, 'anon : ping autorisé');
select throws_ok($$ select public.a_le_droit('seances.voir') $$, '42501', null, 'anon : pas d''appel aux fonctions de droits');
reset role;

-- ---------- Licenciée ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
select ok(public.a_le_droit('presence.declarer'), 'licenciée : peut déclarer sa présence');
select ok(not public.a_le_droit('cles.prendre'), 'licenciée : pas de clé');
select ok(not public.a_le_droit('tresorerie.lire'), 'licenciée : pas de trésorerie');
select is((select count(*)::int from public.membres), 5, 'licenciée : voit l''annuaire des seuls membres actifs');
select throws_ok($$ select email from public.membres $$, '42501', null, 'licenciée : e-mails cachés');
select throws_ok($$ select * from public.contacts_membres() $$, '42501', null, 'licenciée : pas de contacts');
select lives_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (1001, '10000000-0000-0000-0000-000000000004', 'oui', '17:00', '22:45') $$, 'licenciée : je viens 17 h – 22 h 45');
select throws_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (1001, '10000000-0000-0000-0000-000000000003', 'oui', '18:00', '22:00') $$, '42501', null,
  'licenciée : ne déclare pas la présence d''un autre');
select throws_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (1002, '10000000-0000-0000-0000-000000000004', 'oui', '18:10', '22:00') $$, '23514', null,
  'heures au quart d''heure seulement');
select throws_ok($$ insert into public.ouvertures (seance_id, membre_id, type, heure)
  values (1001, '10000000-0000-0000-0000-000000000004', 'ouverture', '18:00') $$, '42501', null, 'licenciée : ne prend pas la clé');
select throws_ok($$ update public.membres set role = 'president' where id = '10000000-0000-0000-0000-000000000004' $$,
  '42501', null, 'licenciée : ne change pas son rôle');
select throws_ok($$ select public.changer_role('10000000-0000-0000-0000-000000000004', 'bureau') $$, '42501', null,
  'licenciée : changer_role refusé');
select lives_ok($$ select public.maj_mon_profil('Lina', 'Licenciée', true) $$, 'licenciée : masque son nom du bilan');
reset role;

-- ---------- Clé de la salle ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select lives_ok($$ insert into public.ouvertures (seance_id, membre_id, type, heure)
  values (1001, '10000000-0000-0000-0000-000000000003', 'ouverture', '17:30') $$, 'clé : j''ouvre à 17 h 30');
select lives_ok($$ select public.j_ouvre_maintenant(1002) $$, 'clé : j''ouvre la salle maintenant');
select throws_ok($$ insert into public.seances (date, debut, fin, exceptionnelle) values ('2030-02-01', '14:00', '18:00', true) $$,
  '42501', null, 'clé : pas de séance exceptionnelle');
reset role;

-- ---------- Invité : 3 séances d'essai ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005"}';
select lives_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart) values
  (1001, '10000000-0000-0000-0000-000000000005', 'oui', '18:00', '22:00'),
  (1002, '10000000-0000-0000-0000-000000000005', 'oui', '18:00', '22:00'),
  (1003, '10000000-0000-0000-0000-000000000005', 'peut_etre', '18:00', '22:00') $$, 'invité : 3 essais');
select throws_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (1004, '10000000-0000-0000-0000-000000000005', 'oui', '18:00', '22:00') $$, 'P0001', null, 'invité : 4e séance refusée');
reset role;

-- ---------- Membre désactivé ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006"}';
select ok(not public.a_le_droit('seances.voir'), 'membre désactivé : plus aucun droit');
reset role;

-- ---------- Président ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select throws_ok($$ select public.changer_role('10000000-0000-0000-0000-000000000001', 'bureau') $$, 'P0001', null,
  'président : ne quitte pas son rôle sans le transmettre');
select throws_ok($$ select public.changer_delegation('10000000-0000-0000-0000-000000000002', 'compta', true) $$, '23503', null,
  'plus de délégation compta');
select lives_ok($$ select public.changer_role('10000000-0000-0000-0000-000000000002', 'president') $$, 'président : transmet le rôle');
reset role;
select is((select string_agg(role, ',' order by id) from public.membres where id in
  ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')), 'bureau,president',
  'un seul président après le transfert, l''ancien passe au bureau');

select * from finish();
rollback;
