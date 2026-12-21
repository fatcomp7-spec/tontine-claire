import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MODES, Mode, Pret, aujourdhui, dateFr, fcfa, nouvelId } from '../domaine/tontine';
import { pretsEnCours, soldeCaisse, verifierPret, verifierRemboursement } from '../domaine/regles';
import { refDejaUtilisee } from '../domaine/confiance';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-caisse',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Caisse et prêts</h1>
    <div class="carte">
      <div class="discret">Solde de la caisse du groupe</div>
      <div class="gros">{{ fcfa(solde()) }}</div>
      <div class="discret">Alimentée par les pénalités, les apports et les remboursements de prêts.</div>
    </div>
    <p class="carte-info">⚖️ Prêter de l'argent avec intérêt peut être encadré par la loi (microfinance, BCEAO). Restez entre membres, avec des règles votées par le groupe.</p>

    <h2>Prêts en cours ({{ encours().length }})</h2>
    @for (p of encours(); track p.id) {
      <div class="carte">
        <div><strong>{{ nom(p.membreId) }}</strong> · prêté {{ fcfa(p.montant) }}{{ p.taux ? ' à ' + p.taux + ' %' : '' }} le {{ dateFr(p.date) }}</div>
        <div>Remboursé {{ fcfa(p.rembourse) }} sur {{ fcfa(p.du) }} · <strong>reste {{ fcfa(p.reste) }}</strong></div>
        <div [class]="p.echeance < jour ? 'ko' : 'discret'">Échéance : {{ dateFr(p.echeance) }}{{ p.echeance < jour ? ' (dépassée)' : '' }}</div>
        @if (rembOuvert() === p.id) {
          <form (ngSubmit)="rembourser(p)">
            <label for="rm">Montant remboursé</label><input id="rm" name="m" type="number" inputmode="numeric" [(ngModel)]="rMontant">
            <fieldset><legend>Comment ?</legend><div class="choix">@for (m of modes; track m[0]) { <label><input type="radio" name="rmode" [value]="m[0]" [(ngModel)]="rMode"> {{ m[1] }}</label> }</div></fieldset>
            @if (rMode !== 'especes') { <label for="rref">Référence</label><input id="rref" name="rref" [(ngModel)]="rRef"> }
            @if (rembErreur().length) { <div class="erreurs" role="alert">@for (e of rembErreur(); track e) { <div>{{ e }}</div> }</div> }
            <button type="submit" [disabled]="!(rMontant > 0) || rMontant > p.reste || (rMode !== 'especes' && !rRef.trim())">✅ Enregistrer le remboursement</button>
            <button type="button" class="secondaire" (click)="rembOuvert.set(null)">Annuler</button>
          </form>
        } @else {
          <button class="secondaire" (click)="ouvrirRemb(p)">💵 Enregistrer un remboursement</button>
        }
      </div>
    } @empty { <p class="discret">Aucun prêt en cours.</p> }

    <h2>Accorder un prêt</h2>
    <form class="carte" (ngSubmit)="preter()">
      <label for="pm">À qui ?</label>
      <select id="pm" name="pm" [(ngModel)]="pMembre">@for (m of etat().membres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }</select>
      <label for="pmontant">Montant (F CFA)</label><input id="pmontant" name="pmontant" type="number" inputmode="numeric" [(ngModel)]="pMontant">
      <label for="ptaux">Intérêt (% pour toute la durée, 0 = sans intérêt)</label><input id="ptaux" name="ptaux" type="number" inputmode="decimal" [(ngModel)]="pTaux">
      <label for="pech">À rembourser avant le</label><input id="pech" name="pech" type="date" [(ngModel)]="pEcheance">
      <fieldset><legend>Comment ?</legend><div class="choix">@for (m of modes; track m[0]) { <label><input type="radio" name="pmode" [value]="m[0]" [(ngModel)]="pMode"> {{ m[1] }}</label> }</div></fieldset>
      @if (pMode !== 'especes') { <label for="pref">Référence</label><input id="pref" name="pref" [(ngModel)]="pRef"> }
      @if (pMontant > 0) { <p class="discret">À rembourser : {{ fcfa(pMontant * (1 + (pTaux || 0) / 100)) }}</p> }
      @if (erreurs().length) { <div class="erreurs" role="alert">@for (e of erreurs(); track e) { <div>{{ e }}</div> }</div> }
      <button type="submit">🤝 Accorder le prêt</button>
    </form>

    <h2>Mouvement de caisse</h2>
    <form class="carte" (ngSubmit)="mouvement()">
      <fieldset><legend class="sans-marge">Entrée ou sortie ?</legend><div class="choix">
        <label><input type="radio" name="sens" value="entree" [(ngModel)]="mSens"> Entrée (apport, don…)</label>
        <label><input type="radio" name="sens" value="sortie" [(ngModel)]="mSens"> Sortie (dépense…)</label>
      </div></fieldset>
      <label for="mm">Montant (F CFA)</label><input id="mm" name="mm" type="number" inputmode="numeric" [(ngModel)]="mMontant">
      <label for="mmotif">Motif (visible par tous)</label><input id="mmotif" name="mmotif" [(ngModel)]="mMotif" placeholder="Ex. : apport de départ, achat du cahier">
      <button type="submit" [disabled]="!(mMontant > 0) || !mMotif.trim() || (mSens === 'sortie' && mMontant > solde())">Enregistrer</button>
    </form>

    <h2>Historique de la caisse</h2>
    <div class="carte"><ul class="liste">
      @for (m of mouvements(); track $index) {
        <li><span>{{ m.motif }}<br><span class="discret">{{ dateFr(m.date) }}</span></span>
          <strong [class]="m.sens === 'entree' ? 'ok' : 'ko'">{{ m.sens === 'entree' ? '+' : '−' }}{{ fcfa(m.montant) }}</strong></li>
      } @empty { <li class="discret">Aucun mouvement.</li> }
    </ul></div>
  `,
})
export class Caisse {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; jour = aujourdhui();
  modes = Object.entries(MODES);
  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  solde = computed(() => soldeCaisse(this.etat()));
  encours = computed(() => pretsEnCours(this.etat()));
  mouvements = computed(() => [...this.etat().caisse].reverse());
  erreurs = signal<string[]>([]);
  rembErreur = signal<string[]>([]);
  rembOuvert = signal<string | null>(null);
  nom = (id: string) => this.etat().membres.find((m) => m.id === id)?.nom ?? '?';

  pMembre = ''; pMontant = 0; pTaux = 0; pEcheance = ''; pMode: Mode = 'especes'; pRef = '';
  rMontant = 0; rMode: Mode = 'especes'; rRef = '';
  mSens: 'entree' | 'sortie' = 'entree'; mMontant = 0; mMotif = '';

  ngOnInit() { this.pMembre = this.etat().membres[0]?.id ?? ''; }

  private refErreur(ref: string): string | null {
    const deja = refDejaUtilisee(this.service.journal(this.gid()), ref);
    return deja ? deja + ' Une même transaction ne peut pas compter deux fois.' : null;
  }
  preter() {
    const s = { membreId: this.pMembre, montant: Number(this.pMontant), taux: Number(this.pTaux) || 0, echeance: this.pEcheance };
    const ref = this.pMode === 'especes' ? '' : this.pRef.trim();
    const pb = verifierPret(this.etat(), s);
    if (this.pMode !== 'especes' && !ref) pb.push('Saisissez la référence de la transaction Mobile Money.');
    const deja = this.refErreur(ref);
    if (deja) pb.push(deja);
    this.erreurs.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'pret_accorde', pretId: nouvelId('pr'), ...s, mode: this.pMode, ref });
    this.avis.montrer(`Prêt de ${fcfa(s.montant)} à ${this.nom(s.membreId)} enregistré`);
    this.pMontant = 0; this.pTaux = 0; this.pEcheance = ''; this.pRef = '';
  }
  ouvrirRemb(p: Pret) { this.rembOuvert.set(p.id); this.rMontant = p.reste; this.rMode = 'especes'; this.rRef = ''; this.rembErreur.set([]); }
  rembourser(p: Pret) {
    const ref = this.rMode === 'especes' ? '' : this.rRef.trim();
    const pb = verifierRemboursement(this.etat(), p.id, Number(this.rMontant), this.rMode, ref);
    const deja = this.refErreur(ref);
    if (deja) pb.push(deja);
    this.rembErreur.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'remboursement', remboursementId: nouvelId('r'), pretId: p.id, montant: Number(this.rMontant),
      mode: this.rMode, ref });
    this.rembOuvert.set(null);
    this.avis.montrer('Remboursement enregistré');
  }
  mouvement() {
    this.service.ajouter(this.gid(), { type: 'caisse_mouvement', mouvementId: nouvelId('mv'), sens: this.mSens, montant: Number(this.mMontant), motif: this.mMotif.trim() });
    this.avis.montrer(this.mSens === 'entree' ? 'Entrée en caisse enregistrée' : 'Sortie de caisse enregistrée');
    this.mMontant = 0; this.mMotif = '';
  }
}
