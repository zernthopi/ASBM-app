-- =====================================================================
-- Bureau : trésorerie (journal unique de mouvements), caisse (comptages,
-- contenu), licences et versements partiels, buvette (produits, ventes,
-- achats, inventaires), gestion des membres.
-- Règles : montants en centimes entiers ; aucune écriture financière n'est
-- modifiée ni supprimée (annulation = écriture inverse) ; tout passe par des
-- fonctions qui vérifient le droit et enregistrent l'auteur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Journal des mouvements
-- ---------------------------------------------------------------------
create table public.mouvements (
  id bigint generated always as identity primary key,
  date date not null,
  montant_centimes bigint not null check (montant_centimes > 0),
  sens text not null check (sens in ('entree', 'sortie')),
  compte text not null check (compte in ('caisse', 'banque', 'avance')),
  moyen text,
  categorie text not null,
  libelle text not null check (length(trim(libelle)) between 1 and 200),
  membre_avance uuid references public.membres (id) on delete set null, -- avance faite par un membre
  annule_mouvement bigint unique references public.mouvements (id),   -- cette ligne annule celle-ci
  ticket text,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index mouvements_date_idx on public.mouvements (date);
create index mouvements_avance_idx on public.mouvements (membre_avance);

-- Écriture interne (appelée par les fonctions ci-dessous, jamais directement par l'appli)
create or replace function public._ecrire_mouvement(
  p_montant bigint, p_sens text, p_compte text, p_moyen text, p_categorie text, p_libelle text,
  p_membre_avance uuid default null, p_ticket text default null, p_annule bigint default null, p_date date default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  if p_montant is null or p_montant <= 0 then raise exception 'Montant invalide' using errcode = 'P0001'; end if;
  if p_compte not in ('caisse', 'banque', 'avance') then raise exception 'Compte inconnu : %', p_compte; end if;
  if p_compte = 'avance' and p_membre_avance is null then raise exception 'Préciser qui a avancé l''argent'; end if;
  if p_moyen is not null and not (p_moyen = any (array(select jsonb_array_elements_text(public.param('moyens_paiement'))))) then
    raise exception 'Moyen de paiement inconnu : %', p_moyen;
  end if;
  if not (p_categorie = any (array(select jsonb_array_elements_text(public.param('categories_mouvements'))))) then
    raise exception 'Catégorie inconnue : %', p_categorie;
  end if;
  insert into public.mouvements (date, montant_centimes, sens, compte, moyen, categorie, libelle, membre_avance, ticket, annule_mouvement, cree_par)
  values (coalesce(p_date, public.maintenant_paris()::date), p_montant, p_sens, p_compte, p_moyen, p_categorie, trim(p_libelle),
          p_membre_avance, p_ticket, p_annule, public.mon_membre_id())
  returning id into v_id;
  return v_id;
end $$;

-- Saisie libre (compta)
create or replace function public.ajouter_mouvement(
  p_date date, p_montant bigint, p_sens text, p_compte text, p_moyen text, p_categorie text, p_libelle text, p_ticket text default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('tresorerie.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_compte = 'avance' then raise exception 'Les avances se saisissent depuis la buvette ou un remboursement'; end if;
  return public._ecrire_mouvement(p_montant, p_sens, p_compte, p_moyen, p_categorie, p_libelle, null, p_ticket, null, p_date);
end $$;

-- Annulation = écriture inverse liée (une seule fois, jamais une annulation d'annulation)
create or replace function public.annuler_mouvement(p_id bigint, p_motif text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare m public.mouvements;
begin
  if not public.a_le_droit('tresorerie.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select * into m from public.mouvements where id = p_id for update;
  if m.id is null then raise exception 'Mouvement introuvable'; end if;
  if m.annule_mouvement is not null then raise exception 'Une annulation ne s''annule pas.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mouvements where annule_mouvement = p_id) then
    raise exception 'Déjà annulé.' using errcode = 'P0001';
  end if;
  return public._ecrire_mouvement(m.montant_centimes, case m.sens when 'entree' then 'sortie' else 'entree' end, m.compte, m.moyen,
    m.categorie, 'Annulation : ' || m.libelle || coalesce(' (' || nullif(trim(p_motif), '') || ')', ''), m.membre_avance, null, m.id);
end $$;

-- Dépôt de la caisse à la banque
create or replace function public.deposer_banque(p_montant bigint, p_moyen text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (public.a_le_droit('caisse.cle') or public.a_le_droit('tresorerie.ecrire')) then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  perform public._ecrire_mouvement(p_montant, 'sortie', 'caisse', p_moyen, 'transferts', 'Dépôt en banque');
  perform public._ecrire_mouvement(p_montant, 'entree', 'banque', p_moyen, 'transferts', 'Dépôt de la caisse');
end $$;

-- Remboursement d'une avance faite par un membre
create or replace function public.rembourser_avance(p_membre uuid, p_montant bigint, p_compte text, p_moyen text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_nom text;
begin
  if not public.a_le_droit('tresorerie.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_compte not in ('caisse', 'banque') then raise exception 'Rembourser depuis la caisse ou la banque'; end if;
  if p_montant > (select coalesce(sum(case sens when 'sortie' then montant_centimes else -montant_centimes end), 0)
                  from public.mouvements where compte = 'avance' and membre_avance = p_membre) then
    raise exception 'Montant supérieur à ce qui est dû.' using errcode = 'P0001';
  end if;
  select prenom || ' ' || nom into v_nom from public.membres where id = p_membre;
  perform public._ecrire_mouvement(p_montant, 'sortie', p_compte, p_moyen, 'remboursements', 'Remboursement avance ' || v_nom, p_membre);
  -- solde l'avance
  perform public._ecrire_mouvement(p_montant, 'entree', 'avance', null, 'remboursements', 'Avance remboursée à ' || v_nom, p_membre);
end $$;

-- Soldes (caisse, banque) et avances à rembourser
create or replace function public.soldes()
returns table (compte text, solde_centimes bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.a_le_droit('tresorerie.lire') or public.a_le_droit('caisse.cle')) then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  return query
  select c.compte, coalesce(sum(case m.sens when 'entree' then m.montant_centimes else -m.montant_centimes end), 0)::bigint
  from (values ('caisse'), ('banque')) c(compte)
  left join public.mouvements m on m.compte = c.compte
  group by c.compte
  union all
  -- avances : ce que le club doit aux membres (positif)
  select 'avances', coalesce(sum(case m.sens when 'sortie' then m.montant_centimes else -m.montant_centimes end), 0)::bigint
  from public.mouvements m where m.compte = 'avance';
end $$;

create or replace function public.avances_a_rembourser()
returns table (membre_id uuid, nom text, du_centimes bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('tresorerie.lire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query
  select m.membre_avance, mb.prenom || ' ' || mb.nom,
         sum(case m.sens when 'sortie' then m.montant_centimes else -m.montant_centimes end)::bigint
  from public.mouvements m join public.membres mb on mb.id = m.membre_avance
  where m.compte = 'avance'
  group by 1, 2
  having sum(case m.sens when 'sortie' then m.montant_centimes else -m.montant_centimes end) > 0;
end $$;

-- ---------------------------------------------------------------------
-- Caisse : comptages et contenu (formulaires, chèques…)
-- ---------------------------------------------------------------------
create table public.comptages_caisse (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  montant_compte_centimes bigint not null check (montant_compte_centimes >= 0),
  solde_theorique_centimes bigint not null,
  note text,
  cree_par uuid references public.membres (id) on delete set null
);

create or replace function public.compter_caisse(p_montant bigint, p_note text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare v_theorique bigint;
begin
  if not public.a_le_droit('caisse.cle') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select coalesce(sum(case sens when 'entree' then montant_centimes else -montant_centimes end), 0)
    into v_theorique from public.mouvements where compte = 'caisse';
  insert into public.comptages_caisse (montant_compte_centimes, solde_theorique_centimes, note, cree_par)
  values (p_montant, v_theorique, p_note, public.mon_membre_id());
  return p_montant - v_theorique; -- écart affiché, jamais corrigé automatiquement
end $$;

create table public.contenu_caisse (
  id bigint generated always as identity primary key,
  type text not null,
  description text not null check (length(trim(description)) between 1 and 200),
  membre_id uuid references public.membres (id) on delete set null,
  ajoute_le timestamptz not null default now(),
  ajoute_par uuid references public.membres (id) on delete set null,
  retire_le timestamptz,
  retire_par uuid references public.membres (id) on delete set null
);
create index contenu_caisse_present_idx on public.contenu_caisse (retire_le);

-- ---------------------------------------------------------------------
-- Licences et adhésions salle, versements partiels
-- ---------------------------------------------------------------------
create table public.adhesions (
  id bigint generated always as identity primary key,
  membre_id uuid not null references public.membres (id) on delete cascade,
  saison text not null check (saison ~ '^\d{4}-\d{4}$'),
  type text not null, -- id de licence de la config, ou « salle »
  montant_centimes bigint not null check (montant_centimes >= 0),
  formulaire_signe boolean not null default false,
  saisie_ffbf boolean not null default false,
  autorisation_photo boolean not null default false,
  note text,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now(),
  unique (membre_id, saison)
);
create index adhesions_saison_idx on public.adhesions (saison);

create table public.versements (
  id bigint generated always as identity primary key,
  adhesion_id bigint not null references public.adhesions (id) on delete restrict,
  montant_centimes bigint not null check (montant_centimes > 0),
  moyen text not null,
  date date not null,
  mouvement_id bigint not null references public.mouvements (id),
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index versements_adhesion_idx on public.versements (adhesion_id);

-- Saison courante (« 2026-2027 ») d'après club.saison_debut
create or replace function public.saison_courante()
returns text language sql stable set search_path = ''
as $$
  select case when to_char(public.maintenant_paris(), 'MM-DD') >= (public.param('club') ->> 'saison_debut')
    then extract(year from public.maintenant_paris())::int || '-' || (extract(year from public.maintenant_paris())::int + 1)
    else (extract(year from public.maintenant_paris())::int - 1) || '-' || extract(year from public.maintenant_paris())::int end
$$;

create or replace function public.creer_adhesion(p_membre uuid, p_type text, p_saison text default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  v_tarifs jsonb := public.param('tarifs');
  v_prix bigint;
  v_id bigint;
  v_saison text := coalesce(p_saison, public.saison_courante());
  v_role text;
begin
  if not public.a_le_droit('licences.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_type = 'salle' then
    v_prix := (v_tarifs ->> 'adhesion_salle_centimes')::bigint;
  else
    select (l ->> 'prix_centimes')::bigint into v_prix from jsonb_array_elements(v_tarifs -> 'licences') l where l ->> 'id' = p_type;
    if not exists (select 1 from jsonb_array_elements(v_tarifs -> 'licences') l where l ->> 'id' = p_type) then
      raise exception 'Type de licence inconnu : %', p_type;
    end if;
  end if;
  if v_prix is null then raise exception 'Tarif « % » à compléter dans asbm.config.yaml.', p_type using errcode = 'P0001'; end if;
  insert into public.adhesions (membre_id, saison, type, montant_centimes, cree_par)
  values (p_membre, v_saison, p_type, v_prix, public.mon_membre_id()) returning id into v_id;
  -- un invité qui prend une licence devient licencié (ou adhérent salle)
  select role into v_role from public.membres where id = p_membre;
  update public.membres
     set type_licence = p_type,
         fin_adhesion = (split_part(v_saison, '-', 2) || '-' || (public.param('club') ->> 'saison_debut'))::date - 1,
         role = case when v_role = 'invite' then (case when p_type = 'salle' then 'adherent' else 'licencie' end) else role end,
         actif = true
   where id = p_membre;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'creer_adhesion', p_membre, jsonb_build_object('type', p_type, 'saison', v_saison, 'montant', v_prix));
  return v_id;
end $$;

create or replace function public.encaisser_versement(p_adhesion bigint, p_montant bigint, p_moyen text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  a public.adhesions;
  v_paye bigint;
  v_nb int;
  v_max int := coalesce((public.param('tarifs') ->> 'versements_partiels_max')::int, 3);
  v_nom text;
  v_mvt bigint;
  v_id bigint;
begin
  if not public.a_le_droit('licences.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select * into a from public.adhesions where id = p_adhesion for update;
  if a.id is null then raise exception 'Adhésion introuvable'; end if;
  select coalesce(sum(montant_centimes), 0), count(*) into v_paye, v_nb from public.versements where adhesion_id = a.id;
  if p_montant > a.montant_centimes - v_paye then
    raise exception 'Le versement dépasse le reste dû (% €).', to_char((a.montant_centimes - v_paye) / 100.0, 'FM999990.00') using errcode = 'P0001';
  end if;
  if v_nb >= v_max then raise exception 'Déjà % versements : le maximum est atteint.', v_max using errcode = 'P0001'; end if;
  select prenom || ' ' || nom into v_nom from public.membres where id = a.membre_id;
  v_mvt := public._ecrire_mouvement(p_montant, 'entree', case when p_moyen = 'virement' then 'banque' else 'caisse' end, p_moyen,
    'licences', coalesce((select l ->> 'libelle' from jsonb_array_elements(public.param('tarifs') -> 'licences') l where l ->> 'id' = a.type),
      'Adhésion salle') || ' ' || a.saison || ' – ' || v_nom);
  insert into public.versements (adhesion_id, montant_centimes, moyen, date, mouvement_id, cree_par)
  values (a.id, p_montant, p_moyen, public.maintenant_paris()::date, v_mvt, public.mon_membre_id()) returning id into v_id;
  if p_moyen = 'cheque' then
    insert into public.contenu_caisse (type, description, membre_id, ajoute_par)
    values ('cheque', 'Chèque licence ' || v_nom || ' – ' || to_char(p_montant / 100.0, 'FM999990.00') || ' €', a.membre_id, public.mon_membre_id());
  end if;
  return v_id;
end $$;

create or replace function public.relancer_adhesion(p_adhesion bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.adhesions; v_reste bigint;
begin
  if not public.a_le_droit('licences.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select * into a from public.adhesions where id = p_adhesion;
  v_reste := a.montant_centimes - coalesce((select sum(montant_centimes) from public.versements where adhesion_id = a.id), 0);
  if v_reste <= 0 then raise exception 'Rien à relancer : tout est payé.' using errcode = 'P0001'; end if;
  perform public.enfiler_notification(a.membre_id, 'licence_relance', 'Ta licence ' || a.saison,
    'Il reste ' || to_char(v_reste / 100.0, 'FM999990.00') || ' € à régler au bureau (espèces, chèque ou virement).', '/club',
    'relance:' || a.id || ':' || to_char(now(), 'YYYYMMDD'));
end $$;

-- ---------------------------------------------------------------------
-- Buvette
-- ---------------------------------------------------------------------
create table public.produits (
  id bigint generated always as identity primary key,
  nom text not null unique check (length(trim(nom)) between 1 and 60),
  prix_vente_centimes bigint not null check (prix_vente_centimes >= 0),
  prix_achat_centimes bigint check (prix_achat_centimes >= 0),
  seuil_alerte int not null default 5 check (seuil_alerte >= 0),
  actif boolean not null default true
);

create table public.ventes (
  id bigint generated always as identity primary key,
  produit_id bigint not null references public.produits (id),
  quantite int not null check (quantite > 0),
  prix_unitaire_centimes bigint not null,
  seance_id bigint references public.seances (id) on delete set null,
  mouvement_id bigint not null references public.mouvements (id),
  annulee boolean not null default false,
  vendu_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index ventes_produit_idx on public.ventes (produit_id);

create table public.achats_stock (
  id bigint generated always as identity primary key,
  produit_id bigint not null references public.produits (id),
  quantite int not null check (quantite > 0),
  prix_achat_unitaire_centimes bigint not null check (prix_achat_unitaire_centimes >= 0),
  paye_avec text not null check (paye_avec in ('caisse', 'banque', 'avance')),
  avance_par uuid references public.membres (id) on delete set null,
  mouvement_id bigint references public.mouvements (id),
  ticket text,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index achats_produit_idx on public.achats_stock (produit_id);

create table public.inventaires (
  id bigint generated always as identity primary key,
  produit_id bigint not null references public.produits (id),
  ecart int not null,
  note text,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index inventaires_produit_idx on public.inventaires (produit_id);

create or replace function public._stock(p_produit bigint)
returns int language sql stable security definer set search_path = ''
as $$
  select (coalesce((select sum(quantite) from public.achats_stock where produit_id = p_produit), 0)
        - coalesce((select sum(quantite) from public.ventes where produit_id = p_produit and not annulee), 0)
        + coalesce((select sum(ecart) from public.inventaires where produit_id = p_produit), 0))::int
$$;

create or replace function public.stock_buvette()
returns table (id bigint, nom text, prix_vente_centimes bigint, prix_achat_centimes bigint, seuil_alerte int, stock int, vendus_mois int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.a_le_droit('buvette.vendre') or public.a_le_droit('buvette.stock')) then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  return query
  select p.id, p.nom, p.prix_vente_centimes, p.prix_achat_centimes, p.seuil_alerte, public._stock(p.id),
         coalesce((select sum(v.quantite) from public.ventes v where v.produit_id = p.id and not v.annulee
                   and v.cree_le >= date_trunc('month', now())), 0)::int
  from public.produits p where p.actif order by p.nom;
end $$;

create or replace function public.vendre(p_produit bigint, p_quantite int, p_seance bigint default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  p public.produits;
  v_mvt bigint;
  v_id bigint;
begin
  if not public.a_le_droit('buvette.vendre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select * into p from public.produits where id = p_produit and actif for update;
  if p.id is null then raise exception 'Produit introuvable'; end if;
  if public._stock(p.id) < p_quantite then raise exception 'Plus de « % » en stock.', p.nom using errcode = 'P0001'; end if;
  v_mvt := public._ecrire_mouvement(p.prix_vente_centimes * p_quantite, 'entree', 'caisse', 'especes', 'buvette',
    'Vente ' || p_quantite || ' × ' || p.nom);
  insert into public.ventes (produit_id, quantite, prix_unitaire_centimes, seance_id, mouvement_id, vendu_par)
  values (p.id, p_quantite, p.prix_vente_centimes, p_seance, v_mvt, public.mon_membre_id()) returning id into v_id;
  -- sous le seuil : tâche « Achats buvette » (une seule ouverte par produit)
  if public._stock(p.id) <= p.seuil_alerte
     and not exists (select 1 from public.taches where categorie = 'achats' and statut in ('libre', 'prise') and titre = 'Racheter : ' || p.nom) then
    insert into public.taches (titre, categorie, cree_par) values ('Racheter : ' || p.nom, 'achats', public.mon_membre_id());
  end if;
  return v_id;
end $$;

-- Annuler une vente (erreur de bouton) : vendeur dans les 15 min, ou bureau
create or replace function public.annuler_vente(p_vente bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare v public.ventes;
begin
  select * into v from public.ventes where id = p_vente and not annulee for update;
  if v.id is null then raise exception 'Vente introuvable ou déjà annulée'; end if;
  if not (public.a_le_droit('buvette.stock')
          or (v.vendu_par = public.mon_membre_id() and v.cree_le > now() - interval '15 minutes')) then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  update public.ventes set annulee = true where id = v.id;
  perform public._ecrire_mouvement(v.prix_unitaire_centimes * v.quantite, 'sortie', 'caisse', 'especes', 'buvette',
    'Annulation vente n° ' || v.id, null, null, v.mouvement_id);
end $$;

-- Ajout au stock : nouveau produit ou réassort ; l'achat crée la sortie de trésorerie
create or replace function public.ajouter_stock(
  p_produit bigint, p_nom text, p_quantite int, p_prix_achat bigint, p_prix_vente bigint,
  p_paye_avec text, p_avance_par uuid default null, p_ticket text default null, p_seuil int default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  v_produit bigint := p_produit;
  v_nom text;
  v_mvt bigint;
  v_id bigint;
begin
  if not public.a_le_droit('buvette.stock') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_quantite is null or p_quantite <= 0 then raise exception 'Quantité invalide' using errcode = 'P0001'; end if;
  if p_prix_achat is null or p_prix_achat < 0 or p_prix_vente is null or p_prix_vente < 0 then
    raise exception 'Prix invalides' using errcode = 'P0001';
  end if;
  if p_paye_avec not in ('caisse', 'banque', 'avance') then raise exception 'Payé avec : caisse, banque ou avance'; end if;
  if v_produit is null then
    insert into public.produits (nom, prix_vente_centimes, prix_achat_centimes, seuil_alerte)
    values (trim(p_nom), p_prix_vente, p_prix_achat, coalesce(p_seuil, (public.param('buvette') ->> 'alerte_stock_bas')::int, 5))
    returning id into v_produit;
  else
    update public.produits set prix_vente_centimes = p_prix_vente, prix_achat_centimes = p_prix_achat,
      seuil_alerte = coalesce(p_seuil, seuil_alerte), actif = true where id = v_produit;
  end if;
  select nom into v_nom from public.produits where id = v_produit;
  if p_prix_achat * p_quantite > 0 then
    v_mvt := public._ecrire_mouvement(p_prix_achat * p_quantite, 'sortie', p_paye_avec,
      case p_paye_avec when 'caisse' then 'especes' when 'banque' then 'virement' else null end,
      'achats_stock', 'Achat ' || p_quantite || ' × ' || v_nom, case when p_paye_avec = 'avance' then p_avance_par end, p_ticket);
  end if;
  insert into public.achats_stock (produit_id, quantite, prix_achat_unitaire_centimes, paye_avec, avance_par, mouvement_id, ticket, cree_par)
  values (v_produit, p_quantite, p_prix_achat, p_paye_avec, p_avance_par, v_mvt, p_ticket, public.mon_membre_id()) returning id into v_id;
  -- le réassort clôt la tâche « Racheter »
  update public.taches set statut = 'faite', fait_le = now(), pris_par = coalesce(pris_par, public.mon_membre_id()),
    pris_le = coalesce(pris_le, now())
  where categorie = 'achats' and statut in ('libre', 'prise') and titre = 'Racheter : ' || v_nom;
  return v_id;
end $$;

create or replace function public.faire_inventaire(p_produit bigint, p_stock_compte int, p_note text)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_ecart int;
begin
  if not public.a_le_droit('buvette.stock') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  v_ecart := p_stock_compte - public._stock(p_produit);
  if v_ecart <> 0 then
    insert into public.inventaires (produit_id, ecart, note, cree_par) values (p_produit, v_ecart, p_note, public.mon_membre_id());
  end if;
  return v_ecart;
end $$;

-- Les produits de départ (fichier config) sont ajoutés par supabase/seed/config.sql

-- ---------------------------------------------------------------------
-- Membres (administration)
-- ---------------------------------------------------------------------
create or replace function public.activer_membre(p_membre uuid, p_actif boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.changer_role') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if not p_actif and (select r.unique_ from public.membres m join public.roles r on r.id = m.role where m.id = p_membre) then
    raise exception 'Transmettez d''abord ce rôle.' using errcode = 'P0001';
  end if;
  update public.membres set actif = p_actif where id = p_membre;
  insert into public.journal (auteur, action, cible) values (public.mon_membre_id(), case when p_actif then 'activer' else 'desactiver' end, p_membre);
end $$;

-- Liste pour l'écran Membres (inclut les inactifs et les e-mails)
create or replace function public.liste_membres()
returns table (id uuid, prenom text, nom text, email text, role text, actif boolean, delegations text[], type_licence text,
               fin_adhesion date, seances_venues int, cree_le timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.inviter') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query
  select m.id, m.prenom, m.nom, m.email, m.role, m.actif,
         coalesce(array(select md.delegation from public.membre_delegations md where md.membre_id = m.id), '{}'),
         m.type_licence, m.fin_adhesion,
         (select count(*)::int from public.presences p join public.seances s on s.id = p.seance_id
          where p.membre_id = m.id and s.date <= public.maintenant_paris()::date),
         m.cree_le
  from public.membres m order by m.actif desc, m.nom, m.prenom;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.mouvements enable row level security;
alter table public.comptages_caisse enable row level security;
alter table public.contenu_caisse enable row level security;
alter table public.adhesions enable row level security;
alter table public.versements enable row level security;
alter table public.produits enable row level security;
alter table public.ventes enable row level security;
alter table public.achats_stock enable row level security;
alter table public.inventaires enable row level security;

-- Aucune écriture financière directe depuis l'appli : uniquement les fonctions ci-dessus
revoke insert, update, delete on public.mouvements, public.comptages_caisse, public.adhesions, public.versements,
  public.ventes, public.achats_stock, public.inventaires from anon, authenticated;

create policy lire on public.mouvements for select to authenticated using ((select public.a_le_droit('tresorerie.lire')));
create policy lire on public.comptages_caisse for select to authenticated
  using ((select public.a_le_droit('tresorerie.lire') or public.a_le_droit('caisse.cle')));

create policy lire on public.contenu_caisse for select to authenticated using ((select public.a_le_droit('caisse.cle')));
create policy ajouter on public.contenu_caisse for insert to authenticated
  with check ((select public.a_le_droit('caisse.cle')) and ajoute_par = (select public.mon_membre_id()) and retire_le is null);
revoke update, delete on public.contenu_caisse from anon, authenticated;
grant update (retire_le, retire_par) on public.contenu_caisse to authenticated;
create policy retirer on public.contenu_caisse for update to authenticated
  using ((select public.a_le_droit('caisse.cle')) and retire_le is null)
  with check ((select public.a_le_droit('caisse.cle')) and retire_par = (select public.mon_membre_id()));

-- Adhésions : le bureau voit tout ; chacun voit la sienne
create policy lire on public.adhesions for select to authenticated
  using (membre_id = (select public.mon_membre_id()) or (select public.a_le_droit('licences.ecrire')));
grant update (formulaire_signe, saisie_ffbf, autorisation_photo, note) on public.adhesions to authenticated;
create policy dossier on public.adhesions for update to authenticated
  using ((select public.a_le_droit('licences.ecrire'))) with check ((select public.a_le_droit('licences.ecrire')));
create policy lire on public.versements for select to authenticated
  using ((select public.a_le_droit('licences.ecrire'))
         or adhesion_id in (select a.id from public.adhesions a where a.membre_id = (select public.mon_membre_id())));

create policy lire on public.produits for select to authenticated using ((select public.mon_membre_id()) is not null);
revoke insert, delete on public.produits from anon, authenticated;
grant update (seuil_alerte, actif, prix_vente_centimes) on public.produits to authenticated;
create policy modifier on public.produits for update to authenticated
  using ((select public.a_le_droit('buvette.stock'))) with check ((select public.a_le_droit('buvette.stock')));

create policy lire on public.ventes for select to authenticated
  using ((select public.a_le_droit('buvette.vendre') or public.a_le_droit('tresorerie.lire')));
create policy lire on public.achats_stock for select to authenticated
  using ((select public.a_le_droit('buvette.stock') or public.a_le_droit('tresorerie.lire')));
create policy lire on public.inventaires for select to authenticated
  using ((select public.a_le_droit('buvette.stock') or public.a_le_droit('tresorerie.lire')));

-- Fonctions
revoke execute on function public._ecrire_mouvement(bigint, text, text, text, text, text, uuid, text, bigint, date), public._stock(bigint)
  from public, anon, authenticated;
revoke execute on function public.ajouter_mouvement(date, bigint, text, text, text, text, text, text), public.annuler_mouvement(bigint, text),
  public.deposer_banque(bigint, text), public.rembourser_avance(uuid, bigint, text, text), public.soldes(), public.avances_a_rembourser(),
  public.compter_caisse(bigint, text), public.saison_courante(), public.creer_adhesion(uuid, text, text),
  public.encaisser_versement(bigint, bigint, text), public.relancer_adhesion(bigint), public.stock_buvette(),
  public.vendre(bigint, int, bigint), public.annuler_vente(bigint),
  public.ajouter_stock(bigint, text, int, bigint, bigint, text, uuid, text, int), public.faire_inventaire(bigint, int, text),
  public.activer_membre(uuid, boolean), public.liste_membres() from public, anon;
grant execute on function public.ajouter_mouvement(date, bigint, text, text, text, text, text, text), public.annuler_mouvement(bigint, text),
  public.deposer_banque(bigint, text), public.rembourser_avance(uuid, bigint, text, text), public.soldes(), public.avances_a_rembourser(),
  public.compter_caisse(bigint, text), public.saison_courante(), public.creer_adhesion(uuid, text, text),
  public.encaisser_versement(bigint, bigint, text), public.relancer_adhesion(bigint), public.stock_buvette(),
  public.vendre(bigint, int, bigint), public.annuler_vente(bigint),
  public.ajouter_stock(bigint, text, int, bigint, bigint, text, uuid, text, int), public.faire_inventaire(bigint, int, text),
  public.activer_membre(uuid, boolean), public.liste_membres() to authenticated;
