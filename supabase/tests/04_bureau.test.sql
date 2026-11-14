-- Trésorerie, licences, buvette : droits et invariants d'argent
begin;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'pres@test.fr'),
  ('00000000-0000-0000-0000-0000000000e2', 'bureau@test.fr'),
  ('00000000-0000-0000-0000-0000000000e3', 'cle@test.fr'),
  ('00000000-0000-0000-0000-0000000000e4', 'lic@test.fr'),
  ('00000000-0000-0000-0000-0000000000e5', 'inv@test.fr');
insert into public.membres (id, user_id, prenom, nom, email, role) values
  ('50000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Paule', 'Pres', 'pres@test.fr', 'president'),
  ('50000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2', 'Bruno', 'Bureau', 'bureau@test.fr', 'bureau'),
  ('50000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e3', 'Karim', 'Cle', 'cle@test.fr', 'cle_salle'),
  ('50000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000e4', 'Lina', 'Lic', 'lic@test.fr', 'licencie'),
  ('50000000-0000-0000-0000-0000000000e5', '00000000-0000-0000-0000-0000000000e5', 'Ivan', 'Inv', 'inv@test.fr', 'invite');

-- ---------- Licences (bureau) ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
select is((select public.creer_adhesion('50000000-0000-0000-0000-0000000000e5', 'loisir', '2030-2031') > 0), true, 'bureau : licence loisir pour l''invité');
select is((select montant_centimes from public.adhesions where membre_id = '50000000-0000-0000-0000-0000000000e5'), 7000::bigint, 'tarif loisir : 70 €');
select is((select role from public.membres where id = '50000000-0000-0000-0000-0000000000e5'), 'licencie', 'l''invité devient licencié');
select throws_ok($$ select public.creer_adhesion('50000000-0000-0000-0000-0000000000e4', 'decouverte', '2030-2031') $$, 'P0001', null,
  'tarif découverte à compléter : refus clair');
select lives_ok($$ select public.encaisser_versement((select id from public.adhesions where membre_id = '50000000-0000-0000-0000-0000000000e5'), 3000, 'cheque') $$,
  '1er versement 30 € par chèque');
select lives_ok($$ select public.encaisser_versement((select id from public.adhesions where membre_id = '50000000-0000-0000-0000-0000000000e5'), 2000, 'especes') $$,
  '2e versement 20 € en espèces');
select throws_ok($$ select public.encaisser_versement((select id from public.adhesions where membre_id = '50000000-0000-0000-0000-0000000000e5'), 2500, 'especes') $$,
  'P0001', null, 'pas plus que le reste dû (20 €)');
select is((select count(*)::int from public.contenu_caisse where type = 'cheque'), 1, 'le chèque est noté dans la caisse');
select throws_ok($$ select public.ajouter_mouvement(current_date, 1000, 'entree', 'caisse', 'especes', 'divers', 'don') $$, '42501', null,
  'bureau sans délégation : pas de saisie libre');
select throws_ok($$ insert into public.mouvements (date, montant_centimes, sens, compte, categorie, libelle) values (current_date, 1, 'entree', 'caisse', 'divers', 'x') $$,
  '42501', null, 'aucune écriture directe');

-- ---------- Buvette ----------
select lives_ok($$ select public.ajouter_stock(null, 'Orangina', 24, 60, 150, 'caisse') $$, 'nouveau produit : 24 Orangina à 0,60 €');
select lives_ok($$ select public.ajouter_stock(null, 'Ice tea', 12, 50, 120, 'avance', '50000000-0000-0000-0000-0000000000e4') $$, 'achat avancé par Lina');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select lives_ok($$ select public.vendre((select id from public.produits where nom = 'Orangina'), 2) $$, 'clé : vend 2 Orangina');
select throws_ok($$ select public.vendre((select id from public.produits where nom = 'Orangina'), 30) $$, 'P0001', null, 'pas de vente sans stock');
select throws_ok($$ select public.ajouter_stock(null, 'Bière', 1, 100, 200, 'caisse') $$, '42501', null, 'clé : pas d''ajout au stock');
select throws_ok($$ select * from public.soldes() $$, '42501', null, 'clé : pas de soldes');
select is((select stock from public.stock_buvette() where nom = 'Orangina'), 22, 'stock Orangina : 24 − 2 = 22');
reset role;

-- ---------- Licenciée ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e4"}';
select is_empty($$ select * from public.mouvements $$, 'licenciée : trésorerie invisible');
select throws_ok($$ select public.vendre((select id from public.produits where nom = 'Orangina'), 1) $$, '42501', null, 'licenciée : ne vend pas');
reset role;

-- ---------- L'ancien invité voit sa licence ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e5"}';
select is((select count(*)::int from public.versements), 2, 'je vois mes 2 versements');
reset role;

-- ---------- Président : soldes, annulation, avance ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
-- caisse : +30 (chèque) +20 (espèces) −14,40 (achat Orangina) +3 (2 ventes) = 38,60 €
select is((select solde_centimes from public.soldes() where compte = 'caisse'), 3860::bigint, 'solde caisse = 38,60 €');
select is((select solde_centimes from public.soldes() where compte = 'avances'), 600::bigint, 'avances à rembourser = 6 €');
select is((select du_centimes from public.avances_a_rembourser()), 600::bigint, 'Lina : 6 € à rembourser');
select throws_ok($$ select public.rembourser_avance('50000000-0000-0000-0000-0000000000e4', 700, 'caisse', 'especes') $$, 'P0001', null,
  'pas plus que la dette');
select lives_ok($$ select public.rembourser_avance('50000000-0000-0000-0000-0000000000e4', 600, 'caisse', 'especes') $$, 'remboursement de Lina');
select is_empty($$ select * from public.avances_a_rembourser() $$, 'plus rien à rembourser');
select lives_ok($$ select public.annuler_mouvement((select min(id) from public.mouvements where categorie = 'buvette'), 'erreur') $$, 'annulation par écriture inverse');
select throws_ok($$ select public.annuler_mouvement((select min(id) from public.mouvements where categorie = 'buvette'), 'encore') $$, 'P0001', null,
  'pas de double annulation');
select is((select public.compter_caisse(3000, 'fin de soirée')), (3000 - (3860 - 600 - 300))::bigint, 'écart de comptage calculé, rien corrigé');
reset role;
-- Invariant : chaque achat a exactement un mouvement
select is((select count(*)::int from public.achats_stock a where a.mouvement_id is null or not exists (select 1 from public.mouvements m where m.id = a.mouvement_id)), 0,
  'chaque achat a son mouvement de trésorerie');

select * from finish();
rollback;
