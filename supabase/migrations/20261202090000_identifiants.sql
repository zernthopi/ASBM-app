-- =====================================================================
-- Connexion sans e-mail : identifiant (prenom.nom) + code à 6 chiffres
-- donné en main propre par le bureau. Le compte de connexion Supabase
-- utilise une adresse technique construite à partir de l'identifiant
-- (technique.connexion.modele_adresse) : aucun e-mail n'est jamais envoyé.
-- =====================================================================
alter table public.membres add column identifiant text unique
  check (identifiant is null or identifiant ~ '^[a-z0-9]+([.-][a-z0-9]+)*$');
grant select (identifiant) on public.membres to authenticated;

-- Identifiant libre à partir du prénom et du nom (sans accents ni espaces), avec suffixe si déjà pris
create or replace function public.proposer_identifiant(p_prenom text, p_nom text)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare
  v_base text := trim(both '.' from regexp_replace(
    lower(translate(trim(p_prenom) || '.' || trim(p_nom),
      'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝŸ',
      'aaaaaaceeeeiiiinooooouuuuyyoeaaaaaaceeeeiiiinooooouuuuyy')),
    '[^a-z0-9]+', '.', 'g'));
  v_id text := v_base;
  n int := 1;
begin
  if v_base = '' then v_base := 'membre'; v_id := v_base; end if;
  while exists (select 1 from public.membres where identifiant = v_id) loop
    n := n + 1;
    v_id := v_base || n;
  end loop;
  return v_id;
end $$;
revoke execute on function public.proposer_identifiant(text, text) from public, anon, authenticated;
grant execute on function public.proposer_identifiant(text, text) to service_role;

-- La liste du bureau montre l'identifiant (et plus l'e-mail technique)
drop function if exists public.liste_membres();
create function public.liste_membres()
returns table (id uuid, prenom text, nom text, identifiant text, email text, role text, actif boolean, delegations text[],
               type_licence text, fin_adhesion date, seances_venues int, compte boolean, cree_le timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('membres.inviter') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query
  select m.id, m.prenom, m.nom, m.identifiant, m.email, m.role, m.actif,
         coalesce(array(select md.delegation from public.membre_delegations md where md.membre_id = m.id), '{}'),
         m.type_licence, m.fin_adhesion,
         (select count(*)::int from public.presences p join public.seances s on s.id = p.seance_id
          where p.membre_id = m.id and s.date <= public.maintenant_paris()::date),
         m.user_id is not null,
         m.cree_le
  from public.membres m order by m.actif desc, m.nom, m.prenom;
end $$;
revoke execute on function public.liste_membres() from public, anon;
grant execute on function public.liste_membres() to authenticated;
