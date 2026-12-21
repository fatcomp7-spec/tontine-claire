import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Evenement, fusionnerJournaux } from '../domaine/tontine';

/** Un compte est obligatoire pour créer un groupe : sans session, on passe d'abord par la page de connexion. */
export const compteGuard: CanActivateFn = (_r, etat) =>
  inject(StockageService).session() ? true : inject(Router).createUrlTree(['/compte'], { queryParams: { suite: etat.url } });

export interface Session { jeton: string; utilisateur: { id: string; nom: string; telephone: string; role: 'tresorier' | 'admin' | 'super_admin'; doitChangerPin: boolean } }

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

  /** Ce que le serveur a déjà : identifiants des événements et dernier numéro reçu. */
  serveur(gid: string): { ids: string[]; seq: number } {
    return this.lire<Record<string, { ids: string[]; seq: number }>>('tc:serveur', {})[gid] ?? { ids: [], seq: 0 };
  }
  private ecrireServeur(gid: string, v: { ids: string[]; seq: number }) {
    const t = this.lire<Record<string, { ids: string[]; seq: number }>>('tc:serveur', {});
    t[gid] = v;
    this.ecrire('tc:serveur', t);
  }
  /** Événements écrits sur ce téléphone et pas encore reçus par le serveur. */
  enAttente(gid: string): Evenement[] {
    const connus = new Set(this.serveur(gid).ids);
    return this.journal(gid).filter((e) => !connus.has(e.id));
  }
  marquerEnvoyes(gid: string, ids: string[]) {
    const s = this.serveur(gid);
    this.ecrireServeur(gid, { ids: [...new Set([...s.ids, ...ids])], seq: s.seq });
  }
  /** Ajoute les événements venus du serveur (commission fixée, autre téléphone…) absents d'ici. */
  fusionnerDepuisServeur(gid: string, recus: { ev: Evenement; seq: number }[]) {
    const g = this.groupes();
    const journal = (g[gid] ??= { journal: [] }).journal;
    const locaux = new Set(journal.map((e) => e.id));
    for (const { ev } of recus) if (!locaux.has(ev.id)) journal.push(ev);
    this.ecrire('tc:groupes', g);
    const s = this.serveur(gid);
    this.ecrireServeur(gid, { ids: [...new Set([...s.ids, ...recus.map((r) => r.ev.id)])], seq: Math.max(s.seq, ...recus.map((r) => r.seq)) });
  }

  session(): Session | null { return this.lire<Session | null>('tc:session', null); }
  enregistrerSession(s: Session | null) { s ? this.ecrire('tc:session', s) : (localStorage.removeItem('tc:session'), this.version.update((n) => n + 1)); }

  /** Jeton remis par le serveur quand ce téléphone a été vérifié par SMS : gardé même après déconnexion. */
  appareil(): string | null { return this.lire<string | null>('tc:appareil', null); }
  garderAppareil(jeton: string) { this.ecrire('tc:appareil', jeton); }

  jetonLien(gid: string): string | null { return this.lire<Record<string, string>>('tc:liens', {})[gid] ?? null; }
  garderJetonLien(gid: string, jeton: string) {
    const l = this.lire<Record<string, string>>('tc:liens', {});
    l[gid] = jeton;
    this.ecrire('tc:liens', l);
  }

  /** Copie d'un groupe consulté par un membre, pour le revoir sans réseau. */
  vue(gid: string, jeton: string) { return this.lire<{ journal: Evenement[]; le: string } | null>(`tc:vue:${gid}:${jeton}`, null); }
  garderVue(gid: string, jeton: string, journal: Evenement[]) { this.ecrire(`tc:vue:${gid}:${jeton}`, { journal, le: new Date().toISOString() }); }

  infos(): { annonce: string; maintenance: boolean } { return this.lire('tc:infos', { annonce: '', maintenance: false }); }
  garderInfos(i: { annonce: string; maintenance: boolean }) { this.ecrire('tc:infos', i); }

  exporter(): string {
    return JSON.stringify({ groupes: this.groupes() }, null, 2);
  }
  /**
   * Restaure une copie de sécurité sans rien effacer : les événements déjà sur ce téléphone restent,
   * et les groupes ou événements manquants du fichier sont ajoutés (sans doublon, dans l'ordre des dates).
   */
  importer(texte: string) {
    let d: unknown;
    try { d = JSON.parse(texte); } catch { throw new Error('Fichier non reconnu'); }
    const source = d as { groupes?: unknown } | null;
    if (!source || typeof source !== 'object' || !source.groupes || typeof source.groupes !== 'object' || Array.isArray(source.groupes))
      throw new Error('Fichier non reconnu');
    const locaux = this.groupes();
    for (const [gid, valeur] of Object.entries(source.groupes as Record<string, unknown>)) {
      const journal = (valeur as { journal?: unknown } | null)?.journal;
      if (!Array.isArray(journal) || !journal.every((e) =>
        e && typeof e === 'object' && typeof (e as { id?: unknown }).id === 'string'
        && typeof (e as { type?: unknown }).type === 'string' && typeof (e as { date?: unknown }).date === 'string'))
        throw new Error('Fichier non reconnu');
      const existant = locaux[gid]?.journal ?? [];
      locaux[gid] = { journal: fusionnerJournaux(existant, journal as Evenement[]) };
    }
    this.ecrire('tc:groupes', locaux);
  }
}
