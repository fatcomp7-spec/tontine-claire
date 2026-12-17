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

export const routes: Routes = [
  { path: '', component: Accueil },
  { path: 'compte', component: Compte },
  { path: 'nouveau', component: Nouveau },
  { path: 'g/:gid', component: GroupePage },
  { path: 'g/:gid/membres', component: Membres },
  { path: 'g/:gid/cotiser', component: Cotiser },
  { path: 'g/:gid/tours', component: Tours },
  { path: 'g/:gid/journal', component: Journal },
  { path: 'g/:gid/m/:mid', component: Releve },
  { path: 'voir/:gid/:jeton', component: Vue },
  { path: '**', redirectTo: '' },
];
