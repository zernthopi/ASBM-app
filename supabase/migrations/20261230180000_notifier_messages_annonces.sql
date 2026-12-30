-- =====================================================================
-- Être prévenu appli fermée, comme dans un groupe WhatsApp :
--  - messages du salon : notification par défaut (config notifications.par_defaut.salon_tout)
--  - annonces automatiques : « annonces_salle » (clés, séances, cours) par défaut, « annonces_club » (le reste) au choix
--  - un seul réveil de la fonction d'envoi par transaction (un message = une notification par membre)
--  - le bureau voit qui peut recevoir les notifications
-- =====================================================================

-- Type de notification d'une annonce automatique, d'après l'emoji posé par l'appli en tête du texte.
-- null : déjà couvert par une notification dédiée (salle_ouverte, evenement_nouveau).
create or replace function public._type_annonce(p_texte text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_texte like '🔓%' or p_texte like '📅 Évènement%' or p_texte like '📅 Tournoi%' then null
    when p_texte like '🔑%' or p_texte like '❌%' or p_texte like '📝%' or p_texte like '🗑%'
      or p_texte like '📅 Séance%' or p_texte like '🎯 Cours%' then 'annonces_salle'
    else 'annonces_club'
  end
$$;

drop function if exists public.annoncer(text);
create or replace function public.annoncer(p_texte text, p_url text default null, p_sauf uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_canal text := coalesce(public.param('salon') ->> 'canal_annonces', 'general');
  v_type text := public._type_annonce(p_texte);
  v_sauf uuid := coalesce(p_sauf, public.mon_membre_id());
  v_id bigint;
  r record;
begin
  insert into public.messages (canal, auteur, texte, systeme) values (v_canal, null, left(p_texte, 2000), true) returning id into v_id;
  if v_type is null then return; end if;
  for r in
    select m.id from public.membres m
     where m.actif and m.id is distinct from v_sauf and public._peut_canal_membre(m.id, v_canal, 'lire')
       -- inscrit à la séance supprimée : déjà prévenu personnellement dans la même transaction
       and not exists (select 1 from public.file_notifications f
                        where f.membre_id = m.id and f.type = 'seance_modifiee' and f.cree_le = now())
  loop
    perform public.enfiler_notification(r.id, v_type, case v_type when 'annonces_salle' then 'Clés et séances' else 'Vie du club' end,
      left(p_texte, 200), coalesce(p_url, '/salon/' || v_canal), 'annonce:' || v_id);
  end loop;
end $$;

-- Annonces différées : ouvre la séance concernée, et ne prévient pas le membre de sa propre présence
create or replace function public.publier_annonces_differees()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  a record;
  v_n int := 0;
  v_presence boolean;
begin
  for a in
    select * from public.annonces_differees where en_attente and publier_apres <= now() order by publier_apres for update skip locked
  loop
    if a.texte is distinct from a.dernier_publie then  -- revenu à la valeur déjà annoncée : rien à redire
      v_presence := a.cle ~ '^presence:[0-9]+:[0-9a-f-]{36}$';
      perform public.annoncer(a.texte,
        case when v_presence then '/seance/' || split_part(a.cle, ':', 2) end,
        case when v_presence then split_part(a.cle, ':', 3)::uuid end);
      v_n := v_n + 1;
    end if;
    update public.annonces_differees set en_attente = false, dernier_publie = a.texte, maj_le = now() where cle = a.cle;
  end loop;
  delete from public.annonces_differees where not en_attente and maj_le < now() - interval '3 days';
  return v_n;
end $$;

-- Réveil de l'envoi : une fois par transaction (pg_net appelle après la validation, tout le lot est alors visible)
create or replace function public.reveiller_envoi_push()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('asbm.push_reveille', true) = 'oui' then return null; end if;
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
    perform set_config('asbm.push_reveille', 'oui', true);
  exception when others then
    null; -- jamais bloquer l'écriture qui a créé la notification : la tâche de chaque minute prendra le relais
  end;
  return null;
end $$;

-- Membres joignables (au moins un téléphone abonné) : pour ceux qui créent les comptes. Aucun détail d'appareil.
create or replace function public.membres_notifies()
returns setof uuid language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.inviter') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query select distinct a.membre_id from public.abonnements_push a;
end $$;

revoke execute on function public._type_annonce(text), public.annoncer(text, text, uuid), public.publier_annonces_differees(),
  public.reveiller_envoi_push() from public, anon, authenticated;
revoke execute on function public.membres_notifies() from public, anon;
grant execute on function public.membres_notifies() to authenticated;
