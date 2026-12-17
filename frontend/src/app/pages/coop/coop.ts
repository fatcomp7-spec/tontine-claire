import { Component, Directive, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MODES, Mode, Qualite, dateFr, fcfa, kg, libelle, nouvelId, telAffiche } from '../../domaine/tontine';
import {
  QUALITES, comptes, compteProducteur, etatCooperative, resumeCoop, texteBon, texteReleveProducteur, totauxParProduit,
  verifierCollecte, verifierPaiement,
} from '../../domaine/cooperative';
import { messageErreur } from '../../services/api.service';
import { AvisService } from '../../services/avis.service';
import { GroupesService } from '../../services/groupes.service';

/** Base commune : l'état de la coopérative, recalculé à chaque écriture. */
@Directive()
abstract class PageCoop {
  protected service = inject(GroupesService);
  protected avis = inject(AvisService);
  gid = input.required<string>();
  fcfa = fcfa; kg = kg; dateFr = dateFr; telAffiche = telAffiche; modes = MODES; listeModes = Object.entries(MODES);
  qualites = Object.entries(QUALITES) as [Qualite, string][];
  e = computed(() => (this.service.version(), etatCooperative(this.service.journal(this.gid()))!));
  tel = (t: string) => t.replace(/\D/g, '');
  telIntl = (t: string) => { const x = this.tel(t); return x.length === 8 ? '226' + x : x; };
}

