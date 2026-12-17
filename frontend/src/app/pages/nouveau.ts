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
    <h1>Nouvelle tontine</h1>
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
  `,
})
export class Nouveau {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  private router = inject(Router);
  fcfa = fcfa;
  frequences = Object.entries(FREQUENCES).map(([cle, f]) => ({ cle, label: f.label }));
  nom = ''; montant: number | null = null; frequence: Frequence = 'mensuel'; debut = aujourdhui();

  creer() {
    const gid = this.service.creer(this.nom.trim(), Number(this.montant), this.frequence, this.debut);
    this.avis.montrer('Tontine créée. Ajoutez maintenant les membres.');
    this.router.navigate(['/g', gid, 'membres']);
  }
}
