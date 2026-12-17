import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { GroupesService } from './services/groupes.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header>
      <a routerLink="/" class="logo">🤝 Tontine Claire</a>
      @if (!enLigne()) { <span class="reseau">Hors ligne</span> }
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  private groupes = inject(GroupesService);
  enLigne = signal(navigator.onLine);

  constructor() {
    window.addEventListener('online', () => { this.enLigne.set(true); void this.groupes.synchroniserTout(); });
    window.addEventListener('offline', () => this.enLigne.set(false));
    void this.groupes.synchroniserTout();
  }
}