@Component({
  selector: 'app-coop-tableau',
  imports: [RouterLink],
  template: `
    <a class="retour" routerLink="/">← Mes groupes</a>
    @if (e(); as e) {
      <h1><span aria-hidden="true">🌾</span> {{ e.nom }}</h1>
      <div class="carte vedette">
        <div class="discret">Collecté depuis le début</div>
        <div class="gros">{{ kg(r().kg) }}</div>
        <div>Valeur : <strong>{{ fcfa(r().du) }}</strong> · payé aux producteurs : {{ fcfa(r().paye) }}</div>
        @if (r().reste > 0) { <div class="ko">Reste à payer : {{ fcfa(r().reste) }} ({{ r().producteursAPayer }} {{ r().producteursAPayer > 1 ? 'producteurs' : 'producteur' }})</div> }
        @else { <div class="ok">✅ Tous les producteurs sont payés</div> }
      </div>
      <div class="grille">
        <a class="bouton c-cotisation" [routerLink]="['/c', gid(), 'collecte']"><span aria-hidden="true">⚖️</span>Nouvelle pesée</a>
        <a class="bouton c-membres" [routerLink]="['/c', gid(), 'producteurs']"><span aria-hidden="true">👩‍🌾</span>Producteurs</a>
        <a class="bouton c-tours" [routerLink]="['/c', gid(), 'prix']"><span aria-hidden="true">🏷️</span>Prix au kg</a>
        <a class="bouton c-historique" [routerLink]="['/c', gid(), 'journal']"><span aria-hidden="true">📖</span>Historique</a>
      </div>
      <a class="bouton secondaire" [routerLink]="['/rapport', gid()]">📄 Rapport pour les partenaires</a>
      <h2>Par produit</h2>
      <div class="carte"><ul class="liste">
        @for (t of produits(); track t.produit) {
          <li><span><strong>{{ t.produit }}</strong><br><span class="discret">A {{ kg(t.parQualite.A) }} · B {{ kg(t.parQualite.B) }} · C {{ kg(t.parQualite.C) }}</span></span>
            <span>{{ kg(t.kg) }}<br><strong>{{ fcfa(t.montant) }}</strong></span></li>
        }
      </ul></div>
      @if (connecte()) {
        <p [class]="attente() ? 'discret ko' : 'discret ok'">{{ attente() ? '⏳ ' + attente() + " action(s) en attente d'envoi" : '☁️ Tout est sauvegardé en ligne' }}</p>
        <button class="secondaire" (click)="partager()">🔗 Partager le lien de consultation</button>
        <p class="discret">Chaque producteur voit les pesées et les paiements, sans rien pouvoir modifier.</p>
        @if (erreur()) { <div class="erreurs" role="alert">{{ erreur() }}</div> }
      }
    }
  `,
})
export class CoopTableau extends PageCoop {
  r = computed(() => resumeCoop(this.e()));
  produits = computed(() => totauxParProduit(this.e()));
  connecte = computed(() => (this.service.version(), !!this.service.session()));
  attente = computed(() => (this.service.version(), this.service.enAttente(this.gid())));
  erreur = signal<string | null>(null);
  ngOnInit() { void this.service.synchroniser(this.gid()); }
  async partager() {
    try {
      const lien = await this.service.lienConsultation(this.gid());
      location.href = `https://wa.me/?text=${encodeURIComponent(`${this.e().nom} : pesées et paiements de la coopérative, visibles par tous. ${lien}`)}`;
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
}

@Component({
  selector: 'app-coop-collecte',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1><span aria-hidden="true">⚖️</span> Pesée</h1>
    @if (!e().producteurs.length) {
      <p>Ajoutez d'abord les producteurs. <a [routerLink]="['/c', gid(), 'producteurs']">Producteurs</a></p>
    } @else {
      <form class="carte" (ngSubmit)="enregistrer()">
        <label for="prod">Producteur</label>
        <select id="prod" name="prod" [(ngModel)]="producteurId">@for (p of e().producteurs; track p.id) { <option [value]="p.id">{{ p.nom }}{{ p.village ? ' (' + p.village + ')' : '' }}</option> }</select>
        <fieldset><legend>Produit</legend><div class="choix">@for (p of e().produits; track p) { <label><input type="radio" name="produit" [value]="p" [(ngModel)]="produit" (ngModelChange)="majPrix()"> {{ p }}</label> }</div></fieldset>
        <fieldset><legend>Qualité</legend><div class="choix">@for (q of qualites; track q[0]) { <label><input type="radio" name="qualite" [value]="q[0]" [(ngModel)]="qualite" (ngModelChange)="majPrix()"> {{ q[1] }}</label> }</div></fieldset>
        <label for="poids">Poids (kg)</label>
        <input id="poids" name="poids" type="number" inputmode="decimal" step="0.1" min="0" [(ngModel)]="poids">
        <label for="prix">Prix au kg (F CFA)</label>
        <input id="prix" name="prix" type="number" inputmode="numeric" [(ngModel)]="prixKg">
        @if (poids > 0 && prixKg > 0) { <div class="carte-info">{{ kg(poids) }} × {{ fcfa(prixKg) }} = <strong>{{ fcfa(poids * prixKg) }}</strong></div> }
        @if (erreurs().length) { <div class="erreurs" role="alert">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
        <button type="submit">✅ Enregistrer la pesée</button>
      </form>
    }
  `,
})
export class CoopCollecte extends PageCoop {
  private router = inject(Router);
  erreurs = signal<string[]>([]);
  producteurId = ''; produit = ''; qualite: Qualite = 'A'; poids = 0; prixKg = 0;
  ngOnInit() { this.producteurId = this.e().producteurs[0]?.id ?? ''; this.produit = this.e().produits[0] ?? ''; this.majPrix(); }
  majPrix() { this.prixKg = this.e().prix[this.produit]?.[this.qualite] ?? this.prixKg; }
  enregistrer() {
    const s = { producteurId: this.producteurId, produit: this.produit, qualite: this.qualite, poidsKg: Number(this.poids), prixKg: Number(this.prixKg) };
    const pb = verifierCollecte(this.e(), s);
    this.erreurs.set(pb);
    if (pb.length) return;
    const collecteId = nouvelId('k');
    this.service.ajouter(this.gid(), { type: 'collecte', collecteId, ...s });
    this.router.navigate(['/c', this.gid(), 'bon', collecteId]);
  }
}

@Component({
  selector: 'app-coop-bon',
  imports: [RouterLink],
  template: `
    @if (c(); as c) {
      <h1>✅ Pesée enregistrée</h1>
      <div class="carte recu">
        <div class="discret">Bon de pesée n° {{ c.id.slice(-8).toUpperCase() }}</div>
        <div class="titre-carte">{{ p()?.nom }}</div>
        <div class="gros">{{ kg(c.poidsKg) }}</div>
        <div>{{ c.produit }} · qualité {{ c.qualite }} · {{ fcfa(c.prixKg) }}/kg</div>
        <div><strong>{{ fcfa(c.montant) }}</strong> · {{ dateFr(c.date) }}</div>
      </div>
      @if (tel(p()?.tel ?? '')) {
        <a class="bouton" [href]="'sms:' + tel(p()!.tel) + '?body=' + texte()">✉️ Envoyer le bon par SMS</a>
        <a class="bouton secondaire" [href]="'https://wa.me/' + telIntl(p()!.tel) + '?text=' + texte()" target="_blank" rel="noopener">💬 Par WhatsApp</a>
      } @else { <p class="discret">Pas de numéro : montrez cet écran au producteur.</p> }
      <a class="bouton secondaire" [routerLink]="['/c', gid(), 'collecte']">⚖️ Pesée suivante</a>
      <a class="bouton secondaire" [routerLink]="['/c', gid()]">Terminer</a>
    }
  `,
})
export class CoopBon extends PageCoop {
  cid = input.required<string>();
  c = computed(() => this.e().collectes.find((x) => x.id === this.cid()));
  p = computed(() => this.e().producteurs.find((x) => x.id === this.c()?.producteurId));
  texte = computed(() => encodeURIComponent(texteBon(this.e(), this.cid())));
}

@Component({
  selector: 'app-coop-producteurs',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1>Producteurs ({{ e().producteurs.length }})</h1>
    <div class="carte"><ul class="liste">
      @for (c of liste(); track c.producteur.id) {
        <li><a [routerLink]="['/c', gid(), 'p', c.producteur.id]"><strong>{{ c.producteur.nom }}</strong><br>
          <span class="discret">{{ c.producteur.village || '—' }} · {{ kg(c.kg) }} livrés</span></a>
          @if (c.reste > 0) { <span class="badge ko">Dû {{ fcfa(c.reste) }}</span> } @else { <span class="badge ok">Payé</span> }</li>
      } @empty { <li class="discret">Aucun producteur.</li> }
    </ul></div>
    <form class="carte" #f="ngForm" (ngSubmit)="ajouter()">
      <h2 class="sans-marge">Ajouter un producteur</h2>
      <label for="nom">Nom</label><input id="nom" name="nom" [(ngModel)]="nom" required autocomplete="off">
      <label for="village">Village</label><input id="village" name="village" [(ngModel)]="village">
      <label for="tel">Téléphone (pour les bons de pesée)</label><input id="tel" name="tel" type="tel" inputmode="tel" [(ngModel)]="telephone">
      <button type="submit" [disabled]="!nom.trim()">➕ Ajouter</button>
    </form>
  `,
})
export class CoopProducteurs extends PageCoop {
  liste = computed(() => comptes(this.e()));
  nom = ''; village = ''; telephone = '';
  ajouter() {
    this.service.ajouter(this.gid(), { type: 'membre_ajoute', membreId: nouvelId('m'), nom: this.nom.trim(), tel: this.telephone.trim(), village: this.village.trim() });
    this.avis.montrer(`Producteur ajouté : ${this.nom.trim()}`);
    this.nom = ''; this.telephone = ''; // le village reste : on enregistre souvent tout un village à la suite
  }
}

@Component({
  selector: 'app-coop-producteur',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid(), 'producteurs']">← Producteurs</a>
    @if (c(); as c) {
      <h1>{{ c.producteur.nom }}</h1>
      <div class="carte">
        <div class="discret">{{ c.producteur.village }}{{ c.producteur.tel ? ' · ' + telAffiche(c.producteur.tel) : '' }}</div>
        <div>Livré : <strong>{{ kg(c.kg) }}</strong> pour {{ fcfa(c.du) }}</div>
        <div>Payé : {{ fcfa(c.paye) }}</div>
        <div class="gros" [class.ko]="c.reste > 0">{{ c.reste > 0 ? 'Reste ' + fcfa(c.reste) : '✅ Tout est payé' }}</div>
      </div>
      @if (c.reste > 0) {
        <form class="carte" (ngSubmit)="payer()">
          <h2 class="sans-marge">Payer le producteur</h2>
          <label for="m">Montant (F CFA)</label><input id="m" name="m" type="number" inputmode="numeric" [(ngModel)]="montant">
          <fieldset><legend>Comment ?</legend><div class="choix">@for (m of listeModes; track m[0]) { <label><input type="radio" name="mode" [value]="m[0]" [(ngModel)]="mode"> {{ m[1] }}</label> }</div></fieldset>
          @if (mode !== 'especes') { <label for="ref">Référence de la transaction</label><input id="ref" name="ref" [(ngModel)]="ref"> }
          @if (erreurs().length) { <div class="erreurs" role="alert">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
          <button type="submit">💵 Enregistrer le paiement</button>
        </form>
      }
      @if (tel(c.producteur.tel)) {
        <a class="bouton secondaire" [href]="'sms:' + tel(c.producteur.tel) + '?body=' + texte()">✉️ Envoyer son relevé par SMS</a>
      }
      <h2>Pesées</h2>
      <div class="carte"><ul class="liste">
        @for (k of c.collectes; track k.id) {
          <li [class.barree]="k.annulee"><span>{{ k.produit }} {{ k.qualite }} · {{ dateFr(k.date) }}<br><span class="discret">{{ kg(k.poidsKg) }} × {{ fcfa(k.prixKg) }}{{ k.annulee ? ' · annulée : ' + k.annulee.motif : '' }}</span></span><strong>{{ fcfa(k.montant) }}</strong></li>
        } @empty { <li class="discret">Aucune pesée.</li> }
      </ul></div>
      <h2>Paiements</h2>
      <div class="carte"><ul class="liste">
        @for (p of c.paiements; track p.id) { <li><span>{{ dateFr(p.date) }}<br><span class="discret">{{ modes[p.mode] }}{{ p.ref ? ' · ' + p.ref : '' }}</span></span><strong>{{ fcfa(p.montant) }}</strong></li> }
        @empty { <li class="discret">Aucun paiement.</li> }
      </ul></div>
    }
  `,
})
export class CoopProducteur extends PageCoop {
  pid = input.required<string>();
  c = computed(() => compteProducteur(this.e(), this.pid()));
  texte = computed(() => encodeURIComponent(texteReleveProducteur(this.e(), this.c()!)));
  erreurs = signal<string[]>([]);
  montant = 0; mode: Mode = 'especes'; ref = '';
  ngOnInit() { this.montant = this.c()?.reste ?? 0; }
  payer() {
    const ref = this.mode === 'especes' ? '' : this.ref.trim();
    const pb = verifierPaiement(this.e(), this.pid(), Number(this.montant), this.mode, ref);
    this.erreurs.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'paiement_producteur', paiementId: nouvelId('pp'), producteurId: this.pid(), montant: Number(this.montant), mode: this.mode, ref });
    this.avis.montrer(`Paiement de ${fcfa(Number(this.montant))} enregistré`);
    this.montant = this.c()?.reste ?? 0; this.ref = '';
  }
}

@Component({
  selector: 'app-coop-prix',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1><span aria-hidden="true">🏷️</span> Prix au kg</h1>
    <p class="discret">Prix proposés automatiquement à la pesée. Chaque changement reste dans l'historique, visible des producteurs.</p>
    @for (p of e().produits; track p; let i = $index) {
      <div class="carte">
        <div class="titre-carte">{{ p }}</div>
        @for (q of qualites; track q[0]) {
          <label [for]="'prix-' + i + '-' + q[0]">{{ q[1] }} : actuellement {{ e().prix[p]?.[q[0]] ? fcfa(e().prix[p]![q[0]]!) : 'non fixé' }}</label>
          <input [id]="'prix-' + i + '-' + q[0]" type="number" inputmode="numeric" min="0" [name]="p + q[0]" [(ngModel)]="saisie[p + q[0]]">
        }
      </div>
    }
    <button (click)="enregistrer()">✅ Enregistrer les prix</button>
  `,
})
export class CoopPrix extends PageCoop {
  private router = inject(Router);
  saisie: Record<string, number | null> = {};
  ngOnInit() { for (const p of this.e().produits) for (const [q] of this.qualites) this.saisie[p + q] = this.e().prix[p]?.[q] ?? null; }
  enregistrer() {
    let n = 0;
    for (const p of this.e().produits) for (const [q] of this.qualites) {
      const v = Number(this.saisie[p + q]);
      if (v > 0 && v !== this.e().prix[p]?.[q]) { this.service.ajouter(this.gid(), { type: 'prix_fixe', produit: p, qualite: q, prixKg: v }); n++; }
    }
    this.avis.montrer(n ? `${n} ${n > 1 ? 'prix enregistrés' : 'prix enregistré'}` : 'Aucun prix modifié');
    this.router.navigate(['/c', this.gid()]);
  }
}

@Component({
  selector: 'app-coop-journal',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1>Historique</h1>
    <p class="discret">Rien ne peut être effacé. Une pesée erronée s'annule avec un motif, visible de tous.</p>
    <div class="carte"><ul class="liste journal">
      @for (l of lignes(); track l.id) {
        <li><span class="discret">{{ l.quand }}</span><span [class.barree]="l.annulee">{{ l.texte }}</span>
          @if (l.annulable) {
            @if (annulation() === l.collecteId) {
              <form (ngSubmit)="annuler(l.collecteId!)" class="plein">
                <label for="motif">Pourquoi annuler ?</label><input id="motif" name="motif" [(ngModel)]="motif" required>
                <button type="submit" class="danger" [disabled]="!motif.trim()">Confirmer l'annulation</button>
                <button type="button" class="secondaire" (click)="annulation.set(null)">Garder</button>
              </form>
            } @else { <button class="danger petit" (click)="annulation.set(l.collecteId!); motif = ''">Annuler cette pesée</button> }
          }
        </li>
      }
    </ul></div>
  `,
})
export class CoopJournal extends PageCoop {
  annulation = signal<string | null>(null);
  motif = '';
  lignes = computed(() => {
    const e = this.e();
    const nom = (id: string) => e.producteurs.find((p) => p.id === id)?.nom ?? '?';
    return [...this.service.journal(this.gid())].reverse().map((ev) => {
      const k = ev.type === 'collecte' ? e.collectes.find((x) => x.id === ev.collecteId) : undefined;
      return { id: ev.id, quand: `${dateFr(ev.date)} ${ev.date.slice(11, 16)}`, texte: libelle(ev, nom), annulee: !!k?.annulee, annulable: !!k && !k.annulee, collecteId: k?.id };
    });
  });
  annuler(collecteId: string) {
    this.service.ajouter(this.gid(), { type: 'collecte_annulee', collecteId, motif: this.motif.trim() });
    this.annulation.set(null);
    this.avis.montrer("Pesée annulée. L'annulation reste visible.");
  }
}
