import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, messageErreur } from '../services/api.service';
import { GroupesService } from '../services/groupes.service';
import { Session, StockageService } from '../services/stockage.service';

/**
 * Créer un compte : nom + numéro + code PIN, puis le code reçu par SMS.
 * Se connecter : numéro + code PIN ; un code SMS est demandé en plus sur un téléphone pas encore vérifié.
 */
@Component({
  selector: 'app-compte',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" routerLink="/">← Retour</a>
    <h1>{{ nouveau() ? 'Créer un compte' : 'Se connecter' }}</h1>
    @if (suite() === '/nouveau' && etape() === 'infos') {
      <p class="carte vedette">Pour créer une tontine ou une coopérative, il faut un compte trésorier. Créez-le ou connectez-vous.</p>
    }
    @if (etape() === 'infos') {
      <form class="carte" (ngSubmit)="valider()">
        @if (nouveau()) {
          <label for="nom">Votre nom</label>
          <input id="nom" name="nom" [(ngModel)]="nom" required autocomplete="name">
        }
        <label for="tel">Numéro de téléphone</label>
        <input id="tel" name="tel" type="tel" inputmode="tel" [(ngModel)]="telephone" required placeholder="70 00 00 00" autocomplete="tel">
        <label for="pin">Code secret (4 à 6 chiffres)</label>
        <input id="pin" name="pin" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="pin" required
          [attr.autocomplete]="nouveau() ? 'new-password' : 'current-password'">
        @if (nouveau()) { <p class="discret">Retenez bien ce code : il sert à retrouver vos groupes sur un autre téléphone. Un code de vérification vous sera envoyé par SMS.</p> }
        @if (erreur()) { <div class="erreurs" role="alert">{{ erreur() }}</div> }
        <button type="submit" [disabled]="enCours()">{{ enCours() ? 'Patientez…' : (nouveau() ? 'Recevoir le code SMS' : 'Me connecter') }}</button>
      </form>
      <button class="secondaire" (click)="basculer()">
        {{ nouveau() ? "J'ai déjà un compte" : 'Je n\\'ai pas encore de compte' }}</button>
    } @else {
      <form class="carte" (ngSubmit)="valider()">
        <p role="status">{{ info() }}</p>
        <label for="otp">Code reçu par SMS (6 chiffres)</label>
        <input id="otp" name="otp" inputmode="numeric" maxlength="6" [(ngModel)]="otp" required
          autocomplete="one-time-code" pattern="\\d{6}" placeholder="______">
        @if (erreur()) { <div class="erreurs" role="alert">{{ erreur() }}</div> }
        <button type="submit" [disabled]="enCours() || otp.trim().length !== 6">{{ enCours() ? 'Patientez…' : 'Valider le code' }}</button>
      </form>
      <button class="secondaire" (click)="renvoyer()" [disabled]="enCours()">Renvoyer le code</button>
      <button class="secondaire" (click)="etape.set('infos'); otp = ''; erreur.set(null)">Changer de numéro</button>
    }
  `,
})
export class Compte {
  private api = inject(ApiService);
  private stockage = inject(StockageService);
  private groupes = inject(GroupesService);
  private router = inject(Router);

  nouveau = signal(true);
  etape = signal<'infos' | 'code'>('infos');
  enCours = signal(false);
  erreur = signal<string | null>(null);
  info = signal('');
  /** Page où revenir après la connexion (ex. /nouveau). */
  suite = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('suite'));
  nom = ''; telephone = ''; pin = ''; otp = '';

  basculer() { this.nouveau.set(!this.nouveau()); this.erreur.set(null); }

  async valider() {
    await this.tenter(async () => {
      if (this.nouveau()) {
        if (this.etape() === 'infos') {
          this.info.set((await this.api.demanderCodeInscription(this.telephone)).message);
          this.etape.set('code');
          return;
        }
        const r = await this.api.inscription(this.nom, this.telephone, this.pin, this.otp.trim());
        await this.terminer({ jeton: r.jeton, utilisateur: r.utilisateur }, r.appareil ?? null);
        return;
      }
      const r = await this.api.connexion(this.telephone, this.pin, this.stockage.appareil(), this.etape() === 'code' ? this.otp.trim() : undefined);
      if (r.otpRequis) { this.info.set(r.message); this.etape.set('code'); return; }
      await this.terminer(r.session, r.appareil);
    });
  }

  async renvoyer() {
    this.otp = '';
    await this.tenter(async () => {
      if (this.nouveau()) this.info.set((await this.api.demanderCodeInscription(this.telephone)).message);
      else {
        const r = await this.api.connexion(this.telephone, this.pin, this.stockage.appareil());
        if (r.otpRequis) this.info.set(r.message);
        else await this.terminer(r.session, r.appareil);
      }
    });
  }

  private async tenter(action: () => Promise<void>) {
    this.erreur.set(null);
    this.enCours.set(true);
    try { await action(); } catch (e) { this.erreur.set(messageErreur(e)); } finally { this.enCours.set(false); }
  }

  private async terminer(s: Session, appareil: string | null) {
    if (appareil) this.stockage.garderAppareil(appareil);
    this.stockage.enregistrerSession(s);
    try { await this.groupes.recupererDepuisServeur(); } catch { /* réseau coupé : les groupes seront récupérés à la prochaine synchronisation */ }
    const suite = this.suite();
    this.router.navigateByUrl(s.utilisateur.doitChangerPin ? '/compte/pin' : suite && suite.startsWith('/') && !suite.startsWith('//') ? suite : '/');
  }
}
