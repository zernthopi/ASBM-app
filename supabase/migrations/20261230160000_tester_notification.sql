-- =====================================================================
-- « Tester appli fermée » : un membre s'envoie une notification à lui-même, 15 s plus tard
-- (le temps de fermer l'appli). Ni préférences ni plage de silence : c'est lui qui la demande.
-- =====================================================================
create or replace function public.tester_notification()
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  v_moi uuid := public.mon_membre_id();
  v_id bigint;
begin
  if v_moi is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if not exists (select 1 from public.abonnements_push where membre_id = v_moi) then
    raise exception 'Active d''abord les notifications sur ce téléphone.';
  end if;
  if exists (select 1 from public.file_notifications
              where membre_id = v_moi and type = 'test' and cree_le > now() - interval '1 minute') then
    raise exception 'Un test est déjà en cours : attends une minute.';
  end if;
  insert into public.file_notifications (membre_id, type, titre, corps, url, envoyer_apres)
  values (v_moi, 'test', 'Test ASBM', 'Les notifications arrivent bien, même appli fermée.', '/parametres', now() + interval '15 seconds')
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.tester_notification() from public, anon;
grant execute on function public.tester_notification() to authenticated;
