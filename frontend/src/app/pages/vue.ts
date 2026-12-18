import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Evenement, kg, dateFr, etatGroupe, fcfa, libelle, releveMembre, texteCommission, tourEnCours, nomMembre } from '../domaine/tontine';
import { ApiService } from '../services/api.service';
import { comptes, etatCooperative, resumeCoop } from '../domaine/cooperative';
import { penalitesMembre, pretsEnCours, soldeCaisse } from '../domaine/regles';
import { StockageService } from '../services/stockage.service';
import { etatEpargne, pretsEnCoursEpargne, solde as soldeEp, valeurPartActuelle } from '../domaine/epargne';
import { aujourdhui } from '../domaine/tontine';

/** Page en lecture seule pour les membres, ouverte depuis le lien de consultation. */
@Component({
  selector: 'app-vue',
  template: `
    @if (chargement() && !vue()) {
      <p>Chargement…</p>
    } @else if (!vue()) {
      <h1>Pas de réseau</h1><p>Ouvrez ce lien quand vous aurez du réseau.</p>
    } @else if (coop(); as c) {
      <h1><span aria-hidden="true">🌾</span> {{ c.nom }}</h1>
      <p class="discret">👁 Consultation · {{ horsLigne() ? 'hors ligne, données du ' + dateFr(vue()!.le) : 'à jour' }}</p>
      <div class="carte vedette">
        <div class="discret">Collecté depuis le début</div>
        <div class="gros">{{ kg(rc().kg) }}</div>
        <div>Valeur {{ fcfa(rc().du) }} · payé {{ fcfa(rc().paye) }} · reste {{ fcfa(rc().reste) }}</div>
      </div>
      <h2>Producteurs</h2>
      <div class="carte"><ul class="liste">
        @for (x of comptesCoop(); track x.producteur.id) {
          <li><span><strong>{{ x.producteur.nom }}</strong><br><span class="discret">{{ x.producteur.village }} · {{ kg(x.kg) }} · dû {{ fcfa(x.du) }}</span></span>
            @if (x.reste > 0) { <span class="badge ko">Reste {{ fcfa(x.reste) }}</span> } @else { <span class="badge ok">Payé</span> }</li>
        }
      </ul></div>
      <h2>Historique</h2>
      <div class="carte"><ul class="liste journal">
        @for (l of historiqueCoop(); track l.id) { <li><span class="discret">{{ dateFr(l.date) }}</span><span>{{ l.texte }}</span></li> }
      </ul></div>
    } @else if (ep(); as e) {
      <h1>💰 {{ e.config.nom }}</h1>
      <p class="discret">👁 Consultation · {{ horsLigne() ? 'hors ligne, données du ' + dateFr(vue()!.le) : 'à jour' }}</p>
      <div class="carte">
        <div class="discret">Cycle n°{{ e.cycle }} · part de {{ fcfa(e.config.valeurPart) }}</div>
        <div class="gros">{{ fcfa(caisseEp()) }}</div>
        <div>en caisse · prêts à rembourser {{ fcfa(encoursEp()) }} · fonds social {{ fcfa(socialEp()) }}</div>
        <div class="discret">Une part vaut aujourd'hui {{ fcfa(valeurPart()) }}</div>
      </div>
      <h2>Membres</h2>
      <div class="carte"><ul class="liste">
        @for (m of membresEp(); track m.id) {
          <li><span><strong>{{ m.nom }}</strong><br><span class="discret">{{ m.parts }} part(s) · épargne {{ fcfa(m.epargne) }}{{ m.pret ? ' · prêt : reste ' + fcfa(m.pret) : '' }}</span></span>
            @if (m.retard) { <span class="badge ko">Prêt en retard</span> } @else { <span class="badge ok">À jour</span> }</li>
        }
      </ul></div>
      <h2>Historique</h2>
      <div class="carte"><ul class="liste journal">
        @for (l of historiqueEp(); track l.id) { <li><span class="discret">{{ dateFr(l.date) }}</span><span>{{ l.texte }}</span></li> }
      </ul></div>
    } @else if (!etat().groupe) {
      <h1>Lien invalide</h1><p>Demandez un nouveau lien au trésorier.</p>
    } @else {
      <h1>{{ etat().groupe!.nom }}</h1>
      <p class="discret">👁 Consultation · {{ horsLigne() ? 'hors ligne, données du ' + dateFr(vue()!.le) : 'à jour' }}</p>
      @if (tour(); as t) {
        <div class="carte vedette">
          <div class="discret">Tour n°{{ t.numero }} · {{ dateFr(t.date) }} · pour <strong>{{ t.beneficiaire.nom }}</strong></div>
          <div class="gros">{{ fcfa(t.collecte) }} <span class="discret">/ {{ fcfa(t.pot) }}</span></div>
          @if (t.versement) { <div class="ok">✅ Versé : {{ fcfa(t.versement.net) }}</div> }
          @else if (t.manquants.length) { <div class="ko">Manque : {{ noms(t.manquants) }}</div> }
          @else { <div class="ok">Tout le monde a cotisé ✅</div> }
        </div>
      }
      <p class="discret">Commission de la plateforme : {{ commission() }}</p>
      @if (etat().reglement.penalite || etat().reglement.texte) {
        <h2>Règlement</h2>
        <div class="carte">
          @if (etat().reglement.penalite) { <div>Pénalité de {{ fcfa(etat().reglement.penalite) }} par retard, après {{ etat().reglement.delaiGraceJours }} jour(s) de grâce.</div> }
          @if (etat().reglement.texte) { <div class="discret">{{ etat().reglement.texte }}</div> }
        </div>
      }
      @if (etat().caisse.length) {
        <h2>Caisse du groupe : {{ fcfa(solde()) }}</h2>
        <div class="carte"><ul class="liste">
          @for (p of prets(); track p.id) { <li><span>Prêt à {{ nomDe(p.membreId) }}<br><span class="discret">échéance {{ dateFr(p.echeance) }}</span></span><span>reste {{ fcfa(p.reste) }}</span></li> }
          @empty { <li class="discret">Aucun prêt en cours.</li> }
        </ul></div>
      }
      <h2>Membres</h2>
      <div class="carte"><ul class="liste">
        @for (m of membres(); track m.id) {
          <li><span><strong>{{ m.nom }}</strong><br><span class="discret">Versé {{ fcfa(m.verse) }} · son tour : n°{{ m.tour }} le {{ dateFr(m.date) }}{{ m.penalites ? ' · pénalités ' + fcfa(m.penalites) : '' }}</span></span>
            @if (m.retard) { <span class="badge ko">Retard</span> } @else { <span class="badge ok">À jour</span> }</li>
        }
      </ul></div>
      <h2>Historique</h2>
      <div class="carte"><ul class="liste journal">
        @for (l of historique(); track l.id) {
          <li><span class="discret">{{ dateFr(l.date) }}</span><span [class.barree]="l.annulee">{{ l.texte }}</span></li>
        }
      </ul></div>
    }
  `,
})
export class Vue {
  private api = inject(ApiService);
  private stockage = inject(StockageService);
  gid = input.required<string>();
  jeton = input.required<string>();
  dateFr = dateFr; fcfa = fcfa;

