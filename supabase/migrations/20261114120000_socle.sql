-- =====================================================================
-- Socle : configuration copiée depuis asbm.config.yaml, membres, droits,
-- journal, séances, présences, ouvertures.
-- Règles : RLS sur toutes les tables ; écritures sensibles par fonctions
-- (security definer, search_path vide) ; (select auth.uid()) dans les politiques.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Configuration (remplie par supabase/seed/config.sql, jamais à la main)
-- ---------------------------------------------------------------------
create table public.roles (
  id text primary key,
  libelle text not null,
  unique_ boolean not null default false,
  ordre int not null default 0
);
create table public.droits (id text primary key);
create table public.role_droits (
  role text not null references public.roles (id) on delete cascade,
  droit text not null references public.droits (id) on delete cascade,
  primary key (role, droit)
);
create table public.delegations (id text primary key, libelle text not null);
create table public.delegation_droits (
  delegation text not null references public.delegations (id) on delete cascade,
  droit text not null references public.droits (id) on delete cascade,
  primary key (delegation, droit)
);
create table public.parametres (
  cle text primary key,
  valeur jsonb not null,
  modifie_le timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Membres
-- ---------------------------------------------------------------------
create table public.membres (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  prenom text not null check (length(trim(prenom)) between 1 and 60),
  nom text not null check (length(trim(nom)) between 1 and 60),
  email text unique check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null default 'invite' references public.roles (id) on update cascade,
  actif boolean not null default true,
  masquer_bilan boolean not null default false,
  type_licence text,
  fin_adhesion date,
  cree_le timestamptz not null default now()
);
create index membres_role_idx on public.membres (role);

create table public.membre_delegations (
  membre_id uuid not null references public.membres (id) on delete cascade,
  delegation text not null references public.delegations (id) on delete cascade,
  accordee_le timestamptz not null default now(),
  primary key (membre_id, delegation)
);

create table public.journal (
  id bigint generated always as identity primary key,
  quand timestamptz not null default now(),
  auteur uuid references public.membres (id) on delete set null,
  action text not null,
  cible uuid,
  details jsonb not null default '{}'
);
create index journal_cible_idx on public.journal (cible);

-- ---------------------------------------------------------------------
-- Fonctions de droits
-- ---------------------------------------------------------------------
create or replace function public.mon_membre_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select m.id from public.membres m where m.user_id = (select auth.uid()) and m.actif
$$;

create or replace function public.a_le_droit(p_droit text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membres m
    join public.role_droits rd on rd.role = m.role and rd.droit = p_droit
    where m.user_id = (select auth.uid()) and m.actif
  ) or exists (
    select 1 from public.membres m
    join public.membre_delegations md on md.membre_id = m.id
    join public.delegation_droits dd on dd.delegation = md.delegation and dd.droit = p_droit
    where m.user_id = (select auth.uid()) and m.actif
  )
$$;

create or replace function public.mes_droits()
returns setof text language sql stable security definer set search_path = ''
as $$
  select rd.droit from public.membres m join public.role_droits rd on rd.role = m.role
  where m.user_id = (select auth.uid()) and m.actif
  union
  select dd.droit from public.membres m
  join public.membre_delegations md on md.membre_id = m.id
  join public.delegation_droits dd on dd.delegation = md.delegation
  where m.user_id = (select auth.uid()) and m.actif
$$;

create or replace function public.param(p_cle text)
returns jsonb language sql stable security definer set search_path = ''
as $$ select p.valeur from public.parametres p where p.cle = p_cle $$;

-- Heure de Marseille (pg_cron et le serveur sont en UTC)
create or replace function public.maintenant_paris()
returns timestamp language sql stable set search_path = ''
as $$ select now() at time zone 'Europe/Paris' $$;

-- ---------------------------------------------------------------------
-- Rôle unique (président) : un seul membre actif à la fois
-- ---------------------------------------------------------------------
create or replace function public.verifier_role_unique()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.actif and exists (select 1 from public.roles r where r.id = new.role and r.unique_)
     and exists (select 1 from public.membres m where m.role = new.role and m.actif and m.id <> new.id) then
    raise exception 'Le rôle « % » est déjà attribué : transférez-le avec changer_role().', new.role
      using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger membres_role_unique before insert or update of role, actif on public.membres
  for each row execute function public.verifier_role_unique();

-- Changement d'accréditation (président) : transfère le rôle unique, journalise
create or replace function public.changer_role(p_membre uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_auteur uuid := public.mon_membre_id();
  v_ancien text;
  v_unique boolean;
begin
  if not public.a_le_droit('membres.changer_role') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  select unique_ into v_unique from public.roles where id = p_role;
  if v_unique is null then raise exception 'Rôle inconnu : %', p_role; end if;
  select role into v_ancien from public.membres where id = p_membre for update;
  if v_ancien is null then raise exception 'Membre introuvable'; end if;
  if v_ancien = p_role then return; end if;
  if (select unique_ from public.roles where id = v_ancien) then
    raise exception 'Pour quitter le rôle « % », donnez-le à quelqu''un d''autre.', v_ancien using errcode = 'P0001';
  end if;
  if v_unique then
    -- l'ancien titulaire passe au rôle suivant dans l'ordre (ex. président → bureau)
    update public.membres set role = (
      select r.id from public.roles r where r.ordre > (select ordre from public.roles where id = p_role)
      order by r.ordre limit 1)
    where role = p_role and actif and id <> p_membre;
  end if;
  update public.membres set role = p_role where id = p_membre;
  insert into public.journal (auteur, action, cible, details)
  values (v_auteur, 'changer_role', p_membre, jsonb_build_object('avant', v_ancien, 'apres', p_role));
end $$;

create or replace function public.changer_delegation(p_membre uuid, p_delegation text, p_accorder boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.changer_role') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  if p_accorder then
    insert into public.membre_delegations (membre_id, delegation) values (p_membre, p_delegation)
    on conflict do nothing;
  else
    delete from public.membre_delegations where membre_id = p_membre and delegation = p_delegation;
  end if;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), case when p_accorder then 'accorder_delegation' else 'retirer_delegation' end,
          p_membre, jsonb_build_object('delegation', p_delegation));
end $$;

-- Profil : seuls prénom, nom et « masquer du bilan » sont modifiables par le membre
create or replace function public.maj_mon_profil(p_prenom text, p_nom text, p_masquer_bilan boolean)
returns void language sql security definer set search_path = ''
as $$
  update public.membres set prenom = trim(p_prenom), nom = trim(p_nom), masquer_bilan = p_masquer_bilan
  where id = public.mon_membre_id()
$$;

-- Contacts (e-mails) : réservés à ceux qui invitent
create or replace function public.contacts_membres()
returns table (id uuid, prenom text, nom text, email text, role text, actif boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.inviter') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  return query select m.id, m.prenom, m.nom, m.email, m.role, m.actif from public.membres m order by m.nom, m.prenom;
end $$;

-- Rattache le compte de connexion à la fiche membre créée par invitation (même e-mail)
create or replace function public.rattacher_compte()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  return new;
end $$;
create trigger rattacher_compte after insert on auth.users
  for each row execute function public.rattacher_compte();

-- Réveil (ping externe contre la mise en pause du projet gratuit)
create or replace function public.ping() returns int language sql stable set search_path = '' as $$ select 1 $$;

-- ---------------------------------------------------------------------
-- Soirées
-- ---------------------------------------------------------------------
create table public.seances (
  id bigint generated always as identity primary key,
  date date not null,
  debut time not null,
  fin time not null check (fin > debut),
  exceptionnelle boolean not null default false,
  annulee boolean not null default false,
  note text check (length(note) <= 300),
  creee_par uuid references public.membres (id) on delete set null,
  unique (date, debut)
);
create index seances_date_idx on public.seances (date);

create table public.presences (
  seance_id bigint not null references public.seances (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  statut text not null check (statut in ('oui', 'peut_etre')),
  arrivee time not null,
  depart time not null,
  maj_le timestamptz not null default now(),
  primary key (seance_id, membre_id),
  check (depart > arrivee),
  check (extract(minute from arrivee)::int % 15 = 0 and extract(minute from depart)::int % 15 = 0)
);
create index presences_membre_idx on public.presences (membre_id);

create table public.ouvertures (
  id bigint generated always as identity primary key,
  seance_id bigint not null references public.seances (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  type text not null check (type in ('ouverture', 'renfort', 'fermeture')),
  heure time not null,
  ouverte_a timestamptz,
  unique (seance_id, membre_id, type)
);
create index ouvertures_seance_idx on public.ouvertures (seance_id);
create index ouvertures_membre_idx on public.ouvertures (membre_id);

-- Invités : nombre de séances d'essai limité (paramètre invites.seances_essai)
create or replace function public.verifier_essais_invite()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_max int := coalesce((public.param('invites') ->> 'seances_essai')::int, 3);
begin
  if (select role from public.membres where id = new.membre_id) = 'invite'
     and (select count(*) from public.presences p where p.membre_id = new.membre_id and p.seance_id <> new.seance_id) >= v_max then
    raise exception 'Les % séances d''essai sont utilisées : demandez une adhésion au bureau.', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger presences_essais before insert on public.presences
  for each row execute function public.verifier_essais_invite();

-- Nombre d'ouvreurs limité (paramètre cles.ouvreurs_max_par_seance)
create or replace function public.verifier_ouvreurs_max()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_max int := coalesce((public.param('cles') ->> 'ouvreurs_max_par_seance')::int, 3);
begin
  if new.type in ('ouverture', 'renfort')
     and (select count(*) from public.ouvertures o where o.seance_id = new.seance_id
          and o.type in ('ouverture', 'renfort') and o.id is distinct from new.id) >= v_max then
    raise exception 'Déjà % ouvreurs pour cette séance.', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger ouvertures_max before insert on public.ouvertures
  for each row execute function public.verifier_ouvreurs_max();

-- « J'ouvre la salle maintenant »
create or replace function public.j_ouvre_maintenant(p_seance bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if not public.a_le_droit('salle.ouvrir_maintenant') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  insert into public.ouvertures (seance_id, membre_id, type, heure, ouverte_a)
  values (p_seance, v_moi, 'ouverture', date_trunc('minute', public.maintenant_paris())::time, now())
  on conflict (seance_id, membre_id, type) do update set ouverte_a = now();
  -- la notification « salle ouverte » est ajoutée à la file d'envoi dans le lot Notifications
end $$;

-- Génération des séances régulières (paramètre seances), en heure de Paris
create or replace function public.generer_seances()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_cfg jsonb := public.param('seances');
  v_jour date := public.maintenant_paris()::date;
  v_fin date := v_jour + 7 * coalesce((v_cfg ->> 'generer_semaines_a_l_avance')::int, 8);
  v_n int := 0;
  v_ajout int;
  r jsonb;
begin
  if v_cfg is null then return 0; end if;
  while v_jour <= v_fin loop
    if not exists (select 1 from jsonb_array_elements(v_cfg -> 'fermetures') f
                   where v_jour between (f ->> 'du')::date and (f ->> 'au')::date) then
      for r in select * from jsonb_array_elements(v_cfg -> 'regulieres') loop
        if extract(isodow from v_jour)::int = (r ->> 'jour')::int then
          insert into public.seances (date, debut, fin)
          values (v_jour, (r ->> 'debut')::time, (r ->> 'fin')::time)
          on conflict (date, debut) do nothing;
          get diagnostics v_ajout = row_count;
          v_n := v_n + v_ajout;
        end if;
      end loop;
    end if;
    v_jour := v_jour + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Droits d'exécution des fonctions
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.mon_membre_id(), public.a_le_droit(text), public.mes_droits(), public.param(text),
  public.maintenant_paris(), public.changer_role(uuid, text), public.changer_delegation(uuid, text, boolean),
  public.maj_mon_profil(text, text, boolean), public.contacts_membres(), public.j_ouvre_maintenant(bigint)
  to authenticated;
grant execute on function public.ping() to anon, authenticated;
revoke execute on function public.generer_seances() from authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.droits enable row level security;
alter table public.role_droits enable row level security;
alter table public.delegations enable row level security;
alter table public.delegation_droits enable row level security;
alter table public.parametres enable row level security;
alter table public.membres enable row level security;
alter table public.membre_delegations enable row level security;
alter table public.journal enable row level security;
alter table public.seances enable row level security;
alter table public.presences enable row level security;
alter table public.ouvertures enable row level security;

-- Configuration : lisible par les membres connectés, jamais modifiable depuis l'appli
create policy lire on public.roles for select to authenticated using (true);
create policy lire on public.droits for select to authenticated using (true);
create policy lire on public.role_droits for select to authenticated using (true);
create policy lire on public.delegations for select to authenticated using (true);
create policy lire on public.delegation_droits for select to authenticated using (true);
create policy lire on public.parametres for select to authenticated using (true);

-- Membres : annuaire (sans e-mail) des membres actifs ; modifications par fonctions uniquement
revoke all on public.membres from anon, authenticated;
grant select (id, prenom, nom, role, actif, masquer_bilan, type_licence) on public.membres to authenticated;
-- les anciens membres n'apparaissent plus (affichés « Ancien membre » dans l'historique)
create policy annuaire on public.membres for select to authenticated
  using (actif and (select public.mon_membre_id()) is not null);

revoke insert, update, delete on public.membre_delegations from anon, authenticated;
create policy lire on public.membre_delegations for select to authenticated
  using (membre_id = (select public.mon_membre_id()) or (select public.a_le_droit('membres.changer_role')));

revoke insert, update, delete on public.journal from anon, authenticated;
create policy lire on public.journal for select to authenticated
  using ((select public.a_le_droit('membres.changer_role')));

-- Séances
create policy lire on public.seances for select to authenticated
  using ((select public.a_le_droit('seances.voir')));
create policy creer on public.seances for insert to authenticated
  with check ((select public.a_le_droit('seances.exceptionnelles')) and exceptionnelle);
create policy modifier on public.seances for update to authenticated
  using ((select public.a_le_droit('seances.exceptionnelles')))
  with check ((select public.a_le_droit('seances.exceptionnelles')));
create policy supprimer on public.seances for delete to authenticated
  using ((select public.a_le_droit('seances.exceptionnelles')) and exceptionnelle);

-- Présences : chacun lit celles de tous, n'écrit que la sienne
create policy lire on public.presences for select to authenticated
  using ((select public.a_le_droit('seances.voir')));
create policy creer on public.presences for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('presence.declarer')));
create policy modifier on public.presences for update to authenticated
  using (membre_id = (select public.mon_membre_id()))
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('presence.declarer')));
create policy supprimer on public.presences for delete to authenticated
  using (membre_id = (select public.mon_membre_id()));

-- Ouvertures : porteurs de clés, sur leur propre ligne
create policy lire on public.ouvertures for select to authenticated
  using ((select public.a_le_droit('seances.voir')));
create policy creer on public.ouvertures for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('cles.prendre')) and ouverte_a is null);
create policy modifier on public.ouvertures for update to authenticated
  using (membre_id = (select public.mon_membre_id()))
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('cles.prendre')));
create policy supprimer on public.ouvertures for delete to authenticated
  using (membre_id = (select public.mon_membre_id()));

-- ---------------------------------------------------------------------
-- Tâches planifiées (seulement si pg_cron est présent, c.-à-d. sur Supabase)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- tous les jours à 3 h 07 UTC
    perform cron.schedule('generer-seances', '7 3 * * *', 'select public.generer_seances()');
  end if;
end $$;
