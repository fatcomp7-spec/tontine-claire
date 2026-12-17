import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODES, dateFr, fcfa, releveMembre, texteReleve } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { penalitesMembre } from '../domaine/regles';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-releve',
  imports: [RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid(), 'membres']">← Retour</a>
    @if (r(); as r) {
      <h1>{{ r.membre.nom }}</h1>
      <div class="carte">
        <div class="discret">A versé</div>
        <div class="gros">{{ fcfa(r.totalVerse) }} <span class="discret">/ {{ fcfa(r.attendu) }} attendus à ce jour</span></div>
        @if (r.toursEnRetard.length) { <div class="ko">En retard : tour {{ r.toursEnRetard.join(', ') }}</div> }
        @else { <div class="ok">✅ À jour</div> }
      </div>
      @if (r.sonTour; as t) {
        <div class="carte">
          <div class="discret">Son tour</div>
          <div><strong>Tour {{ t.numero }}</strong> le {{ dateFr(t.date) }} · {{ fcfa(t.pot) }}</div>
          @if (r.recu) { <div class="ok">✅ Reçu le {{ dateFr(r.recu.date) }} : {{ fcfa(r.recu.net) }}</div> }
        </div>
      }
      @if (pen().due || pen().payee) {
        <div class="carte"><div class="discret">Pénalités de retard</div>
          <div>Dues {{ fcfa(pen().due) }} · payées {{ fcfa(pen().payee) }} · <strong [class.ko]="pen().reste">reste {{ fcfa(pen().reste) }}</strong></div></div>
      }
      @for (p of prets(); track p.id) {
        <div class="carte"><div class="discret">Prêt du {{ dateFr(p.date) }}</div>
          <div>{{ fcfa(p.rembourse) }} remboursés sur {{ fcfa(p.du) }} · <strong>reste {{ fcfa(p.reste) }}</strong> · échéance {{ dateFr(p.echeance) }}</div></div>
      }
      <h2>Envoyer le relevé</h2>
      @if (tel()) {
        <a class="bouton" [href]="lienSms()">✉️ Par SMS</a>
        <a class="bouton secondaire" [href]="lienWhatsapp()" target="_blank" rel="noopener">💬 Par WhatsApp</a>
      } @else { <p class="discret">Ajoutez un numéro de téléphone pour envoyer le relevé.</p> }
      <h2>Détail des cotisations</h2>
      <div class="carte"><ul class="liste">
        @for (c of cotisations(); track c.id) {
          <li [class.barree]="c.annulee"><span>Tour {{ c.tour }} · {{ dateFr(c.date) }}<br>
            <span class="discret">{{ modes[c.mode] }}{{ c.ref ? ' · ' + c.ref : '' }}{{ c.annulee ? ' · annulée : ' + c.annulee.motif : '' }}</span></span>
            <strong>{{ fcfa(c.montant) }}</strong></li>
        } @empty { <li class="discret">Aucune cotisation.</li> }
      </ul></div>
    }
  `,
})
export class Releve {
  private service = inject(GroupesService);
  private stockage = inject(StockageService);
  gid = input.required<string>();
  mid = input.required<string>();
  dateFr = dateFr; fcfa = fcfa; modes = MODES;

  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  r = computed(() => releveMembre(this.etat(), this.mid()));
  pen = computed(() => penalitesMembre(this.etat(), this.mid()));
  prets = computed(() => this.etat().prets.filter((p) => p.membreId === this.mid() && p.reste > 0));
  cotisations = computed(() => { const r = this.r(); return r ? [...r.cotisations, ...r.annulees].sort((a, b) => a.date.localeCompare(b.date)) : []; });
  tel = computed(() => this.r()?.membre.tel.replace(/\D/g, '') ?? '');
  texte = computed(() => {
    const jeton = this.stockage.jetonLien(this.gid());
    const lien = jeton ? `${location.origin}${location.pathname}#/voir/${this.gid()}/${jeton}` : undefined;
    const reste = this.pen().reste;
    return texteReleve(this.etat(), this.r()!, lien) + (reste ? `\nPenalites: ${fcfa(reste)}` : '');
  });
  lienSms = computed(() => `sms:${this.tel()}?body=${encodeURIComponent(this.texte())}`);
  // Numéro burkinabè à 8 chiffres : on ajoute l'indicatif +226 pour WhatsApp.
  lienWhatsapp = computed(() => `https://wa.me/${this.tel().length === 8 ? '226' + this.tel() : this.tel()}?text=${encodeURIComponent(this.texte())}`);
}
