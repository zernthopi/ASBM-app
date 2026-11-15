-- =====================================================================
-- Privilèges explicites (avant toutes les tables).
-- Permet de décocher « Automatically expose new tables » à la création du projet
-- Supabase : les membres connectés (authenticated) et les fonctions serveur
-- (service_role) reçoivent les droits SQL de base ; le rôle anonyme (anon) ne reçoit
-- rien sur les tables. Ce que chacun voit vraiment reste décidé par la RLS ;
-- les migrations suivantes retirent en plus les droits inutiles (écritures financières…).
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
-- anon : aucun droit par défaut sur les tables ; seule la fonction ping() lui est accordée (socle)
alter default privileges in schema public revoke select, insert, update, delete, truncate, references, trigger on tables from anon;
