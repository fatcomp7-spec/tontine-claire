-- Coopérative : avances aux producteurs, ventes groupées, objectifs de collecte, campagnes.
alter table evenements drop constraint evenements_type_check;
alter table evenements add constraint evenements_type_check check (type in (
  'groupe_cree','membre_ajoute','membre_modifie','membre_retire','ordre_modifie','tours_echanges',
  'cotisation','cotisation_annulee','tour_verse',
  'commission_fixee','tresorier_change',
  'reglement_fixe','penalite_payee','pret_accorde','remboursement','caisse_mouvement',
  'prix_fixe','collecte','collecte_annulee','paiement_producteur',
  'avance_producteur','vente','objectif_fixe','campagne_ouverte'));
