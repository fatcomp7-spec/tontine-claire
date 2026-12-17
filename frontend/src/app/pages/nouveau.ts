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
    </div></fieldset>
    @if (genre === 'cooperative') {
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
  genre: 'tontine' | 'cooperative' = 'tontine'; produits = '';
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
