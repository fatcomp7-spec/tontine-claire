import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Frequence, NouvelEvenement, etatGroupe, evenement, nouvelId } from '../domaine/tontine';
import { ApiService, messageErreur } from './api.service';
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
  /** Groupes modifiés pendant un envoi : on renvoie dès que l'envoi en cours se termine. */
  private aRelancer = new Set<string>();
  readonly derniereErreur = signal<string | null>(null);

  readonly version = this.stockage.version;

  ids() { return this.stockage.idsGroupes(); }
  journal(gid: string) { return this.stockage.journal(gid); }
  etat(gid: string) { return etatGroupe(this.stockage.journal(gid)); }
  session() { return this.stockage.session(); }
  enAttente(gid: string) { return this.stockage.enAttente(gid).length; }

  creer(nom: string, montant: number, frequence: Frequence, debut: string): string {
    const gid = nouvelId('g');
    this.ajouter(gid, { type: 'groupe_cree', nom, montant, frequence, debut });
    return gid;
  }

  /** Cycle suivant : nouveau groupe, mêmes membres dans le même ordre, même montant, même rythme et même règlement. */
  nouveauCycle(ancien: string, debut: string): string {
    const e = this.etat(ancien);
    const g = e.groupe!;
    const m = /^(.*) \(cycle (\d+)\)$/.exec(g.nom);
    const nom = m ? `${m[1]} (cycle ${Number(m[2]) + 1})` : `${g.nom} (cycle 2)`;
    const gid = this.creer(nom, g.montant, g.frequence, debut);
    for (const x of e.membres) this.ajouter(gid, { type: 'membre_ajoute', membreId: nouvelId('m'), nom: x.nom, tel: x.tel });
    const r = e.reglement;
    if (r.penalite || r.delaiGraceJours || r.texte) this.ajouter(gid, { type: 'reglement_fixe', delaiGraceJours: r.delaiGraceJours, penalite: r.penalite, texte: r.texte });
    return gid;
  }

  creerCooperative(nom: string, produits: string[]): string {
    const gid = nouvelId('g');
    this.ajouter(gid, { type: 'groupe_cree', genre: 'cooperative', nom, produits });
    return gid;
  }

  creerEpargne(nom: string, valeurPart: number, partsMax: number, fondsSocial: number, tauxPret: number): string {
    const gid = nouvelId('g');
    this.ajouter(gid, { type: 'groupe_cree', genre: 'epargne', nom, valeurPart, partsMax, fondsSocial, tauxPret });
    return gid;
  }

  ajouter(gid: string, e: NouvelEvenement) {
    this.stockage.ajouter(gid, evenement(e));
    void this.synchroniser(gid);
  }

  async synchroniser(gid: string): Promise<void> {
    if (!this.session() || !navigator.onLine) return;
    if (this.enCours.has(gid)) { this.aRelancer.add(gid); return; }
    this.enCours.add(gid);
    try {
      // 1. Envoyer ce qui manque au serveur, par paquets de 200 pour les connexions lentes.
      const attente = this.stockage.enAttente(gid);
      for (let i = 0; i < attente.length; i += 200) {
        const paquet = attente.slice(i, i + 200);
        await this.api.envoyer(gid, paquet);
        this.stockage.marquerEnvoyes(gid, paquet.map((e) => e.id));
      }
      // 2. Recevoir ce que la plateforme a ajouté (commission, changement de trésorier…).
      const recus = await this.api.lire(gid, this.stockage.serveur(gid).seq);
      if (recus.length) this.stockage.fusionnerDepuisServeur(gid, recus);
      this.derniereErreur.set(null);
    } catch (e) {
      if (e instanceof HttpErrorResponse) {
        if (e.status === 401) this.stockage.enregistrerSession(null); // session expirée ou compte suspendu
        else if (e.status === 403) this.derniereErreur.set('Cette tontine est gérée par un autre compte trésorier.');
        else if (e.status !== 0) this.derniereErreur.set(messageErreur(e)); // 423/503 maintenance, 400 événement refusé…
      }
    } finally {
      this.enCours.delete(gid);
      if (this.aRelancer.delete(gid) && this.stockage.enAttente(gid).length) void this.synchroniser(gid);
    }
  }

  async synchroniserTout() {
    for (const gid of this.ids()) await this.synchroniser(gid);
  }

  /** Après connexion : récupère les groupes du compte absents de ce téléphone, puis envoie ce qui manque. */
  async recupererDepuisServeur() {
    const distants = await this.api.mesGroupes();
    for (const g of distants) {
      if (!this.ids().includes(g.id)) this.stockage.fusionnerDepuisServeur(g.id, await this.api.lire(g.id));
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
