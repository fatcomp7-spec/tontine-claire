import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { aujourdhui, calendrier, cotisationsValides, dateFr, etatGroupe, fcfa, kg, texteCommission } from '../domaine/tontine';
import { membresEnRetard, penalitesMembre, pretsEnCours, pretsEnRetard, soldeCaisse } from '../domaine/regles';
import { comptes, etatCooperative, resumeCoop, totauxParProduit } from '../domaine/cooperative';
import { GroupesService } from '../services/groupes.service';
import { StockageService } from '../services/stockage.service';
import { etatEpargne, pretsEnCoursEpargne, solde as soldeEp, totalParts, valeurPartActuelle } from '../domaine/epargne';

/**
 * Rapport d'activité d'un groupe, à imprimer ou enregistrer en PDF pour une ONG, un bailleur
 * ou l'assemblée générale. Calculé à partir du journal : les chiffres sont vérifiables.
 */
@Component({
  selector: 'app-rapport',
  imports: [RouterLink],
  template: `
    <div class="pas-imprime">
      <a class="retour" [routerLink]="[coop() ? '/c' : ep() ? '/e' : '/g', gid()]">← Retour</a>
      <button (click)="imprimer()">🖨 Imprimer ou enregistrer en PDF</button>
    </div>
    <article class="rapport">
      <div class="entete-rapport">
        <div class="discret">Rapport d'activité · édité le {{ dateFr(jour) }} avec Tontine Claire</div>
        <h1>{{ nom() }}</h1>
        <div class="discret">{{ coop() ? 'Coopérative agricole' : ep() ? 'Groupe d\\'épargne et de crédit (AVEC)' : 'Tontine' }} · créé le {{ dateFr(creeLe()) }} · trésorier : {{ tresorier() }}</div>
      </div>

      @if (c(); as c) {
        <h2>Chiffres clés</h2>
        <table>
          <tr><th>Producteurs</th><td>{{ c.producteurs.length }}</td></tr>
          <tr><th>Quantité collectée</th><td>{{ kg(rc().kg) }}</td></tr>
          <tr><th>Valeur des collectes</th><td>{{ fcfa(rc().du) }}</td></tr>
          <tr><th>Payé aux producteurs</th><td>{{ fcfa(rc().paye) }} ({{ pct(rc().paye, rc().du) }})</td></tr>
          <tr><th>Reste à payer</th><td>{{ fcfa(rc().reste) }}</td></tr>
          <tr><th>Pesées annulées</th><td>{{ annulees() }}</td></tr>
        </table>
        <h2>Par produit</h2>
        <table>
          <tr><th>Produit</th><th>Qualité A</th><th>Qualité B</th><th>Qualité C</th><th>Total</th><th>Valeur</th></tr>
          @for (t of produits(); track t.produit) {
            <tr><td>{{ t.produit }}</td><td>{{ kg(t.parQualite.A) }}</td><td>{{ kg(t.parQualite.B) }}</td><td>{{ kg(t.parQualite.C) }}</td><td>{{ kg(t.kg) }}</td><td>{{ fcfa(t.montant) }}</td></tr>
          }
        </table>
        <h2>Par producteur</h2>
        <table>
          <tr><th>Producteur</th><th>Village</th><th>Livré</th><th>Dû</th><th>Payé</th><th>Reste</th></tr>
          @for (x of comptesCoop(); track x.producteur.id) {
            <tr><td>{{ x.producteur.nom }}</td><td>{{ x.producteur.village }}</td><td>{{ kg(x.kg) }}</td><td>{{ fcfa(x.du) }}</td><td>{{ fcfa(x.paye) }}</td><td>{{ fcfa(x.reste) }}</td></tr>
          }
        </table>
      } @else if (ep(); as e) {
        <h2>Chiffres clés</h2>
        <table>
          <tr><th>Membres</th><td>{{ e.membres.length }}</td></tr>
          <tr><th>Cycle en cours</th><td>n°{{ e.cycle }} · {{ e.partages.length }} partage(s) déjà fait(s)</td></tr>
          <tr><th>Valeur d'une part</th><td>{{ fcfa(e.config.valeurPart) }} (vaut aujourd'hui {{ fcfa(valeurPartEp()) }})</td></tr>
          <tr><th>Parts achetées ce cycle</th><td>{{ partsEp() }} · {{ fcfa(partsEp() * e.config.valeurPart) }}</td></tr>
          <tr><th>Caisse</th><td>{{ fcfa(caisseEp()) }}</td></tr>
          <tr><th>Prêts accordés / en cours</th><td>{{ e.prets.length }} ({{ fcfa(pretesEp()) }}) / {{ encoursEp().length }} (reste {{ fcfa(resteEp()) }})</td></tr>
          <tr><th>Intérêts prévus sur les prêts</th><td>{{ fcfa(interetsEp()) }} · taux {{ e.config.tauxPret }} %</td></tr>
          <tr><th>Amendes</th><td>{{ fcfa(amendesEp()) }}</td></tr>
          <tr><th>Fonds social</th><td>{{ fcfa(socialEp()) }} · {{ aidesEp() }} aide(s) versée(s)</td></tr>
          <tr><th>Réunions tenues</th><td>{{ reunionsEp() }}</td></tr>
        </table>
        <h2>Membres</h2>
        <table>
          <tr><th>Membre</th><th>Parts</th><th>Épargne</th><th>Prêt en cours</th></tr>
          @for (m of e.membres; track m.id) {
            <tr><td>{{ m.nom }}</td><td>{{ e.parts[m.id] ?? 0 }}</td><td>{{ fcfa((e.parts[m.id] ?? 0) * e.config.valeurPart) }}</td><td>{{ fcfa(resteMembre(m.id)) }}</td></tr>
          }
        </table>
      } @else if (t().groupe; as g) {
        <h2>Chiffres clés</h2>
        <table>
          <tr><th>Membres</th><td>{{ t().membres.length }}</td></tr>
          <tr><th>Cotisation</th><td>{{ fcfa(g.montant) }} · {{ g.frequence === 'mensuel' ? 'mensuelle' : g.frequence === 'hebdo' ? 'hebdomadaire' : 'toutes les 2 semaines' }}</td></tr>
          <tr><th>Tours échus / versés</th><td>{{ toursEchus() }} / {{ t().versements.length }} sur {{ t().membres.length }}</td></tr>
          <tr><th>Total cotisé</th><td>{{ fcfa(totalCotise()) }}</td></tr>
          <tr><th>Total versé aux bénéficiaires</th><td>{{ fcfa(totalVerse()) }}</td></tr>
          <tr><th>Ponctualité</th><td>{{ ponctualite() }} des cotisations attendues reçues</td></tr>
          <tr><th>Membres en retard aujourd'hui</th><td>{{ retards() }}</td></tr>
          <tr><th>Cotisations annulées (corrections)</th><td>{{ annulees() }}</td></tr>
          <tr><th>Commission de la plateforme</th><td>{{ commission() }} · prélevé : {{ fcfa(totalCommissions()) }}</td></tr>
          <tr><th>Pénalités encaissées</th><td>{{ fcfa(penalitesPayees()) }}</td></tr>
          <tr><th>Caisse du groupe</th><td>{{ fcfa(solde()) }}</td></tr>
          <tr><th>Prêts en cours / en retard</th><td>{{ encours() }} / {{ enRetard() }}</td></tr>
        </table>
        <h2>Tours</h2>
        <table>
          <tr><th>Tour</th><th>Date</th><th>Bénéficiaire</th><th>Collecté</th><th>Versé (net)</th></tr>
          @for (x of cal(); track x.numero) {
            <tr><td>{{ x.numero }}</td><td>{{ dateFr(x.date) }}</td><td>{{ x.beneficiaire.nom }}</td><td>{{ fcfa(x.collecte) }}</td><td>{{ x.versement ? fcfa(x.versement.net) + ' le ' + dateFr(x.versement.date) : '—' }}</td></tr>
          }
        </table>
        <h2>Membres</h2>
        <table>
          <tr><th>Membre</th><th>Cotisé</th><th>Pénalités dues / payées</th></tr>
          @for (m of membres(); track m.nom) { <tr><td>{{ m.nom }}</td><td>{{ fcfa(m.cotise) }}</td><td>{{ fcfa(m.due) }} / {{ fcfa(m.payee) }}</td></tr> }
        </table>
      }
      <p class="discret pied-rapport">Chiffres calculés automatiquement à partir de l'historique complet du groupe ({{ nbEvenements() }} opérations), qui ne peut être ni modifié ni effacé. Les membres peuvent le consulter à tout moment avec leur lien.</p>
    </article>
  `,
})
export class Rapport {
  private service = inject(GroupesService);
  private stockage = inject(StockageService);
  gid = input.required<string>();
  fcfa = fcfa; kg = kg; dateFr = dateFr; jour = aujourdhui();

