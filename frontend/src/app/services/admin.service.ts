import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { StockageService } from './stockage.service';

// Les lignes renvoyées par l'administration sont des objets simples (colonnes SQL en camelCase).
export type Ligne = any;

/** Appels à l'API d'administration. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);
  private stockage = inject(StockageService);
  private base = '/api/admin';

  get<T = any>(chemin: string, params: Record<string, string> = {}) {
    return firstValueFrom(this.http.get<T>(this.base + chemin, { params }));
  }
  post<T = any>(chemin: string, corps: unknown = {}) {
    return firstValueFrom(this.http.post<T>(this.base + chemin, corps));
  }
  put<T = any>(chemin: string, corps: unknown) {
    return firstValueFrom(this.http.put<T>(this.base + chemin, corps));
  }

  estSuperAdmin() { return this.stockage.session()?.utilisateur.role === 'super_admin'; }

  /** Télécharge un export (CSV ou JSON) avec le jeton de connexion. */
  async telecharger(chemin: string, nomFichier: string) {
    const blob = await firstValueFrom(this.http.get(this.base + chemin, { responseType: 'blob' }));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomFichier;
    a.click();
  }
}

/** Seuls les comptes « admin » et « super_admin » entrent dans l'espace d'administration. */
export const adminGuard: CanActivateFn = () => {
  const role = inject(StockageService).session()?.utilisateur.role;
  return role === 'admin' || role === 'super_admin' ? true : inject(Router).parseUrl('/compte');
};
