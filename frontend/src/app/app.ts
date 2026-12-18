import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from './services/api.service';
import { PreferencesService } from './services/preferences.service';
import { AvisService } from './services/avis.service';
import { GroupesService } from './services/groupes.service';
import { RappelsService } from './services/rappels.service';
import { StockageService } from './services/stockage.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, FormsModule],
  template: `
    <header>
      <a routerLink="/" class="logo"><span aria-hidden="true">🤝</span> Tontine Claire</a>
      <div class="entete-droite">
        @if (!enLigne()) { <span class="reseau" role="status">📵 Hors ligne</span> }
        @if (attente(); as n) {
          <button class="attente" (click)="envoyer()" [attr.aria-label]="n + ' saisie(s) en attente d\\'envoi. Toucher pour envoyer maintenant.'">⏳ {{ n }}</button>
        }
        <a routerLink="/aide" aria-label="Aide">❓</a>
        <a routerLink="/reglages" aria-label="Réglages">⚙️</a>
      </div>
    </header>
    @if (prefs.verrouille()) {
      <div class="verrou" role="dialog" aria-modal="true" aria-labelledby="titre-verrou">
        <form (ngSubmit)="deverrouiller()">
          <div aria-hidden="true" class="gros">🔒</div>
          <h1 id="titre-verrou">Tontine Claire</h1>
          <label for="code-verrou">Code de l'application</label>
          <input id="code-verrou" name="code" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="codeVerrou" autocomplete="off" autofocus>
          @if (erreurVerrou()) { <div class="erreurs" role="alert">{{ erreurVerrou() }}</div> }
          <button type="submit" [disabled]="codeVerrou.length < 4 || attenteVerrou()">Ouvrir</button>
        </form>
      </div>
    }
    @if (infos().annonce) { <div class="annonce">📢 {{ infos().annonce }}</div> }
    @if (infos().maintenance) { <div class="annonce">🛠 Maintenance en cours : vos saisies restent sur le téléphone et seront envoyées plus tard.</div> }
    <main [hidden]="prefs.verrouille()"><router-outlet /></main>
    <div class="avis" role="status" aria-live="polite">@if (avis.message(); as m) { <div>✅ {{ m }}</div> }</div>
  `,
})
export class App {
  private groupes = inject(GroupesService);
  private stockage = inject(StockageService);
  private api = inject(ApiService);
  private router = inject(Router);
  private rappels = inject(RappelsService);
  avis = inject(AvisService);
  enLigne = signal(navigator.onLine);
  prefs = inject(PreferencesService);
  attente = computed(() => (this.stockage.version(), this.groupes.ids().reduce((n, id) => n + this.groupes.enAttente(id), 0)));
  codeVerrou = '';
  erreurVerrou = signal<string | null>(null);
  attenteVerrou = signal(false);
  private echecsVerrou = 0;

  envoyer() {
    if (!this.stockage.session()) { void this.router.navigate(['/compte']); return; }
    void this.groupes.synchroniserTout().then(() => this.avis.montrer(this.attente() ? 'Envoi impossible pour le moment : réessayez avec du réseau' : 'Tout est envoyé'));
  }

  /** Après 5 codes faux, on attend 30 secondes avant de pouvoir réessayer. */
  async deverrouiller() {
    if (await this.prefs.deverrouiller(this.codeVerrou)) { this.codeVerrou = ''; this.echecsVerrou = 0; this.erreurVerrou.set(null); return; }
    this.codeVerrou = '';
    if (++this.echecsVerrou >= 5) {
      this.echecsVerrou = 0;
      this.attenteVerrou.set(true);
      this.erreurVerrou.set('Trop d\'essais. Patientez 30 secondes.');
      setTimeout(() => { this.attenteVerrou.set(false); this.erreurVerrou.set(null); }, 30000);
    } else this.erreurVerrou.set('Code incorrect.');
  }
  infos = computed(() => (this.stockage.version(), this.stockage.infos()));

  constructor() {
    this.api.infos().then((i) => this.stockage.garderInfos(i)).catch(() => {});
    // Code temporaire donné par le support : il faut le changer avant de continuer.
    effect(() => {
      this.stockage.version();
      if (this.stockage.session()?.utilisateur.doitChangerPin) void this.router.navigate(['/compte/pin']);
    });
    window.addEventListener('online', () => { this.enLigne.set(true); void this.groupes.synchroniserTout(); });
    window.addEventListener('offline', () => this.enLigne.set(false));
    void this.groupes.synchroniserTout();
    void this.rappels.notifier();
  }
}
