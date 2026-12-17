import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Frequence, NouvelEvenement, etatGroupe, evenement, nouvelId } from '../domaine/tontine';
import { ApiService } from './api.service';
import { StockageService } from './stockage.service';

/**
 * Point d'entrée des écrans : lire et écrire dans les groupes.
 * Écrit d'abord sur le téléphone, puis envoie au serveur dès que possible (boîte d'envoi).
 */
@Injectable({ providedIn: 'root' })
export class GroupesService {
  private stockage = inject(StockageService);
  private api = inject(ApiService);
  private enCours = new Set<string>();
  readonly derniereErreur = signal<string | null>(null);

  readonly version = this.stockage.version;

  ids() { return this.stockage.idsGroupes(); }
  journal(gid: string) { return this.stockage.journal(gid); }
  etat(gid: string) { return etatGroupe(this.stockage.journal(gid)); }
  session() { return this.stockage.session(); }
  enAttente(gid: string) { return this.stockage.journal(gid).length - this.stockage.envoyes(gid); }

  creer(nom: string, montant: number, frequence: Frequence, debut: string): string {
    const gid = nouvelId('g');
    this.ajouter(gid, { type: 'groupe_cree', nom, montant, frequence, debut });
    return gid;
  }

  ajouter(gid: string, e: NouvelEvenement) {
    this.stockage.ajouter(gid, evenement(e));
    void this.synchroniser(gid);
  }

  async synchroniser(gid: string): Promise<void> {
    if (!this.session() || this.enCours.has(gid) || !navigator.onLine) return;
    const deja = this.stockage.envoyes(gid);
    const journal = this.stockage.journal(gid);
    if (deja >= journal.length) return;
    this.enCours.add(gid);
    try {
      // Par paquets de 200 pour les connexions lentes.
      for (let i = deja; i < journal.length; i += 200) {
        await this.api.envoyer(gid, journal.slice(i, i + 200));
        this.stockage.marquerEnvoyes(gid, Math.min(i + 200, journal.length));
      }
      this.derniereErreur.set(null);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) this.stockage.enregistrerSession(null); // session expirée
      if (e instanceof HttpErrorResponse && e.status === 403) this.derniereErreur.set('Ce groupe appartient à un autre compte trésorier.');
    } finally {
      this.enCours.delete(gid);
    }
  }

  async synchroniserTout() {
    for (const gid of this.ids()) await this.synchroniser(gid);
  }

  /** Après connexion : récupère les groupes du compte absents de ce téléphone, puis envoie ce qui manque. */
  async recupererDepuisServeur() {
    const distants = await this.api.mesGroupes();
    for (const g of distants) {
      if (!this.ids().includes(g.id)) this.stockage.importerDepuisServeur(g.id, await this.api.lire(g.id));
    }
    await this.synchroniserTout();
  }

  async lienConsultation(gid: string, renouveler = false): Promise<string> {
    await this.synchroniser(gid);
    let jeton = renouveler ? null : this.stockage.jetonLien(gid);
    if (!jeton) {
      jeton = (renouveler ? await this.api.renouvelerLien(gid) : await this.api.lien(gid)).jeton;
      this.stockage.garderJetonLien(gid, jeton);
    }
    return `${location.origin}${location.pathname}#/voir/${gid}/${jeton}`;
  }
}
