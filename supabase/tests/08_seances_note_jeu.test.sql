-- Séances : je joue / je m'entraîne, mot du bureau, suppression des séances exceptionnelles,
-- annonces des porteurs de clé et des invités, alertes de clés fondées sur les présences
begin;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'b@t.fr'), ('00000000-0000-0000-0000-0000000000a2', 'l@t.fr'),
  ('00000000-0000-0000-0000-0000000000a3', 'k@t.fr'), ('00000000-0000-0000-0000-0000000000a4', 'i@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('90000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Bea', 'Bureau', 'b@t.fr', 'bea.b', 'bureau'),
  ('90000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'Lea', 'Licence', 'l@t.fr', 'lea.l', 'licencie'),
  ('90000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'Karim', 'Cle', 'k@t.fr', 'karim.c', 'cle_salle'),
  ('90000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4', 'Ines', 'Invitee', 'i@t.fr', null, 'invite');
insert into public.seances (id, date, debut, fin, exceptionnelle) overriding system value values
  (9801, public.maintenant_paris()::date + 2, '06:00', '07:00', false),
  (9802, public.maintenant_paris()::date + 3, '06:00', '07:00', true);

-- ---------- Je joue / je m'entraîne ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select lives_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart, jeu)
  values (9801, '90000000-0000-0000-0000-0000000000a2', 'oui', '06:00', '07:00', 'entrainement') $$, 'licencié : vient s''entraîner seul');
select throws_ok($$ update public.presences set jeu = 'sieste' where seance_id = 9801 and membre_id = '90000000-0000-0000-0000-0000000000a2' $$,
  '23514', null, 'valeur de jeu inconnue refusée');
reset role;
select is((select jeu from public.presences where seance_id = 9801 and membre_id = '90000000-0000-0000-0000-0000000000a2'), 'entrainement', 'jeu enregistré');
select is((select count(*)::int from public.messages where systeme and texte like '%Lea Licence%' and texte not like '%Bienvenue%'), 0, 'présence d''un membre sans clé : pas d''annonce');

-- ---------- Porteur de clé et invité annoncés ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select lives_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (9801, '90000000-0000-0000-0000-0000000000a3', 'oui', '06:00', '07:00') $$, 'porteur de clé : vient');
reset role;
update public.annonces_differees set publier_apres = now() - interval '1 minute';
select public.publier_annonces_differees();
select is((select count(*)::int from public.messages where systeme and texte like '🔑 Karim Cle a la clé%'), 1, 'annonce : porteur de clé');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4"}';
select lives_ok($$ insert into public.presences (seance_id, membre_id, statut, arrivee, depart)
  values (9801, '90000000-0000-0000-0000-0000000000a4', 'oui', '06:00', '07:00') $$, 'invité : vient');
reset role;
update public.annonces_differees set publier_apres = now() - interval '1 minute';
select public.publier_annonces_differees();
select is((select count(*)::int from public.messages where systeme and texte like '👋 Invité à accueillir : Ines Invitee%'), 1, 'annonce : invité à accueillir');

-- ---------- Alertes de clés ----------
select is((select count(*)::int from public.seances s where s.id = 9801 and exists (
  select 1 from public.presences p join public.membres mb on mb.id = p.membre_id
  join public.role_droits rd on rd.role = mb.role and rd.droit = 'cles.prendre' where p.seance_id = s.id and p.statut = 'oui')), 1,
  'la séance a un porteur de clé annoncé (pas d''alerte « aucune clé »)');

-- ---------- Mot du bureau ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select throws_ok($$ select public.noter_seance(9801, 'coucou') $$, '42501', null, 'licencié : pas de mot du bureau');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select lives_ok($$ select public.noter_seance(9801, 'Une invitée vient : accueillez-la !') $$, 'bureau : mot sur la séance');
reset role;
select is((select note from public.seances where id = 9801), 'Une invitée vient : accueillez-la !', 'mot enregistré');
select is((select count(*)::int from public.messages where systeme and texte like '📝 Mot du bureau%accueillez-la%'), 1, 'mot annoncé dans Général');

-- ---------- Suppression ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select throws_ok($$ select public.supprimer_seance(9801) $$, 'P0001', null, 'une soirée club ne se supprime pas');
select lives_ok($$ select public.supprimer_seance(9802) $$, 'bureau : supprime une séance exceptionnelle');
reset role;
select is((select count(*)::int from public.seances where id = 9802), 0, 'séance exceptionnelle supprimée');

select * from finish();
rollback;
