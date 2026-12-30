-- Annonces de présence différées : une seule annonce avec la dernière valeur, rien si annulé avant l'échéance
begin;
select plan(9);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b1', 'k@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('91000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'Kim', 'Cle', 'k@t.fr', 'kim.c', 'cle_salle');
insert into public.seances (id, date, debut, fin) overriding system value values
  (9901, public.maintenant_paris()::date + 2, '06:00', '07:00'),
  (9902, public.maintenant_paris()::date + 4, '06:00', '07:00');
delete from public.messages where systeme;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
insert into public.presences (seance_id, membre_id, statut, arrivee, depart) values (9901, '91000000-0000-0000-0000-0000000000b1', 'oui', '06:00', '07:00');
update public.presences set depart = '07:30' where seance_id = 9901;
update public.presences set depart = '08:00' where seance_id = 9901;
update public.presences set arrivee = '05:45' where seance_id = 9901;
reset role;

select is((select count(*)::int from public.messages where systeme), 0, 'rien n''est publié tout de suite');
select is((select count(*)::int from public.annonces_differees where en_attente), 1, 'une seule annonce en attente');
select ok((select publier_apres > now() + interval '4 minutes' from public.annonces_differees), 'publiée 5 min après la dernière modification');
select is(public.publier_annonces_differees(), 0, 'pas avant l''échéance');
update public.annonces_differees set publier_apres = now() - interval '1 minute';
select is(public.publier_annonces_differees(), 1, 'une annonce à l''échéance');
select is((select texte from public.messages where systeme), '🔑 Kim Cle a la clé, le ' || public._date_fr(public.maintenant_paris()::date + 2) || ' de 5 h 45 à 8 h',
  'avec la dernière valeur seulement');

-- ajouté puis retiré avant l'échéance : rien
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
insert into public.presences (seance_id, membre_id, statut, arrivee, depart) values (9902, '91000000-0000-0000-0000-0000000000b1', 'oui', '06:00', '07:00');
delete from public.presences where seance_id = 9902;
reset role;
select is((select count(*)::int from public.annonces_differees where cle like 'presence:9902:%'), 0, 'ajout puis retrait : annonce annulée');

-- retrait après une annonce publiée : « ne vient plus » (différé aussi)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
delete from public.presences where seance_id = 9901;
reset role;
update public.annonces_differees set publier_apres = now() - interval '1 minute';
select is(public.publier_annonces_differees(), 1, 'retrait annoncé');
select is((select count(*)::int from public.messages where systeme and texte like '🔑 Kim Cle ne vient plus%'), 1, '« ne vient plus » publié');

select * from finish();
rollback;
