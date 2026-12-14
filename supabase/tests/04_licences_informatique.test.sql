-- Compta retirée, licences validées par le bureau, accès coupé à l'échéance, rôle informatique
begin;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'pres@test.fr'), ('00000000-0000-0000-0000-0000000000e2', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-0000000000e3', 'info@test.fr'), ('00000000-0000-0000-0000-0000000000e4', 'lic@test.fr'),
  ('00000000-0000-0000-0000-0000000000e5', 'echu@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role, fin_adhesion, type_licence) values
  ('50000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Paule', 'Pres', 'pres@test.fr', 'president', null, null),
  ('50000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2', 'Bruno', 'Bureau', 'bureau@test.fr', 'bureau', current_date - 10, 'loisir'),
  ('50000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e3', 'Iris', 'Info', 'info@test.fr', 'informatique', null, null),
  ('50000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000e4', 'Lina', 'Lic', 'lic@test.fr', 'licencie', null, null),
  ('50000000-0000-0000-0000-0000000000e5', '00000000-0000-0000-0000-0000000000e5', 'Eric', 'Echu', 'echu@test.fr', 'licencie', current_date - 1, 'loisir');

-- ---------- Compta : plus personne, même le président ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select throws_ok($$ select * from public.soldes() $$, '42501', null, 'président : plus de trésorerie');
select throws_ok($$ select public.ajouter_stock(null, 'Orangina', 24, 60, 150, 'caisse') $$, '42501', null, 'président : plus de buvette');
select is_empty($$ select * from public.mouvements $$, 'journal de trésorerie invisible');
reset role;

-- ---------- Licence échue : plus d'accès ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e5"}';
select ok(not public.a_le_droit('seances.voir'), 'licence échue : plus aucun droit');
select is_empty($$ select * from public.seances $$, 'licence échue : agenda invisible');
reset role;
-- le bureau n'est pas soumis à la licence (config acces.roles_soumis_licence)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
select ok(public.a_le_droit('seances.voir'), 'bureau : pas coupé même licence échue');
select lives_ok($$ select public.valider_licence('50000000-0000-0000-0000-0000000000e5', 'competition') $$, 'bureau : valide la licence compétition');
reset role;
select is((select type_licence from public.membres where id = '50000000-0000-0000-0000-0000000000e5'), 'competition', 'type de licence enregistré');
select ok((select fin_adhesion from public.membres where id = '50000000-0000-0000-0000-0000000000e5') >= current_date, 'valable jusqu''à la fin de saison');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e5"}';
select ok(public.a_le_droit('seances.voir'), 'licence renouvelée : accès rétabli');
reset role;

-- ---------- Licencié : ne valide pas de licence ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e4"}';
select throws_ok($$ select public.valider_licence('50000000-0000-0000-0000-0000000000e4', 'competition') $$, '42501', null, 'licencié : ne valide pas sa licence');
reset role;

-- ---------- Responsable informatique ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select ok(public.a_le_droit('membres.inviter') and public.a_le_droit('membres.changer_role'), 'informatique : gère les comptes et les accès');
select ok(not public.a_le_droit('licences.ecrire') and not public.a_le_droit('taches.creer'), 'informatique : ni licences ni création de tâches');
select lives_ok($$ select public.changer_role('50000000-0000-0000-0000-0000000000e4', 'cle_salle') $$, 'informatique : donne la clé de la salle');
select throws_ok($$ select public.changer_role('50000000-0000-0000-0000-0000000000e3', 'president') $$, '42501', null,
  'informatique : ne se donne pas la présidence');
select throws_ok($$ select public.changer_role('50000000-0000-0000-0000-0000000000e1', 'bureau') $$, 'P0001', null,
  'informatique : ne retire pas le président');
reset role;
-- le président transmet toujours son rôle
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select lives_ok($$ select public.changer_role('50000000-0000-0000-0000-0000000000e2', 'president') $$, 'le président transmet la présidence');
reset role;
select is((select role from public.membres where id = '50000000-0000-0000-0000-0000000000e1'), 'bureau', 'l''ancien président passe au bureau');

select * from finish();
rollback;
