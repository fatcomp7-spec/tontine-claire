import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { kg } from '../../domaine/tontine';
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
      <h2 class="titre-bloc"><span aria-hidden="true">🤝</span> Tontines</h2>
      <div class="tuiles bloc-tontines">
        <div class="tuile"><span>Tontines</span><strong>{{ d.tontines }}</strong><small>{{ d.tontinesActives }} {{ d.tontinesActives > 1 ? 'actives' : 'active' }} (30 j) · {{ d.tontinesSuspendues }} {{ d.tontinesSuspendues > 1 ? 'suspendues' : 'suspendue' }}</small></div>
        <div class="tuile"><span>Membres</span><strong>{{ d.membres }}</strong></div>
        <div class="tuile"><span>Cotisations</span><strong>{{ d.cotisations }}</strong><small>{{ N(d.annulations, 'annulation') }}</small></div>
        <div class="tuile"><span>Total cotisé</span><strong>{{ F(d.totalCotise) }}</strong></div>
        <div class="tuile"><span>Total versé</span><strong>{{ F(d.totalVerse) }}</strong></div>
        <div class="tuile"><span>Commissions</span><strong>{{ F(d.totalCommissions) }}</strong></div>
      </div>
      <h2 class="titre-bloc"><span aria-hidden="true">🌾</span> Coopératives agricoles</h2>
      <div class="tuiles bloc-coop">
        <div class="tuile"><span>Coopératives</span><strong>{{ d.cooperatives }}</strong><small>{{ d.cooperativesActives }} {{ d.cooperativesActives > 1 ? 'actives' : 'active' }} (30 j) · {{ d.cooperativesSuspendues }} {{ d.cooperativesSuspendues > 1 ? 'suspendues' : 'suspendue' }}</small></div>
        <div class="tuile"><span>Producteurs</span><strong>{{ d.producteurs }}</strong></div>
        <div class="tuile"><span>Pesées</span><strong>{{ d.pesees }}</strong></div>
        <div class="tuile"><span>Collecté</span><strong>{{ K(d.kgCollectes) }}</strong></div>
        <div class="tuile"><span>Valeur des collectes</span><strong>{{ F(d.valeurCollectes) }}</strong></div>
        <div class="tuile"><span>Payé aux producteurs</span><strong>{{ F(d.payeProducteurs) }}</strong><small>reste {{ F(d.valeurCollectes - d.payeProducteurs) }}</small></div>
      </div>
      <h2 class="titre-bloc"><span aria-hidden="true">👤</span> Comptes</h2>
      <div class="tuiles">
        <div class="tuile"><span>Comptes</span><strong>{{ d.utilisateurs }}</strong><small>{{ N(d.tresoriers, 'trésorier') }} · {{ d.nouveauxComptes30j }} {{ d.nouveauxComptes30j > 1 ? 'nouveaux' : 'nouveau' }} (30 j) · {{ d.comptesSuspendus }} {{ d.comptesSuspendus > 1 ? 'suspendus' : 'suspendu' }}</small></div>
      </div>
      <h2>Cotisations des tontines : 30 derniers jours</h2>
      <div class="carte histogramme" [attr.aria-label]="'Cotisations par jour'">
        @for (j of d.activite30j; track j.jour) {
          <div class="colonne" [title]="j.jour + ' : ' + j.cotisations + ' ' + (j.cotisations > 1 ? 'cotisations' : 'cotisation') + ', ' + F(j.montant)">
            <div class="baton" [style.height.%]="hauteur(j.cotisations)"></div>
          </div>
        }
      </div>
      <p class="discret">Nombre de cotisations par jour (survolez une barre pour le détail).</p>
      <h2>Cotisations par moyen de paiement</h2>
      <div class="carte"><ul class="liste">
        @for (m of d.parMode; track m.mode) { <li><span>{{ modes[m.mode] ?? m.mode }}</span><span>{{ m.nb }} · <strong>{{ F(m.total) }}</strong></span></li> }
        @empty { <li class="discret">Aucune cotisation.</li> }
      </ul></div>
      <h2>Tontines les plus actives</h2>
      <div class="carte"><ul class="liste">
        @for (t of d.topTontines; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span>{{ N(t.nbMembres, 'membre') }} · <strong>{{ F(t.totalCotise) }}</strong></span></li> }
        @empty { <li class="discret">Aucune tontine.</li> }
      </ul></div>
      <h2>Coopératives qui collectent le plus</h2>
      <div class="carte"><ul class="liste">
        @for (c of d.topCooperatives; track c.id) { <li><a [routerLink]="['/admin/tontines', c.id]">{{ c.nom }}</a><span>{{ N(c.nbMembres, 'producteur') }} · <strong>{{ K(c.kgCollectes) }}</strong></span></li> }
        @empty { <li class="discret">Aucune coopérative.</li> }
      </ul></div>
    }
  `,
})
export class AdminTableauDeBord {
  private admin = inject(AdminService);
  F = F; N = N; K = (n: unknown) => kg(Number(n ?? 0));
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
