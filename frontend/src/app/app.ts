import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { ApiService } from './services/api.service';
import { AvisService } from './services/avis.service';
import { GroupesService } from './services/groupes.service';
import { RappelsService } from './services/rappels.service';
import { StockageService } from './services/stockage.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header>
      <a routerLink="/" class="logo"><span aria-hidden="true">🤝</span> Tontine Claire</a>
      @if (!enLigne()) { <span class="reseau" role="status">📵 Hors ligne</span> }
    </header>
    @if (infos().annonce) { <div class="annonce">📢 {{ infos().annonce }}</div> }
    @if (infos().maintenance) { <div class="annonce">🛠 Maintenance en cours : vos saisies restent sur le téléphone et seront envoyées plus tard.</div> }
    <main><router-outlet /></main>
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
