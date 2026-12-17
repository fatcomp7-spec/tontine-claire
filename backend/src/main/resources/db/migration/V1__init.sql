-- Tontine Claire : schéma initial.
-- Principe : le journal des événements est en ajout seul. La base elle-même refuse
-- toute modification ou suppression, quel que soit le code qui s'y connecte.

create extension if not exists pgcrypto;

create table utilisateurs (
  id uuid primary key default gen_random_uuid(),
  telephone text not null unique,       -- format international, chiffres seuls (ex. 22670112233)
  nom text not null,
  pin_hash text not null,
  cree_le timestamptz not null default now()
);

create table groupes (
  id text primary key check (id ~ '^g_[a-z0-9]{4,40}$'),
  tresorier uuid not null references utilisateurs(id),
  jeton_lecture text not null,
  cree_le timestamptz not null default now()
);

create table evenements (
  seq bigint generated always as identity unique,
  id text primary key check (id ~ '^ev_[a-z0-9]{4,40}$'),
  groupe_id text not null references groupes(id),
  type text not null check (type in ('groupe_cree','membre_ajoute','ordre_modifie','cotisation','cotisation_annulee','tour_verse')),
  donnees jsonb not null,
  auteur uuid not null references utilisateurs(id),
  date_appareil timestamptz not null,   -- heure du téléphone au moment de la saisie
  recu_le timestamptz not null default now()
);
create index evenements_groupe_seq on evenements (groupe_id, seq);

create function interdire_modification() returns trigger language plpgsql as $$
begin
  raise exception 'Le journal de la tontine ne peut être ni modifié ni effacé (%).', tg_op;
end $$;

create trigger evenements_ajout_seul before update or delete on evenements
  for each row execute function interdire_modification();
create trigger evenements_pas_de_vidage before truncate on evenements
  for each statement execute function interdire_modification();
