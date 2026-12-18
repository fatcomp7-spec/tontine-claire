import { Component, Directive, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MODES, Mode, Qualite, dateFr, fcfa, kg, libelle, nouvelId, telAffiche } from '../../domaine/tontine';
import {
  QUALITES, campagneEnCours, chercherProducteurs, classementProducteurs, comptes, compteProducteur, etatCooperative, historiquePrix,
  parVillage, progressionObjectifs, resumeCoop, stocks, texteBon, texteBonPaiement, texteReleveProducteur, totauxParProduit,
  ventesAvecMarge, verifierAvance, verifierCollecte, verifierPaiement, verifierVente,
} from '../../domaine/cooperative';
import { messageErreur } from '../../services/api.service';
import { AvisService } from '../../services/avis.service';
import { GroupesService } from '../../services/groupes.service';
import { PreferencesService, montantParle } from '../../services/preferences.service';
import { MontantsRapides } from '../montants-rapides';

/** Base commune : l'état de la coopérative, recalculé à chaque écriture. */
@Directive()
abstract class PageCoop {
  protected service = inject(GroupesService);
  protected avis = inject(AvisService);
  prefs = inject(PreferencesService);
  parle = montantParle;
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
      @if (campagne(); as c) { <p class="discret">Campagne en cours : <strong>{{ c.nom }}</strong> (depuis le {{ dateFr(c.debut) }})</p> }
      <div class="carte vedette">
        <div class="discret">Collecté depuis le début</div>
        <div class="gros">{{ kg(r().kg) }}</div>
        <div>Valeur : <strong>{{ fcfa(r().du) }}</strong> · payé aux producteurs : {{ fcfa(r().paye) }}</div>
        @if (r().reste > 0) { <div class="ko">Reste à payer : {{ fcfa(r().reste) }} ({{ r().producteursAPayer }} {{ r().producteursAPayer > 1 ? 'producteurs' : 'producteur' }})</div> }
        @else { <div class="ok">✅ Tous les producteurs sont payés</div> }
        @if (r().avances) { <div class="discret">Avances aux producteurs : {{ fcfa(r().avances) }}</div> }
      </div>
      @for (o of objectifs(); track o.produit) {
        <div class="carte objectif">
          <div>🎯 {{ o.produit }} : <strong>{{ kg(o.collecte) }}</strong> / {{ kg(o.objectif) }} ({{ o.pourcent }} %)</div>
          <div class="barre"><div [style.width.%]="o.pourcent"></div></div>
        </div>
      }
      <div class="grille">
        <a class="bouton c-cotisation" [routerLink]="['/c', gid(), 'collecte']"><span aria-hidden="true">⚖️</span>Nouvelle pesée</a>
        <a class="bouton c-membres" [routerLink]="['/c', gid(), 'producteurs']"><span aria-hidden="true">👩‍🌾</span>Producteurs</a>
        <a class="bouton c-tours" [routerLink]="['/c', gid(), 'prix']"><span aria-hidden="true">🏷️</span>Prix au kg</a>
        <a class="bouton c-historique" [routerLink]="['/c', gid(), 'journal']"><span aria-hidden="true">📖</span>Historique</a>
        <a class="bouton c-stats" [routerLink]="['/c', gid(), 'ventes']"><span aria-hidden="true">🛒</span>Stock et ventes</a>
        <a class="bouton c-bilan" [routerLink]="['/c', gid(), 'villages']"><span aria-hidden="true">🏘️</span>Villages et classement</a>
      </div>
      <a class="bouton secondaire" [routerLink]="['/c', gid(), 'campagne']">🎯 Campagne et objectifs</a>
      <a class="bouton secondaire" [routerLink]="['/reunions', gid()]">📋 Réunions et présence</a>
      <a class="bouton secondaire" [routerLink]="['/rapport', gid()]">📄 Rapport pour les partenaires</a>
      <h2>Par produit</h2>
      <div class="carte"><ul class="liste">
        @for (t of produits(); track t.produit) {
          <li><span><strong>{{ t.produit }}</strong><br><span class="discret">A {{ kg(t.parQualite.A) }} · B {{ kg(t.parQualite.B) }} · C {{ kg(t.parQualite.C) }}</span></span>
            <span>{{ kg(t.kg) }}<br><strong>{{ fcfa(t.montant) }}</strong>@if (stock()[t.produit]; as s) { <br><span class="discret">{{ kg(s) }} en stock</span> }</span></li>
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
  campagne = computed(() => campagneEnCours(this.e()));
  objectifs = computed(() => progressionObjectifs(this.e()));
  stock = computed(() => Object.fromEntries(stocks(this.e()).map((s) => [s.produit, s.stockKg])));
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
      @if (prefs.voix() && prefs.peutParler()) {
        <button class="secondaire" (click)="prefs.parler(p()?.nom + ' : ' + c.poidsKg + ' kilos de ' + c.produit + ', ' + parle(c.montant) + '.')">🔊 Écouter le bon</button>
      }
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
    @if (e().producteurs.length > 5) {
      <label for="cherche">Chercher par nom ou village</label>
      <input id="cherche" type="search" [ngModel]="cherche()" (ngModelChange)="cherche.set($event)" autocomplete="off" placeholder="Ex. : Sabou">
    }
    <div class="carte"><ul class="liste">
      @for (c of liste(); track c.producteur.id) {
        <li><a [routerLink]="['/c', gid(), 'p', c.producteur.id]"><strong>{{ c.producteur.nom }}</strong><br>
          <span class="discret">{{ c.producteur.village || '—' }} · {{ kg(c.kg) }} livrés</span></a>
          @if (c.reste > 0) { <span class="badge ko">Dû {{ fcfa(c.reste) }}</span> } @else { <span class="badge ok">Payé</span> }</li>
      } @empty { <li class="discret">{{ e().producteurs.length ? 'Aucun producteur ne correspond.' : 'Aucun producteur.' }}</li> }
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
  cherche = signal('');
  liste = computed(() => { const ids = new Set(chercherProducteurs(this.e(), this.cherche()).map((p) => p.id)); return comptes(this.e()).filter((c) => ids.has(c.producteur.id)); });
  nom = ''; village = ''; telephone = '';
  ajouter() {
    this.service.ajouter(this.gid(), { type: 'membre_ajoute', membreId: nouvelId('m'), nom: this.nom.trim(), tel: this.telephone.trim(), village: this.village.trim() });
    this.avis.montrer(`Producteur ajouté : ${this.nom.trim()}`);
    this.nom = ''; this.telephone = ''; // le village reste : on enregistre souvent tout un village à la suite
  }
}

@Component({
  selector: 'app-coop-producteur',
  imports: [FormsModule, RouterLink, MontantsRapides],
  template: `
    <a class="retour" [routerLink]="['/c', gid(), 'producteurs']">← Producteurs</a>
    @if (c(); as c) {
      <h1>{{ c.producteur.nom }}</h1>
      <div class="carte">
        <div class="discret">{{ c.producteur.village }}{{ c.producteur.tel ? ' · ' + telAffiche(c.producteur.tel) : '' }}</div>
        <div>Livré : <strong>{{ kg(c.kg) }}</strong> pour {{ fcfa(c.du) }}</div>
        <div>Payé : {{ fcfa(c.paye) }}</div>
        @if (c.avance) { <div>Avances : {{ fcfa(c.avance) }}</div> }
        <div class="gros" [class.ko]="c.reste !== 0">{{ c.reste > 0 ? 'Reste ' + fcfa(c.reste) : c.reste < 0 ? 'Avance à rembourser : ' + fcfa(-c.reste) : '✅ Tout est payé' }}</div>
      </div>
      @if (c.reste > 0) {
        <form class="carte" (ngSubmit)="payer()">
          <h2 class="sans-marge">Payer le producteur</h2>
          <label for="m">Montant (F CFA)</label><input id="m" name="m" type="number" inputmode="numeric" [(ngModel)]="montant">
          <app-montants-rapides [habituel]="c.reste" [montants]="[5000, 10000, 25000, 50000, 100000]" (choisi)="montant = $event" />
          <fieldset><legend>Comment ?</legend><div class="choix">@for (m of listeModes; track m[0]) { <label><input type="radio" name="mode" [value]="m[0]" [(ngModel)]="mode"> {{ m[1] }}</label> }</div></fieldset>
          @if (mode !== 'especes') { <label for="ref">Référence de la transaction</label><input id="ref" name="ref" [(ngModel)]="ref"> }
          @if (erreurs().length) { <div class="erreurs" role="alert">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
          <button type="submit">💵 Enregistrer le paiement</button>
        </form>
      }
      @if (tel(c.producteur.tel)) {
        <a class="bouton secondaire" [href]="'sms:' + tel(c.producteur.tel) + '?body=' + texte()">✉️ Envoyer son relevé par SMS</a>
      }
      @if (avanceOuverte()) {
        <form class="carte" (ngSubmit)="avancer()">
          <h2 class="sans-marge">Avance au producteur</h2>
          <p class="discret">Engrais, semences ou argent avancés : déduits de ce que la coopérative lui devra.</p>
          <label for="am">Montant (F CFA)</label><input id="am" name="am" type="number" inputmode="numeric" [(ngModel)]="aMontant">
          <app-montants-rapides [montants]="[5000, 10000, 25000, 50000]" (choisi)="aMontant = $event" />
          <label for="amotif">Objet</label><input id="amotif" name="amotif" [(ngModel)]="aMotif" placeholder="Ex. : 2 sacs d'engrais NPK">
          <fieldset><legend>Comment ?</legend><div class="choix">@for (m of listeModes; track m[0]) { <label><input type="radio" name="amode" [value]="m[0]" [(ngModel)]="aMode"> {{ m[1] }}</label> }</div></fieldset>
          @if (aMode !== 'especes') { <label for="aref">Référence de la transaction</label><input id="aref" name="aref" [(ngModel)]="aRef"> }
          @if (erreursAvance().length) { <div class="erreurs" role="alert">@for (x of erreursAvance(); track x) { <div>{{ x }}</div> }</div> }
          <button type="submit">🌱 Enregistrer l'avance</button>
          <button type="button" class="secondaire" (click)="avanceOuverte.set(false)">Annuler</button>
        </form>
      } @else {
        <button class="secondaire" (click)="avanceOuverte.set(true)">🌱 Faire une avance (intrants)</button>
      }
      @if (c.avances.length) {
        <h2>Avances</h2>
        <div class="carte"><ul class="liste">
          @for (a of c.avances; track a.id) { <li><span>{{ dateFr(a.date) }} · {{ a.motif }}<br><span class="discret">{{ modes[a.mode] }}{{ a.ref ? ' · ' + a.ref : '' }}</span></span><strong>{{ fcfa(a.montant) }}</strong></li> }
        </ul></div>
      }
      <h2>Pesées</h2>
      <div class="carte"><ul class="liste">
        @for (k of c.collectes; track k.id) {
          <li [class.barree]="k.annulee"><span>{{ k.produit }} {{ k.qualite }} · {{ dateFr(k.date) }}<br><span class="discret">{{ kg(k.poidsKg) }} × {{ fcfa(k.prixKg) }}{{ k.annulee ? ' · annulée : ' + k.annulee.motif : '' }}</span></span><strong>{{ fcfa(k.montant) }}</strong></li>
        } @empty { <li class="discret">Aucune pesée.</li> }
      </ul></div>
      <h2>Paiements</h2>
      <div class="carte"><ul class="liste">
        @for (p of c.paiements; track p.id) { <li><a [routerLink]="['/c', gid(), 'paiement', p.id]">{{ dateFr(p.date) }}<br><span class="discret">{{ modes[p.mode] }}{{ p.ref ? ' · ' + p.ref : '' }} · bon de paiement</span></a><strong>{{ fcfa(p.montant) }}</strong></li> }
        @empty { <li class="discret">Aucun paiement.</li> }
      </ul></div>
    }
  `,
})
export class CoopProducteur extends PageCoop {
  private router = inject(Router);
  pid = input.required<string>();
  avanceOuverte = signal(false);
  erreursAvance = signal<string[]>([]);
  aMontant = 0; aMotif = ''; aMode: Mode = 'especes'; aRef = '';
  avancer() {
    const ref = this.aMode === 'especes' ? '' : this.aRef.trim();
    const pb = verifierAvance(this.e(), this.pid(), Number(this.aMontant), this.aMotif, this.aMode, ref);
    this.erreursAvance.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'avance_producteur', avanceId: nouvelId('av'), producteurId: this.pid(), montant: Number(this.aMontant),
      motif: this.aMotif.trim(), mode: this.aMode, ref });
    this.avis.montrer(`Avance de ${fcfa(Number(this.aMontant))} enregistrée`);
    this.avanceOuverte.set(false); this.aMontant = 0; this.aMotif = ''; this.aRef = '';
  }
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
    const paiementId = nouvelId('pp');
    this.service.ajouter(this.gid(), { type: 'paiement_producteur', paiementId, producteurId: this.pid(), montant: Number(this.montant), mode: this.mode, ref });
    this.avis.montrer(`Paiement de ${fcfa(Number(this.montant))} enregistré`);
    this.router.navigate(['/c', this.gid(), 'paiement', paiementId]);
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
    @if (courbes().length) {
      <h2>Évolution des prix</h2>
      @for (c of courbes(); track c.produit) {
        <figure class="carte graphique">
          <figcaption><strong>{{ c.produit }}</strong> · F CFA par kg</figcaption>
          <svg class="courbe" viewBox="0 0 300 120" role="img" [attr.aria-label]="c.resume">
            @for (l of c.lignes; track l.qualite) {
              <polyline [attr.points]="l.points" fill="none" [attr.class]="'q' + l.qualite" stroke-width="3" />
              @for (p of l.marques; track $index) { <circle [attr.cx]="p[0]" [attr.cy]="p[1]" r="4" [attr.class]="'q' + l.qualite" /> }
            }
            <text x="4" y="12">{{ fcfa(c.max) }}</text><text x="4" y="116">{{ fcfa(c.min) }}</text>
          </svg>
          <div class="discret">@for (l of c.lignes; track l.qualite) { <span class="pastille" [class]="'pastille q' + l.qualite"></span> {{ l.qualite }} : {{ fcfa(l.dernier) }} &nbsp; }</div>
        </figure>
      }
    }
  `,
})
export class CoopPrix extends PageCoop {
  private router = inject(Router);
  saisie: Record<string, number | null> = {};
  /** Une courbe par produit, une ligne par qualité ; les points sont espacés régulièrement (un par changement). */
  courbes = computed(() => this.e().produits.map((produit) => {
    const series = this.qualites.map(([q]) => ({ qualite: q, h: historiquePrix(this.e(), produit, q) })).filter((s) => s.h.length);
    const valeurs = series.flatMap((s) => s.h.map((p) => p.prixKg));
    if (!valeurs.length) return null;
    const min = Math.min(...valeurs), max = Math.max(...valeurs), n = Math.max(...series.map((s) => s.h.length));
    const y = (v: number) => (max === min ? 60 : 105 - ((v - min) / (max - min)) * 85);
    const x = (i: number) => (n > 1 ? 70 + (i * 220) / (n - 1) : 180);
    const lignes = series.map((s) => {
      const marques = s.h.map((p, i) => [Math.round(x(i)), Math.round(y(p.prixKg))]);
      return { qualite: s.qualite, marques, points: marques.map((m) => m.join(',')).join(' '), dernier: s.h.at(-1)!.prixKg };
    });
    return { produit, min, max, lignes, resume: lignes.map((l) => `qualité ${l.qualite} : ${fcfa(l.dernier)}`).join(', ') };
  }).filter((c): c is NonNullable<typeof c> => !!c));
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

@Component({
  selector: 'app-coop-ventes',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1><span aria-hidden="true">🛒</span> Stock et ventes</h1>
    <h2>En magasin</h2>
    <div class="carte"><ul class="liste">
      @for (s of stock(); track s.produit) {
        <li><span><strong>{{ s.produit }}</strong><br><span class="discret">collecté {{ kg(s.collecteKg) }} · vendu {{ kg(s.venduKg) }} · acheté en moyenne {{ fcfa(s.prixMoyenAchat) }}/kg</span></span>
          <strong class="nowrap" [class.ko]="s.stockKg <= 0">{{ kg(s.stockKg) }}</strong></li>
      }
    </ul></div>
    <form class="carte" (ngSubmit)="vendre()">
      <h2 class="sans-marge">Vente groupée</h2>
      <label for="acheteur">Acheteur</label><input id="acheteur" name="acheteur" [(ngModel)]="acheteur" placeholder="Ex. : exportateur, usine, commerçant">
      <fieldset><legend>Produit</legend><div class="choix">@for (p of e().produits; track p) { <label><input type="radio" name="vproduit" [value]="p" [(ngModel)]="produit"> {{ p }}</label> }</div></fieldset>
      <label for="vpoids">Poids vendu (kg)</label><input id="vpoids" name="vpoids" type="number" inputmode="decimal" step="0.1" [(ngModel)]="poids">
      <label for="vprix">Prix de vente au kg (F CFA)</label><input id="vprix" name="vprix" type="number" inputmode="numeric" [(ngModel)]="prixKg">
      @if (poids > 0 && prixKg > 0) {
        <div class="carte-info">{{ kg(poids) }} × {{ fcfa(prixKg) }} = <strong>{{ fcfa(poids * prixKg) }}</strong>
          @if (prixAchat()) { <br>Marge estimée : <strong [class.ko]="prixKg < prixAchat()">{{ fcfa(poids * (prixKg - prixAchat())) }}</strong> }</div>
      }
      <fieldset><legend>Paiement reçu</legend><div class="choix">@for (m of listeModes; track m[0]) { <label><input type="radio" name="vmode" [value]="m[0]" [(ngModel)]="mode"> {{ m[1] }}</label> }</div></fieldset>
      @if (mode !== 'especes') { <label for="vref">Référence de la transaction</label><input id="vref" name="vref" [(ngModel)]="ref"> }
      @if (erreurs().length) { <div class="erreurs" role="alert">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
      <button type="submit">💰 Enregistrer la vente</button>
    </form>
    @if (ventes().lignes.length) {
      <h2>Ventes</h2>
      <div class="carte"><ul class="liste">
        @for (v of ventes().lignes; track v.id) {
          <li><span>{{ dateFr(v.date) }} · <strong>{{ v.acheteur }}</strong><br><span class="discret">{{ kg(v.poidsKg) }} de {{ v.produit }} à {{ fcfa(v.prixKg) }}/kg</span></span>
            <span class="nowrap">{{ fcfa(v.montant) }}<br><span class="discret" [class.ko]="v.marge < 0" [class.ok]="v.marge > 0">marge {{ fcfa(v.marge) }}</span></span></li>
        }
      </ul></div>
      <p>Total des ventes : <strong class="nowrap">{{ fcfa(ventes().total) }}</strong> · marge : <strong class="nowrap" [class.ok]="ventes().marge > 0" [class.ko]="ventes().marge < 0">{{ fcfa(ventes().marge) }}</strong></p>
    }
  `,
})
export class CoopVentes extends PageCoop {
  stock = computed(() => stocks(this.e()));
  ventes = computed(() => ventesAvecMarge(this.e()));
  erreurs = signal<string[]>([]);
  acheteur = ''; produit = ''; poids = 0; prixKg = 0; mode: Mode = 'especes'; ref = '';
  prixAchat() { return this.stock().find((s) => s.produit === this.produit)?.prixMoyenAchat ?? 0; }
  ngOnInit() { this.produit = this.e().produits[0] ?? ''; }
  vendre() {
    const s = { acheteur: this.acheteur.trim(), produit: this.produit, poidsKg: Number(this.poids), prixKg: Number(this.prixKg), mode: this.mode,
      ref: this.mode === 'especes' ? '' : this.ref.trim() };
    const pb = verifierVente(this.e(), s);
    this.erreurs.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'vente', venteId: nouvelId('v'), ...s });
    this.avis.montrer(`Vente à ${s.acheteur} enregistrée : ${fcfa(Math.round(s.poidsKg * s.prixKg))}`);
    this.poids = 0; this.ref = '';
  }
}

