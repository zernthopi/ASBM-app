-- Salon : le bureau (droit salon.moderer) peut effacer n'importe quel message, annonces automatiques comprises.
-- Effacer = marquer « supprime » (le texte n'est plus montré) ; chaque effacement par un modérateur est journalisé.
drop policy if exists effacer on public.messages;
create policy effacer on public.messages for update to authenticated
  using (auteur = (select public.mon_membre_id()) or (select public.a_le_droit('salon.moderer')))
  with check ((auteur = (select public.mon_membre_id()) or (select public.a_le_droit('salon.moderer'))) and supprime);

create or replace function public.journaliser_moderation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.supprime and not old.supprime and new.auteur is distinct from public.mon_membre_id() then
    insert into public.journal (auteur, action, cible, details)
    values (public.mon_membre_id(), 'salon.effacement', new.auteur,
            jsonb_build_object('message', new.id, 'canal', new.canal, 'systeme', new.systeme, 'texte', left(new.texte, 200)));
  end if;
  return new;
end $$;
revoke execute on function public.journaliser_moderation() from public, anon, authenticated;
create trigger messages_moderation after update of supprime on public.messages
  for each row execute function public.journaliser_moderation();
