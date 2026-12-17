import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, messageErreur } from '../services/api.service';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-changer-pin',
  imports: [FormsModule, RouterLink],
  template: `
    @if (!obligatoire()) { <a class="retour" routerLink="/">← Retour</a> }
    <h1>Changer mon code</h1>
    @if (obligatoire()) { <p>Vous vous êtes connecté avec un code temporaire. Choisissez votre nouveau code secret.</p> }
    <form class="carte" (ngSubmit)="valider()">
      <label for="pin">Nouveau code (4 à 6 chiffres)</label>
      <input id="pin" name="pin" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="pin" required autocomplete="new-password">
      <label for="pin2">Retapez le code</label>
      <input id="pin2" name="pin2" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="pin2" required autocomplete="new-password">
      @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
      <button type="submit">Enregistrer le nouveau code</button>
    </form>
  `,
})
export class ChangerPin {
  private api = inject(ApiService);
  private stockage = inject(StockageService);
  private router = inject(Router);
  erreur = signal<string | null>(null);
  obligatoire = signal(!!this.stockage.session()?.utilisateur.doitChangerPin);
  pin = ''; pin2 = '';

  async valider() {
    if (this.pin !== this.pin2) { this.erreur.set('Les deux codes ne sont pas identiques.'); return; }
    try {
      await this.api.changerPin(this.pin);
      const s = this.stockage.session()!;
      this.stockage.enregistrerSession({ ...s, utilisateur: { ...s.utilisateur, doitChangerPin: false } });
      alert('Code changé.');
      this.router.navigate(['/']);
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
}
