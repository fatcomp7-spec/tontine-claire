import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { dateFr } from '../domaine/tontine';
import { ApiService, AppareilVerifie, messageErreur } from '../services/api.service';
import { AvisService } from '../services/avis.service';
import { PreferencesService, Theme } from '../services/preferences.service';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-reglages',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" routerLink="/">← Retour</a>
    <h1>Réglages</h1>

    <h2>Affichage</h2>
    <fieldset class="carte"><legend>Couleurs</legend>
      <div class="choix">
        @for (t of themes; track t.cle) {
          <label><input type="radio" name="theme" [value]="t.cle" [ngModel]="prefs.theme()" (ngModelChange)="prefs.choisirTheme($event)"> {{ t.label }}</label>
        }
      </div>
      <label class="case"><input type="checkbox" [ngModel]="prefs.grosTexte()" (ngModelChange)="prefs.choisirGrosTexte($event)"> Gros texte, plus facile à lire</label>
    </fieldset>

    @if (prefs.peutParler()) {
      <h2>Lecture à voix haute</h2>
      <div class="carte">
        <label class="case"><input type="checkbox" [ngModel]="prefs.voix()" (ngModelChange)="prefs.choisirVoix($event)"> Afficher les boutons 🔊 pour écouter les montants</label>
        <button class="secondaire" (click)="essayerVoix()">🔊 Essayer la voix</button>
      </div>
    }

    <h2>Verrouillage</h2>
    <div class="carte">
      @if (prefs.verrouActif()) {
        <p class="ok">🔒 Un code est demandé à chaque ouverture de l'application.</p>
        <form (ngSubmit)="retirerVerrou()">
          <label for="vretire">Code actuel, pour retirer le verrouillage</label>
          <input id="vretire" name="vretire" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="codeRetrait" autocomplete="off">
          <button type="submit" class="secondaire" [disabled]="codeRetrait.length < 4">Retirer le verrouillage</button>
        </form>
      } @else {
        <p class="discret">Si quelqu'un d'autre utilise ce téléphone, demandez un code à l'ouverture de l'application. Ce code reste sur ce téléphone.</p>
        <form (ngSubmit)="definirVerrou()">
          <label for="v1">Nouveau code (4 à 6 chiffres)</label>
          <input id="v1" name="v1" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="code1" autocomplete="new-password">
          <label for="v2">Retapez le code</label>
          <input id="v2" name="v2" type="password" inputmode="numeric" maxlength="6" [(ngModel)]="code2" autocomplete="new-password">
          <button type="submit" [disabled]="!codeValide()">🔒 Activer le verrouillage</button>
        </form>
      }
      @if (erreurVerrou()) { <div class="erreurs" role="alert">{{ erreurVerrou() }}</div> }
    </div>

    @if (session(); as s) {
      <h2>Mon compte</h2>
      <form class="carte" (ngSubmit)="changerNom()">
        <label for="monnom">Mon nom</label>
        <input id="monnom" name="monnom" [(ngModel)]="nom" required maxlength="80">
        <button type="submit" class="secondaire" [disabled]="!nom.trim() || nom.trim() === s.utilisateur.nom">Enregistrer mon nom</button>
      </form>

      <h2>Mes téléphones vérifiés</h2>
      <p class="discret">Sur ces téléphones, le numéro et le code secret suffisent. Sur un autre, un code SMS est demandé.</p>
      <div class="carte"><ul class="liste">
        @for (a of appareils(); track a.id) {
          <li><span><strong>{{ a.nom }}</strong>{{ a.actuel ? ' (ce téléphone)' : '' }}<br>
            <span class="discret">vérifié le {{ dateFr(a.creeLe) }} · vu le {{ dateFr(a.vuLe) }}</span></span>
            @if (!a.actuel) { <button class="danger petit" (click)="oublier(a)">Oublier</button> }</li>
        } @empty { <li class="discret">{{ chargement() ? 'Chargement…' : 'Aucun téléphone vérifié.' }}</li> }
      </ul></div>
      <div class="carte">
        <p><strong>Téléphone perdu ou volé ?</strong> Coupez toutes les connexions : les autres téléphones devront se reconnecter avec un code SMS. Celui-ci reste connecté.</p>
        <button class="danger" (click)="deconnecterPartout()">Déconnecter tous les autres téléphones</button>
      </div>
      @if (erreur()) { <div class="erreurs" role="alert">{{ erreur() }}</div> }
    }

    <a class="bouton secondaire" routerLink="/aide">❓ Aide pas à pas</a>
  `,
})
export class Reglages {
  prefs = inject(PreferencesService);
  private api = inject(ApiService);
  private stockage = inject(StockageService);
  private avis = inject(AvisService);
  dateFr = dateFr;
  themes: { cle: Theme; label: string }[] = [{ cle: 'auto', label: 'Comme le téléphone' }, { cle: 'clair', label: '☀️ Clair' }, { cle: 'sombre', label: '🌙 Sombre' }];
  session = computed(() => (this.stockage.version(), this.stockage.session()));
  appareils = signal<AppareilVerifie[]>([]);
  chargement = signal(false);
  erreur = signal<string | null>(null);
  erreurVerrou = signal<string | null>(null);
  nom = this.stockage.session()?.utilisateur.nom ?? '';
  code1 = ''; code2 = ''; codeRetrait = '';
  codeValide() { return /^\d{4,6}$/.test(this.code1) && this.code1 === this.code2; }

  ngOnInit() { if (this.session()) void this.chargerAppareils(); }

  essayerVoix() { this.prefs.parler('Tontine Claire. Cotisation de 5000 francs CFA.'); }

  async definirVerrou() {
    await this.prefs.definirVerrou(this.code1);
    this.code1 = ''; this.code2 = ''; this.erreurVerrou.set(null);
    this.avis.montrer('Verrouillage activé');
  }
  async retirerVerrou() {
    const ok = await this.prefs.retirerVerrou(this.codeRetrait);
    this.codeRetrait = '';
    this.erreurVerrou.set(ok ? null : 'Code incorrect.');
    if (ok) this.avis.montrer('Verrouillage retiré');
  }

  private async tenter(action: () => Promise<void>) {
    this.erreur.set(null);
    try { await action(); } catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async chargerAppareils() {
    this.chargement.set(true);
    await this.tenter(async () => this.appareils.set(await this.api.mesAppareils(this.stockage.appareil())));
    this.chargement.set(false);
  }
  async changerNom() {
    await this.tenter(async () => {
      const s = await this.api.changerNom(this.nom.trim());
      this.stockage.enregistrerSession({ jeton: s.jeton, utilisateur: s.utilisateur });
      this.avis.montrer('Nom enregistré');
    });
  }
  async oublier(a: AppareilVerifie) {
    if (!confirm(`Oublier « ${a.nom} » ? Il devra recevoir un code SMS à sa prochaine connexion.`)) return;
    await this.tenter(async () => { await this.api.oublierAppareil(a.id); this.avis.montrer('Téléphone oublié'); await this.chargerAppareils(); });
  }
  async deconnecterPartout() {
    if (!confirm('Déconnecter tous les autres téléphones ? Ils devront se reconnecter avec un code SMS.')) return;
    await this.tenter(async () => {
      const r = await this.api.deconnecterPartout();
      this.stockage.garderAppareil(r.appareil);
      this.stockage.enregistrerSession({ jeton: r.jeton, utilisateur: r.utilisateur });
      this.avis.montrer('Tous les autres téléphones sont déconnectés');
      await this.chargerAppareils();
    });
  }
}
