import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { dateFr, fcfa, telAffiche, texteCommission, RegleCommission } from '../../domaine/tontine';

/** Menu commun de l'espace d'administration. */
@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="admin-nav">
      <a routerLink="/admin" routerLinkActive="actif" [routerLinkActiveOptions]="{ exact: true }">📊 Tableau de bord</a>
      <a routerLink="/admin/tontines" routerLinkActive="actif">🤝 Tontines</a>
      <a routerLink="/admin/utilisateurs" routerLinkActive="actif">👤 Comptes</a>
      <a routerLink="/admin/commissions" routerLinkActive="actif">💸 Commissions</a>
      <a routerLink="/admin/controles" routerLinkActive="actif">🚨 Contrôles</a>
      <a routerLink="/admin/audit" routerLinkActive="actif">📜 Audit</a>
      <a routerLink="/admin/parametres" routerLinkActive="actif">⚙️ Paramètres</a>
      <a routerLink="/">← Application</a>
    </nav>
  `,
})
export class AdminNav {}

export const F = (n: unknown) => fcfa(Number(n ?? 0));
export const D = (iso: unknown) => (iso ? dateFr(String(iso)) : '—');
export const DH = (iso: unknown) => (iso ? `${dateFr(String(iso))} ${String(iso).slice(11, 16)}` : '—');
export const C = (c: unknown) => (c ? texteCommission(c as RegleCommission) : 'Aucune commission');
/** Numéro lisible : « +226 70 00 00 01 ». */
export const T = (tel: unknown) => telAffiche(String(tel ?? ''));
/** Nombre et mot accordé : N(1, 'membre') → « 1 membre », N(2, 'membre') → « 2 membres ». */
export const N = (n: unknown, mot: string, pluriel = mot + 's') => `${Number(n ?? 0)} ${Number(n ?? 0) > 1 ? pluriel : mot}`;
export const ROLES: Record<string, string> = { tresorier: 'Trésorier', admin: 'Admin (support)', super_admin: 'Super admin' };
