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
import { Rapport } from './pages/rapport';
import { Reunions } from './pages/reunions';
import { EpJournal, EpMembres, EpPartage, EpPrets, EpReunion, EpSocial, EpTableau } from './pages/epargne/epargne';
import { CoopBon, CoopCollecte, CoopJournal, CoopPrix, CoopProducteur, CoopProducteurs, CoopTableau } from './pages/coop/coop';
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
  { path: 'rapport/:gid', component: Rapport },
  { path: 'reunions/:gid', component: Reunions },
  { path: 'e/:gid', component: EpTableau },
  { path: 'e/:gid/reunion', component: EpReunion },
  { path: 'e/:gid/membres', component: EpMembres },
  { path: 'e/:gid/prets', component: EpPrets },
  { path: 'e/:gid/social', component: EpSocial },
  { path: 'e/:gid/partage', component: EpPartage },
  { path: 'e/:gid/journal', component: EpJournal },
  { path: 'c/:gid', component: CoopTableau },
  { path: 'c/:gid/collecte', component: CoopCollecte },
  { path: 'c/:gid/bon/:cid', component: CoopBon },
  { path: 'c/:gid/producteurs', component: CoopProducteurs },
  { path: 'c/:gid/p/:pid', component: CoopProducteur },
  { path: 'c/:gid/prix', component: CoopPrix },
  { path: 'c/:gid/journal', component: CoopJournal },
  { path: 'voir/:gid/:jeton', component: Vue },
  { path: '**', redirectTo: '' },
];
