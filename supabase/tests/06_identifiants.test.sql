begin;
select plan(7);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'bureau@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role, identifiant) values
  ('70000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000a9', 'Bea', 'Bureau', 'bureau@test.fr', 'bureau', 'bea.bureau'),
  ('70000000-0000-0000-0000-0000000000b1', null, 'Sophie', 'Lambert', null, 'licencie', 'sophie.lambert');

select is(public.proposer_identifiant('Léa', 'Le Gall-Dupré'), 'lea.le.gall.dupre', 'identifiant sans accents ni espaces');
select is(public.proposer_identifiant('Sophie', 'Lambert'), 'sophie.lambert2', 'suffixe si déjà pris');
select throws_ok($$ insert into public.membres (prenom, nom, role, identifiant) values ('X', 'Y', 'licencie', 'Pas Bon') $$, '23514', null,
  'format d''identifiant contrôlé');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
select throws_ok($$ select public.proposer_identifiant('a', 'b') $$, '42501', null, 'proposer_identifiant réservé au serveur');
select is((select identifiant from public.liste_membres() where prenom = 'Sophie'), 'sophie.lambert', 'la liste du bureau montre l''identifiant');
select is((select compte from public.liste_membres() where prenom = 'Sophie'), false, '… et si le compte de connexion existe');
select is((select identifiant from public.membres where prenom = 'Sophie'), 'sophie.lambert', 'identifiant visible des membres');
reset role;

select * from finish();
rollback;
