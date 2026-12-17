import { Component, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { aujourdhui, dateFr, etatGroupe, nouvelId } from '../domaine/tontine';
import { etatCooperative, genre } from '../domaine/cooperative';
import { etatEpargne } from '../domaine/epargne';
import { presence, reunions } from '../domaine/reunions';
import { GroupesService } from '../services/groupes.service';

/** Réunions de tout groupe : présence et décisions, visibles des membres. */
@Component({
  selector: 'app-reunions',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="retour()">← Retour</a>
    <h1>📋 Réunions</h1>
    @if (genreGroupe() !== 'epargne') {
      <form class="carte" (ngSubmit)="enregistrer()">
        <h2 class="sans-marge">Nouvelle réunion</h2>
        <label for="jour">Date</label><input id="jour" name="jour" type="date" [(ngModel)]="jour">
        <label>Présents</label>
        @for (m of membres(); track m.id) { <label class="case"><input type="checkbox" [name]="m.id" [(ngModel)]="coches[m.id]"> {{ m.nom }}</label> }
        <label for="notes">Décisions (visibles des membres)</label><textarea id="notes" name="notes" rows="3" [(ngModel)]="notes"></textarea>
        <button type="submit">✅ Enregistrer la réunion</button>
      </form>
    } @else {
      <p class="discret">Pour un groupe d'épargne, tenez la réunion depuis « Tenir la réunion » : présence, parts et fonds social sont saisis ensemble.</p>
    }
    @if (liste().length) {
    <h2>Présence</h2>
    <div class="carte"><ul class="liste">
      @for (m of membres(); track m.id) { <li><span>{{ m.nom }}</span><span [class]="taux()[m.id] < 0.7 ? 'badge ko' : 'badge ok'">{{ pct(taux()[m.id]) }}</span></li> }
    </ul></div>
    }
    <h2>Historique ({{ liste().length }})</h2>
    @for (r of liste(); track r.id) {
      <div class="carte"><strong>{{ dateFr(r.jour) }}</strong> · {{ r.presents.length }}/{{ membres().length }} présents
        <div class="discret">Absents : {{ absents(r.presents) || 'aucun' }}</div>
        @if (r.notes) { <div>{{ r.notes }}</div> }</div>
    } @empty { <p class="discret">Aucune réunion enregistrée.</p> }
  `,
})
export class Reunions {
  private service = inject(GroupesService);
  gid = input.required<string>();
  dateFr = dateFr;
  journal = computed(() => (this.service.version(), this.service.journal(this.gid())));
  genreGroupe = computed(() => genre(this.journal()));
  membres = computed(() => {
    const j = this.journal();
    return this.genreGroupe() === 'cooperative' ? etatCooperative(j)!.producteurs : this.genreGroupe() === 'epargne' ? etatEpargne(j)!.membres : etatGroupe(j).membres;
  });
  retour = computed(() => ['/' + ({ tontine: 'g', cooperative: 'c', epargne: 'e' } as const)[this.genreGroupe()], this.gid()]);
  liste = computed(() => reunions(this.journal()));
  taux = computed(() => presence(this.journal(), this.membres().map((m) => m.id)));
  pct = (x: number) => Math.round(x * 100) + ' %';
  absents = (presents: string[]) => this.membres().filter((m) => !presents.includes(m.id)).map((m) => m.nom).join(', ');
  jour = aujourdhui(); notes = '';
  coches: Record<string, boolean> = {};
  ngOnInit() { for (const m of this.membres()) this.coches[m.id] = true; }
  enregistrer() {
    this.service.ajouter(this.gid(), { type: 'reunion', reunionId: nouvelId('re'), jour: this.jour, presents: this.membres().filter((m) => this.coches[m.id]).map((m) => m.id), notes: this.notes.trim() });
    this.notes = '';
  }
}