  journal = computed(() => (this.service.version(), this.service.journal(this.gid())));
  c = computed(() => etatCooperative(this.journal()));
  coop = computed(() => !!this.c());
  t = computed(() => etatGroupe(this.journal()));
  ep = computed(() => etatEpargne(this.journal()));
  nom = computed(() => this.c()?.nom ?? this.ep()?.config.nom ?? this.t().groupe?.nom ?? '');
  creeLe = computed(() => this.journal()[0]?.date ?? this.jour);
  tresorier = computed(() => this.stockage.session()?.utilisateur.nom ?? '—');
  nbEvenements = computed(() => this.journal().length);
  annulees = computed(() => this.journal().filter((e) => e.type === 'cotisation_annulee' || e.type === 'collecte_annulee').length);
  pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + ' %' : '—');

  // Coopérative
  rc = computed(() => resumeCoop(this.c()!));
  produits = computed(() => totauxParProduit(this.c()!));
  comptesCoop = computed(() => comptes(this.c()!));

  // Épargne (AVEC)
  partsEp = computed(() => totalParts(this.ep()!));
  caisseEp = computed(() => soldeEp(this.ep()!.caisse));
  socialEp = computed(() => soldeEp(this.ep()!.fondsSocial));
  valeurPartEp = computed(() => Math.round(valeurPartActuelle(this.ep()!)));
  encoursEp = computed(() => pretsEnCoursEpargne(this.ep()!));
  resteEp = computed(() => this.encoursEp().reduce((s, p) => s + p.reste, 0));
  pretesEp = computed(() => this.ep()!.prets.reduce((s, p) => s + p.montant, 0));
  interetsEp = computed(() => this.ep()!.prets.reduce((s, p) => s + p.du - p.montant, 0));
  amendesEp = computed(() => this.ep()!.amendes.reduce((s, a) => s + a.montant, 0));
  aidesEp = computed(() => this.ep()!.fondsSocial.filter((m) => m.montant < 0).length);
  reunionsEp = computed(() => this.journal().filter((e) => e.type === 'reunion').length);
  resteMembre = (id: string) => this.encoursEp().filter((p) => p.membreId === id).reduce((s, p) => s + p.reste, 0);

  // Tontine
  cal = computed(() => calendrier(this.t()));
  toursEchus = computed(() => this.cal().filter((x) => x.date <= this.jour).length);
  totalCotise = computed(() => cotisationsValides(this.t()).reduce((s, c) => s + c.montant, 0));
  totalVerse = computed(() => this.t().versements.reduce((s, v) => s + v.net, 0));
  totalCommissions = computed(() => this.t().versements.reduce((s, v) => s + v.commission, 0));
  ponctualite = computed(() => {
    const attendues = this.toursEchus() * this.t().membres.length;
    const recues = cotisationsValides(this.t()).filter((c) => this.cal()[c.tour - 1]?.date <= this.jour).length;
    return this.pct(recues, attendues);
  });
  retards = computed(() => membresEnRetard(this.t()).length);
  commission = computed(() => texteCommission(this.t().commission));
  penalitesPayees = computed(() => this.t().penalitesPayees.reduce((s, p) => s + p.montant, 0));
  solde = computed(() => soldeCaisse(this.t()));
  encours = computed(() => pretsEnCours(this.t()).length);
  enRetard = computed(() => pretsEnRetard(this.t()).length);
  membres = computed(() => this.t().membres.map((m) => {
    const p = penalitesMembre(this.t(), m.id);
    return { nom: m.nom, cotise: cotisationsValides(this.t()).filter((c) => c.membreId === m.id).reduce((s, c) => s + c.montant, 0), due: p.due, payee: p.payee };
  }));

  imprimer() { window.print(); }
}
