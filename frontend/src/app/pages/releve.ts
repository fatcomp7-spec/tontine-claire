import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AvisService } from '../services/avis.service';
import { MODES, dateFr, fcfa, peutRetirer, releveMembre, texteReleve } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { penalitesMembre } from '../domaine/regles';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-releve',
  imports: [RouterLink, FormsModule],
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
      <a class="bouton secondaire" [routerLink]="['/g', gid(), 'm', mid(), 'annuel']">📄 Relevé de l'année (PDF)</a>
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
          @if (c.note) { <li class="discret note">« {{ c.note }} »</li> }
        } @empty { <li class="discret">Aucune cotisation.</li> }
      </ul></div>

      <h2>Fiche du membre</h2>
      @if (edition()) {
        <form class="carte" (ngSubmit)="enregistrer()">
          <label for="mnom">Nom</label><input id="mnom" name="mnom" [(ngModel)]="nom" required>
          <label for="mtel">Téléphone</label><input id="mtel" name="mtel" type="tel" inputmode="tel" [(ngModel)]="tel2" placeholder="70 00 00 00">
          <button type="submit" [disabled]="!nom.trim()">Enregistrer</button>
          <button type="button" class="secondaire" (click)="edition.set(false)">Annuler</button>
        </form>
      } @else {
        <button class="secondaire" (click)="ouvrirEdition()">✏️ Corriger le nom ou le numéro</button>
      }
      @if (peutRetirer()) {
        @if (retrait()) {
          <form class="carte" (ngSubmit)="retirer()">
            <label for="motif">Pourquoi retirer {{ r.membre.nom }} ?</label>
            <input id="motif" name="motif" [(ngModel)]="motif" required placeholder="Ex. : a quitté le village">
            <p class="discret">Les tours des membres suivants avancent d'une place. Le retrait reste visible dans l'historique.</p>
            <button type="submit" class="danger" [disabled]="!motif.trim()">Retirer du groupe</button>
            <button type="button" class="secondaire" (click)="retrait.set(false)">Annuler</button>
          </form>
        } @else {
          <button class="secondaire" (click)="retrait.set(true)">Retirer ce membre</button>
        }
      } @else {
        <p class="discret">Un membre ne peut plus être retiré une fois les cotisations commencées. Pour changer son tour, utilisez « Échanger deux tours » dans le calendrier.</p>
      }
    }
  `,
})
export class Releve {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  private router = inject(Router);
  private stockage = inject(StockageService);
  gid = input.required<string>();
  mid = input.required<string>();
  dateFr = dateFr; fcfa = fcfa; modes = MODES;
  edition = signal(false); retrait = signal(false);
  nom = ''; tel2 = ''; motif = '';
  peutRetirer = computed(() => peutRetirer(this.etat()));

  ouvrirEdition() { const m = this.r()!.membre; this.nom = m.nom; this.tel2 = m.tel; this.edition.set(true); }
  enregistrer() {
    this.service.ajouter(this.gid(), { type: 'membre_modifie', membreId: this.mid(), nom: this.nom.trim(), tel: this.tel2.trim() });
    this.edition.set(false);
    this.avis.montrer('Fiche du membre corrigée');
  }
  retirer() {
    const nom = this.r()!.membre.nom;
    this.service.ajouter(this.gid(), { type: 'membre_retire', membreId: this.mid(), motif: this.motif.trim() });
    this.avis.montrer(`${nom} a été retiré du groupe`);
    this.router.navigate(['/g', this.gid(), 'membres']);
  }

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
