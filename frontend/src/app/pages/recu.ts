import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODES, dateFr, fcfa } from '../domaine/tontine';
import { texteRecu } from '../domaine/regles';
import { GroupesService } from '../services/groupes.service';

/** Affiché juste après une cotisation : le trésorier envoie le reçu au membre. */
@Component({
  selector: 'app-recu',
  imports: [RouterLink],
  template: `
    @if (c(); as c) {
      <h1>✅ Cotisation enregistrée</h1>
      <div class="carte recu">
        <div class="discret">Reçu n° {{ c.id.slice(-8).toUpperCase() }}</div>
        <div class="titre-carte">{{ membre()?.nom }}</div>
        <div class="gros">{{ fcfa(c.montant) }}</div>
        <div>Tour {{ c.tour }} · {{ dateFr(c.date) }} · {{ modes[c.mode] }}{{ c.ref ? ' · ' + c.ref : '' }}</div>
        <div class="discret">Le membre peut vérifier ce numéro avec le lien du groupe.</div>
      </div>
      @if (tel()) {
        <a class="bouton" [href]="'sms:' + tel() + '?body=' + texte()">✉️ Envoyer le reçu par SMS</a>
        <a class="bouton secondaire" [href]="'https://wa.me/' + telIntl() + '?text=' + texte()" target="_blank" rel="noopener">💬 Envoyer par WhatsApp</a>
      } @else { <p class="discret">Pas de numéro pour ce membre : montrez-lui cet écran.</p> }
      <a class="bouton secondaire" [routerLink]="['/g', gid(), 'cotiser']">➕ Autre cotisation</a>
      <a class="bouton secondaire" [routerLink]="['/g', gid()]">Terminer</a>
    }
  `,
})
export class Recu {
  private service = inject(GroupesService);
  gid = input.required<string>();
  cid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; modes = MODES;
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  c = computed(() => this.etat().cotisations.find((x) => x.id === this.cid()));
  membre = computed(() => this.etat().membres.find((m) => m.id === this.c()?.membreId));
  tel = computed(() => this.membre()?.tel.replace(/\D/g, '') ?? '');
  telIntl = computed(() => (this.tel().length === 8 ? '226' + this.tel() : this.tel()));
  texte = computed(() => encodeURIComponent(texteRecu(this.etat(), this.cid())));
}
