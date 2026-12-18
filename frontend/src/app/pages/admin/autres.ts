import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { messageErreur } from '../../services/api.service';
import { AdminService, Ligne } from '../../services/admin.service';
import { AdminNav, C, D, DH, F, N } from './outils';

@Component({
  selector: 'app-admin-commissions',
  imports: [AdminNav, FormsModule, RouterLink],
  template: `
    <app-admin-nav />
    <h1>Commissions</h1>
    <p class="carte-info">⚖️ Avant de prélever des commissions sur des sommes collectées, vérifiez la réglementation financière locale (BCEAO, fiscalité) et formalisez-les dans les conditions d'utilisation.</p>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (message()) { <div class="carte-info">{{ message() }}</div> }
    <h2>Commission par défaut des nouvelles tontines</h2>
    <form class="carte" (ngSubmit)="enregistrerDefaut()">
      <div class="choix">
        <label><input type="radio" name="mode" value="aucune" [(ngModel)]="defaut.mode"> Aucune</label>
        <label><input type="radio" name="mode" value="pourcentage" [(ngModel)]="defaut.mode"> Pourcentage</label>
        <label><input type="radio" name="mode" value="fixe" [(ngModel)]="defaut.mode"> Montant fixe</label>
      </div>
      @if (defaut.mode !== 'aucune') {
        <label for="v">{{ defaut.mode === 'pourcentage' ? 'Pourcentage (0 à 20 %)' : 'Montant (F CFA)' }}</label>
        <input id="v" name="valeur" type="number" min="0" step="0.1" [(ngModel)]="defaut.valeur">
        @if (defaut.mode === 'fixe') {
          <div class="choix">
            <label><input type="radio" name="base" value="tour" [(ngModel)]="defaut.base"> Par tour versé</label>
            <label><input type="radio" name="base" value="cotisation" [(ngModel)]="defaut.base"> Par cotisation</label>
          </div>
        }
      }
      @if (superAdmin) {
        <button type="submit">Enregistrer</button>
        <button type="button" class="secondaire" (click)="appliquerATous()">Appliquer aux tontines qui n'ont pas de commission</button>
      }
    </form>
    <p class="discret">Pour une commission propre à une tontine (ou pour l'en dispenser), ouvrez la tontine.</p>

    @if (rapport(); as r) {
      <h2>Rapport : {{ F(r.total) }} au total</h2>
      <button class="secondaire" (click)="admin.telecharger('/export/commissions.csv', 'commissions.csv')">⬇ Exporter (CSV)</button>
      <h3>Par mois</h3>
      <div class="carte"><ul class="liste">
        @for (m of r.parMois; track m.mois) { <li><span>{{ m.mois }} · {{ N(m.tours, 'tour') }}</span><strong>{{ F(m.commissions) }}</strong></li> }
        @empty { <li class="discret">Aucun versement.</li> }
      </ul></div>
      <h3>Par tontine</h3>
      <div class="carte"><ul class="liste">
        @for (t of r.parTontine; track t.id) {
          <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}<br><span class="discret">{{ C(t.commission) }} · {{ N(t.nbToursVerses, 'tour') }} · versé {{ F(t.totalVerse) }}</span></a>
            <strong>{{ F(t.totalCommissions) }}</strong></li>
        }
      </ul></div>
    }
  `,
})
export class AdminCommissions {
  admin = inject(AdminService);
  F = F; C = C; N = N;
  superAdmin = this.admin.estSuperAdmin();
  defaut = { mode: 'aucune', valeur: 0, base: 'tour' };
  rapport = signal<Ligne | null>(null);
  erreur = signal<string | null>(null);
  message = signal<string | null>(null);

