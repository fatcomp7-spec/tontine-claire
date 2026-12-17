import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { bilanCycle, releveAnnuel, texteAttestation } from '../domaine/stats';
import { MODES, calendrier, dateFr, fcfa } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

const telIntl = (tel: string) => { const t = tel.replace(/\D/g, ''); return t.length === 8 ? '226' + t : t; };

/** Relevé d'une année pour un membre, à imprimer ou enregistrer en PDF. */
@Component({
  selector: 'app-releve-annuel',
  imports: [RouterLink, FormsModule],
  template: `
    <div class="pas-imprime">
      <a class="retour" [routerLink]="['/g', gid(), 'm', mid()]">← Retour</a>
      <label for="annee">Année</label>
      <select id="annee" name="annee" [ngModel]="annee()" (ngModelChange)="annee.set(+$event)">
        @for (a of annees(); track a) { <option [ngValue]="a">{{ a }}</option> }
      </select>
    </div>
    @if (r(); as r) {
      <article class="carte document">
        <div class="discret">{{ etat().groupe?.nom }}</div>
        <h1>Relevé {{ r.annee }} · {{ r.membre.nom }}</h1>
        <table>
          <thead><tr><th>Date</th><th>Tour</th><th>Mode</th><th class="nombre">Montant</th></tr></thead>
          <tbody>
            @for (c of r.cotisations; track $index) {
              <tr><td>{{ dateFr(c.date) }}</td><td>{{ c.tour }}</td><td>{{ c.mode }}</td><td class="nombre">{{ fcfa(c.montant) }}</td></tr>
            } @empty { <tr><td colspan="4" class="discret">Aucune cotisation cette année.</td></tr> }
          </tbody>
        </table>
        <p>Total versé : <strong>{{ fcfa(r.total) }}</strong>@if (r.penalites) { · pénalités payées : {{ fcfa(r.penalites) }} }</p>
        @if (r.recu) { <p class="ok">Tour reçu cette année : <strong>{{ fcfa(r.recu) }}</strong></p> }
        <p class="discret">Établi le {{ dateFr(aujourdhui) }} par Tontine Claire, d'après l'historique du groupe (rien ne s'efface).</p>
      </article>
      <button class="pas-imprime" (click)="imprimer()">🖨 Imprimer ou enregistrer en PDF</button>
    }
  `,
})
export class ReleveAnnuelPage {
  private service = inject(GroupesService);
  gid = input.required<string>();
  mid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; aujourdhui = new Date().toISOString();
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  annee = signal(new Date().getFullYear());
  annees = computed(() => {
    const debut = Number((this.etat().groupe?.creeLe ?? this.aujourdhui).slice(0, 4));
    const fin = Math.max(new Date().getFullYear(), ...calendrier(this.etat()).map((t) => Number(t.date.slice(0, 4))));
    return Array.from({ length: fin - debut + 1 }, (_, i) => fin - i);
  });
  r = computed(() => releveAnnuel(this.etat(), this.mid(), this.annee()));
  imprimer() { window.print(); }
}

/** Attestation qu'un tour a été versé au bénéficiaire. */
@Component({
  selector: 'app-attestation',
  imports: [RouterLink],
  template: `
    <a class="retour pas-imprime" [routerLink]="['/g', gid(), 'tours']">← Retour</a>
    @if (t(); as t) {
      @if (t.versement; as v) {
        <article class="carte document recu">
          <div class="discret">{{ etat().groupe?.nom }}</div>
          <h1>Attestation de versement</h1>
          <p><strong>{{ t.beneficiaire.nom }}</strong> a reçu <strong class="gros">{{ fcfa(v.net) }}</strong></p>
          <p>Tour n°{{ t.numero }} du {{ dateFr(t.date) }} · versé le {{ dateFr(v.date) }} · {{ modes[v.mode] }}{{ v.ref ? ' · ' + v.ref : '' }}</p>
          <p class="discret">Collecte {{ fcfa(v.montant) }}{{ v.commission ? ' − commission ' + fcfa(v.commission) : '' }}.</p>
          <p class="discret">Établie le {{ dateFr(aujourdhui) }} par Tontine Claire, d'après l'historique du groupe.</p>
        </article>
        @if (t.beneficiaire.tel) {
          <a class="bouton pas-imprime" [href]="'https://wa.me/' + tel() + '?text=' + texte()" target="_blank" rel="noopener">💬 Envoyer par WhatsApp</a>
        }
        <button class="secondaire pas-imprime" (click)="imprimer()">🖨 Imprimer ou enregistrer en PDF</button>
      } @else { <p>Ce tour n'a pas encore été versé.</p> }
    }
  `,
})
export class AttestationPage {
  private service = inject(GroupesService);
  gid = input.required<string>();
  tour = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; modes = MODES; aujourdhui = new Date().toISOString();
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  t = computed(() => calendrier(this.etat()).find((x) => x.numero === Number(this.tour())));
  tel = computed(() => telIntl(this.t()?.beneficiaire.tel ?? ''));
  texte = computed(() => encodeURIComponent(texteAttestation(this.etat(), Number(this.tour())) ?? ''));
  imprimer() { window.print(); }
}

