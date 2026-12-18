-- Contrôle de caisse : argent compté comparé à l'attendu, inscrit dans le journal.
alter table evenements drop constraint evenements_type_check;
alter table evenements add constraint evenements_type_check check (type in (
  'groupe_cree','membre_ajoute','ordre_modifie','cotisation','cotisation_annulee','tour_verse',
  'commission_fixee','tresorier_change',
  'reglement_fixe','penalite_payee','pret_accorde','remboursement','caisse_mouvement',
  'prix_fixe','collecte','collecte_annulee','paiement_producteur',
  'reunion','achat_parts','fonds_social','aide_sociale','amende','partage',
  'controle_caisse'));
