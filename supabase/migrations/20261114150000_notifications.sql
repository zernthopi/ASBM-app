-- =====================================================================
-- Notifications push : abonnements (un par appareil), préférences, file d'envoi.
-- La file est vidée chaque minute par l'Edge Function « envoyer-push » (pg_cron + pg_net).
-- Types (config notifications.par_defaut) : ouverture_a_prendre, salle_ouverte,
-- salon_mention, salon_tout, tache_rappel, signalement_nouveau.
-- =====================================================================
create table public.abonnements_push (
  id bigint generated always as identity primary key,
  membre_id uuid not null references public.membres (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  appareil text,
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now()
);
create index abonnements_membre_idx on public.abonnements_push (membre_id);

create table public.preferences_notifications (
  membre_id uuid not null references public.membres (id) on delete cascade,
  type text not null,
  actif boolean not null,
  primary key (membre_id, type)
);

create table public.file_notifications (
  id bigint generated always as identity primary key,
  membre_id uuid not null references public.membres (id) on delete cascade,
  type text not null,
  titre text not null,
  corps text not null,
  url text not null default '/',
  cle_unique text, -- évite d'envoyer deux fois la même alerte
  cree_le timestamptz not null default now(),
  envoyer_apres timestamptz not null default now(),
  statut text not null default 'a_envoyer' check (statut in ('a_envoyer', 'envoye', 'echec', 'ignore')),
  essais int not null default 0,
  erreur text,
  unique (membre_id, cle_unique)
);
create index file_a_envoyer_idx on public.file_notifications (envoyer_apres) where statut = 'a_envoyer';
create index file_membre_idx on public.file_notifications (membre_id);

alter table public.abonnements_push enable row level security;
alter table public.preferences_notifications enable row level security;
alter table public.file_notifications enable row level security;

-- Chacun gère ses appareils et ses préférences ; la file n'est lisible que par son destinataire
create policy miens on public.abonnements_push for all to authenticated
  using (membre_id = (select public.mon_membre_id())) with check (membre_id = (select public.mon_membre_id()));
create policy miennes on public.preferences_notifications for all to authenticated
  using (membre_id = (select public.mon_membre_id())) with check (membre_id = (select public.mon_membre_id()));
create policy miennes on public.file_notifications for select to authenticated
  using (membre_id = (select public.mon_membre_id()));
revoke insert, update, delete on public.file_notifications from anon, authenticated;

-- Abonnement de cet appareil (ré-appelé à chaque ouverture de l'appli)
create or replace function public.enregistrer_abonnement(p_endpoint text, p_p256dh text, p_auth text, p_appareil text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if v_moi is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  insert into public.abonnements_push (membre_id, endpoint, p256dh, auth, appareil)
  values (v_moi, p_endpoint, p_p256dh, p_auth, left(p_appareil, 120))
  on conflict (endpoint) do update
    set membre_id = v_moi, p256dh = excluded.p256dh, auth = excluded.auth, appareil = excluded.appareil, vu_le = now();
end $$;

-- Le membre veut-il ce type de notification ? (préférence, sinon défaut du fichier config)
create or replace function public.veut_notification(p_membre uuid, p_type text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select pn.actif from public.preferences_notifications pn where pn.membre_id = p_membre and pn.type = p_type),
    (select m.role = any (array(select jsonb_array_elements_text(public.param('notifications') -> 'par_defaut' -> p_type)))
       from public.membres m where m.id = p_membre),
    false)
$$;

-- Ajoute une notification à la file, en respectant préférences et plage de silence
create or replace function public.enfiler_notification(
  p_membre uuid, p_type text, p_titre text, p_corps text, p_url text default '/', p_cle text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_silence jsonb := public.param('notifications') -> 'silence';
  v_heure time := public.maintenant_paris()::time;
  v_de time := coalesce((v_silence ->> 'de')::time, '23:00');
  v_a time := coalesce((v_silence ->> 'a')::time, '08:00');
  v_apres timestamptz := now();
begin
  if not public.veut_notification(p_membre, p_type) then return; end if;
  -- pendant la plage de silence : envoi reporté à la fin de la plage (heure de Paris)
  if (v_de > v_a and (v_heure >= v_de or v_heure < v_a)) or (v_de < v_a and v_heure >= v_de and v_heure < v_a) then
    v_apres := ((public.maintenant_paris()::date + case when v_heure >= v_de and v_de > v_a then 1 else 0 end) + v_a)
               at time zone 'Europe/Paris';
  end if;
  insert into public.file_notifications (membre_id, type, titre, corps, url, cle_unique, envoyer_apres)
  values (p_membre, p_type, p_titre, p_corps, p_url, p_cle, v_apres)
  on conflict (membre_id, cle_unique) do nothing;
end $$;

-- « Salle ouverte » : prévient les inscrits de la séance (sauf celui qui ouvre)
create or replace function public.notifier_salle_ouverte()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_nom text;
  r record;
begin
  if new.ouverte_a is null or (tg_op = 'UPDATE' and old.ouverte_a is not distinct from new.ouverte_a) then return new; end if;
  select prenom into v_nom from public.membres where id = new.membre_id;
  for r in
    select distinct m.id from public.membres m
    where m.actif and m.id <> new.membre_id
      and (m.id in (select p.membre_id from public.presences p where p.seance_id = new.seance_id)
           or public.veut_notification(m.id, 'salle_ouverte'))
  loop
    perform public.enfiler_notification(r.id, 'salle_ouverte', 'La salle est ouverte',
      coalesce(v_nom, 'Un porteur de clé') || ' vient d''ouvrir la salle.', '/seance/' || new.seance_id,
      'salle_ouverte:' || new.seance_id);
  end loop;
  return new;
end $$;
create trigger ouvertures_salle_ouverte after insert or update of ouverte_a on public.ouvertures
  for each row execute function public.notifier_salle_ouverte();

-- Alertes de clés (appelée toutes les 15 min par pg_cron) :
--  - la veille à l'heure cles.alerte_ouverture_non_prise.veille_a si personne n'ouvre demain
--  - le jour même à cles.relance_jour_meme_a si toujours personne
create or replace function public.alertes_cles()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_cles jsonb := public.param('cles');
  v_maintenant timestamp := public.maintenant_paris();
  v_veille time := coalesce((v_cles -> 'alerte_ouverture_non_prise' ->> 'veille_a')::time, '12:00');
  v_relance time := coalesce((v_cles ->> 'relance_jour_meme_a')::time, '16:00');
  v_n int := 0;
  s record;
  m record;
  v_cle text;
begin
  for s in
    select se.* from public.seances se
    where not se.annulee
      and ((se.date = v_maintenant::date + 1 and v_maintenant::time >= v_veille)
        or (se.date = v_maintenant::date and v_maintenant::time >= v_relance and v_maintenant::time < se.debut))
      and not exists (select 1 from public.ouvertures o where o.seance_id = se.id and o.type in ('ouverture', 'renfort'))
  loop
    v_cle := 'ouverture_a_prendre:' || s.id || ':' || case when s.date = v_maintenant::date then 'jour' else 'veille' end;
    for m in
      select mb.id from public.membres mb
      join public.role_droits rd on rd.role = mb.role and rd.droit = 'cles.prendre'
      where mb.actif
    loop
      perform public.enfiler_notification(m.id, 'ouverture_a_prendre', 'Ouverture à prendre',
        'Personne n''ouvre encore la salle ' ||
        case when s.date = v_maintenant::date then 'ce soir' else 'demain' end ||
        ' à ' || to_char(s.debut, 'HH24"h"MI') || '. Tu peux la prendre ?',
        '/seance/' || s.id, v_cle);
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;

revoke execute on function public.enregistrer_abonnement(text, text, text, text), public.veut_notification(uuid, text),
  public.enfiler_notification(uuid, text, text, text, text, text), public.alertes_cles() from public, anon;
grant execute on function public.enregistrer_abonnement(text, text, text, text) to authenticated;
revoke execute on function public.veut_notification(uuid, text), public.enfiler_notification(uuid, text, text, text, text, text),
  public.alertes_cles() from authenticated;

-- Planification (Supabase uniquement). URL du projet et secret partagé lus dans Vault :
--   select vault.create_secret('https://<ref>.supabase.co', 'url_projet');
--   select vault.create_secret('<longue valeur aléatoire>', 'secret_cron');   -- = secret SECRET_CRON de la fonction
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
    perform cron.schedule('alertes-cles', '*/15 * * * *', 'select public.alertes_cles()');
    perform cron.schedule('envoyer-push', '* * * * *', $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'url_projet') || '/functions/v1/envoyer-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
          'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'secret_cron')),
        body := '{}'::jsonb)
      where exists (select 1 from public.file_notifications where statut = 'a_envoyer' and envoyer_apres <= now())
    $job$);
    perform cron.schedule('purger-notifications', '23 4 * * *',
      $job$delete from public.file_notifications where cree_le < now() - interval '30 days'$job$);
  end if;
end $$;
