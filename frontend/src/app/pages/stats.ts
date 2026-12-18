import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { csvJournal, statistiques } from '../domaine/stats';
import { dateFr, fcfa } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

/** Tableau de bord du groupe : ponctualité, graphique par tour, classement, prévision, export Excel. */
@Component({
  selector: 'app-stats',
  imports: [RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Statistiques</h1>
    @if (s(); as s) {
      <div class="tuiles">
        <div class="tuile"><div class="discret">Total collecté</div><div class="gros">{{ fcfa(s.totalCollecte) }}</div>
          <div class="discret">sur <span class="nowrap">{{ fcfa(s.totalAttenduEchu) }}</span> attendus à ce jour</div></div>
        <div class="tuile"><div class="discret">Ponctualité</div>
          <div class="gros" [class.ok]="s.tauxPonctualite >= 80" [class.ko]="s.tauxPonctualite < 50">{{ s.tauxPonctualite }} %</div>
          <div class="discret">des cotisations payées à temps</div></div>
        <div class="tuile"><div class="discret">Tours versés</div><div class="gros">{{ s.toursVerses }} / {{ s.toursVerses + s.toursRestants }}</div>
          @if (s.totalCommissions) { <div class="discret">Commissions : {{ fcfa(s.totalCommissions) }}</div> }</div>
        <div class="tuile"><div class="discret">Fin du cycle</div><div class="gros">{{ s.finCycle ? dateFr(s.finCycle) : '—' }}</div>
          <div class="discret">Reste à collecter : <span class="nowrap">{{ fcfa(s.resteACollecter) }}</span></div></div>
      </div>

      <h2>Collecte par tour</h2>
      <figure class="carte graphique">
        <svg [attr.viewBox]="'0 0 ' + largeur() + ' 130'" role="img" [attr.aria-label]="resumeGraphique()">
          @for (t of s.parTour; track t.numero; let i = $index) {
            <rect [attr.x]="i * 36 + 6" y="10" width="24" height="100" rx="4" class="fond-barre" />
            <rect [attr.x]="i * 36 + 6" [attr.y]="110 - hauteur(t.collecte, t.pot)" width="24" [attr.height]="hauteur(t.collecte, t.pot)" rx="4"
              [class]="t.verse ? 'barre-versee' : 'barre-collecte'" />
            <text [attr.x]="i * 36 + 18" y="126" text-anchor="middle">{{ t.numero }}</text>
          }
        </svg>
        <figcaption class="discret"><span class="pastille barre-versee"></span> tour versé · <span class="pastille barre-collecte"></span> en cours · hauteur = part du pot collectée</figcaption>
      </figure>

      <h2>Ponctualité des membres</h2>
      <div class="carte"><ul class="liste">
        @for (l of s.classement; track l.membre.id; let i = $index) {
          <li><span>{{ i < 3 && l.ponctualite === 100 && l.aTemps ? ['🥇', '🥈', '🥉'][i] : '' }} <strong>{{ l.membre.nom }}</strong><br>
            <span class="discret">{{ l.aTemps }} à temps · {{ l.enRetard }} en retard · {{ l.impayes }} impayé{{ l.impayes > 1 ? 's' : '' }}</span></span>
            <span class="badge" [class.ok]="l.ponctualite >= 80" [class.ko]="l.ponctualite < 50">{{ l.ponctualite }} %</span></li>
        } @empty { <li class="discret">Aucun membre.</li> }
      </ul></div>

      <button (click)="exporter()">📥 Exporter pour Excel (CSV)</button>
      <a class="bouton secondaire" [routerLink]="['/g', gid(), 'bilan']">🧾 Bilan du cycle</a>
    }
  `,
})
export class Stats {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr;
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  s = computed(() => (this.etat().groupe ? statistiques(this.etat()) : null));
  largeur = computed(() => Math.max(120, (this.s()?.parTour.length ?? 0) * 36 + 12));
  resumeGraphique = computed(() => (this.s()?.parTour ?? []).map((t) => `tour ${t.numero} : ${fcfa(t.collecte)} sur ${fcfa(t.pot)}`).join(', '));
  hauteur(collecte: number, pot: number) { return pot ? Math.round(Math.min(1, collecte / pot) * 100) : 0; }

  exporter() {
    const e = this.etat();
    const url = URL.createObjectURL(new Blob([csvJournal(e)], { type: 'text/csv;charset=utf-8' }));
    const nom = (e.groupe?.nom ?? 'tontine').replace(/[^\p{L}\d]+/gu, '-');
    Object.assign(document.createElement('a'), { href: url, download: `${nom}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.avis.montrer('Fichier enregistré : ouvrez-le avec Excel ou Google Sheets');
  }
}
