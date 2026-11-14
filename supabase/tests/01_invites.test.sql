begin;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-0000000000a1', null),
  ('00000000-0000-0000-0000-0000000000a2', null);
insert into public.membres (id, user_id, prenom, nom, email, role) values
  ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'Bea', 'Bureau', 'bureau@test.fr', 'bureau');
insert into public.codes_invitation (code, expire_le) values ('VIEUX123', now() - interval '1 day');

-- Le bureau crée un code
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select matches(public.creer_code_invitation(), '^[A-Z2-9]{8}$', 'bureau : crée un code de 8 caractères');
reset role;
create temporary table code_cree as select code from public.codes_invitation where code <> 'VIEUX123';
grant select on code_cree to authenticated;

-- Un invité anonyme s'inscrit
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","is_anonymous":true}';
select throws_ok($$ select public.creer_code_invitation() $$, '42501', null, 'inconnu : ne crée pas de code');
select throws_ok($$ select public.devenir_invite('Ivan', 'Invité', 'VIEUX123') $$, 'P0001', null, 'code expiré refusé');
select throws_ok($$ select public.devenir_invite('Ivan', 'Invité', 'FAUX9999') $$, 'P0001', null, 'code inconnu refusé');
select lives_ok($$ select public.devenir_invite('Ivan', 'Invité', (select lower(code) from code_cree)) $$, 'code valide (minuscules acceptées)');
select ok(public.a_le_droit('presence.declarer') and not public.a_le_droit('salon.ecrire'), 'invité : droits d''invité');
select throws_ok($$ select public.devenir_invite('Ivan', 'Bis', (select code from code_cree)) $$, 'P0001', null, 'pas de double inscription');
reset role;

select * from finish();
rollback;
