import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { messageErreur } from '../../services/api.service';
import { AdminService, Ligne } from '../../services/admin.service';
import { AdminNav, D, DH, F, N, ROLES, T } from './outils';

@Component({
  selector: 'app-admin-utilisateurs',
  imports: [AdminNav, FormsModule, RouterLink],
  template: `
    <app-admin-nav />
    <h1>Comptes</h1>
    <form class="filtres" (ngSubmit)="charger()">
      <input name="q" [(ngModel)]="q" placeholder="Nom ou numéro">
      <select name="role" [(ngModel)]="role"><option value="">Tous les rôles</option>
        @for (r of roles; track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }</select>
      <select name="statut" [(ngModel)]="statut"><option value="">Tous</option><option value="actif">Actifs</option><option value="suspendu">Suspendus</option></select>
      <button type="submit">🔍 Chercher</button>
    </form>
    <button class="secondaire" (click)="admin.telecharger('/export/utilisateurs.csv', 'comptes.csv')">⬇ Exporter (CSV)</button>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    <div class="carte"><ul class="liste">
      @for (u of lignes(); track u.id) {
        <li><a [routerLink]="['/admin/utilisateurs', u.id]"><strong>{{ u.nom }}</strong><br>
          <span class="discret">{{ T(u.telephone) }} · {{ ROLES[u.role] }} · {{ N(u.nbTontines, 'groupe') }} · dernière connexion {{ D(u.derniereConnexion) }}</span></a>
          @if (u.statut === 'suspendu') { <span class="badge ko">Suspendu</span> } @else { <span class="badge ok">Actif</span> }</li>
      } @empty { <li class="discret">Aucun compte.</li> }
    </ul></div>
  `,
})
export class AdminUtilisateurs {
  admin = inject(AdminService);
  ROLES = ROLES; D = D; T = T; N = N;
  roles = Object.entries(ROLES);
  q = ''; role = ''; statut = '';
  lignes = signal<Ligne[]>([]);
  erreur = signal<string | null>(null);
  ngOnInit() { void this.charger(); }
  async charger() {
    try { this.lignes.set(await this.admin.get('/utilisateurs', { q: this.q, role: this.role, statut: this.statut })); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}

@Component({
  selector: 'app-admin-utilisateur',
  imports: [AdminNav, FormsModule, RouterLink],
  template: `
    <app-admin-nav />
    <a class="retour" routerLink="/admin/utilisateurs">← Comptes</a>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (message()) { <div class="carte-info">{{ message() }}</div> }
    @if (u(); as u) {
      <h1>{{ u.nom }}</h1>
      <div class="carte">
        <div><span aria-hidden="true">📞</span> {{ T(u.telephone) }}</div>
        <div>Rôle : <strong>{{ ROLES[u.role] }}</strong> · Statut :
          @if (u.statut === 'suspendu') { <span class="badge ko">Suspendu</span> } @else { <span class="badge ok">Actif</span> }</div>
        <div class="discret">Créé le {{ D(u.creeLe) }} · dernière connexion {{ DH(u.derniereConnexion) }}</div>
        @if (u.bloque) { <div class="ko">Bloqué après trop d'essais de code.</div> }
        @if (u.pinTemporaire) { <div class="discret">Code temporaire en attente de changement.</div> }
      </div>
      <h2>Actions</h2>
      <button class="secondaire" (click)="action('/reinitialiser-pin', 'Donner un code temporaire à ' + u.nom + ' ?')">🔑 Code oublié : donner un code temporaire</button>
      @if (u.bloque) { <button class="secondaire" (click)="action('/debloquer')">🔓 Débloquer le compte</button> }
      @if (superAdmin) {
        @if (u.statut === 'actif') {
          <button class="danger" (click)="action('/suspendre', 'Suspendre ce compte ? La personne ne pourra plus se connecter.', true)">⛔ Suspendre le compte</button>
        } @else {
          <button class="secondaire" (click)="action('/reactiver')">✅ Réactiver le compte</button>
        }
        <label for="role">Changer le rôle</label>
        <select id="role" name="role" [(ngModel)]="nouveauRole">
          @for (r of roles; track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }
        </select>
        <button class="secondaire" (click)="changerRole()" [disabled]="nouveauRole === u.role">Appliquer le rôle</button>
      }
      <h2>Tontines gérées ({{ u.tontines.length }})</h2>
      <div class="carte"><ul class="liste">
        @for (t of u.tontines; track t.id) { <li><a [routerLink]="['/admin/tontines', t.id]">{{ t.nom }}</a><span>{{ N(t.nbMembres, 'membre') }} · {{ F(t.totalCotise) }}</span></li> }
        @empty { <li class="discret">Aucune.</li> }
      </ul></div>
    }
  `,
})
export class AdminUtilisateur {
  private admin = inject(AdminService);
  id = input.required<string>();
  ROLES = ROLES; D = D; DH = DH; F = F; T = T; N = N;
  roles = Object.entries(ROLES);
  superAdmin = this.admin.estSuperAdmin();
  u = signal<Ligne | null>(null);
  erreur = signal<string | null>(null);
  message = signal<string | null>(null);
  nouveauRole = '';

  async ngOnInit() { await this.charger(); }
  async charger() {
    try { const u = await this.admin.get(`/utilisateurs/${this.id()}`); this.u.set(u); this.nouveauRole = u.role; }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async action(chemin: string, question?: string, motif = false) {
    if (question && !confirm(question)) return;
    const corps = motif ? { motif: prompt('Motif (gardé dans le journal d’audit) :') ?? '' } : {};
    this.erreur.set(null); this.message.set(null);
    try {
      const r = await this.admin.post(`/utilisateurs/${this.id()}${chemin}`, corps);
      if (r?.pinTemporaire) this.message.set(`Code temporaire : ${r.pinTemporaire}. ${r.message}`);
      await this.charger();
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
  async changerRole() {
    try { await this.admin.post(`/utilisateurs/${this.id()}/role`, { role: this.nouveauRole }); this.message.set('Rôle modifié.'); await this.charger(); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}
