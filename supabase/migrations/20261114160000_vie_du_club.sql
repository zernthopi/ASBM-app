-- =====================================================================
-- Vie du club : tâches, signalements, salon, évènements et tournois
-- (bénévoles, jauge), entraide (partenaires, covoiturage, déplacements),
-- bilan d'AG, photos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Évènements et tournois
-- ---------------------------------------------------------------------
create table public.evenements (
  id bigint generated always as identity primary key,
  type text not null check (type in ('evenement', 'tournoi_officiel', 'tournoi_amical')),
  titre text not null check (length(trim(titre)) between 2 and 120),
  date date not null,
  debut time not null,
  fin time,
  lieu text not null default 'Au club',
  exterieur boolean not null default false,
  description text check (length(description) <= 2000),
  jauge int check (jauge is null or jauge > 0),
  annule boolean not null default false,
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index evenements_date_idx on public.evenements (date);

create table public.inscriptions_evenement (
  evenement_id bigint not null references public.evenements (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (evenement_id, membre_id)
);
create index inscriptions_evenement_membre_idx on public.inscriptions_evenement (membre_id);

create table public.creneaux_benevoles (
  id bigint generated always as identity primary key,
  evenement_id bigint not null references public.evenements (id) on delete cascade,
  libelle text not null,
  debut time not null,
  fin time not null check (fin > debut),
  places int not null default 1 check (places > 0)
);
create index creneaux_benevoles_evt_idx on public.creneaux_benevoles (evenement_id);

create table public.benevolats (
  creneau_id bigint not null references public.creneaux_benevoles (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  primary key (creneau_id, membre_id)
);
create index benevolats_membre_idx on public.benevolats (membre_id);

-- Droit de création selon le type
create or replace function public.peut_creer_evenement(p_type text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_type
    when 'tournoi_officiel' then public.a_le_droit('tournois.officiels.creer')
    when 'tournoi_amical' then public.a_le_droit('tournois.amicaux.creer')
    else public.a_le_droit('evenements.creer') end
$$;

-- Jauge des inscriptions et des créneaux de bénévoles
create or replace function public.verifier_jauge()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_jauge int;
begin
  if tg_table_name = 'inscriptions_evenement' then
    select jauge into v_jauge from public.evenements where id = new.evenement_id;
    if v_jauge is not null and (select count(*) from public.inscriptions_evenement where evenement_id = new.evenement_id) >= v_jauge then
      raise exception 'Complet : % places.', v_jauge using errcode = 'P0001';
    end if;
  else
    select places into v_jauge from public.creneaux_benevoles where id = new.creneau_id;
    if (select count(*) from public.benevolats where creneau_id = new.creneau_id) >= v_jauge then
      raise exception 'Ce créneau est déjà couvert.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger inscriptions_jauge before insert on public.inscriptions_evenement for each row execute function public.verifier_jauge();
create trigger benevolats_jauge before insert on public.benevolats for each row execute function public.verifier_jauge();

-- Nouveau tournoi ou évènement : notification
create or replace function public.notifier_evenement()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  for r in select id from public.membres where actif and id is distinct from new.cree_par loop
    perform public.enfiler_notification(r.id, 'evenement_nouveau',
      case when new.type = 'evenement' then 'Nouvel évènement' else 'Nouveau tournoi' end,
      new.titre || ' · ' || to_char(new.date, 'DD/MM'), '/evenement/' || new.id, 'evenement:' || new.id);
  end loop;
  return new;
end $$;
create trigger evenements_notifier after insert on public.evenements for each row execute function public.notifier_evenement();

-- ---------------------------------------------------------------------
-- Tâches (attribution libre)
-- ---------------------------------------------------------------------
create table public.taches (
  id bigint generated always as identity primary key,
  titre text not null check (length(trim(titre)) between 2 and 120),
  categorie text not null,
  description text check (length(description) <= 1000),
  echeance date,
  seance_id bigint references public.seances (id) on delete set null,
  evenement_id bigint references public.evenements (id) on delete cascade,
  signalement_id bigint,
  statut text not null default 'libre' check (statut in ('libre', 'prise', 'faite', 'annulee')),
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now(),
  pris_par uuid references public.membres (id) on delete set null,
  pris_le timestamptz,
  fait_le timestamptz
);
create index taches_statut_idx on public.taches (statut);
create index taches_pris_par_idx on public.taches (pris_par);
create index taches_evenement_idx on public.taches (evenement_id);

create or replace function public.verifier_categorie_tache()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from jsonb_array_elements(public.param('taches') -> 'categories') c where c ->> 'id' = new.categorie) then
    raise exception 'Catégorie de tâche inconnue : %', new.categorie;
  end if;
  return new;
end $$;
create trigger taches_categorie before insert or update of categorie on public.taches
  for each row execute function public.verifier_categorie_tache();

create or replace function public.prendre_tache(p_tache bigint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('taches.prendre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  update public.taches set statut = 'prise', pris_par = public.mon_membre_id(), pris_le = now()
  where id = p_tache and statut = 'libre';
  if not found then raise exception 'Cette tâche est déjà prise.' using errcode = 'P0001'; end if;
end $$;

create or replace function public.lacher_tache(p_tache bigint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.taches set statut = 'libre', pris_par = null, pris_le = null
  where id = p_tache and statut = 'prise' and (pris_par = public.mon_membre_id() or public.a_le_droit('taches.creer'));
  if not found then raise exception 'Impossible de libérer cette tâche.' using errcode = 'P0001'; end if;
end $$;

-- « C'est fait » : par celui qui l'a prise, ou directement par n'importe qui (prise + faite)
create or replace function public.finir_tache(p_tache bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_moi uuid := public.mon_membre_id();
begin
  if not public.a_le_droit('taches.prendre') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  update public.taches
     set statut = 'faite', fait_le = now(), pris_par = coalesce(pris_par, v_moi), pris_le = coalesce(pris_le, now())
   where id = p_tache and (statut = 'libre' or (statut = 'prise' and pris_par = v_moi));
  if not found then raise exception 'Cette tâche est prise par quelqu''un d''autre.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Signalements (maintenance)
-- ---------------------------------------------------------------------
create table public.signalements (
  id bigint generated always as identity primary key,
  titre text not null check (length(trim(titre)) between 2 and 120),
  description text check (length(description) <= 1000),
  emplacement text,
  gravite text not null,
  photo text, -- chemin dans le bucket « photos »
  statut text not null default 'ouvert' check (statut in ('ouvert', 'valide', 'resolu', 'rejete')),
  cree_par uuid references public.membres (id) on delete set null,
  cree_le timestamptz not null default now(),
  traite_par uuid references public.membres (id) on delete set null,
  traite_le timestamptz,
  reponse text
);
create index signalements_statut_idx on public.signalements (statut);
alter table public.taches add constraint taches_signalement_fk foreign key (signalement_id) references public.signalements (id) on delete set null;

create table public.signalement_votes (
  signalement_id bigint not null references public.signalements (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  primary key (signalement_id, membre_id)
);
create index signalement_votes_membre_idx on public.signalement_votes (membre_id);

create or replace function public.verifier_gravite()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not (new.gravite = any (array(select jsonb_array_elements_text(public.param('signalements') -> 'gravites')))) then
    raise exception 'Gravité inconnue : %', new.gravite;
  end if;
  return new;
end $$;
create trigger signalements_gravite before insert or update of gravite on public.signalements
  for each row execute function public.verifier_gravite();

create or replace function public.notifier_signalement()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  for r in select m.id from public.membres m join public.role_droits rd on rd.role = m.role and rd.droit = 'signalements.valider'
           where m.actif and m.id is distinct from new.cree_par loop
    perform public.enfiler_notification(r.id, 'signalement_nouveau', 'Nouveau signalement', new.titre, '/signaler', 'signalement:' || new.id);
  end loop;
  return new;
end $$;
create trigger signalements_notifier after insert on public.signalements for each row execute function public.notifier_signalement();

-- Traitement par le bureau ; « valider » peut créer la tâche de réparation
create or replace function public.traiter_signalement(p_id bigint, p_statut text, p_reponse text, p_creer_tache boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare s public.signalements;
begin
  if not public.a_le_droit('signalements.valider') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  if p_statut not in ('valide', 'resolu', 'rejete') then raise exception 'Statut invalide'; end if;
  update public.signalements set statut = p_statut, reponse = p_reponse, traite_par = public.mon_membre_id(), traite_le = now()
  where id = p_id returning * into s;
  if s.id is null then raise exception 'Signalement introuvable'; end if;
  if p_creer_tache and p_statut = 'valide' then
    insert into public.taches (titre, categorie, description, signalement_id, cree_par)
    values ('Réparer : ' || s.titre, 'bricolage', s.description, s.id, public.mon_membre_id());
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Salon
-- ---------------------------------------------------------------------
create table public.messages (
  id bigint generated always as identity primary key,
  canal text not null,
  auteur uuid not null references public.membres (id) on delete cascade,
  texte text not null check (length(trim(texte)) between 1 and 2000),
  cree_le timestamptz not null default now(),
  supprime boolean not null default false
);
create index messages_canal_idx on public.messages (canal, cree_le desc);
create index messages_auteur_idx on public.messages (auteur);

create or replace function public.peut_canal(p_canal text, p_mode text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from jsonb_array_elements(public.param('salon') -> 'canaux') c, public.membres m
    where c ->> 'id' = p_canal and m.user_id = (select auth.uid()) and m.actif
      and m.role = any (array(select jsonb_array_elements_text(c -> p_mode)))
  )
$$;

-- Mentions @Prénom et « tous les messages »
create or replace function public.notifier_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_auteur text;
  v_canal text;
  r record;
begin
  select prenom into v_auteur from public.membres where id = new.auteur;
  select c ->> 'libelle' into v_canal from jsonb_array_elements(public.param('salon') -> 'canaux') c where c ->> 'id' = new.canal;
  for r in
    select m.id, m.role,
           (new.texte ~* ('@' || regexp_replace(m.prenom, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '\M')) as cite
    from public.membres m
    where m.actif and m.id <> new.auteur
  loop
    -- uniquement ceux qui peuvent lire ce canal
    continue when not exists (select 1 from jsonb_array_elements(public.param('salon') -> 'canaux') c
      where c ->> 'id' = new.canal and r.role = any (array(select jsonb_array_elements_text(c -> 'lire'))));
    if r.cite then
      perform public.enfiler_notification(r.id, 'salon_mention', v_auteur || ' te cite · ' || coalesce(v_canal, new.canal),
        left(new.texte, 140), '/salon/' || new.canal, 'message:' || new.id);
    else
      perform public.enfiler_notification(r.id, 'salon_tout', v_auteur || ' · ' || coalesce(v_canal, new.canal),
        left(new.texte, 140), '/salon/' || new.canal, 'message:' || new.id);
    end if;
  end loop;
  return new;
end $$;
create trigger messages_notifier after insert on public.messages for each row execute function public.notifier_message();

-- ---------------------------------------------------------------------
-- Entraide : partenaires, covoiturage, hébergement, restaurant
-- ---------------------------------------------------------------------
create table public.annonces (
  id bigint generated always as identity primary key,
  type text not null check (type in ('partenaire', 'covoiturage', 'hebergement', 'restaurant')),
  seance_id bigint references public.seances (id) on delete cascade,
  evenement_id bigint references public.evenements (id) on delete cascade,
  titre text not null check (length(trim(titre)) between 2 and 120),
  details text check (length(details) <= 1000),
  places int check (places is null or places > 0),
  cree_par uuid not null references public.membres (id) on delete cascade,
  cree_le timestamptz not null default now()
);
create index annonces_evenement_idx on public.annonces (evenement_id);
create index annonces_seance_idx on public.annonces (seance_id);
create index annonces_cree_par_idx on public.annonces (cree_par);

create table public.annonce_participants (
  annonce_id bigint not null references public.annonces (id) on delete cascade,
  membre_id uuid not null references public.membres (id) on delete cascade,
  primary key (annonce_id, membre_id)
);
create index annonce_participants_membre_idx on public.annonce_participants (membre_id);

create or replace function public.verifier_places_annonce()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_places int;
begin
  select places into v_places from public.annonces where id = new.annonce_id;
  if v_places is not null and (select count(*) from public.annonce_participants where annonce_id = new.annonce_id) >= v_places then
    raise exception 'Plus de place.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger annonce_participants_places before insert on public.annonce_participants
  for each row execute function public.verifier_places_annonce();

-- ---------------------------------------------------------------------
-- Bilan d'AG (saison commençant à p_debut) : tâches, ouvertures, bénévolat
-- ---------------------------------------------------------------------
create or replace function public.bilan_ag(p_debut date)
returns table (membre text, taches int, ouvertures int, benevolats int, total int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.a_le_droit('bilan_ag.voir') then raise exception 'Droit insuffisant' using errcode = '42501'; end if;
  return query
  with t as (select pris_par as m, count(*) n from public.taches where statut = 'faite' and fait_le >= p_debut and fait_le < p_debut + interval '1 year' group by 1),
       o as (select o.membre_id as m, count(*) n from public.ouvertures o join public.seances s on s.id = o.seance_id
             where s.date >= p_debut and s.date < p_debut + interval '1 year' and s.date <= public.maintenant_paris()::date group by 1),
       b as (select b.membre_id as m, count(*) n from public.benevolats b join public.creneaux_benevoles c on c.id = b.creneau_id
             join public.evenements e on e.id = c.evenement_id where e.date >= p_debut and e.date < p_debut + interval '1 year' group by 1)
  select case when mb.masquer_bilan then 'Membre anonyme' else mb.prenom || ' ' || mb.nom end,
         coalesce(t.n, 0)::int, coalesce(o.n, 0)::int, coalesce(b.n, 0)::int,
         (coalesce(t.n, 0) + coalesce(o.n, 0) + coalesce(b.n, 0))::int
  from public.membres mb
  left join t on t.m = mb.id left join o on o.m = mb.id left join b on b.m = mb.id
  where coalesce(t.n, 0) + coalesce(o.n, 0) + coalesce(b.n, 0) > 0
  order by 5 desc, 1;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.evenements enable row level security;
alter table public.inscriptions_evenement enable row level security;
alter table public.creneaux_benevoles enable row level security;
alter table public.benevolats enable row level security;
alter table public.taches enable row level security;
alter table public.signalements enable row level security;
alter table public.signalement_votes enable row level security;
alter table public.messages enable row level security;
alter table public.annonces enable row level security;
alter table public.annonce_participants enable row level security;

-- Évènements : lecture pour tous les membres, création selon le type
create policy lire on public.evenements for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.evenements for insert to authenticated with check ((select public.peut_creer_evenement(type)));
create policy modifier on public.evenements for update to authenticated
  using ((select public.peut_creer_evenement(type))) with check ((select public.peut_creer_evenement(type)));
create policy supprimer on public.evenements for delete to authenticated using ((select public.peut_creer_evenement(type)));

create policy lire on public.inscriptions_evenement for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.inscriptions_evenement for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('presence.declarer')));
create policy supprimer on public.inscriptions_evenement for delete to authenticated using (membre_id = (select public.mon_membre_id()));

create policy lire on public.creneaux_benevoles for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy gerer on public.creneaux_benevoles for all to authenticated
  using ((select public.a_le_droit('evenements.creer'))) with check ((select public.a_le_droit('evenements.creer')));

create policy lire on public.benevolats for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.benevolats for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('taches.prendre')));
create policy supprimer on public.benevolats for delete to authenticated using (membre_id = (select public.mon_membre_id()));

-- Tâches : lecture pour les membres qui peuvent en prendre ; création par le bureau ; le reste par fonctions
create policy lire on public.taches for select to authenticated using ((select public.a_le_droit('taches.prendre')));
create policy creer on public.taches for insert to authenticated
  with check ((select public.a_le_droit('taches.creer')) and statut = 'libre' and pris_par is null);
create policy modifier on public.taches for update to authenticated
  using ((select public.a_le_droit('taches.creer'))) with check ((select public.a_le_droit('taches.creer')));
create policy supprimer on public.taches for delete to authenticated using ((select public.a_le_droit('taches.creer')));

-- Signalements : tout licencié signale et lit ; seul le bureau traite (par fonction)
create policy lire on public.signalements for select to authenticated using ((select public.a_le_droit('signalements.creer')));
create policy creer on public.signalements for insert to authenticated
  with check ((select public.a_le_droit('signalements.creer')) and cree_par = (select public.mon_membre_id()) and statut = 'ouvert');
revoke update, delete on public.signalements from anon, authenticated;

create policy lire on public.signalement_votes for select to authenticated using ((select public.a_le_droit('signalements.creer')));
create policy creer on public.signalement_votes for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('signalements.creer')));
create policy supprimer on public.signalement_votes for delete to authenticated using (membre_id = (select public.mon_membre_id()));

-- Salon : canaux et droits définis dans le fichier config
create policy lire on public.messages for select to authenticated using ((select public.peut_canal(canal, 'lire')));
create policy ecrire on public.messages for insert to authenticated
  with check (auteur = (select public.mon_membre_id()) and (select public.peut_canal(canal, 'ecrire')) and not supprime);
revoke update, delete on public.messages from anon, authenticated;
grant update (supprime) on public.messages to authenticated;
create policy effacer on public.messages for update to authenticated
  using (auteur = (select public.mon_membre_id())) with check (auteur = (select public.mon_membre_id()) and supprime);

-- Entraide
create policy lire on public.annonces for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.annonces for insert to authenticated
  with check (cree_par = (select public.mon_membre_id()) and (select public.a_le_droit('deplacements.proposer')));
create policy supprimer on public.annonces for delete to authenticated
  using (cree_par = (select public.mon_membre_id()) or (select public.a_le_droit('taches.creer')));

create policy lire on public.annonce_participants for select to authenticated using ((select public.a_le_droit('seances.voir')));
create policy creer on public.annonce_participants for insert to authenticated
  with check (membre_id = (select public.mon_membre_id()) and (select public.a_le_droit('presence.declarer')));
create policy supprimer on public.annonce_participants for delete to authenticated using (membre_id = (select public.mon_membre_id()));

-- Fonctions
revoke execute on function public.peut_creer_evenement(text), public.prendre_tache(bigint), public.lacher_tache(bigint),
  public.finir_tache(bigint), public.traiter_signalement(bigint, text, text, boolean), public.peut_canal(text, text),
  public.bilan_ag(date) from public, anon;
grant execute on function public.peut_creer_evenement(text), public.prendre_tache(bigint), public.lacher_tache(bigint),
  public.finir_tache(bigint), public.traiter_signalement(bigint, text, text, boolean), public.peut_canal(text, text),
  public.bilan_ag(date) to authenticated;

-- Temps réel : salon
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.taches;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Photos (Supabase Storage) : bucket privé « photos »
--   signalements/<membre>/…  lisibles par les membres ; tickets/…  par la trésorerie
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('photos', 'photos', false, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;
    execute $p$create policy "photos lire signalements" on storage.objects for select to authenticated
      using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'signalements' and (select public.a_le_droit('signalements.creer')))$p$;
    execute $p$create policy "photos lire tickets" on storage.objects for select to authenticated
      using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'tickets' and (select public.a_le_droit('tresorerie.lire')))$p$;
    execute $p$create policy "photos envoyer" on storage.objects for insert to authenticated
      with check (bucket_id = 'photos' and (storage.foldername(name))[2] = (select public.mon_membre_id())::text
        and (((storage.foldername(name))[1] = 'signalements' and (select public.a_le_droit('signalements.creer')))
          or ((storage.foldername(name))[1] = 'tickets' and (select public.a_le_droit('buvette.stock') or public.a_le_droit('tresorerie.ecrire')))))$p$;
  end if;
end $$;
