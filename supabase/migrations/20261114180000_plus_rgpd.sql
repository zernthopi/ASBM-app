-- =====================================================================
-- Plus : cours techniques, boîte à idées.
-- RGPD : purge nocturne, export de ses données, suppression de son compte.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Cours techniques
-- ---------------------------------------------------------------------
create table public.cours (
  id bigint generated always as identity primary key,
  titre text not null check (length(trim(titre)) between 2 and 120),
  niveau text not null,
  description text check (length(description) <= 1000),
  date date not null,
  debut time not null,
  fin time not null check (fin > debut),
  places int not null check (places > 0),
  animateur uuid references public.membres (id) on delete set null,
  annule boolean not null default false,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index cours_date_idx on public.cours (date);

create table public.inscriptions_cours (
  cours_id bigint not null references public.cours (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (cours_id, membre_id)
);
create index inscriptions_cours_membre_idx on public.inscriptions_cours (membre_id);

create or replace function public.verifier_places_cours()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_places int;
begin
  select places into v_places from public.cours where id = new.cours_id;
  if (select count(*) from public.inscriptions_cours where cours_id = new.cours_id) >= v_places then
    raise exception 'Cours complet.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger inscriptions_cours_places before insert on public.inscriptions_cours
  for each row execute function public.verifier_places_cours();

create or replace function public.verifier_niveau_cours()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not (new.niveau = any (array(select jsonb_array_elements_text(public.param('cours') -> 'niveaux')))) then
    raise exception 'Niveau inconnu : %', new.niveau;
  end if;
  return new;
end $$;
create trigger cours_niveau before insert or update of niveau on public.cours
  for each row execute function public.verifier_niveau_cours();

-- ---------------------------------------------------------------------
-- Boîte à idées
-- ---------------------------------------------------------------------
create table public.idees (
  id bigint generated always as identity primary key,
  titre text not null check (length(trim(titre)) between 2 and 120),
  texte text check (length(texte) <= 1000),
  statut text not null default 'proposee' check (statut in ('proposee', 'retenue', 'faite', 'ecartee')),
  reponse text check (length(reponse) <= 500),
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create table public.idee_soutiens (
  idee_id bigint not null references public.idees (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  primary key (idee_id, membre_id)
);
create index idee_soutiens_membre_idx on public.idee_soutiens (membre_id);

create or replace function public.repondre_idee(p_idee bigint, p_statut text, p_reponse text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('idees.repondre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  update public.idees set statut = p_statut, reponse = nullif(trim(p_reponse), '') where id = p_idee;
end $$;

alter table public.cours enable row level security;
alter table public.inscriptions_cours enable row level security;
alter table public.idees enable row level security;
alter table public.idee_soutiens enable row level security;

create policy lire on public.cours for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy gerer on public.cours for all to authenticated
  using ((select public.a_le_droit('cours.creer'))) with check ((select public.a_le_droit('cours.creer')));
create policy lire on public.inscriptions_cours for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.inscriptions_cours for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('cours.inscrire')));
create policy supprimer on public.inscriptions_cours for delete to authenticated using (membre_id = (select public.mon_membre_id()));

create policy lire on public.idees for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.idees for insert to authenticated
  with check ((select public.a_le_droit('idees.proposer')) and cree_par = (select public.mon_membre_id()) and statut = 'proposee' and reponse is null);
revoke update on public.idees from anon, authenticated;
create policy supprimer on public.idees for delete to authenticated
  using (cree_par = (select public.mon_membre_id()) and statut = 'proposee');
create policy lire on public.idee_soutiens for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.idee_soutiens for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('idees.proposer')));
create policy supprimer on public.idee_soutiens for delete to authenticated using (membre_id = (select public.mon_membre_id()));

-- ---------------------------------------------------------------------
-- RGPD
-- ---------------------------------------------------------------------
-- Statistiques anonymes gardées quand les présences détaillées sont purgées
create table public.stats_presences (
  mois date primary key,
  seances int not null,
  presences int not null,
  personnes int not null
);
alter table public.stats_presences enable row level security;
create policy lire on public.stats_presences for select to authenticated using ((select public.a_le_droit('bilan_ag.voir')));
revoke insert, update, delete on public.stats_presences from anon, authenticated;

-- Fichiers du Storage à effacer (traités par l'Edge Function « maintenance »)
create table public.fichiers_a_supprimer (chemin text primary key, demande_le timestamptz not null default now());
alter table public.fichiers_a_supprimer enable row level security;
revoke all on public.fichiers_a_supprimer from anon, authenticated;

-- Anonymise un membre : l'historique (comptes, bilan) reste, sans données personnelles
create or replace function public._anonymiser(p_membre uuid, p_motif text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  select user_id into v_user from public.membres where id = p_membre;
  insert into public.fichiers_a_supprimer (chemin)
  select photo from public.signalements where cree_par = p_membre and photo is not null on conflict do nothing;
  update public.signalements set photo = null where cree_par = p_membre;
  delete from public.abonnements_push where membre_id = p_membre;
  delete from public.preferences_notifications where membre_id = p_membre;
  delete from public.file_notifications where membre_id = p_membre;
  delete from public.presences p using public.seances s where p.seance_id = s.id and p.membre_id = p_membre
    and s.date >= public.maintenant_paris()::date;
  update public.messages set texte = '(message supprimé)', supprime = true where auteur = p_membre;
  delete from public.membre_delegations where membre_id = p_membre;
  update public.membres
     set prenom = 'Ancien', nom = 'membre', email = null, user_id = null, actif = false, masquer_bilan = true
   where id = p_membre;
  if v_user is not null then delete from auth.users where id = v_user; end if;
  insert into public.journal (action, cible, details) values ('anonymiser', p_membre, jsonb_build_object('motif', p_motif));
end $$;

-- Purge nocturne selon rgpd.conservation (fichier config)
create or replace function public.purge_rgpd()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  c jsonb := public.param('rgpd') -> 'conservation';
  v_aujourdhui date := public.maintenant_paris()::date;
  v_limite date;
  r record;
  n_membres int := 0;
  n_presences int := 0;
  n_messages int := 0;
  n_annonces int := 0;
  n_photos int := 0;
begin
  if c is null then return '{}'; end if;
  -- invités jamais devenus adhérents
  for r in select id from public.membres
           where role = 'invite' and email is null and prenom <> 'Ancien'
             and cree_le < now() - make_interval(months => (c ->> 'invite_sans_adhesion_mois')::int)
             and not exists (select 1 from public.presences p join public.seances s on s.id = p.seance_id
                             where p.membre_id = membres.id and s.date > v_aujourdhui - make_interval(months => (c ->> 'invite_sans_adhesion_mois')::int)) loop
    perform public._anonymiser(r.id, 'invité sans adhésion');
    n_membres := n_membres + 1;
  end loop;
  -- anciens membres : X ans après la fin d'adhésion
  for r in select id from public.membres
           where not actif and prenom <> 'Ancien' and fin_adhesion is not null
             and fin_adhesion < v_aujourdhui - make_interval(years => (c ->> 'membre_apres_fin_adhesion_ans')::int) loop
    perform public._anonymiser(r.id, 'fin d''adhésion');
    n_membres := n_membres + 1;
  end loop;
  -- présences détaillées → statistiques mensuelles anonymes
  v_limite := (date_trunc('month', v_aujourdhui) - make_interval(months => (c ->> 'presences_mois')::int))::date;
  insert into public.stats_presences (mois, seances, presences, personnes)
  select date_trunc('month', s.date)::date, count(distinct s.id), count(*), count(distinct p.membre_id)
  from public.presences p join public.seances s on s.id = p.seance_id
  where s.date < v_limite group by 1
  on conflict (mois) do update set seances = public.stats_presences.seances + excluded.seances,
    presences = public.stats_presences.presences + excluded.presences, personnes = greatest(public.stats_presences.personnes, excluded.personnes);
  delete from public.presences p using public.seances s where p.seance_id = s.id and s.date < v_limite;
  get diagnostics n_presences = row_count;
  -- salon et annonces
  delete from public.messages where cree_le < now() - make_interval(days => coalesce((public.param('salon') ->> 'messages_conserves_jours')::int, 365));
  get diagnostics n_messages = row_count;
  delete from public.annonces a where a.cree_le < now() - make_interval(days => coalesce((public.param('entraide') ->> 'annonces_conservees_jours')::int, 30))
    and not exists (select 1 from public.evenements e where e.id = a.evenement_id and e.date >= v_aujourdhui);
  get diagnostics n_annonces = row_count;
  -- photos de signalements
  insert into public.fichiers_a_supprimer (chemin)
  select photo from public.signalements
  where photo is not null and cree_le < now() - make_interval(months => (c ->> 'photos_signalements_mois')::int)
  on conflict do nothing;
  update public.signalements set photo = null
  where photo is not null and cree_le < now() - make_interval(months => (c ->> 'photos_signalements_mois')::int);
  get diagnostics n_photos = row_count;
  return jsonb_build_object('membres', n_membres, 'presences', n_presences, 'messages', n_messages, 'annonces', n_annonces, 'photos', n_photos);
end $$;

-- Export de mes données (droit d'accès et de portabilité)
create or replace function public.mes_donnees()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if v_moi is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exporte_le', now(),
    'profil', (select to_jsonb(m) - 'user_id' from public.membres m where m.id = v_moi),
    'presences', (select coalesce(jsonb_agg(jsonb_build_object('date', s.date, 'statut', p.statut, 'arrivee', p.arrivee, 'depart', p.depart) order by s.date), '[]')
                  from public.presences p join public.seances s on s.id = p.seance_id where p.membre_id = v_moi),
    'cles', (select coalesce(jsonb_agg(jsonb_build_object('date', s.date, 'type', o.type, 'heure', o.heure) order by s.date), '[]')
             from public.ouvertures o join public.seances s on s.id = o.seance_id where o.membre_id = v_moi),
    'taches', (select coalesce(jsonb_agg(jsonb_build_object('titre', t.titre, 'statut', t.statut, 'fait_le', t.fait_le)), '[]')
               from public.taches t where t.pris_par = v_moi),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('canal', canal, 'texte', texte, 'le', cree_le) order by cree_le), '[]')
                 from public.messages where auteur = v_moi and not supprime),
    'signalements', (select coalesce(jsonb_agg(jsonb_build_object('titre', titre, 'le', cree_le)), '[]') from public.signalements where cree_par = v_moi),
    'adhesions', (select coalesce(jsonb_agg(jsonb_build_object('saison', a.saison, 'type', a.type, 'montant_centimes', a.montant_centimes,
                   'versements', (select coalesce(jsonb_agg(jsonb_build_object('date', v.date, 'montant_centimes', v.montant_centimes, 'moyen', v.moyen)), '[]')
                                  from public.versements v where v.adhesion_id = a.id))), '[]')
                  from public.adhesions a where a.membre_id = v_moi),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('type', type, 'actif', actif)), '[]') from public.preferences_notifications where membre_id = v_moi),
    'appareils', (select count(*) from public.abonnements_push where membre_id = v_moi)
  );
