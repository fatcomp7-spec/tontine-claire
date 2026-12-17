import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { dateFr, libelle } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-journal',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Historique</h1>
    <p class="discret">Tout ce qui a été fait dans cette tontine, du plus récent au plus ancien. Rien ne peut être effacé.</p>
    <div class="carte"><ul class="liste journal">
      @for (l of lignes(); track l.id) {
        <li>
          <span class="discret">{{ l.quand }}</span>
          <span [class.barree]="l.annulee">{{ l.texte }}</span>
          @if (l.annulable) {
            @if (annulation() === l.cotisationId) {
              <form (ngSubmit)="annuler(l.cotisationId!)" class="plein">
                <label for="motif">Pourquoi annuler ? (visible par tous)</label>
                <input id="motif" name="motif" [(ngModel)]="motif" required>
                <button type="submit" class="danger" [disabled]="!motif.trim()">Confirmer l'annulation</button>
                <button type="button" class="secondaire" (click)="annulation.set(null)">Garder</button>
              </form>
            } @else {
              <button class="danger petit" (click)="annulation.set(l.cotisationId!); motif = ''">Annuler cette cotisation</button>
            }
          }
        </li>
      }
    </ul></div>
  `,
})
export class Journal {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  annulation = signal<string | null>(null);
  motif = '';

  lignes = computed(() => {
    this.service.version();
    const journal = this.service.journal(this.gid());
    const etat = this.service.etat(this.gid());
    const nom = (id: string) => etat.membres.find((m) => m.id === id)?.nom ?? '?';
    return [...journal].reverse().map((e) => {
      const c = e.type === 'cotisation' ? etat.cotisations.find((x) => x.id === e.cotisationId) : undefined;
      return { id: e.id, quand: `${dateFr(e.date)} ${e.date.slice(11, 16)}`, texte: libelle(e, nom),
        annulee: !!c?.annulee, annulable: !!c && !c.annulee, cotisationId: c?.id };
    });
  });

  annuler(cotisationId: string) {
    this.service.ajouter(this.gid(), { type: 'cotisation_annulee', cotisationId, motif: this.motif.trim() });
    this.avis.montrer('Cotisation annulée. L\'annulation reste visible.');
    this.annulation.set(null);
  }
}
