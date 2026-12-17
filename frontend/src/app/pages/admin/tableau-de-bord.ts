import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageErreur } from '../../services/api.service';
import { AdminService, Ligne } from '../../services/admin.service';
import { AdminNav, F, N } from './outils';

@Component({
  selector: 'app-admin-tdb',
  imports: [AdminNav, RouterLink],
  template: `
    <app-admin-nav />
    <h1>Tableau de bord</h1>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (d(); as d) {
      <div class="tuiles">
        <div class="tuile"><span>Tontines</span><strong>{{ d.tontines }}</strong><small>{{ d.tontinesActives }} actives (30 j) · {{ d.tontinesSuspendues }} suspendues</small></div>
        <div class="tuile"><span>Membres</span><strong>{{ d.membres }}</strong></div>
        <div class="tuile"><span>Comptes</span><strong>{{ d.utilisateurs }}</strong><small>{{ d.tresoriers }} trésoriers · {{ d.nouveauxComptes30j }} nouveaux (30 j) · {{ d.comptesSuspendus }} suspendus</small></div>
        <div class="tuile"><span>Cotisations</span><strong>{{ d.cotisations }}</strong><small>{{ d.annulations }} annulations</small></div>
        <div class="tuile"><span>Total cotisé</span><strong>{{ F(d.totalCotise) }}</strong></div>
        <div class="tuile"><span>Total versé</span><strong>{{ F(d.totalVerse) }}</strong></div>
        <div class="tuile"><span>Commissions</span><strong>{{ F(d.totalCommissions) }}</strong></div>
      </div>
      <h2>Activité des 30 derniers jours</h2>
      <div class="carte histogramme" [attr.aria-label]="'Cotisations par jour'">
        @for (j of d.activite30j; track j.jour) {
          <div class="colonne" [title]="j.jour + ' : ' + j.cotisations + ' ' + (j.cotisations > 1 ? 'cotisations' : 'cotisation') + ', ' + F(j.montant)">
            <div class="baton" [style.height.%]="hauteur(j.cotisations)"></div>
          </div>
        }
      </div>
      <p class="discret">Nombre de cotisations par jour (survolez une barre pour le détail).</p>
      <h2>Par moyen de paiement</h2>
      <div class="carte"><ul class="liste">
        @for (m of d.parMode; track m.mode) { <li><span>{{ modes[m.mode] ?? m.mode }}</span><span>{{ m.nb }} · <strong>{{ F(m.total) }}</strong></span></li> }
        @empty { <li class="discret">Aucune cotisation.</li> }
      </ul></div>
      <h2>Tontines les plus actives</h2>
      <div class="carte"><ul class="liste">
        @for (t of d.topTontines; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span>{{ N(t.nbMembres, 'membre') }} · <strong>{{ F(t.totalCotise) }}</strong></span></li> }
      </ul></div>
    }
  `,
})
export class AdminTableauDeBord {
  private admin = inject(AdminService);
  F = F; N = N;
  modes: Record<string, string> = { especes: 'Espèces', orange: 'Orange Money', moov: 'Moov Money', autre: 'Autre' };
  d = signal<Ligne | null>(null);
  erreur = signal<string | null>(null);
  private max = 1;

  async ngOnInit() {
    try {
      const d = await this.admin.get('/tableau-de-bord');
      this.max = Math.max(1, ...d.activite30j.map((j: Ligne) => Number(j.cotisations)));
      this.d.set(d);
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
  hauteur(n: number) { return Math.max(2, (Number(n) / this.max) * 100); }
}
