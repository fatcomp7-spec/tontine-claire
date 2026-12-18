import { Routes } from '@angular/router';
import { Accueil } from './pages/accueil';
import { Compte } from './pages/compte';
import { Cotiser } from './pages/cotiser';
import { GroupePage } from './pages/groupe';
import { Journal } from './pages/journal';
import { Membres } from './pages/membres';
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

export const routes: Routes = [
  { path: '', component: Accueil },
  { path: 'compte', component: Compte },
  { path: 'compte/pin', component: ChangerPin },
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
  { path: 'nouveau', component: Nouveau },
  { path: 'g/:gid', component: GroupePage },
  { path: 'g/:gid/membres', component: Membres },
  { path: 'g/:gid/cotiser', component: Cotiser },
  { path: 'g/:gid/tours', component: Tours },
  { path: 'g/:gid/journal', component: Journal },
  { path: 'g/:gid/m/:mid', component: Releve },
  { path: 'g/:gid/reglement', component: Reglement },
  { path: 'g/:gid/retards', component: Retards },
  { path: 'g/:gid/caisse', component: Caisse },
  { path: 'g/:gid/recu/:cid', component: Recu },
  { path: 'rapport/:gid', loadComponent: () => import('./pages/rapport').then((m) => m.Rapport) },
  { path: 'reunions/:gid', loadComponent: () => import('./pages/reunions').then((m) => m.Reunions) },
  { path: 'controle/:gid', loadComponent: () => import('./pages/controle').then((m) => m.Controle) },
  { path: 'e/:gid', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpTableau) },
  { path: 'e/:gid/reunion', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpReunion) },
  { path: 'e/:gid/membres', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpMembres) },
  { path: 'e/:gid/prets', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpPrets) },
  { path: 'e/:gid/social', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpSocial) },
  { path: 'e/:gid/partage', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpPartage) },
  { path: 'e/:gid/journal', loadComponent: () => import('./pages/epargne/epargne').then((m) => m.EpJournal) },
  { path: 'c/:gid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopTableau) },
  { path: 'c/:gid/collecte', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopCollecte) },
  { path: 'c/:gid/bon/:cid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopBon) },
  { path: 'c/:gid/producteurs', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopProducteurs) },
  { path: 'c/:gid/p/:pid', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopProducteur) },
  { path: 'c/:gid/prix', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopPrix) },
  { path: 'c/:gid/journal', loadComponent: () => import('./pages/coop/coop').then((m) => m.CoopJournal) },
  { path: 'voir/:gid/:jeton', component: Vue },
  { path: '**', redirectTo: '' },
];
