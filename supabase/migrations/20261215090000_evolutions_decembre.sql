-- =====================================================================
-- Évolutions de décembre 2026
--  1. Accès lié à la licence (coupé au 1er septembre si la licence n'est pas validée)
--  2. Rôle « Responsable informatique » : la présidence ne se transmet que par le président
--  3. Salon : canaux réservés à un type de licence (Compétitions), mentions @prenom.nom,
--     messages publiés par l'appli (annonces publiques des changements)
--  4. Tâches : catégories gérées dans l'appli, durée (bilan des heures bénévoles)
--  5. Cours sans nombre de places obligatoire
-- =====================================================================

-- ---------------------------------------------------------------------
-- Outils d'affichage en français (dates, heures, noms)
-- ---------------------------------------------------------------------
create or replace function public._date_fr(p date)
returns text language sql immutable set search_path = ''
as $$
  select (array['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'])[extract(isodow from p)::int] || ' ' ||
         extract(day from p)::int || ' ' ||
         (array['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'])[extract(month from p)::int]
$$;

create or replace function public._heure_fr(p time)
returns text language sql immutable set search_path = ''
as $$
  select extract(hour from p)::int || ' h' ||
         case when extract(minute from p)::int = 0 then '' else ' ' || lpad(extract(minute from p)::int::text, 2, '0') end
$$;

create or replace function public._nom_court(p_membre uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.prenom || ' ' || left(m.nom, 1) || '.' from public.membres m where m.id = p_membre), 'Quelqu''un')
$$;

-- ---------------------------------------------------------------------
-- 1. Accès lié à la licence
-- ---------------------------------------------------------------------
grant select (fin_adhesion, identifiant) on public.membres to authenticated;

-- Vrai si ce membre est soumis à la licence et que sa licence est échue
create or replace function public._licence_echue(p_role text, p_fin date)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_fin is not null and p_fin < public.maintenant_paris()::date
     and p_role = any (array(select jsonb_array_elements_text(public.param('acces') -> 'roles_soumis_licence')))
$$;

create or replace function public.a_le_droit(p_droit text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membres m
    join public.role_droits rd on rd.role = m.role and rd.droit = p_droit
    where m.user_id = (select auth.uid()) and m.actif and not public._licence_echue(m.role, m.fin_adhesion)
  ) or exists (
    select 1 from public.membres m
    join public.membre_delegations md on md.membre_id = m.id
    join public.delegation_droits dd on dd.delegation = md.delegation and dd.droit = p_droit
    where m.user_id = (select auth.uid()) and m.actif and not public._licence_echue(m.role, m.fin_adhesion)
  )
$$;

create or replace function public.mes_droits()
returns setof text language sql stable security definer set search_path = ''
as $$
  select rd.droit from public.membres m join public.role_droits rd on rd.role = m.role
  where m.user_id = (select auth.uid()) and m.actif and not public._licence_echue(m.role, m.fin_adhesion)
  union
  select dd.droit from public.membres m
  join public.membre_delegations md on md.membre_id = m.id
  join public.delegation_droits dd on dd.delegation = md.delegation
  where m.user_id = (select auth.uid()) and m.actif and not public._licence_echue(m.role, m.fin_adhesion)
$$;

-- Fin de la saison en cours (veille du début de la saison suivante, ex. 31 août)
create or replace function public.fin_saison(p_saison text default null)
returns date language sql stable set search_path = ''
as $$
  select (split_part(coalesce(p_saison, public.saison_courante()), '-', 2) || '-' || (public.param('club') ->> 'saison_debut'))::date - 1
$$;

-- Le bureau valide la licence d'un membre pour une saison (aucun paiement dans l'appli)
create or replace function public.valider_licence(p_membre uuid, p_type text, p_saison text default null)
returns date language plpgsql security definer set search_path = ''
as $$
declare
  v_fin date := public.fin_saison(p_saison);
  v_role text;
