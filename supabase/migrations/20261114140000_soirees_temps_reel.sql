-- Mises à jour en direct de l'écran Créneau (présences, clés, séances)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.presences, public.ouvertures, public.seances;
  end if;
end $$;

-- Une séance exceptionnelle ne peut pas chevaucher une autre séance le même jour
create or replace function public.verifier_chevauchement()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.seances s where s.date = new.date and s.id <> new.id and not s.annulee
             and s.debut < new.fin and new.debut < s.fin) then
    raise exception 'Une séance existe déjà sur ce créneau.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger seances_chevauchement before insert or update of date, debut, fin on public.seances
  for each row execute function public.verifier_chevauchement();
