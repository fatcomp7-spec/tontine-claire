-- Schéma PostgreSQL (Supabase) pour la synchronisation en ligne — étape suivante.
-- Même principe que l'app : un journal en ajout seul. Pas d'UPDATE, pas de DELETE.

create table groupes (
  id text primary key,                 -- même identifiant que dans l'app (g_...)
  cree_le timestamptz not null default now()
);

create table membres_acces (           -- qui peut lire / écrire dans quel groupe
  groupe_id text references groupes(id),
  user_id uuid not null,               -- auth.users de Supabase (connexion par numéro de téléphone)
  role text not null check (role in ('tresorier', 'membre')),
  primary key (groupe_id, user_id)
);

create table evenements (
  id text primary key,                 -- ev_... généré sur le téléphone (évite les doublons à la resynchro)
  groupe_id text not null references groupes(id),
  type text not null check (type in ('groupe_cree','membre_ajoute','ordre_modifie','cotisation','cotisation_annulee','tour_verse')),
  donnees jsonb not null,
  auteur uuid not null,
  date_appareil timestamptz not null,  -- heure du téléphone au moment de la saisie
  recu_le timestamptz not null default now()
);
create index on evenements (groupe_id, recu_le);

-- Le journal ne peut pas être modifié ni effacé, même par erreur.
create rule pas_de_modif as on update to evenements do instead nothing;
create rule pas_de_suppr as on delete to evenements do instead nothing;

alter table evenements enable row level security;
create policy lecture_membres on evenements for select
  using (exists (select 1 from membres_acces a where a.groupe_id = evenements.groupe_id and a.user_id = auth.uid()));
create policy ecriture_tresorier on evenements for insert
  with check (auteur = auth.uid() and exists (
    select 1 from membres_acces a where a.groupe_id = evenements.groupe_id and a.user_id = auth.uid() and a.role = 'tresorier'));
