-- Tontine au quotidien : modifier ou retirer un membre, échanger deux tours.
alter table evenements drop constraint evenements_type_check;
alter table evenements add constraint evenements_type_check check (type in (
  'groupe_cree','membre_ajoute','membre_modifie','membre_retire','ordre_modifie','tours_echanges',
  'cotisation','cotisation_annulee','tour_verse',
  'commission_fixee','tresorier_change',
  'reglement_fixe','penalite_payee','pret_accorde','remboursement','caisse_mouvement',
  'prix_fixe','collecte','collecte_annulee','paiement_producteur'));

-- Nombre de membres : les membres retirés ne comptent plus.
create or replace view tontines_vue as
  select g.id, g.statut, g.motif_suspension, g.cree_le,
         coalesce(gc.donnees->>'nom', g.id) as nom,
         (gc.donnees->>'montant')::numeric as montant,
         gc.donnees->>'frequence' as frequence,
         u.id as tresorier_id, u.nom as tresorier_nom, u.telephone as tresorier_telephone,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'membre_ajoute')
           - (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'membre_retire') as nb_membres,
         (select coalesce(sum(montant), 0) from cotisations_valides v where v.groupe_id = g.id) as total_cotise,
         (select count(*) from cotisations_valides v where v.groupe_id = g.id) as nb_cotisations,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'cotisation_annulee') as nb_annulations,
         (select count(*) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as nb_tours_verses,
         (select coalesce(sum((e.donnees->>'montant')::numeric), 0) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as total_verse,
         (select coalesce(sum((e.donnees->>'commission')::numeric), 0) from evenements e where e.groupe_id = g.id and e.type = 'tour_verse') as total_commissions,
         (select e.donnees from evenements e where e.groupe_id = g.id and e.type = 'commission_fixee' order by e.seq desc limit 1) as commission,
         (select max(e.recu_le) from evenements e where e.groupe_id = g.id) as derniere_activite,
         coalesce(gc.donnees->>'genre', 'tontine') as genre,
         (select coalesce(sum((c.donnees->>'poidsKg')::numeric), 0) from evenements c where c.groupe_id = g.id and c.type = 'collecte'
            and not exists (select 1 from evenements a where a.groupe_id = g.id and a.type = 'collecte_annulee' and a.donnees->>'collecteId' = c.donnees->>'collecteId')) as kg_collectes
  from groupes g
  join utilisateurs u on u.id = g.tresorier
  left join evenements gc on gc.groupe_id = g.id and gc.type = 'groupe_cree';
