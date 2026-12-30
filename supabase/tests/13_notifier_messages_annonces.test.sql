-- Messages du salon et annonces automatiques : qui est prévenu, de quoi, une seule fois
begin;
select plan(15);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000a01', 'n1@t.fr'), ('00000000-0000-0000-0000-000000000a02', 'n2@t.fr'), ('00000000-0000-0000-0000-000000000a03', 'n3@t.fr');
insert into public.membres (id, user_id, prenom, nom, email, identifiant, role) values
  ('95000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000a01', 'Paula', 'Bureau', 'n1@t.fr', 'paula.b', 'bureau'),
  ('95000000-0000-0000-0000-000000000a02', '00000000-0000-0000-0000-000000000a02', 'Quentin', 'Lic', 'n2@t.fr', 'quentin.l', 'licencie'),
  ('95000000-0000-0000-0000-000000000a03', '00000000-0000-0000-0000-000000000a03', 'Rosa', 'Lic', 'n3@t.fr', 'rosa.l', 'licencie');
delete from public.file_notifications;
create function pg_temp.nb(p_membre text, p_type text) returns int language sql as $$
  select count(*)::int from public.file_notifications f join public.membres m on m.id = f.membre_id where m.identifiant = p_membre and f.type = p_type $$;

select is(public._type_annonce('🔑 Karim a la clé, le lun. 4 janv.'), 'annonces_salle', 'clé → clés et séances');
select is(public._type_annonce('🗑️ Séance exceptionnelle du 4 supprimée'), 'annonces_salle', 'séance supprimée → clés et séances');
select is(public._type_annonce('🧹 Nouvelle tâche : balais'), 'annonces_club', 'tâche → autres annonces');
select is(public._type_annonce('🔓 Salle ouverte par Karim'), null, 'salle ouverte : déjà une notification dédiée');
select is(public._type_annonce('📅 Tournoi amical : Noël'), null, 'tournoi : déjà une notification dédiée');

-- Message de Quentin dans Général
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000a02"}';
insert into public.messages (canal, auteur, texte) values ('general', '95000000-0000-0000-0000-000000000a02', 'Je viens ce soir');
select throws_ok($$ select public.annoncer('🔑 faux') $$, '42501', null, 'un membre ne publie pas d''annonce');
select throws_ok($$ select * from public.membres_notifies() $$, '42501', null, 'liste des membres joignables : bureau seulement');
reset role;
select is(pg_temp.nb('rosa.l', 'salon_tout'), 1, 'message du salon : les autres sont prévenus sans rien régler');
select is(pg_temp.nb('quentin.l', 'salon_tout'), 0, 'pas l''auteur');

-- Annonce de clé différée de Paula : tout le monde sauf elle, vers la séance
set local request.jwt.claims = '{}';
insert into public.annonces_differees (cle, texte, publier_apres)
  values ('presence:77:95000000-0000-0000-0000-000000000a01', '🔑 Paula Bureau a la clé', now());
select public.publier_annonces_differees();
select is(pg_temp.nb('rosa.l', 'annonces_salle'), 1, 'clé annoncée : membres prévenus');
select is(pg_temp.nb('paula.b', 'annonces_salle'), 0, 'pas prévenue de sa propre clé');
select is((select url from public.file_notifications where type = 'annonces_salle' limit 1), '/seance/77', 'la notification ouvre la séance');
select public.annoncer('🧹 Nouvelle tâche : balais');
select is(pg_temp.nb('rosa.l', 'annonces_club'), 0, 'tâches : pas de notification par défaut');

-- Bureau : qui est joignable
insert into public.abonnements_push (membre_id, endpoint, p256dh, auth) values
  ('95000000-0000-0000-0000-000000000a03', 'https://push.test/r1', 'k', 'a'), ('95000000-0000-0000-0000-000000000a03', 'https://push.test/r2', 'k', 'a');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000a01"}';
select results_eq($$ select * from public.membres_notifies() $$, $$ values ('95000000-0000-0000-0000-000000000a03'::uuid) $$, 'bureau : une ligne par membre joignable');
select is((select count(*)::int from public.abonnements_push), 0, 'mais pas les appareils des autres');
reset role;
select * from finish();
rollback;
