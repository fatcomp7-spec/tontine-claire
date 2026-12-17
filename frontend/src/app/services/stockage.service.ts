import { Injectable, signal } from '@angular/core';
import { Evenement } from '../domaine/tontine';

export interface Session { jeton: string; utilisateur: { id: string; nom: string; telephone: string } }

/**
 * Tout est gardé sur le téléphone (localStorage), pour fonctionner sans réseau.
 * Le journal d'un groupe ne fait que grandir : on ajoute à la fin, on n'efface jamais.
 */
@Injectable({ providedIn: 'root' })
export class StockageService {
  /** Change à chaque écriture : les écrans se recalculent. */
  readonly version = signal(0);

  private lire<T>(cle: string, defaut: T): T {
    try { return (JSON.parse(localStorage.getItem(cle) ?? 'null') as T) ?? defaut; } catch { return defaut; }
  }
  private ecrire(cle: string, v: unknown) {
    localStorage.setItem(cle, JSON.stringify(v));
    this.version.update((n) => n + 1);
  }

  private groupes() { return this.lire<Record<string, { journal: Evenement[] }>>('tc:groupes', {}); }

  idsGroupes(): string[] { return Object.keys(this.groupes()); }
  journal(gid: string): Evenement[] { return this.groupes()[gid]?.journal ?? []; }

  ajouter(gid: string, ev: Evenement) {
    const g = this.groupes();
    (g[gid] ??= { journal: [] }).journal.push(ev);
    this.ecrire('tc:groupes', g);
  }

  /** Groupe récupéré depuis le serveur (nouveau téléphone) : déjà entièrement envoyé. */
  importerDepuisServeur(gid: string, journal: Evenement[]) {
    const g = this.groupes();
    if (g[gid]) return;
    g[gid] = { journal };
    this.ecrire('tc:groupes', g);
    this.marquerEnvoyes(gid, journal.length);
  }

  envoyes(gid: string): number { return this.lire<Record<string, number>>('tc:envoyes', {})[gid] ?? 0; }
  marquerEnvoyes(gid: string, n: number) {
    const e = this.lire<Record<string, number>>('tc:envoyes', {});
    e[gid] = n;
    this.ecrire('tc:envoyes', e);
  }

  session(): Session | null { return this.lire<Session | null>('tc:session', null); }
  enregistrerSession(s: Session | null) { s ? this.ecrire('tc:session', s) : (localStorage.removeItem('tc:session'), this.version.update((n) => n + 1)); }

  jetonLien(gid: string): string | null { return this.lire<Record<string, string>>('tc:liens', {})[gid] ?? null; }
  garderJetonLien(gid: string, jeton: string) {
    const l = this.lire<Record<string, string>>('tc:liens', {});
    l[gid] = jeton;
    this.ecrire('tc:liens', l);
  }

  /** Copie d'un groupe consulté par un membre, pour le revoir sans réseau. */
  vue(gid: string, jeton: string) { return this.lire<{ journal: Evenement[]; le: string } | null>(`tc:vue:${gid}:${jeton}`, null); }
  garderVue(gid: string, jeton: string, journal: Evenement[]) { this.ecrire(`tc:vue:${gid}:${jeton}`, { journal, le: new Date().toISOString() }); }

  exporter(): string {
    return JSON.stringify({ groupes: this.groupes() }, null, 2);
  }
  importer(texte: string) {
    const d = JSON.parse(texte);
    if (!d || typeof d.groupes !== 'object') throw new Error('Fichier non reconnu');
    this.ecrire('tc:groupes', d.groupes);
  }
}
