import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Evenement } from '../domaine/tontine';
import { Session } from './stockage.service';

/** Format du serveur : les champs propres à chaque type sont rangés dans « donnees ». */
export interface LigneServeur { id: string; type: string; date: string; donnees: Record<string, unknown>; seq?: number }

export function versServeur(ev: Evenement): LigneServeur {
  const { id, type, date, ...donnees } = ev as Evenement & Record<string, unknown>;
  return { id, type, date, donnees };
}
export function depuisServeur(l: LigneServeur): Evenement {
  return { ...l.donnees, id: l.id, type: l.type, date: new Date(l.date).toISOString() } as Evenement;
}

/** Message d'erreur à montrer à l'utilisateur. */
export function messageErreur(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'Pas de réseau. Réessayez plus tard.';
    return (e.error && (e.error.message as string)) || `Erreur du serveur (${e.status}).`;
  }
  return 'Erreur inattendue.';
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = '/api';

  inscription(nom: string, telephone: string, pin: string) {
    return firstValueFrom(this.http.post<Session>(`${this.base}/auth/inscription`, { nom, telephone, pin }));
  }
  connexion(telephone: string, pin: string) {
    return firstValueFrom(this.http.post<Session>(`${this.base}/auth/connexion`, { telephone, pin }));
  }
  mesGroupes() {
    return firstValueFrom(this.http.get<{ id: string; nom: string; nbEvenements: number }[]>(`${this.base}/groupes`));
  }
  envoyer(gid: string, evenements: Evenement[]) {
    return firstValueFrom(this.http.post<{ ajoutes: number }>(`${this.base}/groupes/${gid}/evenements`, evenements.map(versServeur)));
  }
  async lire(gid: string, apresSeq = 0) {
    const l = await firstValueFrom(this.http.get<LigneServeur[]>(`${this.base}/groupes/${gid}/evenements`, { params: { apresSeq } }));
    return l.map((x) => ({ ev: depuisServeur(x), seq: x.seq ?? 0 }));
  }
  changerPin(pin: string) {
    return firstValueFrom(this.http.post<{ message: string }>(`${this.base}/compte/pin`, { pin }));
  }
  infos() {
    return firstValueFrom(this.http.get<{ annonce: string; maintenance: boolean }>(`${this.base}/public/infos`));
  }
  lien(gid: string) {
    return firstValueFrom(this.http.get<{ jeton: string }>(`${this.base}/groupes/${gid}/lien`));
  }
  renouvelerLien(gid: string) {
    return firstValueFrom(this.http.post<{ jeton: string }>(`${this.base}/groupes/${gid}/lien/renouveler`, {}));
  }
  async consulter(gid: string, jeton: string) {
    const l = await firstValueFrom(this.http.get<LigneServeur[]>(`${this.base}/public/groupes/${gid}/evenements`, { params: { jeton } }));
    return l.map(depuisServeur);
  }
}
