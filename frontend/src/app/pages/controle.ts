import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { cotisationsValides, dateFr, etatGroupe, fcfa, nouvelId } from '../domaine/tontine';
import { soldeCaisse } from '../domaine/regles';
import { etatEpargne, solde } from '../domaine/epargne';
import { attenduEpargne, attenduTontine } from '../domaine/confiance';
import { GroupesService } from '../services/groupes.service';

/**
 * Contrôle de caisse : le trésorier compte l'argent (espèces + solde Mobile Money) devant
 * au moins un témoin. L'écart avec ce que dit l'application est inscrit pour toujours et
 * visible par tous les membres.
 */
@Component({
  selector: 'app-controle',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="[ep() ? '/e' : '/g', gid()]">← Retour</a>
    <h1>🧮 Contrôle de caisse</h1>
    <div class="carte">
      <div class="discret">D'après les enregistrements, le trésorier doit avoir :</div>
      <div class="gros">{{ fcfa(attendu()) }}</div>
      <ul class="liste">@for (l of detail(); track l[0]) { <li><span class="discret">{{ l[0] }}</span><span>{{ l[1] }}</span></li> }</ul>
    </div>
    <form class="carte" (ngSubmit)="enregistrer()">
      <p class="discret">Comptez devant au moins un autre membre.</p>
      <label for="esp">Espèces comptées (F CFA)</label>
      <input id="esp" name="esp" type="number" inputmode="numeric" [(ngModel)]="especes">
      <label for="mm">Solde Mobile Money du groupe (F CFA)</label>
      <input id="mm" name="mm" type="number" inputmode="numeric" [(ngModel)]="mobile">
      <div class="gros">{{ fcfa(compte()) }}</div>
      @if (saisi()) {
        @if (ecart() === 0) { <div class="ok">✅ La caisse est juste.</div> }
        @else { <div class="ko">{{ ecart() > 0 ? 'Surplus' : 'Manque' }} de {{ fcfa(abs(ecart())) }}</div> }
      }
      <label for="notes">Témoins et explication (visibles des membres)</label>
      <textarea id="notes" name="notes" rows="2" [(ngModel)]="notes" placeholder="Ex. : compté devant Awa et Salif"></textarea>
      @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
      <button type="submit" [disabled]="!saisi()">✅ Enregistrer le contrôle</button>
    </form>
    <h2>Contrôles précédents</h2>
    @for (c of precedents(); track c.id) {
      <div class="carte"><strong>{{ dateFr(c.date) }}</strong> · {{ fcfa(c.compte) }} comptés pour {{ fcfa(c.attendu) }}
        <div [class]="c.compte === c.attendu ? 'ok' : 'ko'">{{ c.compte === c.attendu ? 'Juste ✅' : (c.compte > c.attendu ? 'Surplus de ' : 'Manque de ') + fcfa(abs(c.compte - c.attendu)) }}</div>
        @if (c.notes) { <div class="discret">{{ c.notes }}</div> }</div>
    } @empty { <p class="discret">Aucun contrôle pour l'instant. Faites-en un à chaque réunion.</p> }
  `,
})
export class Controle {
  private service = inject(GroupesService);
  private router = inject(Router);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; abs = Math.abs;
  especes: number | null = null; mobile: number | null = null; notes = '';
  erreur = signal('');

  journal = computed(() => (this.service.version(), this.service.journal(this.gid())));
  ep = computed(() => etatEpargne(this.journal()));
  t = computed(() => etatGroupe(this.journal()));
  attendu = computed(() => (this.ep() ? attenduEpargne(this.ep()!) : attenduTontine(this.t())));
  detail = computed((): [string, string][] => {
    const e = this.ep();
    if (e) return [["Caisse d'épargne et de crédit", fcfa(solde(e.caisse))], ['Fonds social', fcfa(solde(e.fondsSocial))]];
    const t = this.t();
    return [
      ['Cotisations reçues', fcfa(cotisationsValides(t).reduce((s, c) => s + c.montant, 0))],
      ['Déjà versé aux bénéficiaires', '− ' + fcfa(t.versements.reduce((s, v) => s + v.montant, 0))],
      ['Caisse du groupe (pénalités, prêts…)', fcfa(soldeCaisse(t))],
    ];
  });
  precedents = computed(() => [...this.journal()].reverse().flatMap((e) => (e.type === 'controle_caisse' ? [e] : [])));
  saisi = () => this.especes !== null || this.mobile !== null;
  compte = () => (Number(this.especes) || 0) + (Number(this.mobile) || 0);
  ecart = () => this.compte() - this.attendu();

  enregistrer() {
    if ((Number(this.especes) || 0) < 0 || (Number(this.mobile) || 0) < 0) { this.erreur.set('Les montants ne peuvent pas être négatifs.'); return; }
    if (this.ecart() !== 0 && !this.notes.trim()) { this.erreur.set("Il y a un écart : notez qui a compté et l'explication."); return; }
    this.service.ajouter(this.gid(), { type: 'controle_caisse', controleId: nouvelId('k'), compte: this.compte(), attendu: this.attendu(), notes: this.notes.trim() });
    this.router.navigate([this.ep() ? '/e' : '/g', this.gid()]);
  }
}
