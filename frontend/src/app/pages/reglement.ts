import { Component, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { fcfa } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-reglement',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Règlement du groupe</h1>
    <p class="discret">Ce que le groupe a décidé ensemble. Les membres le voient avec le lien de consultation. Chaque changement reste dans l'historique.</p>
    @if (actuel().penalite) {
      <div class="carte-info">En vigueur : pénalité de <strong>{{ fcfa(actuel().penalite) }}</strong> par retard, après {{ actuel().delaiGraceJours }} jour(s) de grâce.</div>
    }
    <form class="carte" (ngSubmit)="enregistrer()">
      <label for="grace">Délai de grâce après la date du tour (jours)</label>
      <input id="grace" name="grace" type="number" inputmode="numeric" min="0" max="60" [(ngModel)]="grace">
      <label for="penalite">Pénalité par retard (F CFA, 0 = aucune)</label>
      <input id="penalite" name="penalite" type="number" inputmode="numeric" min="0" [(ngModel)]="penalite">
      <label for="texte">Autres règles (facultatif)</label>
      <textarea id="texte" name="texte" rows="4" maxlength="500" [(ngModel)]="texte" placeholder="Ex. : réunion le premier dimanche du mois ; un membre qui part doit trouver un remplaçant"></textarea>
      <button type="submit">✅ Enregistrer le règlement</button>
    </form>
    <p class="discret">La pénalité compte pour les tours qui suivent son adoption, jamais pour les tours passés.</p>
  `,
})
export class Reglement {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  private router = inject(Router);
  gid = input.required<string>();
  fcfa = fcfa;
  actuel = computed(() => (this.service.version(), this.service.etat(this.gid()).reglement));
  grace = 0; penalite = 0; texte = '';

  ngOnInit() { const r = this.actuel(); this.grace = r.delaiGraceJours; this.penalite = r.penalite; this.texte = r.texte; }

  enregistrer() {
    this.service.ajouter(this.gid(), { type: 'reglement_fixe', delaiGraceJours: Math.max(0, Number(this.grace) || 0),
      penalite: Math.max(0, Number(this.penalite) || 0), texte: this.texte.trim() });
    this.avis.montrer('Règlement enregistré');
    this.router.navigate(['/g', this.gid()]);
  }
}
