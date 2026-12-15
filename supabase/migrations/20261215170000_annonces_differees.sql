-- Annonces différées dans Général pour les présences (porteurs de clé, invités) :
-- chaque modification repousse l'annonce de salon.delai_annonces_minutes (5 min) et ne garde que la dernière valeur.
-- Une présence ajoutée puis retirée avant l'annonce ne publie rien. Compatible avec la version précédente de l'appli.

create table public.annonces_differees (
  cle text primary key,                    -- ex. presence:<séance>:<membre>
  texte text not null check (length(texte) <= 2000),
  publier_apres timestamptz not null,
  en_attente boolean not null default true,
  dernier_publie text,                     -- dernière annonce réellement publiée pour cette clé
  maj_le timestamptz not null default now()
);
create index annonces_differees_a_publier_idx on public.annonces_differees (publier_apres) where en_attente;
create index annonces_differees_maj_idx on public.annonces_differees (maj_le);
-- Table interne : aucune lecture ni écriture directe par l'appli (seulement les fonctions ci-dessous)
alter table public.annonces_differees enable row level security;
revoke all on public.annonces_differees from anon, authenticated;
grant all on public.annonces_differees to service_role;

-- Met une annonce en attente (ou la remplace) : publiée après le délai, sauf nouvelle modification
create or replace function public.differer_annonce(p_cle text, p_texte text, p_annulable boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_delai int := coalesce((public.param('salon') ->> 'delai_annonces_minutes')::int, 5);
begin
  -- « ne vient plus » alors que rien n'a encore été annoncé : on retire simplement l'annonce en attente
  if p_annulable and exists (select 1 from public.annonces_differees where cle = p_cle and dernier_publie is null) then
    delete from public.annonces_differees where cle = p_cle;
    return;
  end if;
  insert into public.annonces_differees (cle, texte, publier_apres)
  values (p_cle, p_texte, now() + make_interval(mins => v_delai))
  on conflict (cle) do update
    set texte = excluded.texte, publier_apres = excluded.publier_apres, en_attente = true, maj_le = now();
end $$;

-- Publie les annonces arrivées à échéance (appelée chaque minute par pg_cron)
create or replace function public.publier_annonces_differees()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  a record;
  v_n int := 0;
begin
  for a in
    select * from public.annonces_differees where en_attente and publier_apres <= now() order by publier_apres for update skip locked
  loop
    if a.texte is distinct from a.dernier_publie then  -- revenu à la valeur déjà annoncée : rien à redire
      perform public.annoncer(a.texte);
      v_n := v_n + 1;
    end if;
    update public.annonces_differees set en_attente = false, dernier_publie = a.texte, maj_le = now() where cle = a.cle;
  end loop;
  delete from public.annonces_differees where not en_attente and maj_le < now() - interval '3 days';
  return v_n;
end $$;

create or replace function public.annonce_presence()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_p public.presences := coalesce(new, old);
  v_role text;
  v_cle boolean;
  v_date date;
  v_txt text;
  v_retrait boolean := false;
begin
  select role into v_role from public.membres where id = v_p.membre_id;
  v_cle := exists (select 1 from public.role_droits where role = v_role and droit = 'cles.prendre');
  if not v_cle and v_role <> 'invite' then return v_p; end if;
  select date into v_date from public.seances where id = v_p.seance_id;
  if v_date is null or v_date < public.maintenant_paris()::date then return v_p; end if; -- séance supprimée ou passée
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.statut <> 'oui' and old.statut = 'oui') then
    if old.statut = 'oui' then
      v_retrait := true;
      v_txt := case when v_cle then '🔑 ' || public._nom_court(old.membre_id) || ' ne vient plus'
                    else '👋 L''invité ' || public._nom_court(old.membre_id) || ' ne vient plus' end
               || ' (séance du ' || public._date_fr(v_date) || ')';
    end if;
  elsif new.statut = 'oui' and (tg_op = 'INSERT' or old.statut <> 'oui'
        or new.arrivee <> old.arrivee or new.depart <> old.depart) then
    v_txt := case when v_cle then '🔑 ' || public._nom_court(new.membre_id) || ' a la clé'
                  else '👋 Invité à accueillir : ' || public._nom_court(new.membre_id) end
             || ', le ' || public._date_fr(v_date) || ' de ' || public._heure_fr(new.arrivee) || ' à ' || public._heure_fr(new.depart);
  end if;
  if v_txt is not null then
    perform public.differer_annonce('presence:' || v_p.seance_id || ':' || v_p.membre_id, v_txt, v_retrait);
  end if;
  return v_p;
end $$;

revoke execute on function public.differer_annonce(text, text, boolean), public.publier_annonces_differees() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('annonces-differees', '* * * * *', 'select public.publier_annonces_differees()');
  end if;
end $$;
