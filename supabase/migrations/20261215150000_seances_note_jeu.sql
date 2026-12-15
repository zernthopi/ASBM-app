-- Séances : « je joue » / « je m'entraîne », mot du bureau, suppression des séances exceptionnelles,
-- porteurs de clé et invités annoncés dans Général, alertes de clés fondées sur les présences.
-- Compatible avec la version précédente de l'appli (colonnes avec valeur par défaut, rien de supprimé).

-- 1. Je joue / je m'entraîne seul -------------------------------------------------------------
alter table public.presences add column jeu text not null default 'joue' check (jeu in ('joue', 'entrainement'));

-- 2. Mot du bureau (annonce avant, retour après la séance) ------------------------------------
alter table public.seances drop constraint if exists seances_note_check;
alter table public.seances add constraint seances_note_check check (length(note) <= 1000);
alter table public.seances add column note_maj_par uuid references public.membres (id) on delete set null;
alter table public.seances add column note_maj_le timestamptz;
create index seances_note_maj_par_idx on public.seances (note_maj_par);

create or replace function public.noter_seance(p_seance bigint, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_note text := nullif(trim(p_note), '');
  v_s public.seances;
begin
  if not public.a_le_droit('seances.note') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  update public.seances set note = v_note, note_maj_par = public.mon_membre_id(), note_maj_le = now()
  where id = p_seance returning * into v_s;
  if not found then raise exception 'Séance introuvable' using errcode = 'P0002'; end if;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'seance.note', null, jsonb_build_object('seance', p_seance, 'note', v_note));
  if v_note is not null then
    perform public.annoncer('📝 Mot du bureau pour la séance du ' || public._date_fr(v_s.date) || ' : ' || left(v_note, 300));
  end if;
end $$;

-- 3. Suppression d'une séance exceptionnelle (bureau) ------------------------------------------
create or replace function public.supprimer_seance(p_seance bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_s public.seances;
  m record;
begin
  if not public.a_le_droit('seances.exceptionnelles') then
    raise exception 'Droit insuffisant' using errcode = '42501';
  end if;
  select * into v_s from public.seances where id = p_seance;
  if not found then raise exception 'Séance introuvable' using errcode = 'P0002'; end if;
  if not v_s.exceptionnelle then
    raise exception 'Seules les séances exceptionnelles se suppriment ; une soirée club s''annule.' using errcode = 'P0001';
  end if;
  for m in select p.membre_id from public.presences p where p.seance_id = p_seance and p.membre_id is distinct from public.mon_membre_id() loop
    perform public.enfiler_notification(m.membre_id, 'seance_modifiee', 'Séance supprimée',
      'La séance exceptionnelle du ' || public._date_fr(v_s.date) || ' n''a plus lieu.', '/agenda', 'seance_supprimee:' || p_seance);
  end loop;
  insert into public.journal (auteur, action, cible, details)
  values (public.mon_membre_id(), 'seance.suppression', null,
          jsonb_build_object('seance', p_seance, 'date', v_s.date, 'debut', v_s.debut, 'fin', v_s.fin));
  delete from public.seances where id = p_seance;
  perform public.annoncer('🗑️ Séance exceptionnelle du ' || public._date_fr(v_s.date) || ' ' || public._heure_fr(v_s.debut)
    || '–' || public._heure_fr(v_s.fin) || ' supprimée');
end $$;

-- 4. Présences publiées dans Général : porteurs de clé et invités à accueillir -----------------
-- (les présences des autres membres restent discrètes)
create or replace function public.annonce_presence()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_p public.presences := coalesce(new, old);
  v_role text;
  v_cle boolean;
  v_date date;
  v_txt text;
begin
  select role into v_role from public.membres where id = v_p.membre_id;
  v_cle := exists (select 1 from public.role_droits where role = v_role and droit = 'cles.prendre');
  if not v_cle and v_role <> 'invite' then return v_p; end if;
  select date into v_date from public.seances where id = v_p.seance_id;
  if v_date is null or v_date < public.maintenant_paris()::date then return v_p; end if; -- séance supprimée ou passée
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.statut <> 'oui' and old.statut = 'oui') then
    if old.statut = 'oui' then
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
  if v_txt is not null then perform public.annoncer(v_txt); end if;
  return v_p;
end $$;
create trigger annonce_presences after insert or update of statut, arrivee, depart or delete on public.presences
  for each row execute function public.annonce_presence();

-- 5. Alertes « ouverture à prendre » : un porteur de clé annoncé (oui) suffit désormais ---------
create or replace function public.alertes_cles()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_cles jsonb := public.param('cles');
  v_maintenant timestamp := public.maintenant_paris();
  v_veille time := coalesce((v_cles -> 'alerte_ouverture_non_prise' ->> 'veille_a')::time, '12:00');
  v_relance time := coalesce((v_cles ->> 'relance_jour_meme_a')::time, '16:00');
  v_n int := 0;
  s record;
  m record;
  v_cle text;
begin
  for s in
    select se.* from public.seances se
    where not se.annulee
      and ((se.date = v_maintenant::date + 1 and v_maintenant::time >= v_veille)
        or (se.date = v_maintenant::date and v_maintenant::time >= v_relance and v_maintenant::time < se.debut))
      and not exists (select 1 from public.ouvertures o where o.seance_id = se.id and o.type in ('ouverture', 'renfort'))
      and not exists (select 1 from public.presences p
                      join public.membres mb on mb.id = p.membre_id
                      join public.role_droits rd on rd.role = mb.role and rd.droit = 'cles.prendre'
                      where p.seance_id = se.id and p.statut = 'oui')
  loop
    v_cle := 'ouverture_a_prendre:' || s.id || ':' || case when s.date = v_maintenant::date then 'jour' else 'veille' end;
    for m in
      select mb.id from public.membres mb
      join public.role_droits rd on rd.role = mb.role and rd.droit = 'cles.prendre'
      where mb.actif
    loop
      perform public.enfiler_notification(m.id, 'ouverture_a_prendre', 'Aucune clé annoncée',
        'Aucun porteur de clé n''a dit qu''il venait ' ||
        case when s.date = v_maintenant::date then 'ce soir' else 'demain' end ||
        ' (' || to_char(s.debut, 'HH24"h"MI') || '). Tu peux venir ouvrir ?',
        '/seance/' || s.id, v_cle);
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;

revoke execute on function public.noter_seance(bigint, text), public.supprimer_seance(bigint) from public, anon;
grant execute on function public.noter_seance(bigint, text), public.supprimer_seance(bigint) to authenticated;
revoke execute on function public.annonce_presence() from public, anon, authenticated;
revoke execute on function public.alertes_cles() from public, anon, authenticated;
