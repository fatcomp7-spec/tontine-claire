import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, messageErreur } from '../services/api.service';
import { GroupesService } from '../services/groupes.service';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-compte',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" routerLink="/">← Retour</a>
    <h1>{{ nouveau() ? 'Créer un compte' : 'Se connecter' }}</h1>
    <form class="carte" (ngSubmit)="valider()">
      @if (nouveau()) {
        <label for="nom">Votre nom</label>
        <input id="nom" name="nom" [(ngModel)]="nom" required autocomplete="name">
      }
      <label for="tel">Numéro de téléphone</label>
      <input id="tel" name="tel" type="tel" inputmode="tel" [(ngModel)]="telephone" required placeholder="70 00 00 00">
      <label for="pin">Code secret (4 à 6 chiffres)</label>
      <input id="pin" name="pin" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="pin" required autocomplete="current-password">
      @if (nouveau()) { <p class="discret">Retenez bien ce code : il sert à retrouver vos tontines sur un autre téléphone.</p> }
      @if (erreur()) { <div class="erreurs" role="alert">{{ erreur() }}</div> }
      <button type="submit" [disabled]="enCours()">{{ enCours() ? 'Patientez…' : (nouveau() ? 'Créer mon compte' : 'Me connecter') }}</button>
    </form>
    <button class="secondaire" (click)="nouveau.set(!nouveau()); erreur.set(null)">
      {{ nouveau() ? "J'ai déjà un compte" : 'Je n\\'ai pas encore de compte' }}</button>
  `,
})
export class Compte {
  private api = inject(ApiService);
  private stockage = inject(StockageService);
  private groupes = inject(GroupesService);
  private router = inject(Router);

  nouveau = signal(true);
  enCours = signal(false);
  erreur = signal<string | null>(null);
  nom = ''; telephone = ''; pin = '';

  async valider() {
    this.erreur.set(null);
    this.enCours.set(true);
    try {
      const s = this.nouveau() ? await this.api.inscription(this.nom, this.telephone, this.pin) : await this.api.connexion(this.telephone, this.pin);
      this.stockage.enregistrerSession(s);
      await this.groupes.recupererDepuisServeur();
      this.router.navigate([s.utilisateur.doitChangerPin ? '/compte/pin' : '/']);
    } catch (e) {
      this.erreur.set(messageErreur(e));
    } finally {
      this.enCours.set(false);
    }
  }
}