  async ngOnInit() {
    try { this.defaut = await this.admin.get('/commissions/defaut'); this.rapport.set(await this.admin.get('/commissions/rapport')); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async enregistrerDefaut() {
    try { await this.admin.put('/commissions/defaut', { ...this.defaut, valeur: Number(this.defaut.valeur) }); this.message.set('Commission par défaut enregistrée.'); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async appliquerATous() {
    if (!confirm('Appliquer la commission par défaut à toutes les tontines actives sans commission ? Les membres le verront dans leur historique.')) return;
    try { const r = await this.admin.post('/commissions/appliquer-defaut'); this.message.set(`${r.tontines} ${r.tontines > 1 ? 'tontines mises' : 'tontine mise'} à jour.`); this.rapport.set(await this.admin.get('/commissions/rapport')); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}

@Component({
  selector: 'app-admin-controles',
  imports: [AdminNav, RouterLink],
  template: `
    <app-admin-nav />
    <h1>Contrôles automatiques</h1>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (a(); as a) {
      <h2>Références Mobile Money utilisées plusieurs fois ({{ a.referencesEnDouble.length }})</h2>
      <p class="discret">Une même transaction déclarée dans plusieurs tontines peut signaler une erreur ou une fraude.</p>
      <div class="carte"><ul class="liste">
        @for (r of a.referencesEnDouble; track r.ref) { <li><span><strong>{{ r.ref }}</strong><br><span class="discret">{{ r.tontines }}</span></span><span class="badge ko">{{ r.nb }} fois</span></li> }
        @empty { <li class="discret">Rien à signaler.</li> }
      </ul></div>
      <h2>Beaucoup d'annulations ({{ a.beaucoupAnnulations.length }})</h2>
      <div class="carte"><ul class="liste">
        @for (t of a.beaucoupAnnulations; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span>{{ t.nbAnnulations }} annulées / {{ t.nbCotisations }}</span></li> }
        @empty { <li class="discret">Rien à signaler.</li> }
      </ul></div>
      <h2>Sans activité depuis 60 jours ({{ a.inactives60j.length }})</h2>
      <div class="carte"><ul class="liste">
        @for (t of a.inactives60j; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span class="discret">{{ t.tresorierNom }} · {{ D(t.derniereActivite) }}</span></li> }
        @empty { <li class="discret">Rien à signaler.</li> }
      </ul></div>
      <h2>Manque d'argent au dernier contrôle de caisse ({{ a.manquesCaisse.length }})</h2>
      <p class="discret">Le trésorier a compté moins que ce que disent les enregistrements.</p>
      <div class="carte"><ul class="liste">
        @for (t of a.manquesCaisse; track t.id) { <li><span><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><br><span class="discret">{{ t.tresorierNom }} · {{ D(t.quand) }}</span></span><span class="badge ko">− {{ t.attendu - t.compte }} F</span></li> }
        @empty { <li class="discret">Rien à signaler.</li> }
      </ul></div>
      <h2>Tontines actives dont le trésorier est suspendu ({{ a.tresoriersSuspendus.length }})</h2>
      <div class="carte"><ul class="liste">
        @for (t of a.tresoriersSuspendus; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span>{{ t.tresorierNom }}</span></li> }
        @empty { <li class="discret">Rien à signaler.</li> }
      </ul></div>
    }
  `,
})
export class AdminControles {
  private admin = inject(AdminService);
  D = D;
  a = signal<Ligne | null>(null);
  erreur = signal<string | null>(null);
  async ngOnInit() { try { this.a.set(await this.admin.get('/anomalies')); } catch (e) { this.erreur.set(messageErreur(e)); } }
}

@Component({
  selector: 'app-admin-audit',
  imports: [AdminNav, FormsModule],
  template: `
    <app-admin-nav />
    <h1>Journal d'audit</h1>
    <p class="discret">Chaque action d'administration est enregistrée ici et ne peut pas être effacée.</p>
    <select name="action" [(ngModel)]="action" (ngModelChange)="charger()">
      <option value="">Toutes les actions</option>
      @for (a of actions; track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }
    </select>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    <div class="carte"><ul class="liste journal">
      @for (l of lignes(); track l.id) {
        <li><span class="discret">{{ DH(l.quand) }} · {{ l.adminNom }}</span>
          <span><strong>{{ libelles[l.action] ?? l.action }}</strong> {{ l.cible ?? '' }}</span>
          @if (details(l.details)) { <span class="discret">{{ details(l.details) }}</span> }</li>
      } @empty { <li class="discret">Aucune action.</li> }
    </ul></div>
  `,
})
export class AdminAudit {
  private admin = inject(AdminService);
  DH = DH;
  libelles: Record<string, string> = {
    compte_suspendu: 'Compte suspendu', compte_reactive: 'Compte réactivé', pin_reinitialise: 'Code réinitialisé',
    compte_debloque: 'Compte débloqué', role_change: 'Rôle modifié', tontine_suspendue: 'Tontine suspendue',
    tontine_reactivee: 'Tontine réactivée', tontine_transferee: 'Tontine transférée', lien_renouvele: 'Lien remplacé',
    tontine_exportee: 'Tontine exportée', commission_defaut: 'Commission par défaut', commission_tontine: 'Commission de tontine',
    commission_masse: 'Commission appliquée en masse', parametres: 'Paramètres modifiés',
  };
  actions = Object.entries(this.libelles);
  action = '';
  lignes = signal<Ligne[]>([]);
  erreur = signal<string | null>(null);
  ngOnInit() { void this.charger(); }
  async charger() { try { this.lignes.set(await this.admin.get('/audit', { action: this.action })); } catch (e) { this.erreur.set(messageErreur(e)); } }
  details(d: Record<string, unknown>) { return Object.entries(d ?? {}).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k} : ${v}`).join(' · '); }
}

@Component({
  selector: 'app-admin-parametres',
  imports: [AdminNav, FormsModule],
  template: `
    <app-admin-nav />
    <h1>Paramètres</h1>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (message()) { <div class="carte-info">{{ message() }}</div> }
    <form class="carte" (ngSubmit)="enregistrer()">
      <label for="annonce">Annonce affichée à tous les utilisateurs (laisser vide pour aucune)</label>
      <input id="annonce" name="annonce" maxlength="300" [(ngModel)]="annonce" placeholder="Ex. : Maintenance dimanche de 22 h à 23 h">
      <label class="case"><input type="checkbox" name="maintenance" [(ngModel)]="maintenance"> Mode maintenance (les envois sont mis en attente sur les téléphones)</label>
      @if (superAdmin) { <button type="submit">Enregistrer</button> }
    </form>
    @if (sante(); as s) {
      <h2>État du système</h2>
      <div class="carte"><ul class="liste">
        <li><span>Base de données</span><span class="ok">✅ joignable</span></li>
        <li><span>Taille de la base</span><span>{{ s.tailleBase }}</span></li>
        <li><span>Événements enregistrés</span><span>{{ s.evenements }}</span></li>
        <li><span>Actions d'administration</span><span>{{ s.actionsAdmin }}</span></li>
        <li><span>Dernier événement reçu</span><span>{{ DH(s.dernierEvenement) }}</span></li>
        <li><span>Mémoire utilisée</span><span>{{ s.memoireMo }} Mo</span></li>
        <li><span>Version</span><span>{{ s.version }}</span></li>
      </ul></div>
    }
  `,
})
export class AdminParametres {
  private admin = inject(AdminService);
  DH = DH;
  superAdmin = this.admin.estSuperAdmin();
  annonce = ''; maintenance = false;
  sante = signal<Ligne | null>(null);
  erreur = signal<string | null>(null);
  message = signal<string | null>(null);
  async ngOnInit() {
    try {
      const p = await this.admin.get('/parametres');
      this.annonce = p.annonce; this.maintenance = p.maintenance;
      this.sante.set(await this.admin.get('/sante'));
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async enregistrer() {
    try { await this.admin.put('/parametres', { annonce: this.annonce, maintenance: this.maintenance }); this.message.set('Paramètres enregistrés.'); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}