end $$;

-- Suppression de mon compte (les écritures comptables restent, anonymisées : obligation légale)
create or replace function public.supprimer_mon_compte()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if v_moi is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if (select r.unique_ from public.membres m join public.roles r on r.id = m.role where m.id = v_moi) then
    raise exception 'Transmets d''abord ton rôle de président.' using errcode = 'P0001';
  end if;
  perform public._anonymiser(v_moi, 'demande du membre');
end $$;

revoke execute on function public.repondre_idee(bigint, text, text), public._anonymiser(uuid, text), public.purge_rgpd(),
  public.mes_donnees(), public.supprimer_mon_compte() from public, anon;
revoke execute on function public._anonymiser(uuid, text), public.purge_rgpd() from authenticated;
grant execute on function public.repondre_idee(bigint, text, text), public.mes_donnees(), public.supprimer_mon_compte() to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('purge-rgpd', '37 2 * * *', 'select public.purge_rgpd()');
    if exists (select 1 from pg_available_extensions where name = 'pg_net') then
      perform cron.schedule('maintenance-fichiers', '52 2 * * *', $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'url_projet') || '/functions/v1/maintenance',
          headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
            'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'secret_cron')),
          body := '{}'::jsonb)
        where exists (select 1 from public.fichiers_a_supprimer)
      $job$);
    end if;
  end if;
end $$;