  vue = signal<{ journal: Evenement[]; le: string } | null>(null);
  horsLigne = signal(true);
  chargement = signal(true);

  etat = computed(() => etatGroupe(this.vue()?.journal ?? []));
  tour = computed(() => tourEnCours(this.etat()));
  commission = computed(() => texteCommission(this.etat().commission).toLowerCase());
  membres = computed(() => this.etat().membres.map((m) => {
    const r = releveMembre(this.etat(), m.id)!;
    return { id: m.id, nom: m.nom, verse: r.totalVerse, tour: r.sonTour!.numero, date: r.sonTour!.date, retard: r.toursEnRetard.length > 0,
      penalites: penalitesMembre(this.etat(), m.id).reste };
  }));
  historique = computed(() => {
    const e = this.etat();
    const nom = nomMembre(e);
    return [...(this.vue()?.journal ?? [])].reverse().map((ev) => ({
      id: ev.id, date: ev.date, texte: libelle(ev, nom),
      annulee: ev.type === 'cotisation' && !!e.cotisations.find((c) => c.id === ev.cotisationId)?.annulee,
    }));
  });
  solde = computed(() => soldeCaisse(this.etat()));
  prets = computed(() => pretsEnCours(this.etat()));
  nomDe = (id: string) => this.etat().membres.find((m) => m.id === id)?.nom ?? '?';
  coop = computed(() => etatCooperative(this.vue()?.journal ?? []));
  rc = computed(() => resumeCoop(this.coop()!));
  comptesCoop = computed(() => comptes(this.coop()!));
  historiqueCoop = computed(() => { const c = this.coop()!; const nom = (id: string) => c.producteurs.find((p) => p.id === id)?.nom ?? '?';
    return [...(this.vue()?.journal ?? [])].reverse().map((ev) => ({ id: ev.id, date: ev.date, texte: libelle(ev, nom) })); });
  ep = computed(() => etatEpargne(this.vue()?.journal ?? []));
  caisseEp = computed(() => soldeEp(this.ep()!.caisse));
  socialEp = computed(() => soldeEp(this.ep()!.fondsSocial));
  encoursEp = computed(() => pretsEnCoursEpargne(this.ep()!).reduce((s, p) => s + p.reste, 0));
  valeurPart = computed(() => Math.round(valeurPartActuelle(this.ep()!)));
  membresEp = computed(() => { const e = this.ep()!; const j = aujourdhui();
    return e.membres.map((m) => { const prets = pretsEnCoursEpargne(e).filter((p) => p.membreId === m.id);
      return { id: m.id, nom: m.nom, parts: e.parts[m.id] ?? 0, epargne: (e.parts[m.id] ?? 0) * e.config.valeurPart,
        pret: prets.reduce((s, p) => s + p.reste, 0), retard: prets.some((p) => p.echeance < j) }; }); });
  historiqueEp = computed(() => { const e = this.ep()!; const nom = (id: string) => e.membres.find((m) => m.id === id)?.nom ?? '?';
    return [...(this.vue()?.journal ?? [])].reverse().map((ev) => ({ id: ev.id, date: ev.date, texte: libelle(ev, nom) })); });
  kg = kg;
  noms = (l: { nom: string }[]) => l.map((m) => m.nom).join(', ');

  // Recharge à chaque lien : Angular réutilise la page quand on passe d'un lien de consultation à un autre.
  constructor() {
    effect(() => { const gid = this.gid(), jeton = this.jeton(); untracked(() => void this.charger(gid, jeton)); });
  }

  private async charger(gid: string, jeton: string) {
    const toujoursLeMeme = () => this.gid() === gid && this.jeton() === jeton;
    this.chargement.set(true);
    this.horsLigne.set(true);
    this.vue.set(this.stockage.vue(gid, jeton));
    try {
      const journal = await this.api.consulter(gid, jeton);
      this.stockage.garderVue(gid, jeton, journal);
      if (!toujoursLeMeme()) return; // réponse d'un lien déjà quitté
      this.vue.set(this.stockage.vue(gid, jeton));
      this.horsLigne.set(false);
    } catch (e: unknown) {
      if (!toujoursLeMeme()) return;
      if ((e as { status?: number }).status === 404) { this.vue.set({ journal: [], le: new Date().toISOString() }); this.horsLigne.set(false); }
    } finally {
      if (toujoursLeMeme()) this.chargement.set(false);
    }
  }
}
