import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MODES, Mode, calendrier, dateFr, nouvelId, tourEnCours, verifierCotisation } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-cotiser',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Enregistrer une cotisation</h1>
    @if (!etat().membres.length) {
      <p>Ajoutez d'abord des membres. <a [routerLink]="['/g', gid(), 'membres']">Membres</a></p>
    } @else {
      <form class="carte" (ngSubmit)="enregistrer()">
        <label for="tour">Tour</label>
        <select id="tour" name="tour" [(ngModel)]="tour">
          @for (t of cal(); track t.numero) { <option [ngValue]="t.numero">Tour {{ t.numero }} · {{ dateFr(t.date) }} · {{ t.beneficiaire.nom }}</option> }
        </select>
        <label for="membre">Qui a payé ?</label>
        <select id="membre" name="membre" [(ngModel)]="membreId">
          @for (m of etat().membres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
        </select>
        <label for="montant">Montant (F CFA)</label>
        <input id="montant" name="montant" type="number" inputmode="numeric" [(ngModel)]="montant">
        <label>Comment ?</label>
        <div class="choix">
          @for (m of modes; track m.cle) { <label><input type="radio" name="mode" [value]="m.cle" [(ngModel)]="mode"> {{ m.label }}</label> }
        </div>
        @if (mode !== 'especes') {
          <label for="ref">Référence de la transaction (dans le SMS reçu)</label>
          <input id="ref" name="ref" [(ngModel)]="ref" autocomplete="off" placeholder="Ex. : PP241217.1530.A12345">
        }
        @if (erreurs().length) { <div class="erreurs">@for (e of erreurs(); track e) { <div>{{ e }}</div> }</div> }
        <button type="submit">✅ Enregistrer</button>
      </form>
      <p class="discret">Une cotisation enregistrée ne peut pas être effacée. En cas d'erreur, on l'annule depuis l'historique et l'annulation reste visible.</p>
    }
  `,
})
export class Cotiser {
  private service = inject(GroupesService);
  private router = inject(Router);
  gid = input.required<string>();
  dateFr = dateFr;
  modes = Object.entries(MODES).map(([cle, label]) => ({ cle, label }));

  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  cal = computed(() => calendrier(this.etat()));
  erreurs = signal<string[]>([]);
  tour = 1; membreId = ''; montant = 0; mode: Mode = 'especes'; ref = '';

  ngOnInit() {
    const t = tourEnCours(this.etat());
    this.tour = t?.numero ?? 1;
    this.membreId = t?.manquants[0]?.id ?? this.etat().membres[0]?.id ?? '';
    this.montant = this.etat().groupe?.montant ?? 0;
  }

  enregistrer() {
    const saisie = { membreId: this.membreId, tour: Number(this.tour), montant: Number(this.montant), mode: this.mode,
      ref: this.mode === 'especes' ? '' : this.ref.trim() };
    const pb = verifierCotisation(this.etat(), saisie);
    this.erreurs.set(pb);
    if (pb.length) return;
    const cotisationId = nouvelId('c');
    this.service.ajouter(this.gid(), { type: 'cotisation', cotisationId, ...saisie });
    this.router.navigate(['/g', this.gid(), 'recu', cotisationId]);
  }
}
