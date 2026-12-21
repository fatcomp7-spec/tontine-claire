import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MODES, Mode, Tour, agendaIcs, aujourdhui, calendrier, dateFr, fcfa, nomMembre, texteCalendrier, texteCommission, tirageAuSort, tourEnCours } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-tours',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Calendrier des tours</h1>
    <p class="discret">Commission : {{ regle() }}</p>
    <div class="grille">
      <a class="bouton secondaire" [href]="lienWhatsapp()" target="_blank" rel="noopener">💬 Partager sur WhatsApp</a>
      <button class="secondaire" (click)="telechargerAgenda()">📅 Ajouter à l'agenda</button>
    </div>
    @if (!verrouille() && cal().length > 2) {
      <button class="secondaire" (click)="tirer()">🎲 Tirer l'ordre au sort</button>
    }
    @for (t of cal(); track t.numero) {
      <div class="carte" [class.courant]="t.numero === courant()">
        <div class="discret">Tour {{ t.numero }} · {{ dateFr(t.date) }}</div>
        <div><strong>{{ t.beneficiaire.nom }}</strong> reçoit {{ fcfa(t.pot) }}</div>
        <div>Collecté : {{ fcfa(t.collecte) }}
          @if (t.manquants.length && t.date <= jour) { · <span class="ko">{{ t.manquants.length }} {{ t.manquants.length > 1 ? 'manquants' : 'manquant' }}</span> }</div>
        @if (t.versement; as v) {
          <div class="ok">✅ Versé le {{ dateFr(v.date) }} : {{ fcfa(v.net) }} ({{ modes[v.mode] }}{{ v.ref ? ' · ' + v.ref : '' }})</div>
          @if (v.commission) { <div class="discret">Collecte {{ fcfa(v.montant) }} − commission {{ fcfa(v.commission) }}</div> }
          <a class="bouton secondaire" [routerLink]="['/g', gid(), 'attestation', t.numero]">📄 Attestation de versement</a>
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
            @if (t.collecte <= 0) { <p class="carte-info">Aucune cotisation reçue pour ce tour : le versement n'est pas encore possible.</p> }
            <button type="submit" [disabled]="t.collecte <= 0 || (mode !== 'especes' && !ref.trim())">✅ Confirmer le versement de {{ fcfa(t.collecte - t.commissionPrevue) }}</button>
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
    @if (verrouille()) { <p class="discret">L'ordre est bloqué : un premier tour a déjà été versé. Deux membres dont le tour n'est pas encore versé peuvent quand même échanger.</p> }

    @if (echangeables().length > 1) {
      <form class="carte" (ngSubmit)="echanger()">
        <h2 class="sans-marge">Échanger deux tours</h2>
        <p class="discret">Par exemple quand un membre a besoin de l'argent plus tôt. L'échange est visible de tous dans l'historique.</p>
        <label for="ea">Premier membre</label>
        <select id="ea" name="ea" [(ngModel)]="echA">
          <option value="">Choisir…</option>
          @for (t of echangeables(); track t.numero) { <option [value]="t.beneficiaire.id">Tour {{ t.numero }} · {{ t.beneficiaire.nom }}</option> }
        </select>
        <label for="eb">Second membre</label>
        <select id="eb" name="eb" [(ngModel)]="echB">
          <option value="">Choisir…</option>
          @for (t of echangeables(); track t.numero) { <option [value]="t.beneficiaire.id" [disabled]="t.beneficiaire.id === echA">Tour {{ t.numero }} · {{ t.beneficiaire.nom }}</option> }
        </select>
        <label for="emotif">Motif</label>
        <input id="emotif" name="emotif" [(ngModel)]="echMotif" required placeholder="Ex. : frais de scolarité en septembre">
        <button type="submit" [disabled]="!echA || !echB || echA === echB || !echMotif.trim()">🔁 Échanger les tours</button>
      </form>
    }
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

  echA = ''; echB = ''; echMotif = '';
  echangeables = computed(() => this.cal().filter((t) => !t.versement));
  lienWhatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(texteCalendrier(this.etat()))}`);

  tirer() {
    if (!confirm("Tirer au sort l'ordre de tous les tours ? Le résultat sera visible de tous dans l'historique.")) return;
    const ordre = tirageAuSort(this.etat().membres.map((m) => m.id));
    this.service.ajouter(this.gid(), { type: 'ordre_modifie', ordre, tirage: true });
    const premier = this.etat().membres[0]?.nom;
    this.avis.montrer(`Tirage fait : ${premier} reçoit le premier tour`);
  }

  echanger() {
    const nom = nomMembre(this.etat());
    this.service.ajouter(this.gid(), { type: 'tours_echanges', membreA: this.echA, membreB: this.echB, motif: this.echMotif.trim() });
    this.avis.montrer(`Tours échangés : ${nom(this.echA)} et ${nom(this.echB)}`);
    this.echA = ''; this.echB = ''; this.echMotif = '';
  }

  telechargerAgenda() {
    const e = this.etat();
    const url = URL.createObjectURL(new Blob([agendaIcs(e)], { type: 'text/calendar' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `tours-${(e.groupe?.nom ?? 'tontine').replace(/[^\p{L}\d]+/gu, '-')}.ics` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.avis.montrer('Fichier agenda enregistré : ouvrez-le pour ajouter les tours');
  }

  ouvrir(n: number) { this.ouvert.set(n); this.mode = 'especes'; this.ref = ''; }

  verser(t: Tour) {
    if (t.collecte <= 0) { this.avis.montrer('Aucune cotisation reçue pour ce tour'); return; }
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
