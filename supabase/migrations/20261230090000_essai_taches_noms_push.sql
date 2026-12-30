-- Licence « essai », noms complets dans les annonces, tâches faites par un autre / modifiables, envoi des notifications immédiat.
-- Compatible avec la version précédente de l'appli (anciennes fonctions gardées, colonnes avec valeur par défaut).

-- 1. Noms : « Prénom Nom » partout (annonces de Général, journal) -------------------------------
create or replace function public._nom_court(p_membre uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.prenom || ' ' || m.nom from public.membres m where m.id = p_membre), 'Quelqu''un')
$$;

-- 2. Licences : types de la config + « salle » + « essai » ; rôle d'un membre sans statut déduit de la licence
create or replace function public._role_par_licence(p_type text)
returns text language sql stable security definer set search_path = ''
as $$
  select coalesce(public.param('acces') -> 'role_par_licence' ->> p_type, public.param('acces') -> 'role_par_licence' ->> 'defaut', 'licencie')
$$;

create or replace function public.valider_licence(p_membre uuid, p_type text, p_saison text default null)
returns date language plpgsql security definer set search_path = ''
as $$
declare
  v_fin date := public.fin_saison(p_saison);
  v_role text;
  v_statut boolean;
begin
  if not public.a_le_droit('licences.ecrire') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_type not in ('salle', 'essai') and not exists (
    select 1 from jsonb_array_elements(public.param('tarifs') -> 'licences') l where l ->> 'id' = p_type) then
    raise exception 'Type de licence inconnu : %', p_type;
  end if;
  select role into v_role from public.membres where id = p_membre;
  if v_role is null then raise exception 'Membre introuvable'; end if;
  -- un statut (président, bureau, informatique, clé) n'est pas touché par la licence
  v_statut := coalesce(public.param('acces') -> 'statuts' ? v_role, false);
  update public.membres
     set type_licence = p_type, fin_adhesion = v_fin, actif = true,
         role = case when v_statut then role else public._role_par_licence(p_type) end
   where id = p_membre;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'valider_licence', p_membre, jsonb_build_object('type', p_type, 'jusqu_au', v_fin));
  return v_fin;
end $$;

-- 3. Tâches : faite par quelqu'un d'autre, commentaire, modification d'une tâche finie ------------
alter table public.taches add column commentaire text check (length(commentaire) <= 1000);
alter table public.taches add column modifie_par uuid references public.membres (id) on delete set null;
alter table public.taches add column modifie_le timestamptz;
create index taches_modifie_par_idx on public.taches (modifie_par);

create or replace function public._verifier_tache_args(p_duree int, p_par uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_duree is not null and (p_duree < 1 or p_duree > 1440) then
    raise exception 'Durée invalide (en minutes)' using errcode = 'P0001';
  end if;
  if p_par is not null and not exists (select 1 from public.membres where id = p_par and actif) then
    raise exception 'Membre introuvable' using errcode = 'P0001';
  end if;
end $$;

-- p_par : qui l'a faite (moi par défaut). Une tâche prise par un autre ne peut être finie que par lui ou le bureau.
create or replace function public.finir_tache(p_tache bigint, p_duree_minutes int, p_par uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_moi uuid := public.mon_membre_id();
  v_par uuid := coalesce(p_par, public.mon_membre_id());
begin
  if not public.a_le_droit('taches.prendre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  perform public._verifier_tache_args(p_duree_minutes, v_par);
  update public.taches
     set statut = 'faite', fait_le = now(), pris_par = v_par, pris_le = coalesce(pris_le, now()),
         duree_minutes = coalesce(p_duree_minutes, duree_minutes)
   where id = p_tache
     and (statut = 'libre' or (statut = 'prise' and (pris_par = v_moi or pris_par = v_par or public.a_le_droit('taches.creer'))));
  if not found then raise exception 'Cette tâche est prise par quelqu''un d''autre.' using errcode = 'P0001'; end if;
  if v_par <> v_moi then
    insert into public.journal (auteur, action, cible, details)
    values (v_moi, 'tache.faite_par', v_par, jsonb_build_object('tache', p_tache));
  end if;
end $$;

-- Corriger une tâche finie : durée réelle, auteur, commentaire. Par celui qui l'a faite, celui qui l'a créée, ou le bureau.
create or replace function public.modifier_tache_finie(p_tache bigint, p_duree_minutes int, p_par uuid, p_commentaire text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_moi uuid := public.mon_membre_id();
  v_t public.taches;
begin
  select * into v_t from public.taches where id = p_tache;
  if not found or v_t.statut <> 'faite' then raise exception 'Tâche finie introuvable' using errcode = 'P0002'; end if;
  if not (v_t.pris_par = v_moi or v_t.cree_par = v_moi or public.a_le_droit('taches.creer')) then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  perform public._verifier_tache_args(p_duree_minutes, p_par);
  update public.taches
     set duree_minutes = p_duree_minutes, pris_par = coalesce(p_par, pris_par),
         commentaire = nullif(trim(p_commentaire), ''), modifie_par = v_moi, modifie_le = now()
   where id = p_tache;
  insert into public.journal (auteur, action, cible, details)
  values (v_moi, 'tache.modifiee', coalesce(p_par, v_t.pris_par), jsonb_build_object('tache', p_tache, 'avant',
          jsonb_build_object('duree', v_t.duree_minutes, 'par', v_t.pris_par, 'commentaire', v_t.commentaire),
          'apres', jsonb_build_object('duree', p_duree_minutes, 'par', coalesce(p_par, v_t.pris_par))));
end $$;

revoke execute on function public.finir_tache(bigint, int, uuid), public.modifier_tache_finie(bigint, int, uuid, text) from public, anon;
grant execute on function public.finir_tache(bigint, int, uuid), public.modifier_tache_finie(bigint, int, uuid, text) to authenticated;
revoke execute on function public._verifier_tache_args(int, uuid), public._role_par_licence(text) from public, anon, authenticated;

-- 4. Notifications : envoi dès l'ajout dans la file (la tâche de chaque minute reste en secours) ------
-- Réserve un lot (bail de 2 min) pour que deux envois simultanés ne doublent jamais une notification.
create or replace function public.reserver_notifications(p_lot int default 100)
returns setof public.file_notifications language sql security definer set search_path = ''
as $$
  update public.file_notifications f set envoyer_apres = now() + interval '2 minutes'
   where f.id in (select id from public.file_notifications
                   where statut = 'a_envoyer' and envoyer_apres <= now()
                   order by id limit p_lot for update skip locked)
  returning f.*
$$;
revoke execute on function public.reserver_notifications(int) from public, anon, authenticated;
grant execute on function public.reserver_notifications(int) to service_role;

create or replace function public.reveiller_envoi_push()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return null; end if;
  if not exists (select 1 from public.file_notifications where statut = 'a_envoyer' and envoyer_apres <= now()) then return null; end if;
  begin
    execute $sql$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'url_projet') || '/functions/v1/envoyer-push',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'secret_cron')),
        body := '{}'::jsonb)
    $sql$;
  exception when others then
    null; -- jamais bloquer l'écriture qui a créé la notification : la tâche de chaque minute prendra le relais
  end;
  return null;
end $$;
revoke execute on function public.reveiller_envoi_push() from public, anon, authenticated;
create trigger file_notifications_reveil after insert on public.file_notifications
  for each statement execute function public.reveiller_envoi_push();
