import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MODES, Mode, Tour, aujourdhui, calendrier, dateFr, fcfa, texteCommission, tourEnCours } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-tours',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Calendrier des tours</h1>
    <p class="discret">Commission : {{ regle() }}</p>
    @for (t of cal(); track t.numero) {
      <div class="carte" [class.courant]="t.numero === courant()">
        <div class="discret">Tour {{ t.numero }} · {{ dateFr(t.date) }}</div>
        <div><strong>{{ t.beneficiaire.nom }}</strong> reçoit {{ fcfa(t.pot) }}</div>
        <div>Collecté : {{ fcfa(t.collecte) }}
          @if (t.manquants.length && t.date <= jour) { · <span class="ko">{{ t.manquants.length }} {{ t.manquants.length > 1 ? 'manquants' : 'manquant' }}</span> }</div>
        @if (t.versement; as v) {
          <div class="ok">✅ Versé le {{ dateFr(v.date) }} : {{ fcfa(v.net) }} ({{ modes[v.mode] }}{{ v.ref ? ' · ' + v.ref : '' }})</div>
          @if (v.commission) { <div class="discret">Collecte {{ fcfa(v.montant) }} − commission {{ fcfa(v.commission) }}</div> }
        } @else if (ouvert() === t.numero) {
          <form (ngSubmit)="verser(t)">
            <fieldset><legend>Comment {{ t.beneficiaire.nom }} a reçu l'argent ?</legend>
            <div class="choix">
              @for (m of listeModes; track m.cle) { <label><input type="radio" name="mode" [value]="m.cle" [(ngModel)]="mode"> {{ m.label }}</label> }
            </div></fieldset>
            @if (mode !== 'especes') {
              <label for="ref{{ t.numero }}">Référence de la transaction</label>
              <input id="ref{{ t.numero }}" name="ref" [(ngModel)]="ref" required>
            }
            @if (t.commissionPrevue) {
              <p class="carte-info">Collecte {{ fcfa(t.collecte) }} − commission {{ fcfa(t.commissionPrevue) }} = <strong>{{ fcfa(t.collecte - t.commissionPrevue) }}</strong> pour {{ t.beneficiaire.nom }}</p>
            }
            <button type="submit" [disabled]="mode !== 'especes' && !ref.trim()">✅ Confirmer le versement de {{ fcfa(t.collecte - t.commissionPrevue) }}</button>
            <button type="button" class="secondaire" (click)="ouvert.set(null)">Annuler</button>
          </form>
        } @else {
          @if (t.commissionPrevue) { <div class="discret">Commission prévue : {{ fcfa(t.commissionPrevue) }}</div> }
          <button class="secondaire" (click)="ouvrir(t.numero)">Marquer comme versé à {{ t.beneficiaire.nom }}</button>
        }
        @if (!verrouille() && t.numero > 1) {
          <button class="secondaire" (click)="monter(t.numero)">⬆ Avancer d'une place</button>
        }
      </div>
    }
    @if (verrouille()) { <p class="discret">L'ordre est bloqué : un premier tour a déjà été versé.</p> }
  `,
})
export class Tours {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  dateFr = dateFr; fcfa = fcfa; modes = MODES; jour = aujourdhui();
  listeModes = Object.entries(MODES).map(([cle, label]) => ({ cle, label }));

  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  cal = computed(() => calendrier(this.etat()));
  courant = computed(() => tourEnCours(this.etat())?.numero);
  verrouille = computed(() => this.etat().versements.length > 0);
  regle = computed(() => texteCommission(this.etat().commission).toLowerCase());
  ouvert = signal<number | null>(null);
  mode: Mode = 'especes'; ref = '';

  ouvrir(n: number) { this.ouvert.set(n); this.mode = 'especes'; this.ref = ''; }

  verser(t: Tour) {
    this.service.ajouter(this.gid(), { type: 'tour_verse', tour: t.numero, montant: t.collecte, commission: t.commissionPrevue, mode: this.mode,
      ref: this.mode === 'especes' ? '' : this.ref.trim() });
    this.ouvert.set(null);
    this.avis.montrer(`Versement à ${t.beneficiaire.nom} enregistré`);
  }

  monter(n: number) {
    const ordre = this.etat().membres.map((m) => m.id);
    [ordre[n - 2], ordre[n - 1]] = [ordre[n - 1], ordre[n - 2]];
    this.service.ajouter(this.gid(), { type: 'ordre_modifie', ordre });
    this.avis.montrer('Ordre des tours modifié');
  }
}
