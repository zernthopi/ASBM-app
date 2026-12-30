-- Le bureau efface n'importe quel message ; un membre seulement les siens
begin;
select plan(13);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'b@t.fr'), ('00000000-0000-0000-0000-0000000000c2', 'l@t.fr'),
  ('00000000-0000-0000-0000-0000000000c3', 'm@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('92000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'Bea', 'Bureau', 'b@t.fr', 'bea.b', 'bureau'),
  ('92000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'Leo', 'Lic', 'l@t.fr', 'leo.l', 'licencie'),
  ('92000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3', 'Max', 'Lic', 'm@t.fr', 'max.l', 'licencie');
insert into public.messages (id, canal, auteur, texte) overriding system value values
  (99001, 'general', '92000000-0000-0000-0000-0000000000c2', 'message de Léo'),
  (99002, 'general', '92000000-0000-0000-0000-0000000000c3', 'message de Max');
insert into public.messages (id, canal, auteur, texte, systeme) overriding system value values (99003, 'general', null, '🔑 annonce auto', true);

-- un licencié n'efface pas le message d'un autre (aucune ligne touchée)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2"}';
update public.messages set supprime = true where id = 99002;
reset role;
select ok(not (select supprime from public.messages where id = 99002), 'licencié : pas le message d''un autre');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2"}';
update public.messages set supprime = true where id = 99001;
reset role;
select ok((select supprime from public.messages where id = 99001), 'licencié : efface le sien');

-- le bureau efface n'importe quel message, annonce automatique comprise
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
update public.messages set supprime = true where id in (99002, 99003);
select throws_ok($$ update public.messages set texte = 'modifié' where id = 99002 $$, '42501', null, 'bureau : ne réécrit pas un message');
reset role;
select ok((select supprime from public.messages where id = 99002), 'bureau : efface le message d''un membre');
select ok((select supprime from public.messages where id = 99003), 'bureau : efface une annonce automatique');
select is((select count(*)::int from public.journal where action = 'salon.effacement'), 2, 'effacements du bureau journalisés');

-- notifications du message effacé oubliées (celles des autres messages restent)
select is((select count(*)::int from public.file_notifications where cle_unique in ('message:99001', 'message:99002')), 0, 'effacé : plus de notification en attente');

-- retirer complètement « message effacé » : bureau seulement, et seulement un message déjà effacé
insert into public.messages (id, canal, auteur, texte) overriding system value values (99004, 'general', '92000000-0000-0000-0000-0000000000c3', 'encore là');
select ok((select count(*) from public.file_notifications where cle_unique = 'message:99004') > 0, 'message non effacé : notifications gardées');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2"}';
select throws_ok($$ select public.retirer_message(99001) $$, '42501', null, 'licencié : ne retire pas, même le sien');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select throws_like($$ select public.retirer_message(99004) $$, 'Efface d%', 'bureau : pas un message encore affiché');
select lives_ok($$ select public.retirer_message(99001) $$, 'bureau : retire un message effacé');
reset role;
select is((select count(*)::int from public.messages where id = 99001), 0, 'il n''en reste rien dans le salon');
select ok((select not details ? 'texte' from public.journal where action = 'salon.retrait' and (details ->> 'message')::bigint = 99001), 'retrait journalisé, sans le texte');

select * from finish();
rollback;
