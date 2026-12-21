import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MODES, Mode, dateFr, fcfa, nouvelId } from '../domaine/tontine';
import { LigneRetard, membresEnRetard, texteRappel, verifierEncaissementPenalite } from '../domaine/regles';
import { refDejaUtilisee } from '../domaine/confiance';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-retards',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Retards et rappels</h1>
    @if (!etat().reglement.penalite) {
      <p class="discret">Pas de pénalité de retard. <a [routerLink]="['/g', gid(), 'reglement']">Fixer le règlement</a></p>
    }
    @for (l of lignes(); track l.membre.id) {
      <div class="carte">
        <div class="titre-carte">{{ l.membre.nom }}</div>
        @if (l.impayes.length) { <div class="ko">Cotisation non reçue : {{ l.impayes.length > 1 ? 'tours' : 'tour' }} {{ l.impayes.join(', ') }}</div> }
        @if (l.penalites.reste) { <div class="ko">Pénalités à payer : {{ fcfa(l.penalites.reste) }} <span class="discret">({{ l.penalites.nbPenalisables }} retard(s) · déjà payé {{ fcfa(l.penalites.payee) }})</span></div> }
        @for (p of l.pretsEnRetard; track p.id) { <div class="ko">Prêt : reste {{ fcfa(p.reste) }}, échéance {{ dateFr(p.echeance) }} dépassée</div> }
        @if (tel(l)) {
          <a class="bouton" [href]="sms(l)">✉️ Rappel par SMS</a>
          <a class="bouton secondaire" [href]="whatsapp(l)" target="_blank" rel="noopener">💬 Rappel par WhatsApp</a>
        } @else { <p class="discret">Pas de numéro : rappel de vive voix.</p> }
        @if (l.penalites.reste) {
          @if (ouvert() === l.membre.id) {
            <form (ngSubmit)="encaisser(l)">
              <label for="pen-montant">Montant reçu</label>
              <input id="pen-montant" name="montant" type="number" inputmode="numeric" [(ngModel)]="montant">
              <fieldset><legend>Comment ?</legend><div class="choix">@for (m of modes; track m[0]) { <label><input type="radio" name="mode" [value]="m[0]" [(ngModel)]="mode"> {{ m[1] }}</label> }</div></fieldset>
              @if (mode !== 'especes') { <label for="pen-ref">Référence</label><input id="pen-ref" name="ref" [(ngModel)]="ref"> }
              @if (erreur().length) { <div class="erreurs" role="alert">@for (e of erreur(); track e) { <div>{{ e }}</div> }</div> }
              <button type="submit" [disabled]="!(montant > 0) || (mode !== 'especes' && !ref.trim())">✅ Enregistrer la pénalité payée</button>
              <button type="button" class="secondaire" (click)="ouvert.set(null)">Annuler</button>
            </form>
          } @else {
            <button class="secondaire" (click)="ouvrir(l)">💰 Encaisser la pénalité</button>
          }
        }
      </div>
    } @empty {
      <div class="carte ok">✅ Personne n'est en retard.</div>
    }
  `,
})
export class Retards {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr;
  modes = Object.entries(MODES);
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  lignes = computed(() => membresEnRetard(this.etat()));
  ouvert = signal<string | null>(null);
  erreur = signal<string[]>([]);
  montant = 0; mode: Mode = 'especes'; ref = '';

  tel(l: LigneRetard) { return l.membre.tel.replace(/\D/g, ''); }
  sms(l: LigneRetard) { return `sms:${this.tel(l)}?body=${encodeURIComponent(texteRappel(this.etat(), l))}`; }
  whatsapp(l: LigneRetard) { const t = this.tel(l); return `https://wa.me/${t.length === 8 ? '226' + t : t}?text=${encodeURIComponent(texteRappel(this.etat(), l))}`; }
  ouvrir(l: LigneRetard) { this.ouvert.set(l.membre.id); this.montant = l.penalites.reste; this.mode = 'especes'; this.ref = ''; this.erreur.set([]); }
  encaisser(l: LigneRetard) {
    const ref = this.mode === 'especes' ? '' : this.ref.trim();
    const pb = verifierEncaissementPenalite(Number(this.montant), l.penalites.reste, this.mode, ref);
    if (ref) {
      const deja = refDejaUtilisee(this.service.journal(this.gid()), ref);
      if (deja) pb.push(deja + ' Une même transaction ne peut pas compter deux fois.');
    }
    this.erreur.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'penalite_payee', penaliteId: nouvelId('p'), membreId: l.membre.id,
      montant: Number(this.montant), mode: this.mode, ref });
    this.ouvert.set(null);
    this.avis.montrer('Pénalité payée enregistrée');
  }
}
