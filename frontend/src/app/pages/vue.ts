import { Component, computed, inject, input, signal } from '@angular/core';
import { Evenement, dateFr, etatGroupe, fcfa, libelle, releveMembre, texteCommission, tourEnCours } from '../domaine/tontine';
import { ApiService } from '../services/api.service';
import { StockageService } from '../services/stockage.service';

/** Page en lecture seule pour les membres, ouverte depuis le lien de consultation. */
@Component({
  selector: 'app-vue',
  template: `
    @if (chargement() && !vue()) {
      <p>Chargement…</p>
    } @else if (!vue()) {
      <h1>Pas de réseau</h1><p>Ouvrez ce lien quand vous aurez du réseau.</p>
    } @else if (!etat().groupe) {
      <h1>Lien invalide</h1><p>Demandez un nouveau lien au trésorier.</p>
    } @else {
      <h1>{{ etat().groupe!.nom }}</h1>
      <p class="discret">👁 Consultation · {{ horsLigne() ? 'hors ligne, données du ' + dateFr(vue()!.le) : 'à jour' }}</p>
      @if (tour(); as t) {
        <div class="carte">
          <div class="discret">Tour n°{{ t.numero }} · {{ dateFr(t.date) }} · pour <strong>{{ t.beneficiaire.nom }}</strong></div>
          <div class="gros">{{ fcfa(t.collecte) }} <span class="discret">/ {{ fcfa(t.pot) }}</span></div>
          @if (t.versement) { <div class="ok">✅ Versé : {{ fcfa(t.versement.net) }}</div> }
          @else if (t.manquants.length) { <div class="ko">Manque : {{ noms(t.manquants) }}</div> }
          @else { <div class="ok">Tout le monde a cotisé ✅</div> }
        </div>
      }
      <p class="discret">Commission de la plateforme : {{ commission() }}</p>
      <h2>Membres</h2>
      <div class="carte"><ul class="liste">
        @for (m of membres(); track m.id) {
          <li><span><strong>{{ m.nom }}</strong><br><span class="discret">Versé {{ fcfa(m.verse) }} · son tour : n°{{ m.tour }} le {{ dateFr(m.date) }}</span></span>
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
    return { id: m.id, nom: m.nom, verse: r.totalVerse, tour: r.sonTour!.numero, date: r.sonTour!.date, retard: r.toursEnRetard.length > 0 };
  }));
  historique = computed(() => {
    const e = this.etat();
    const nom = (id: string) => e.membres.find((m) => m.id === id)?.nom ?? '?';
    return [...(this.vue()?.journal ?? [])].reverse().map((ev) => ({
      id: ev.id, date: ev.date, texte: libelle(ev, nom),
      annulee: ev.type === 'cotisation' && !!e.cotisations.find((c) => c.id === ev.cotisationId)?.annulee,
    }));
  });
  noms = (l: { nom: string }[]) => l.map((m) => m.nom).join(', ');

  async ngOnInit() {
    this.vue.set(this.stockage.vue(this.gid(), this.jeton()));
    try {
      const journal = await this.api.consulter(this.gid(), this.jeton());
      this.stockage.garderVue(this.gid(), this.jeton(), journal);
      this.vue.set(this.stockage.vue(this.gid(), this.jeton()));
      this.horsLigne.set(false);
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) { this.vue.set({ journal: [], le: new Date().toISOString() }); this.horsLigne.set(false); }
    } finally {
      this.chargement.set(false);
    }
  }
}
