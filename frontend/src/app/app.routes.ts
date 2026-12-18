import { Routes } from '@angular/router';
import { Accueil } from './pages/accueil';
import { GroupePage } from './pages/groupe';
import { Nouveau } from './pages/nouveau';
import { Releve } from './pages/releve';
import { Tours } from './pages/tours';
import { Vue } from './pages/vue';
import { Reglement } from './pages/reglement';
import { Retards } from './pages/retards';
import { Caisse } from './pages/caisse';
import { Recu } from './pages/recu';
import { ChangerPin } from './pages/changer-pin';
import { adminGuard } from './services/admin.service';
import { compteGuard } from './services/stockage.service';

export const routes: Routes = [
  { path: '', component: Accueil },
  { path: 'reglages', loadComponent: () => import('./pages/reglages').then((m) => m.Reglages) },
  { path: 'aide', loadComponent: () => import('./pages/aide').then((m) => m.Aide) },
  { path: 'compte', loadComponent: () => import('./pages/compte').then((m) => m.Compte) },
  { path: 'compte/pin', loadComponent: () => import('./pages/changer-pin').then((m) => m.ChangerPin) },
  {
    // Chargé seulement pour les administrateurs : l'application des membres reste légère.
    path: 'admin',
    canActivate: [adminGuard],
    children: [
      { path: '', loadComponent: () => import('./pages/admin/tableau-de-bord').then((m) => m.AdminTableauDeBord) },
      { path: 'utilisateurs', loadComponent: () => import('./pages/admin/utilisateurs').then((m) => m.AdminUtilisateurs) },
      { path: 'utilisateurs/:id', loadComponent: () => import('./pages/admin/utilisateurs').then((m) => m.AdminUtilisateur) },
      { path: 'tontines', loadComponent: () => import('./pages/admin/tontines').then((m) => m.AdminTontines) },
      { path: 'tontines/:id', loadComponent: () => import('./pages/admin/tontines').then((m) => m.AdminTontine) },
      { path: 'commissions', loadComponent: () => import('./pages/admin/autres').then((m) => m.AdminCommissions) },
      { path: 'controles', loadComponent: () => import('./pages/admin/autres').then((m) => m.AdminControles) },
      { path: 'audit', loadComponent: () => import('./pages/admin/autres').then((m) => m.AdminAudit) },
      { path: 'parametres', loadComponent: () => import('./pages/admin/autres').then((m) => m.AdminParametres) },
    ],
  },
  { path: 'nouveau', component: Nouveau, canActivate: [compteGuard] },
  { path: 'g/:gid', component: GroupePage },
  { path: 'g/:gid/membres', loadComponent: () => import('./pages/membres').then((m) => m.Membres) },
  { path: 'g/:gid/cotiser', loadComponent: () => import('./pages/cotiser').then((m) => m.Cotiser) },
  { path: 'g/:gid/tours', loadComponent: () => import('./pages/tours').then((m) => m.Tours) },
  { path: 'g/:gid/journal', loadComponent: () => import('./pages/journal').then((m) => m.Journal) },
  { path: 'g/:gid/m/:mid', loadComponent: () => import('./pages/releve').then((m) => m.Releve) },
  { path: 'g/:gid/reglement', loadComponent: () => import('./pages/reglement').then((m) => m.Reglement) },
  { path: 'g/:gid/retards', loadComponent: () => import('./pages/retards').then((m) => m.Retards) },
  { path: 'g/:gid/caisse', loadComponent: () => import('./pages/caisse').then((m) => m.Caisse) },
  { path: 'g/:gid/stats', loadComponent: () => import('./pages/stats').then((m) => m.Stats) },
  { path: 'g/:gid/bilan', loadComponent: () => import('./pages/documents').then((m) => m.BilanPage) },
  { path: 'g/:gid/attestation/:tour', loadComponent: () => import('./pages/documents').then((m) => m.AttestationPage) },
  { path: 'g/:gid/m/:mid/annuel', loadComponent: () => import('./pages/documents').then((m) => m.ReleveAnnuelPage) },
  { path: 'g/:gid/recu/:cid', loadComponent: () => import('./pages/recu').then((m) => m.Recu) },
  { path: 'voir/:gid/:jeton', loadComponent: () => import('./pages/vue').then((m) => m.Vue) },
  { path: 'rapport/:gid', loadComponent: () => import('./pages/rapport').then((m) => m.Rapport) },
  { path: 'reunions/:gid', loadComponent: () => import('./pages/reunions').then((m) => m.Reunions) },
  { path: 'controle/:gid', loadComponent: () => import('./pages/controle').then((m) => m.Controle) },
  // Groupe d'épargne (AVEC) : chargé seulement quand on ouvre un groupe d'épargne.
  { path: 'e/:gid', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpTableau) },
  { path: 'e/:gid/reunion', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpReunion) },
  { path: 'e/:gid/membres', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpMembres) },
  { path: 'e/:gid/prets', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpPrets) },
  { path: 'e/:gid/social', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpSocial) },
  { path: 'e/:gid/partage', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpPartage) },
  { path: 'e/:gid/journal', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpJournal) },
  // Coopérative agricole : chargée seulement quand on ouvre une coopérative.
  { path: 'c/:gid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopTableau) },
  { path: 'c/:gid/collecte', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopCollecte) },
  { path: 'c/:gid/bon/:cid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopBon) },
  { path: 'c/:gid/producteurs', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopProducteurs) },
  { path: 'c/:gid/p/:pid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopProducteur) },
  { path: 'c/:gid/prix', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopPrix) },
  { path: 'c/:gid/ventes', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopVentes) },
  { path: 'c/:gid/villages', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopVillages) },
  { path: 'c/:gid/campagne', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopCampagne) },
  { path: 'c/:gid/paiement/:ppid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopBonPaiement) },
  { path: 'c/:gid/journal', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopJournal) },
  { path: '**', redirectTo: '' },
];
