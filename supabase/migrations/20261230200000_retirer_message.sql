-- Salon : le bureau (droit salon.moderer) peut retirer complètement un message déjà effacé (« message effacé » disparaît).
-- La ligne est supprimée ; le journal garde qui l'a fait, jamais le texte.
create or replace function public.retirer_message(p_message bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_m public.messages;
begin
  if not public.a_le_droit('salon.moderer') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  select * into v_m from public.messages where id = p_message for update;
  if not found or not public.peut_canal(v_m.canal, 'lire') then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  if not v_m.supprime then raise exception 'Efface d''abord ce message.' using errcode = 'P0001'; end if;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'salon.retrait', v_m.auteur, jsonb_build_object('message', v_m.id, 'canal', v_m.canal));
  delete from public.messages where id = p_message;
end $$;
revoke execute on function public.retirer_message(bigint) from public, anon;
grant execute on function public.retirer_message(bigint) to authenticated;

-- Message effacé : son texte ne doit plus partir en notification (ex. gardée pour 8 h le matin), ni rester dans la file
create or replace function public.oublier_notifications_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.supprime and not old.supprime then
    delete from public.file_notifications where cle_unique in ('message:' || new.id, 'annonce:' || new.id);
  end if;
  return null;
end $$;
revoke execute on function public.oublier_notifications_message() from public, anon, authenticated;
create trigger messages_oublier_notifications after update of supprime on public.messages
  for each row execute function public.oublier_notifications_message();
