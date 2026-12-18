import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { genre } from '../domaine/cooperative';
import { FREQUENCES, dateFr, fcfa, texteCommission, tourEnCours } from '../domaine/tontine';
import { messageErreur } from '../services/api.service';
import { membresEnRetard } from '../domaine/regles';
import { GroupesService } from '../services/groupes.service';
import { PreferencesService, montantParle } from '../services/preferences.service';

@Component({
  selector: 'app-groupe',
  imports: [RouterLink],
  template: `
    <a class="retour" routerLink="/">← Mes tontines</a>
    @if (etat().groupe; as g) {
      <h1>{{ g.nom }}</h1>
      @if (tour(); as t) {
        <div class="carte vedette">
          <div class="discret">Tour n°{{ t.numero }} sur {{ etat().membres.length }} · {{ dateFr(t.date) }}</div>
          <div>Bénéficiaire : <strong>{{ t.beneficiaire.nom }}</strong></div>
          <div class="gros">{{ fcfa(t.collecte) }} <span class="discret">/ {{ fcfa(t.pot) }}</span></div>
          <div class="barre"><div [style.width.%]="pourcent()"></div></div>
          @if (prefs.voix() && prefs.peutParler()) {
            <button class="secondaire petit ecouter" (click)="prefs.parler('Tour ' + t.numero + '. ' + t.beneficiaire.nom + ' reçoit le pot. Collecté : ' + parle(t.collecte) + ' sur ' + parle(t.pot) + '.')">🔊 Écouter</button>
          }
          @if (t.versement) {
            <div class="ok">✅ Versé à {{ t.beneficiaire.nom }} le {{ dateFr(t.versement.date) }}</div>
          } @else if (t.manquants.length) {
            <div class="ko">Manque : {{ manquants() }}</div>
          } @else {
            <div class="ok">Tout le monde a cotisé ✅</div>
          }
        </div>
      } @else {
        <div class="carte">Ajoutez les membres pour créer le calendrier des tours.</div>
      }
      <div class="grille">
        <a class="bouton c-cotisation" [routerLink]="['/g', gid(), 'cotiser']"><span aria-hidden="true">💰</span>Enregistrer une cotisation</a>
        <a class="bouton c-membres" [routerLink]="['/g', gid(), 'membres']"><span aria-hidden="true">👥</span>Membres</a>
        <a class="bouton c-tours" [routerLink]="['/g', gid(), 'tours']"><span aria-hidden="true">📅</span>Tours</a>
        <a class="bouton c-historique" [routerLink]="['/g', gid(), 'journal']"><span aria-hidden="true">📖</span>Historique</a>
        <a class="bouton c-retards" [routerLink]="['/g', gid(), 'retards']"><span aria-hidden="true">⏰</span>Retards{{ nbRetards() ? ' (' + nbRetards() + ')' : '' }}</a>
        <a class="bouton c-caisse" [routerLink]="['/g', gid(), 'caisse']"><span aria-hidden="true">🏦</span>Caisse et prêts</a>
        <a class="bouton c-stats" [routerLink]="['/g', gid(), 'stats']"><span aria-hidden="true">📊</span>Statistiques</a>
        <a class="bouton c-bilan" [routerLink]="['/g', gid(), 'bilan']"><span aria-hidden="true">🧾</span>Bilan du cycle</a>
      </div>
      <a class="bouton secondaire" [routerLink]="['/g', gid(), 'reglement']">📜 Règlement du groupe</a>
      <a class="bouton secondaire" [routerLink]="['/reunions', gid()]">📋 Réunions et présence</a>
      <a class="bouton secondaire" [routerLink]="['/controle', gid()]">🧮 Contrôle de caisse</a>
      <a class="bouton secondaire" [routerLink]="['/rapport', gid()]">📄 Rapport pour les partenaires</a>
      <p class="discret">{{ fcfa(g.montant) }} par personne · {{ frequence() }} · commission : {{ commission() }}</p>

      @if (connecte()) {
        <p [class]="attente() ? 'discret ko' : 'discret ok'">
          {{ attente() ? '⏳ ' + attente() + " action(s) en attente d'envoi" : '☁️ Tout est sauvegardé en ligne' }}</p>
        @if (service.derniereErreur(); as err) { <div class="erreurs">{{ err }}</div> }
        <button class="secondaire" (click)="partager()">🔗 Partager le lien de consultation</button>
        <p class="discret">Avec ce lien, chaque membre voit les comptes et l'historique sur son téléphone, sans pouvoir rien modifier.</p>
        <button class="lien-discret" (click)="renouveler()">Le lien a trop circulé ? Créer un nouveau lien</button>
        @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
      } @else {
        <p class="discret">Les données restent sur ce téléphone. <a routerLink="/compte">Créer un compte</a> pour les sauvegarder en ligne et les partager.</p>
      }
    }
  `,
})
export class GroupePage {
  service = inject(GroupesService);
  prefs = inject(PreferencesService);
  parle = montantParle;
  gid = input.required<string>();
  dateFr = dateFr; fcfa = fcfa;
  erreur = signal<string | null>(null);

  etat = computed(() => (this.service.version(), this.service.etat(this.gid())));
  tour = computed(() => tourEnCours(this.etat()));
  nbRetards = computed(() => membresEnRetard(this.etat()).length);
  pourcent = computed(() => { const t = this.tour(); return t && t.pot ? Math.min(100, Math.round((t.collecte / t.pot) * 100)) : 0; });
  manquants = computed(() => this.tour()?.manquants.map((m) => m.nom).join(', '));
  commission = computed(() => texteCommission(this.etat().commission).toLowerCase());
  frequence = computed(() => FREQUENCES[this.etat().groupe!.frequence].label.toLowerCase());
  connecte = computed(() => (this.service.version(), !!this.service.session()));
  attente = computed(() => (this.service.version(), this.service.enAttente(this.gid())));

  private router = inject(Router);
  ngOnInit() {
    const g = genre(this.service.journal(this.gid()));
    if (g !== 'tontine') { void this.router.navigate([g === 'cooperative' ? '/c' : '/e', this.gid()], { replaceUrl: true }); return; }
    void this.service.synchroniser(this.gid());
  }

  async partager() {
    this.erreur.set(null);
    try {
      const lien = await this.service.lienConsultation(this.gid());
      const texte = `${this.etat().groupe!.nom} : voici les comptes de notre tontine, visibles par tous. ${lien}`;
      location.href = `https://wa.me/?text=${encodeURIComponent(texte)}`;
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }

  async renouveler() {
    if (!confirm("L'ancien lien ne marchera plus. Continuer ?")) return;
    try { await this.service.lienConsultation(this.gid(), true); alert('Nouveau lien créé. Partagez-le à nouveau.'); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}
