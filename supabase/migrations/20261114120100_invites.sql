-- =====================================================================
-- Invités : connexion anonyme Supabase + code du club (QR code affiché à la salle).
-- L'invité donne prénom et nom ; il devient membre « invite » (séances d'essai limitées).
-- Prérequis Supabase : Authentication › Sign In / Providers › « Allow anonymous sign-ins ».
-- =====================================================================
create table public.codes_invitation (
  code text primary key check (code ~ '^[A-Z0-9]{6,12}$'),
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now(),
  expire_le timestamptz not null,
  utilisations int not null default 0
);
alter table public.codes_invitation enable row level security;
create policy lire on public.codes_invitation for select to authenticated
  using ((select public.a_le_droit('membres.inviter')));
create policy supprimer on public.codes_invitation for delete to authenticated
  using ((select public.a_le_droit('membres.inviter')));
revoke insert, update on public.codes_invitation from anon, authenticated;

-- Nouveau code (durée : invites.code_invitation_valide_jours)
create or replace function public.creer_code_invitation()
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_code text;
  v_jours int := coalesce((public.param('invites') ->> 'code_invitation_valide_jours')::int, 14);
begin
  if not public.a_le_droit('membres.inviter') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  -- sans 0/O/1/I pour éviter les confusions
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
    into v_code from generate_series(1, 8);
  insert into public.codes_invitation (code, cree_par, expire_le)
  values (v_code, public.mon_membre_id(), now() + make_interval(days => v_jours));
  return v_code;
end $$;

-- Appelée par un invité connecté anonymement
create or replace function public.devenir_invite(p_prenom text, p_nom text, p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if exists (select 1 from public.membres where user_id = v_uid) then
    raise exception 'Ce téléphone est déjà inscrit.' using errcode = 'P0001';
  end if;
  update public.codes_invitation set utilisations = utilisations + 1
  where code = upper(trim(p_code)) and expire_le > now();
  if not found then
    raise exception 'Code du club inconnu ou expiré : demande-le à un membre du bureau.' using errcode = 'P0001';
  end if;
  insert into public.membres (user_id, prenom, nom, role)
  values (v_uid, trim(p_prenom), trim(p_nom), 'invite')
  returning id into v_id;
  insert into public.journal (auteur, action, cible) values (v_id, 'invite_inscrit', v_id);
  return v_id;
end $$;

revoke execute on function public.creer_code_invitation(), public.devenir_invite(text, text, text) from public, anon;
grant execute on function public.creer_code_invitation(), public.devenir_invite(text, text, text) to authenticated;

-- Relie une fiche à un compte de connexion déjà existant (appelée par la fonction « inviter »)
create or replace function public.rattacher_existant(p_email text)
returns void language sql security definer set search_path = ''
as $$
  update public.membres m set user_id = u.id
  from auth.users u
  where lower(u.email) = lower(p_email) and lower(m.email) = lower(p_email) and m.user_id is null
$$;
revoke execute on function public.rattacher_existant(text) from public, anon, authenticated;
grant execute on function public.rattacher_existant(text) to service_role;
