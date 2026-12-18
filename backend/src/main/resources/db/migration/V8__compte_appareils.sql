-- Gestion du compte : nom lisible des téléphones vérifiés, et « déconnecter tous les téléphones ».
alter table appareils add column nom text not null default 'Appareil inconnu';
-- Les jetons de connexion émis avant cette date sont refusés (null : tous valables).
alter table utilisateurs add column jetons_valides_depuis timestamptz;
