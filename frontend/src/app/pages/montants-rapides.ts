import { Component, input, output } from '@angular/core';
import { fcfa } from '../domaine/tontine';

/** Boutons de montants courants : un toucher au lieu de taper des zéros. */
@Component({
  selector: 'app-montants-rapides',
  template: `
    <div class="montants-rapides" role="group" aria-label="Montants rapides">
      @for (m of liste(); track m) { <button type="button" (click)="choisi.emit(m)">{{ fcfa(m) }}</button> }
    </div>
  `,
})
export class MontantsRapides {
  /** Montants proposés (le montant habituel du groupe en premier, s'il y en a un). */
  montants = input<number[]>([1000, 2500, 5000, 10000, 25000]);
  habituel = input<number | null>(null);
  choisi = output<number>();
  fcfa = fcfa;
  liste() { const h = this.habituel(); return [...new Set([...(h ? [h] : []), ...this.montants()])].slice(0, 6); }
}