begin
  if not public.a_le_droit('licences.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_type <> 'salle' and not exists (select 1 from jsonb_array_elements(public.param('tarifs') -> 'licences') l where l ->> 'id' = p_type) then
    raise exception 'Type de licence inconnu : %', p_type;
  end if;
  select role into v_role from public.membres where id = p_membre;
  if v_role is null then raise exception 'Membre introuvable'; end if;
  update public.membres
     set type_licence = p_type, fin_adhesion = v_fin, actif = true,
         role = case when v_role = 'invite' then (case when p_type = 'salle' then 'adherent' else 'licencie' end) else role end
   where id = p_membre;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'valider_licence', p_membre, jsonb_build_object('type', p_type, 'jusqu_au', v_fin));
  return v_fin;
end $$;

-- ---------------------------------------------------------------------
-- 2. Présidence : seul le titulaire la transmet ; on ne retire pas un président
-- ---------------------------------------------------------------------
create or replace function public.changer_role(p_membre uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_auteur uuid := public.mon_membre_id();
  v_ancien text;
  v_unique boolean;
  v_auteur_role text;
begin
  if not public.a_le_droit('membres.changer_role') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  select unique_ into v_unique from public.roles where id = p_role;
  if v_unique is null then raise exception 'Rôle inconnu : %', p_role; end if;
  select role into v_ancien from public.membres where id = p_membre for update;
  if v_ancien is null then raise exception 'Membre introuvable'; end if;
  if v_ancien = p_role then return; end if;
  select role into v_auteur_role from public.membres where id = v_auteur;
  if (select unique_ from public.roles where id = v_ancien) then
    raise exception 'Pour quitter le rôle « % », donnez-le à quelqu''un d''autre.', v_ancien using errcode = 'P0001';
  end if;
  if v_unique and v_auteur_role is distinct from p_role then
    raise exception 'Seul le titulaire actuel peut transmettre ce rôle.' using errcode = '42501';
  end if;
  if v_unique then
    update public.membres set role = (
      select r.id from public.roles r where r.ordre > (select ordre from public.roles where id = p_role)
      order by r.ordre limit 1)
    where role = p_role and actif and id <> p_membre;
  end if;
  update public.membres set role = p_role where id = p_membre;
  insert into public.journal (auteur, action, cible, details)
  values (v_auteur, 'changer_role', p_membre, jsonb_build_object('avant', v_ancien, 'apres', p_role));
end $$;

-- ---------------------------------------------------------------------
-- 3. Salon
-- ---------------------------------------------------------------------
alter table public.messages alter column auteur drop not null;
alter table public.messages add column systeme boolean not null default false;
alter table public.messages add constraint messages_auteur_ou_systeme check (systeme or auteur is not null);

-- Un membre peut-il lire / écrire ce canal ? (rôles du canal + licence exigée, sauf salon.tous_canaux)
create or replace function public._peut_canal_membre(p_membre uuid, p_canal text, p_mode text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from jsonb_array_elements(public.param('salon') -> 'canaux') c, public.membres m
    where c ->> 'id' = p_canal and m.id = p_membre and m.actif and not public._licence_echue(m.role, m.fin_adhesion)
      and m.role = any (array(select jsonb_array_elements_text(c -> p_mode)))
      and (c -> 'licences' is null
           or m.type_licence = any (array(select jsonb_array_elements_text(c -> 'licences')))
           or exists (select 1 from public.role_droits rd where rd.role = m.role and rd.droit = 'salon.tous_canaux'))
  )
$$;

create or replace function public.peut_canal(p_canal text, p_mode text)
returns boolean language sql stable security definer set search_path = ''
as $$ select public._peut_canal_membre(public.mon_membre_id(), p_canal, p_mode) $$;

-- Mentions : @prenom.nom (identifiant) ou @Prénom
create or replace function public.notifier_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_auteur text;
  v_canal text;
  r record;
  v_cite boolean;
begin
  if new.systeme then return new; end if; -- les annonces automatiques ne déclenchent pas de notification
  select prenom into v_auteur from public.membres where id = new.auteur;
  select c ->> 'libelle' into v_canal from jsonb_array_elements(public.param('salon') -> 'canaux') c where c ->> 'id' = new.canal;
  for r in select m.id, m.prenom, m.identifiant from public.membres m where m.actif and m.id <> new.auteur loop
    continue when not public._peut_canal_membre(r.id, new.canal, 'lire');
    v_cite := (r.identifiant is not null and position(('@' || r.identifiant) in lower(new.texte)) > 0)
           or new.texte ~* ('@' || regexp_replace(r.prenom, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '\M');
    if v_cite then
      perform public.enfiler_notification(r.id, 'salon_mention', v_auteur || ' te cite · ' || coalesce(v_canal, new.canal),
        left(new.texte, 140), '/salon/' || new.canal, 'message:' || new.id);
    else
      perform public.enfiler_notification(r.id, 'salon_tout', v_auteur || ' · ' || coalesce(v_canal, new.canal),
        left(new.texte, 140), '/salon/' || new.canal, 'message:' || new.id);
    end if;
  end loop;
  return new;
end $$;

-- Annonce publique (canal salon.canal_annonces), écrite par l'appli
create or replace function public.annoncer(p_texte text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.messages (canal, auteur, texte, systeme)
  values (coalesce(public.param('salon') ->> 'canal_annonces', 'general'), null, left(p_texte, 2000), true)
$$;

-- ---------------------------------------------------------------------
-- 4. Tâches : catégories gérées par le bureau, durée
-- ---------------------------------------------------------------------
create table public.categories_taches (
  id text primary key check (id ~ '^[a-z][a-z0-9_]*$'),
  libelle text not null check (length(trim(libelle)) between 1 and 40),
  ordre int not null default 0,
  actif boolean not null default true
);
alter table public.categories_taches enable row level security;
create policy lire on public.categories_taches for select to authenticated using ((select public.mon_membre_id()) is not null);
create policy gerer on public.categories_taches for all to authenticated
  using ((select public.a_le_droit('taches.categories'))) with check ((select public.a_le_droit('taches.categories')));
revoke delete on public.categories_taches from anon, authenticated; -- on désactive, on ne supprime pas (historique)

insert into public.categories_taches (id, libelle, ordre) values
  ('nettoyage', 'Nettoyage', 1), ('courses', 'Courses', 2), ('maintenance_baby', 'Maintenance baby', 3),
  ('informatique', 'Informatique', 4), ('administratif', 'Administratif', 5), ('bricolage', 'Bricolage', 6)
on conflict (id) do nothing;

-- Anciennes catégories du fichier config → nouvelles
alter table public.taches disable trigger taches_categorie;
update public.taches set categorie = case categorie
  when 'gobelets' then 'courses' when 'nourriture' then 'courses' when 'achats' then 'courses'
  when 'babies' then 'maintenance_baby' when 'fermeture' then 'nettoyage' else categorie end
where categorie in ('gobelets', 'nourriture', 'achats', 'babies', 'fermeture');
alter table public.taches enable trigger taches_categorie;

create or replace function public.verifier_categorie_tache()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.categories_taches c where c.id = new.categorie and (c.actif or tg_op = 'UPDATE')) then
    raise exception 'Catégorie de tâche inconnue : %', new.categorie;
  end if;
  return new;
end $$;

alter table public.taches add column duree_minutes int check (duree_minutes is null or duree_minutes between 1 and 1440);

-- « C'est fait », avec la durée réellement passée (minutes)
create or replace function public.finir_tache(p_tache bigint, p_duree_minutes int)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if not public.a_le_droit('taches.prendre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_duree_minutes is not null and (p_duree_minutes < 1 or p_duree_minutes > 1440) then
    raise exception 'Durée invalide (en minutes)' using errcode = 'P0001';
  end if;
  update public.taches
     set statut = 'faite', fait_le = now(), pris_par = coalesce(pris_par, v_moi), pris_le = coalesce(pris_le, now()),
         duree_minutes = coalesce(p_duree_minutes, duree_minutes)
   where id = p_tache and (statut = 'libre' or (statut = 'prise' and pris_par = v_moi));
  if not found then raise exception 'Cette tâche est prise par quelqu''un d''autre.' using errcode = 'P0001'; end if;
end $$;

-- Bilan d'AG : nombres et heures (tâches + créneaux de bénévolat), pour la mairie
drop function if exists public.bilan_ag(date);
create function public.bilan_ag(p_debut date)
returns table (membre text, taches int, ouvertures int, benevolats int, total int, minutes int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('bilan_ag.voir') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query
  with t as (select pris_par as m, count(*) n, coalesce(sum(duree_minutes), 0) mn from public.taches
             where statut = 'faite' and fait_le >= p_debut and fait_le < p_debut + interval '1 year' group by 1),
       o as (select o.membre_id as m, count(*) n from public.ouvertures o join public.seances s on s.id = o.seance_id
             where s.date >= p_debut and s.date < p_debut + interval '1 year' and s.date <= public.maintenant_paris()::date group by 1),
       b as (select b.membre_id as m, count(*) n, coalesce(sum(extract(epoch from (c.fin - c.debut)) / 60), 0) mn
             from public.benevolats b join public.creneaux_benevoles c on c.id = b.creneau_id
             join public.evenements e on e.id = c.evenement_id where e.date >= p_debut and e.date < p_debut + interval '1 year' group by 1)
  select case when mb.masquer_bilan then 'Membre anonyme' else mb.prenom || ' ' || mb.nom end,
         coalesce(t.n, 0)::int, coalesce(o.n, 0)::int, coalesce(b.n, 0)::int,
         (coalesce(t.n, 0) + coalesce(o.n, 0) + coalesce(b.n, 0))::int,
         (coalesce(t.mn, 0) + coalesce(b.mn, 0))::int
  from public.membres mb
  left join t on t.m = mb.id left join o on o.m = mb.id left join b on b.m = mb.id
  where coalesce(t.n, 0) + coalesce(o.n, 0) + coalesce(b.n, 0) > 0
  order by 6 desc, 5 desc, 1;
end $$;

-- ---------------------------------------------------------------------
-- 5. Cours : nombre de places facultatif
-- ---------------------------------------------------------------------
alter table public.cours alter column places drop not null;
create or replace function public.verifier_places_cours()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_places int;
begin
  select places into v_places from public.cours where id = new.cours_id;
  if v_places is not null and (select count(*) from public.inscriptions_cours where cours_id = new.cours_id) >= v_places then
    raise exception 'Cours complet.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Annonces publiques automatiques (canal général) : tous les changements d'état,
-- sauf les présences des membres sans clé
-- ---------------------------------------------------------------------
create or replace function public.annonce_auto()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_qui text := public._nom_court(public.mon_membre_id());
  v_txt text;
  v_titre text;
  v_date date;
  v_cat text;
  v_types jsonb := '{"evenement": "Évènement", "tournoi_officiel": "Tournoi officiel", "tournoi_amical": "Tournoi amical"}';
begin
  case tg_table_name
  when 'evenements' then
    if tg_op = 'INSERT' then
      v_txt := '📅 ' || (v_types ->> new.type) || ' : ' || new.titre || ', ' || public._date_fr(new.date) || ' à ' || public._heure_fr(new.debut)
               || ' (' || new.lieu || ')';
    elsif new.annule and not old.annule then
      v_txt := '❌ Annulé : ' || new.titre || ' du ' || public._date_fr(new.date);
    end if;
  when 'cours' then
    if tg_op = 'INSERT' then
      v_txt := '🎯 Cours technique : ' || new.titre || ', ' || public._date_fr(new.date) || ' ' || public._heure_fr(new.debut) || '–' || public._heure_fr(new.fin)
               || coalesce(' avec ' || public._nom_court(new.animateur), '');
    elsif new.annule and not old.annule then
      v_txt := '❌ Cours annulé : ' || new.titre || ' du ' || public._date_fr(new.date);
    end if;
  when 'annonces' then
    select titre into v_titre from public.evenements where id = new.evenement_id;
    v_txt := case new.type when 'partenaire' then '🤝 ' || v_qui || ' cherche un partenaire'
                           when 'covoiturage' then '🚗 ' || v_qui || ' propose un covoiturage'
                           when 'hebergement' then '🛏️ ' || v_qui || ' propose un hébergement'
                           else '🍽️ ' || v_qui || ' propose un restaurant' end
             || coalesce(' (' || v_titre || ')', '') || ' : ' || new.titre;
  when 'taches' then
    if tg_op = 'INSERT' then
      v_txt := '🧹 Nouvelle tâche : ' || new.titre;
    elsif new.statut = 'prise' and old.statut = 'libre' then
      v_txt := '✋ ' || public._nom_court(new.pris_par) || ' prend la tâche : ' || new.titre;
    elsif new.statut = 'faite' and old.statut <> 'faite' then
      v_txt := '✅ ' || public._nom_court(new.pris_par) || ' a fini : ' || new.titre
               || coalesce(' (' || case when new.duree_minutes >= 60
                    then (new.duree_minutes / 60) || ' h' || case when new.duree_minutes % 60 > 0 then ' ' || lpad((new.duree_minutes % 60)::text, 2, '0') else '' end
                    else new.duree_minutes || ' min' end || ')', '');
    elsif new.statut = 'libre' and old.statut = 'prise' then
      v_txt := '↩️ Tâche de nouveau libre : ' || new.titre;
    end if;
  when 'signalements' then
    if tg_op = 'INSERT' then
      v_txt := '⚠️ Signalement de ' || v_qui || ' : ' || new.titre || coalesce(' (' || new.emplacement || ')', '');
    elsif new.statut <> old.statut then
      v_txt := '🔧 Signalement « ' || new.titre || ' » : ' ||
               case new.statut when 'valide' then 'pris en charge' when 'resolu' then 'réparé' else 'classé' end
               || coalesce(' – ' || new.reponse, '');
    end if;
  when 'idees' then
    if tg_op = 'INSERT' then
      v_txt := '💡 Nouvelle idée de ' || v_qui || ' : ' || new.titre;
    elsif new.statut <> old.statut then
      v_txt := '💡 Idée « ' || new.titre || ' » : ' ||
               case new.statut when 'retenue' then 'retenue' when 'faite' then 'c''est fait !' when 'ecartee' then 'écartée' else 'proposée' end
               || coalesce(' – ' || new.reponse, '');
    end if;
  when 'seances' then
    if tg_op = 'INSERT' and new.exceptionnelle then
      v_txt := '📅 Séance exceptionnelle : ' || public._date_fr(new.date) || ' ' || public._heure_fr(new.debut) || '–' || public._heure_fr(new.fin)
               || coalesce(' – ' || new.note, '');
    elsif tg_op = 'UPDATE' and new.annulee and not old.annulee then
      v_txt := '❌ Séance du ' || public._date_fr(new.date) || ' annulée' || coalesce(' – ' || new.note, '');
    end if;
  when 'ouvertures' then
    select date into v_date from public.seances where id = coalesce(new.seance_id, old.seance_id);
    if tg_op = 'INSERT' then
      v_txt := case when new.ouverte_a is not null then '🔓 Salle ouverte par ' || public._nom_court(new.membre_id)
                    when new.type = 'fermeture' then '🔑 ' || public._nom_court(new.membre_id) || ' ferme la salle'
                    when new.type = 'renfort' then '🔑 ' || public._nom_court(new.membre_id) || ' a aussi une clé, là à ' || public._heure_fr(new.heure)
                    else '🔑 ' || public._nom_court(new.membre_id) || ' ouvre à ' || public._heure_fr(new.heure) end
               || ' (' || public._date_fr(v_date) || ')';
    elsif tg_op = 'UPDATE' and new.ouverte_a is not null and old.ouverte_a is null then
      v_txt := '🔓 Salle ouverte par ' || public._nom_court(new.membre_id) || ' (' || public._date_fr(v_date) || ')';
    elsif tg_op = 'DELETE' then
      v_txt := '🔑 ' || public._nom_court(old.membre_id) || ' ne ' ||
               case old.type when 'fermeture' then 'ferme' else 'ouvre' end || ' plus (' || public._date_fr(v_date) || ')';
    end if;
  when 'inscriptions_evenement' then
    select titre into v_titre from public.evenements where id = new.evenement_id;
    v_txt := '🏆 ' || public._nom_court(new.membre_id) || ' va à : ' || v_titre;
  when 'inscriptions_cours' then
    select titre into v_titre from public.cours where id = new.cours_id;
    v_txt := '🎯 ' || public._nom_court(new.membre_id) || ' suit le cours : ' || v_titre;
  when 'benevolats' then
    select c.libelle || ' (' || e.titre || ')' into v_titre from public.creneaux_benevoles c join public.evenements e on e.id = c.evenement_id
    where c.id = new.creneau_id;
    v_txt := '🙌 ' || public._nom_court(new.membre_id) || ' s''occupe de : ' || v_titre;
  when 'membres' then
    if tg_op = 'INSERT' and new.role <> 'invite' then
      v_txt := '👋 Bienvenue à ' || new.prenom || ' ' || left(new.nom, 1) || '. !';
    end if;
  when 'categories_taches' then
    v_cat := null;
  else
    v_txt := null;
  end case;
  if v_txt is not null then perform public.annoncer(v_txt); end if;
  return coalesce(new, old);
end $$;

create trigger annonce_evenements after insert or update of annule on public.evenements for each row execute function public.annonce_auto();
create trigger annonce_cours after insert or update of annule on public.cours for each row execute function public.annonce_auto();
create trigger annonce_annonces after insert on public.annonces for each row execute function public.annonce_auto();
create trigger annonce_taches after insert or update of statut on public.taches for each row execute function public.annonce_auto();
create trigger annonce_signalements after insert or update of statut on public.signalements for each row execute function public.annonce_auto();
create trigger annonce_idees after insert or update of statut on public.idees for each row execute function public.annonce_auto();
create trigger annonce_seances after insert or update of annulee on public.seances for each row execute function public.annonce_auto();
create trigger annonce_ouvertures after insert or update of ouverte_a or delete on public.ouvertures for each row execute function public.annonce_auto();
create trigger annonce_inscriptions after insert on public.inscriptions_evenement for each row execute function public.annonce_auto();
create trigger annonce_inscriptions_cours after insert on public.inscriptions_cours for each row execute function public.annonce_auto();
create trigger annonce_benevolats after insert on public.benevolats for each row execute function public.annonce_auto();
create trigger annonce_membres after insert on public.membres for each row execute function public.annonce_auto();

-- Droits d'exécution
revoke execute on function public._date_fr(date), public._heure_fr(time), public._nom_court(uuid), public._licence_echue(text, date),
  public._peut_canal_membre(uuid, text, text), public.annoncer(text), public.fin_saison(text),
  public.valider_licence(uuid, text, text), public.finir_tache(bigint, int), public.bilan_ag(date) from public, anon;
revoke execute on function public._nom_court(uuid), public._licence_echue(text, date), public._peut_canal_membre(uuid, text, text),
  public.annoncer(text) from authenticated;
grant execute on function public.fin_saison(text), public.valider_licence(uuid, text, text), public.finir_tache(bigint, int),
  public.bilan_ag(date) to authenticated;
grant execute on function public.fin_saison(text) to service_role;

-- Temps réel : catégories (rarement) — pas nécessaire ; les messages système passent déjà par « messages »
