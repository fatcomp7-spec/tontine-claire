import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { FREQUENCES, Frequence, aujourdhui, fcfa } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-nouveau',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" routerLink="/">← Retour</a>
    <h1>Nouveau groupe</h1>
    <fieldset class="type-groupe"><legend>Quel type de groupe ?</legend>
    <div class="choix">
      <label><input type="radio" name="genre" value="tontine" [(ngModel)]="genre"> <span aria-hidden="true">🤝</span> Tontine</label>
      <label><input type="radio" name="genre" value="cooperative" [(ngModel)]="genre"> <span aria-hidden="true">🌾</span> Coopérative agricole</label>
      <label><input type="radio" name="genre" value="epargne" [(ngModel)]="genre"> <span aria-hidden="true">💰</span> Groupe d'épargne (AVEC)</label>
    </div></fieldset>
    @if (genre === 'epargne') {
      <form class="carte" (ngSubmit)="creerEpargne()">
        <label for="enom">Nom du groupe</label><input id="enom" name="enom" [(ngModel)]="nom" required placeholder="Ex. : AVEC Wend Panga de Pissy">
        <label for="vp">Valeur d'une part (F CFA)</label><input id="vp" name="vp" type="number" inputmode="numeric" [(ngModel)]="valeurPart">
        <label for="pm">Parts au plus par réunion</label><input id="pm" name="pm" type="number" inputmode="numeric" min="1" max="10" [(ngModel)]="partsMax">
        <label for="fs">Fonds social par réunion (F CFA, 0 = aucun)</label><input id="fs" name="fs" type="number" inputmode="numeric" [(ngModel)]="fondsSocial">
        <label for="tp">Intérêt des prêts (% pour la durée du prêt)</label><input id="tp" name="tp" type="number" inputmode="decimal" [(ngModel)]="tauxPret">
        <button type="submit" [disabled]="!nom.trim() || !(valeurPart > 0) || !(partsMax >= 1)">Créer le groupe d'épargne</button>
      </form>
    } @else if (genre === 'cooperative') {
      <form class="carte" (ngSubmit)="creerCoop()">
        <label for="cnom">Nom de la coopérative</label>
        <input id="cnom" name="cnom" [(ngModel)]="nom" required placeholder="Ex. : Coopérative des producteurs de sésame de Koudougou">
        <label for="produits">Produits collectés (séparés par des virgules)</label>
        <input id="produits" name="produits" [(ngModel)]="produits" placeholder="Sésame, Karité, Maïs">
        <button type="submit" [disabled]="!nom.trim() || !listeProduits().length">Créer la coopérative</button>
      </form>
    } @else {
    <form class="carte" (ngSubmit)="creer()" #f="ngForm">
      <label for="nom">Nom du groupe</label>
      <input id="nom" name="nom" [(ngModel)]="nom" required placeholder="Ex. : Tontine des femmes de Tanghin">
      <label for="montant">Cotisation par personne (F CFA)</label>
      <input id="montant" name="montant" type="number" inputmode="numeric" min="1" [(ngModel)]="montant" required placeholder="5000" aria-describedby="montant-lu">
      <div id="montant-lu" class="montant-lu">{{ montant ? fcfa(montant) + ' par personne' : '' }}</div>
      <fieldset><legend>Fréquence</legend>
      <div class="choix">
        @for (f of frequences; track f.cle) {
          <label><input type="radio" name="freq" [value]="f.cle" [(ngModel)]="frequence"> {{ f.label }}</label>
        }
      </div></fieldset>
      <label for="debut">Date du premier tour</label>
      <input id="debut" name="debut" type="date" [(ngModel)]="debut" required>
      <button type="submit" [disabled]="f.invalid">Créer la tontine</button>
    </form>
    }
  `,
})
export class Nouveau {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  private router = inject(Router);
  fcfa = fcfa;
  frequences = Object.entries(FREQUENCES).map(([cle, f]) => ({ cle, label: f.label }));
  genre: 'tontine' | 'cooperative' | 'epargne' = 'tontine'; produits = '';
  valeurPart = 500; partsMax = 5; fondsSocial = 100; tauxPret = 10;
  creerEpargne() {
    const gid = this.service.creerEpargne(this.nom.trim(), Number(this.valeurPart), Number(this.partsMax), Number(this.fondsSocial) || 0, Number(this.tauxPret) || 0);
    this.router.navigate(['/e', gid, 'membres']);
  }
  listeProduits() { return [...new Set(this.produits.split(',').map((p) => p.trim()).filter(Boolean))]; }
  creerCoop() {
    const gid = this.service.creerCooperative(this.nom.trim(), this.listeProduits());
    this.avis.montrer('Coopérative créée. Ajoutez maintenant les producteurs.');
    this.router.navigate(['/c', gid, 'producteurs']);
  }
  nom = ''; montant: number | null = null; frequence: Frequence = 'mensuel'; debut = aujourdhui();

  creer() {
    const gid = this.service.creer(this.nom.trim(), Number(this.montant), this.frequence, this.debut);
    this.avis.montrer('Tontine créée. Ajoutez maintenant les membres.');
    this.router.navigate(['/g', gid, 'membres']);
  }
}
