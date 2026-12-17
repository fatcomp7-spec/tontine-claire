-- Rôles, statuts, paramètres de la plateforme, audit des actions d'administration, commissions.

alter table utilisateurs
  add column role text not null default 'tresorier' check (role in ('tresorier', 'admin', 'super_admin')),
  add column statut text not null default 'actif' check (statut in ('actif', 'suspendu')),
  add column pin_temporaire boolean not null default false,
  add column derniere_connexion timestamptz;

alter table groupes
  add column statut text not null default 'actif' check (statut in ('actif', 'suspendu')),
  add column motif_suspension text;

-- Nouveaux types d'événements, écrits par l'administration et visibles des membres dans l'historique.
alter table evenements drop constraint evenements_type_check;
alter table evenements add constraint evenements_type_check check (type in (
  'groupe_cree','membre_ajoute','ordre_modifie','cotisation','cotisation_annulee','tour_verse',
  'commission_fixee','tresorier_change'));

create table parametres (
  cle text primary key,
  valeur jsonb not null,
  modifie_le timestamptz not null default now()
);
insert into parametres (cle, valeur) values
  ('commission_defaut', '{"mode":"aucune","valeur":0,"base":"tour"}'),
  ('annonce', '""'),
  ('maintenance', 'false');

-- Qui a fait quoi, quand. En ajout seul, comme le journal des tontines.
create table audit_admin (
  id bigint generated always as identity primary key,
  admin uuid not null references utilisateurs(id),
  action text not null,
  cible text,
  details jsonb not null default '{}',
  quand timestamptz not null default now()
);
create index audit_admin_quand on audit_admin (quand desc);
create trigger audit_ajout_seul before update or delete on audit_admin
  for each row execute function interdire_modification();

-- Vues de lecture pour l'administration (calculées à partir du journal, rien n'est recopié).
create index evenements_type on evenements (type);

create view cotisations_valides as
  select c.groupe_id, c.id, (c.donnees->>'montant')::numeric as montant, c.donnees->>'mode' as mode,
         nullif(upper(trim(c.donnees->>'ref')), '') as ref, c.date_appareil
  from evenements c
  where c.type = 'cotisation'
    and not exists (select 1 from evenements a where a.type = 'cotisation_annulee' and a.groupe_id = c.groupe_id
                    and a.donnees->>'cotisationId' = c.donnees->>'cotisationId');

create view tontines_vue as
  select g.id, g.statut, g.motif_suspension, g.cree_le,
         coalesce(gc.donnees->>'nom', g.id) as nom,
         (gc.donnees->>'montant')::numeric as montant,
         gc.donnees->>'frequence' as frequence,
         u.id as tresorier_id, u.nom as tresorier_nom, u.telephone as tresorier_telephone,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'membre_ajoute') as nb_membres,
         (select coalesce(sum(montant), 0) from cotisations_valides v where v.groupe_id = g.id) as total_cotise,
         (select count(*) from cotisations_valides v where v.groupe_id = g.id) as nb_cotisations,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'cotisation_annulee') as nb_annulations,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as nb_tours_verses,
         (select coalesce(sum((e.donnees->>'montant')::numeric), 0) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as total_verse,
         (select coalesce(sum((e.donnees->>'commission')::numeric), 0) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as total_commissions,
         (select e.donnees from evenements e where e.groupe_id = g.id and e.type = 'commission_fixee' order by e.seq desc limit 1) as commission,
         (select max(e.recu_le) from evenements e where e.groupe_id = g.id) as derniere_activite
  from groupes g
  join utilisateurs u on u.id = g.tresorier
  left join evenements gc on gc.groupe_id = g.id and gc.type = 'groupe_cree';
