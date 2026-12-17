-- Schéma Supabase (PostgreSQL) de Tontine Claire.
-- À coller une fois dans Supabase > SQL Editor > New query > Run.
--
-- Principe : un journal en ajout seul, comme dans l'app.
-- - Le trésorier (compte anonyme Supabase lié à son téléphone) écrit et lit son groupe.
-- - Les membres lisent l'historique via un lien de consultation secret, sans compte.
-- - Personne ne peut modifier ni effacer un événement, même pas le trésorier.

create extension if not exists pgcrypto;

create table if not exists public.groupes (
  id text primary key check (id ~ '^g_[a-z0-9]+$'),
  tresorier uuid not null default auth.uid(),
  jeton_lecture text not null default encode(gen_random_bytes(12), 'hex'),
  cree_le timestamptz not null default now()
);

create table if not exists public.evenements (
  id text primary key,                  -- ev_... généré sur le téléphone : renvoyer deux fois ne crée pas de doublon
  groupe_id text not null references public.groupes(id),
  type text not null check (type in ('groupe_cree','membre_ajoute','ordre_modifie','cotisation','cotisation_annulee','tour_verse')),
  donnees jsonb not null,
  auteur uuid not null default auth.uid(),
  date_appareil timestamptz not null,   -- heure du téléphone au moment de la saisie
  recu_le timestamptz not null default now(),
  seq bigint generated always as identity
);
create index if not exists evenements_groupe_seq on public.evenements (groupe_id, seq);

-- Ajout seul : aucune modification, aucune suppression.
revoke all on public.groupes, public.evenements from anon;
revoke update, delete, truncate on public.groupes, public.evenements from authenticated;

alter table public.groupes enable row level security;
alter table public.evenements enable row level security;

drop policy if exists groupe_lecture on public.groupes;
create policy groupe_lecture on public.groupes for select to authenticated using (tresorier = auth.uid());
drop policy if exists groupe_creation on public.groupes;
create policy groupe_creation on public.groupes for insert to authenticated with check (tresorier = auth.uid());

drop policy if exists ev_lecture on public.evenements;
create policy ev_lecture on public.evenements for select to authenticated
  using (exists (select 1 from public.groupes g where g.id = groupe_id and g.tresorier = auth.uid()));
drop policy if exists ev_ajout on public.evenements;
create policy ev_ajout on public.evenements for insert to authenticated
  with check (auteur = auth.uid() and exists (select 1 from public.groupes g where g.id = groupe_id and g.tresorier = auth.uid()));

grant select, insert on public.groupes, public.evenements to authenticated;

-- Lecture pour les membres, avec le lien de consultation (pas de compte).
create or replace function public.voir_journal(p_groupe text, p_jeton text)
returns table (id text, type text, donnees jsonb, date_appareil timestamptz, seq bigint)
language sql stable security definer set search_path = public as $$
  select e.id, e.type, e.donnees, e.date_appareil, e.seq
  from evenements e join groupes g on g.id = e.groupe_id
  where g.id = p_groupe and g.jeton_lecture = p_jeton
  order by e.seq;
$$;
revoke all on function public.voir_journal(text, text) from public;
grant execute on function public.voir_journal(text, text) to anon, authenticated;