@Component({
  selector: 'app-coop-villages',
  imports: [RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1><span aria-hidden="true">🏘️</span> Villages et classement</h1>
    <h2>Par village</h2>
    <div class="carte"><ul class="liste">
      @for (v of villages(); track v.village) {
        <li><span><strong>{{ v.village }}</strong><br><span class="discret">{{ v.producteurs }} producteur{{ v.producteurs > 1 ? 's' : '' }} · {{ fcfa(v.montant) }}{{ v.reste ? ' · reste dû ' + fcfa(v.reste) : '' }}</span></span>
          <strong class="nowrap">{{ kg(v.kg) }}</strong></li>
      } @empty { <li class="discret">Aucun producteur.</li> }
    </ul></div>
    <h2>Producteurs qui livrent le plus</h2>
    <div class="carte"><ul class="liste classement">
      @for (c of classement(); track c.producteur.id; let i = $index) {
        <li><a [routerLink]="['/c', gid(), 'p', c.producteur.id]"><strong>{{ i + 1 }}. {{ c.producteur.nom }}</strong><br>
          <span class="discret">{{ c.producteur.village || '—' }} · {{ fcfa(c.du) }}</span></a><strong class="nowrap">{{ kg(c.kg) }}</strong></li>
      }
    </ul></div>
  `,
})
export class CoopVillages extends PageCoop {
  villages = computed(() => parVillage(this.e()));
  classement = computed(() => classementProducteurs(this.e()));
}

@Component({
  selector: 'app-coop-campagne',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/c', gid()]">← Retour</a>
    <h1><span aria-hidden="true">🎯</span> Campagne et objectifs</h1>
    <div class="carte">
      @if (campagne(); as c) { <p>Campagne en cours : <strong>{{ c.nom }}</strong>, ouverte le {{ dateFr(c.debut) }}.</p> }
      @else { <p class="discret">Pas encore de campagne : les chiffres comptent depuis la création de la coopérative.</p> }
      <form (ngSubmit)="ouvrir()">
        <label for="cnom">Ouvrir une nouvelle campagne</label>
        <input id="cnom" name="cnom" [(ngModel)]="nomCampagne" placeholder="Ex. : Campagne 2027-2028">
        <p class="discret">Les objectifs repartent de zéro. Les comptes des producteurs (dû, payé, avances) ne changent pas.</p>
        <button type="submit" class="secondaire" [disabled]="!nomCampagne.trim()">📆 Ouvrir la campagne</button>
      </form>
    </div>
    <form class="carte" (ngSubmit)="fixer()">
      <h2 class="sans-marge">Objectifs de collecte</h2>
      @for (p of e().produits; track p; let i = $index) {
        <label [for]="'obj-' + i">{{ p }} (kg){{ e().objectifs[p] ? ' · actuellement ' + kg(e().objectifs[p]) : '' }}</label>
        <input [id]="'obj-' + i" [name]="'obj-' + i" type="number" inputmode="numeric" min="0" [(ngModel)]="saisie[p]">
      }
      <button type="submit">✅ Enregistrer les objectifs</button>
    </form>
    @for (o of progression(); track o.produit) {
      <div class="carte objectif"><div>{{ o.produit }} : <strong>{{ kg(o.collecte) }}</strong> / {{ kg(o.objectif) }} ({{ o.pourcent }} %)</div>
        <div class="barre"><div [style.width.%]="o.pourcent"></div></div></div>
    }
  `,
})
export class CoopCampagne extends PageCoop {
  campagne = computed(() => campagneEnCours(this.e()));
  progression = computed(() => progressionObjectifs(this.e()));
  nomCampagne = '';
  saisie: Record<string, number | null> = {};
  ngOnInit() { for (const p of this.e().produits) this.saisie[p] = this.e().objectifs[p] ?? null; }
  ouvrir() {
    this.service.ajouter(this.gid(), { type: 'campagne_ouverte', nom: this.nomCampagne.trim() });
    this.avis.montrer(`Campagne ouverte : ${this.nomCampagne.trim()}`);
    this.nomCampagne = '';
    for (const p of this.e().produits) this.saisie[p] = null;
  }
  fixer() {
    let n = 0;
    for (const p of this.e().produits) {
      const v = Number(this.saisie[p]);
      if (v > 0 && v !== this.e().objectifs[p]) { this.service.ajouter(this.gid(), { type: 'objectif_fixe', produit: p, kg: v }); n++; }
    }
    this.avis.montrer(n ? `${n} objectif${n > 1 ? 's' : ''} enregistré${n > 1 ? 's' : ''}` : 'Aucun objectif modifié');
  }
}

@Component({
  selector: 'app-coop-bon-paiement',
  imports: [RouterLink],
  template: `
    @if (p(); as p) {
      <h1>✅ Paiement enregistré</h1>
      <div class="carte recu">
        <div class="discret">Bon de paiement n° {{ p.id.slice(-8).toUpperCase() }}</div>
        <div class="titre-carte">{{ prod()?.nom }}</div>
        <div class="gros">{{ fcfa(p.montant) }}</div>
        <div>{{ dateFr(p.date) }} · {{ modes[p.mode] }}{{ p.ref ? ' · ' + p.ref : '' }}</div>
        <div class="discret">{{ (compte()?.reste ?? 0) > 0 ? 'Reste dû : ' + fcfa(compte()!.reste) : 'Tout est payé' }}</div>
      </div>
      @if (prefs.voix() && prefs.peutParler()) {
        <button class="secondaire" (click)="prefs.parler(prod()?.nom + ' a reçu ' + parle(p.montant) + '.')">🔊 Écouter le bon</button>
      }
      @if (tel(prod()?.tel ?? '')) {
        <a class="bouton" [href]="'sms:' + tel(prod()!.tel) + '?body=' + texte()">✉️ Envoyer le bon par SMS</a>
        <a class="bouton secondaire" [href]="'https://wa.me/' + telIntl(prod()!.tel) + '?text=' + texte()" target="_blank" rel="noopener">💬 Par WhatsApp</a>
      } @else { <p class="discret">Pas de numéro : montrez cet écran au producteur.</p> }
      <a class="bouton secondaire" [routerLink]="['/c', gid(), 'p', p.producteurId]">Retour au producteur</a>
    }
  `,
})
export class CoopBonPaiement extends PageCoop {
  ppid = input.required<string>();
  p = computed(() => this.e().paiements.find((x) => x.id === this.ppid()));
  prod = computed(() => this.e().producteurs.find((x) => x.id === this.p()?.producteurId));
  compte = computed(() => (this.p() ? compteProducteur(this.e(), this.p()!.producteurId) : null));
  texte = computed(() => encodeURIComponent(this.p() ? texteBonPaiement(this.e(), this.ppid()) : ''));
}