/** Bilan du cycle, et lancement d'un nouveau cycle avec les mêmes membres. */
@Component({
  selector: 'app-bilan',
  imports: [RouterLink],
  template: `
    <a class="retour pas-imprime" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Bilan du cycle</h1>
    @if (b(); as b) {
      <p [class]="b.termine ? 'ok' : 'discret'">{{ b.termine ? '✅ Cycle terminé : tous les tours ont été versés.' : 'Cycle en cours : bilan provisoire à ce jour.' }}</p>
      <div class="carte rapport"><table>
        <thead><tr><th>Membre</th><th class="nombre">Versé</th><th class="nombre">Reçu</th><th class="nombre">Solde</th></tr></thead>
        <tbody>
          @for (l of b.lignes; track l.membre.id) {
            <tr><td>{{ l.membre.nom }}@if (l.penalitesDues) { <br><span class="ko discret">pénalités dues {{ fcfa(l.penalitesDues) }}</span> }</td>
              <td class="nombre">{{ fcfa(l.verse) }}</td><td class="nombre">{{ fcfa(l.recu) }}</td>
              <td class="nombre" [class.ok]="l.solde >= 0" [class.ko]="l.solde < 0">{{ (l.solde > 0 ? '+' : '') + fcfa(l.solde) }}</td></tr>
          }
        </tbody>
        <tfoot><tr><th>Total</th><th class="nombre">{{ fcfa(b.totalVerse) }}</th><th class="nombre">{{ fcfa(b.totalRecu) }}</th><th></th></tr></tfoot>
      </table></div>
      <p class="discret">Commissions : {{ fcfa(b.totalCommissions) }} · solde de la caisse du groupe : {{ fcfa(b.soldeCaisse) }}.
        Un solde négatif veut dire que le membre a encore son tour à recevoir, ou a payé une commission.</p>
      <button class="secondaire pas-imprime" (click)="imprimer()">🖨 Imprimer ou enregistrer en PDF</button>
      @if (b.debutSuivant) {
        <div class="carte pas-imprime">
          <h2 class="sans-marge">Nouveau cycle</h2>
          <p>Recommencer avec les mêmes {{ b.lignes.length }} membres, le même montant et le même rythme, à partir du {{ dateFr(debutNouveau()) }}.
            Le groupe actuel et son historique restent intacts.</p>
          <button (click)="nouveauCycle()" [disabled]="!b.termine && !forcer()">🔄 Lancer le cycle suivant</button>
          @if (!b.termine && !forcer()) { <button class="lien-discret" (click)="forcer.set(true)">Le lancer quand même avant la fin</button> }
        </div>
      }
    }
  `,
})
export class BilanPage {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  private router = inject(Router);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr;
  forcer = signal(false);
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  b = computed(() => (this.etat().groupe ? bilanCycle(this.etat()) : null));
  /** Pas de date passée pour le nouveau cycle : au plus tôt aujourd'hui. */
  debutNouveau = computed(() => { const d = this.b()?.debutSuivant ?? ''; const j = new Date().toISOString().slice(0, 10); return d < j ? j : d; });
  imprimer() { window.print(); }
  nouveauCycle() {
    const gid = this.service.nouveauCycle(this.gid(), this.debutNouveau());
    this.avis.montrer('Nouveau cycle créé avec les mêmes membres');
    this.router.navigate(['/g', gid]);
  }
}
