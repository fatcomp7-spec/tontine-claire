import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MODES, Mode, calendrier, cotisationsValides, dateFr, fcfa, nouvelId, tourEnCours, verifierCotisation } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { lireSms, refDejaUtilisee } from '../domaine/confiance';
import { MontantsRapides } from './montants-rapides';

@Component({
  selector: 'app-cotiser',
  imports: [FormsModule, RouterLink, MontantsRapides],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Enregistrer une cotisation</h1>
    @if (!etat().membres.length) {
      <p>Ajoutez d'abord des membres. <a [routerLink]="['/g', gid(), 'membres']">Membres</a></p>
    } @else {
      <details class="carte" [open]="smsOuvert">
        <summary>📩 Payé par Mobile Money ? Collez le SMS reçu</summary>
        <textarea id="sms" name="sms" rows="4" [(ngModel)]="sms" placeholder="Appui long dans vos messages → Copier, puis appui long ici → Coller"></textarea>
        <button type="button" class="secondaire" (click)="lire()" [disabled]="!sms.trim()">🔎 Lire le SMS</button>
        @if (lu()) { <div class="discret">{{ lu() }}</div> }
      </details>
      <form class="carte" (ngSubmit)="enregistrer()">
        <label for="tour">Tour</label>
        <select id="tour" name="tour" [ngModel]="tour()" (ngModelChange)="choisirTour($event)">
          @for (t of cal(); track t.numero) { <option [ngValue]="t.numero">Tour {{ t.numero }} · {{ dateFr(t.date) }} · {{ t.beneficiaire.nom }}</option> }
        </select>
        <fieldset>
          <legend>Qui a payé ?</legend>
          <div class="choix membres">
            @for (m of membres(); track m.id) {
              <label [class.paye]="m.paye">
                <input type="radio" name="membre" [value]="m.id" [ngModel]="membreId()" (ngModelChange)="membreId.set($event)">
                <span>{{ m.nom }}</span>
                @if (m.paye) { <span class="badge ok">Déjà payé</span> } @else { <span class="badge ko">À payer</span> }
              </label>
            }
          </div>
        </fieldset>
        @if (aPayer().length > 1) {
          <label for="nb">Nombre de tours payés</label>
          <select id="nb" name="nb" [ngModel]="nbTours()" (ngModelChange)="nbTours.set(+$event)">
            @for (t of aPayer(); track t; let i = $index) { <option [ngValue]="i + 1">{{ libelleNb(i, t) }}</option> }
          </select>
          @if (nbTours() > 1) { <p class="carte-info">Tours {{ toursChoisis().join(', ') }} : {{ fcfa(montant * nbTours()) }} en tout ({{ fcfa(montant) }} par tour).</p> }
        }
        <label for="montant">Montant {{ nbTours() > 1 ? 'par tour' : '' }} (F CFA)</label>
        <input id="montant" name="montant" type="number" inputmode="numeric" min="1" [(ngModel)]="montant" aria-describedby="montant-lu">
        <app-montants-rapides [habituel]="etat().groupe?.montant ?? null" (choisi)="montant = $event" />
        <div id="montant-lu" class="montant-lu">{{ montant > 0 ? fcfa(montant) : '' }}</div>
        <fieldset>
          <legend>Comment ?</legend>
          <div class="choix">
            @for (m of modes; track m.cle) { <label><input type="radio" name="mode" [value]="m.cle" [(ngModel)]="mode"> {{ m.label }}</label> }
          </div>
        </fieldset>
        @if (mode !== 'especes') {
          <label for="ref">Référence de la transaction (dans le SMS reçu)</label>
          <input id="ref" name="ref" [(ngModel)]="ref" autocomplete="off" placeholder="Ex. : PP241217.1530.A12345">
          @if (refUtilisee(); as r) { <div class="ko">⚠️ {{ r }}</div> }
        }
        <label for="note">Note (facultatif)</label>
        <input id="note" name="note" [(ngModel)]="note" maxlength="120" placeholder="Ex. : payé par son mari">
        @if (!toursChoisis().length) { <div class="carte-info">Ce membre a déjà payé tous les tours restants. Choisissez un autre membre ou un autre tour.</div> }
        @if (erreurs().length) { <div class="erreurs" role="alert">@for (e of erreurs(); track e) { <div>{{ e }}</div> }</div> }
        <button type="submit" [disabled]="!toursChoisis().length">✅ Enregistrer</button>
      </form>
      <p class="discret">Une cotisation enregistrée ne peut pas être effacée. En cas d'erreur, on l'annule depuis l'historique et l'annulation reste visible.</p>
    }
  `,
})
export class Cotiser {
  private service = inject(GroupesService);
  private router = inject(Router);
  gid = input.required<string>();
  dateFr = dateFr; fcfa = fcfa;
  modes = Object.entries(MODES).map(([cle, label]) => ({ cle, label }));

  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  cal = computed(() => calendrier(this.etat()));
  erreurs = signal<string[]>([]);
  tour = signal(1);
  membreId = signal(''); montant = 0; mode: Mode = 'especes'; ref = ''; note = '';
  nbTours = signal(1);
  /** Tours que ce membre n'a pas encore payés, à partir du tour choisi : on peut en payer plusieurs d'avance. */
  aPayer = computed(() => {
    const payes = new Set(cotisationsValides(this.etat()).filter((c) => c.membreId === this.membreId()).map((c) => c.tour));
    return this.cal().map((t) => t.numero).filter((n) => n >= this.tour() && !payes.has(n));
  });
  libelleNb(i: number, t: number) { return i ? `${i + 1} tours (jusqu'au tour ${t})` : '1 tour'; }
  toursChoisis = computed(() => this.aPayer().slice(0, Math.max(1, this.nbTours())));

  /** Membres du tour choisi : ceux qui doivent encore payer d'abord. */
  membres = computed(() => {
    const payes = new Set(cotisationsValides(this.etat()).filter((c) => c.tour === this.tour()).map((c) => c.membreId));
    return this.etat().membres.map((m) => ({ ...m, paye: payes.has(m.id) })).sort((a, b) => Number(a.paye) - Number(b.paye));
  });

  sms = ''; smsOuvert = false; lu = signal('');
  refUtilisee = () => (this.mode === 'especes' ? null : refDejaUtilisee(this.service.journal(this.gid()), this.ref));

  /** Remplit le formulaire à partir du SMS ; le trésorier vérifie avant d'enregistrer. */
  lire() {
    const r = lireSms(this.sms);
    const trouve: string[] = [];
    if (r.mode) { this.mode = r.mode; trouve.push(MODES[r.mode]); }
    if (r.montant) { this.montant = r.montant; trouve.push(r.montant + ' F'); }
    if (r.ref) { this.ref = r.ref; trouve.push('réf. ' + r.ref); }
    if (r.telephone) {
      const m = this.etat().membres.find((x) => x.tel.replace(/\D/g, '').slice(-8) === r.telephone);
      if (m) { this.membreId.set(m.id); trouve.push(m.nom); } else trouve.push('numéro ' + r.telephone + ' (aucun membre avec ce numéro)');
    }
    if (!r.mode && r.ref && this.mode === 'especes') this.mode = 'autre';
    this.lu.set(trouve.length ? 'Trouvé : ' + trouve.join(' · ') + '. Vérifiez avant d’enregistrer.' : 'Rien trouvé dans ce texte. Remplissez à la main.');
  }

  ngOnInit() {
    this.choisirTour(tourEnCours(this.etat())?.numero ?? 1);
    this.montant = this.etat().groupe?.montant ?? 0;
  }

  choisirTour(n: number) {
    this.tour.set(Number(n));
    this.membreId.set(this.membres().find((m) => !m.paye)?.id ?? this.membres()[0]?.id ?? '');
    this.nbTours.set(1);
  }

  enregistrer() {
    const tours = this.toursChoisis();
    if (!tours.length) {
      this.erreurs.set(['Ce membre a déjà payé tous les tours restants.']);
      return;
    }
    const lot = tours.length > 1 ? nouvelId('l') : undefined;
    const base = { membreId: this.membreId(), montant: Number(this.montant), mode: this.mode,
      ref: this.mode === 'especes' ? '' : this.ref.trim(), ...(this.note.trim() ? { note: this.note.trim() } : {}), ...(lot ? { lot } : {}) };
    // Tout est vérifié avant d'écrire : soit tous les tours sont enregistrés, soit aucun.
    const pb = [...new Set(tours.flatMap((tour) => verifierCotisation(this.etat(), { ...base, tour })))];
    const dejaVue = this.refUtilisee();
    if (dejaVue) pb.push(dejaVue + ' Une même transaction ne peut pas compter deux fois.');
    this.erreurs.set(pb);
    if (pb.length) return;
    const ids = tours.map((tour) => {
      const cotisationId = nouvelId('c');
      this.service.ajouter(this.gid(), { type: 'cotisation', cotisationId, tour, ...base });
      return cotisationId;
    });
    this.router.navigate(['/g', this.gid(), 'recu', ids[0]]);
  }
}
