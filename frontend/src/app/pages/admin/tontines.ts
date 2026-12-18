import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Evenement, FREQUENCES, kg, calendrier, etatGroupe, libelle, releveMembre, tourEnCours } from '../../domaine/tontine';
import { depuisServeur, LigneServeur, messageErreur } from '../../services/api.service';
import { AdminService, Ligne } from '../../services/admin.service';
import { AdminNav, C, D, DH, F, N, T } from './outils';

@Component({
  selector: 'app-admin-tontines',
  imports: [AdminNav, FormsModule, RouterLink],
  template: `
    <app-admin-nav />
    <h1>Tontines</h1>
    <form class="filtres" (ngSubmit)="charger()">
      <input name="q" [(ngModel)]="q" placeholder="Nom, trésorier ou numéro">
      <select name="statut" [(ngModel)]="statut"><option value="">Tous statuts</option><option value="actif">Actives</option><option value="suspendu">Suspendues</option></select>
      <select name="activite" [(ngModel)]="activite"><option value="">Toute activité</option><option value="active">Activité &lt; 30 j</option><option value="inactive">Sans activité 30 j</option></select>
      <button type="submit">🔍 Chercher</button>
    </form>
    <button class="secondaire" (click)="admin.telecharger('/export/tontines.csv', 'tontines.csv')">⬇ Exporter (CSV)</button>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    <p class="discret">{{ N(lignes().length, 'groupe') }}</p>
    <div class="carte"><ul class="liste">
      @for (t of lignes(); track t.id) {
        <li><a [routerLink]="['/admin/tontines', t.id]"><strong>{{ t.genre === 'cooperative' ? '🌾' : t.genre === 'epargne' ? '💰' : '🤝' }} {{ t.nom }}</strong>{{ t.genre === 'cooperative' ? ' · ' + K(t.kgCollectes) + ' collectés' : '' }}<br>
          <span class="discret">{{ t.tresorierNom }} ({{ T(t.tresorierTelephone) }}) · {{ t.genre === 'cooperative' ? N(t.nbMembres, 'producteur') : N(t.nbMembres, 'membre') + ' · ' + F(t.totalCotise) + ' cotisés' }} · {{ C(t.commission) }} · activité {{ D(t.derniereActivite) }}</span></a>
          @if (t.statut === 'suspendu') { <span class="badge ko">Suspendue</span> } @else { <span class="badge ok">Active</span> }</li>
      } @empty { <li class="discret">Aucune tontine.</li> }
    </ul></div>
  `,
})
export class AdminTontines {
  admin = inject(AdminService);
  F = F; D = D; C = C; T = T; N = N; K = (n: unknown) => kg(Number(n ?? 0));
  q = ''; statut = ''; activite = '';
  lignes = signal<Ligne[]>([]);
  erreur = signal<string | null>(null);
  ngOnInit() { void this.charger(); }
  async charger() {
    try { this.lignes.set(await this.admin.get('/tontines', { q: this.q, statut: this.statut, activite: this.activite })); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
}

@Component({
  selector: 'app-admin-tontine',
  imports: [AdminNav, FormsModule, RouterLink],
  template: `
    <app-admin-nav />
    <a class="retour" routerLink="/admin/tontines">← Tontines</a>
    @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    @if (message()) { <div class="carte-info">{{ message() }}</div> }
    @if (t(); as t) {
      <h1>{{ t.nom }}</h1>
      <div class="carte">
        @if (t.statut === 'suspendu') { <div class="ko">⛔ Suspendue{{ t.motifSuspension ? ' : ' + t.motifSuspension : '' }}</div> }
        <div>Trésorier : <a [routerLink]="['/admin/utilisateurs', t.tresorierId]">{{ t.tresorierNom }}</a> ({{ T(t.tresorierTelephone) }})</div>
        <div>{{ F(t.montant) }} par personne · {{ frequence() }} · créée le {{ D(t.creeLe) }}</div>
        <div>{{ N(t.nbMembres, 'membre') }} · {{ N(t.nbCotisations, 'cotisation') }} ({{ N(t.nbAnnulations, 'annulée') }}) · {{ N(t.nbToursVerses, 'tour versé', 'tours versés') }}</div>
        <div>Cotisé : <strong>{{ F(t.totalCotise) }}</strong> · Versé : <strong>{{ F(t.totalVerse) }}</strong> · Commissions : <strong>{{ F(t.totalCommissions) }}</strong></div>
        <div class="discret">Dernière activité {{ DH(t.derniereActivite) }}</div>
      </div>

      <h2>Commission</h2>
      <div class="carte">
        <p>En vigueur : <strong>{{ C(t.commission) }}</strong></p>
        @if (superAdmin) {
          <form (ngSubmit)="fixerCommission()">
            <div class="choix">
              <label><input type="radio" name="mode" value="aucune" [(ngModel)]="com.mode"> Aucune</label>
              <label><input type="radio" name="mode" value="pourcentage" [(ngModel)]="com.mode"> Pourcentage</label>
              <label><input type="radio" name="mode" value="fixe" [(ngModel)]="com.mode"> Montant fixe</label>
            </div>
            @if (com.mode !== 'aucune') {
              <label for="valeur">{{ com.mode === 'pourcentage' ? 'Pourcentage (0 à 20 %)' : 'Montant (F CFA)' }}</label>
              <input id="valeur" name="valeur" type="number" min="0" step="0.1" [(ngModel)]="com.valeur">
              @if (com.mode === 'fixe') {
                <div class="choix">
                  <label><input type="radio" name="base" value="tour" [(ngModel)]="com.base"> Par tour versé</label>
                  <label><input type="radio" name="base" value="cotisation" [(ngModel)]="com.base"> Par cotisation</label>
                </div>
              }
            }
            <label for="motif">Motif (visible par les membres)</label>
            <input id="motif" name="motif" [(ngModel)]="com.motif" placeholder="Ex. : frais de service, partenariat ONG">
            <button type="submit">💸 Appliquer à cette tontine</button>
          </form>
          <p class="discret">La commission s'applique aux prochains versements. Elle est inscrite dans l'historique de la tontine, visible par tous les membres.</p>
        }
      </div>

      <h2>Actions</h2>
      <button class="secondaire" (click)="admin.telecharger('/tontines/' + id() + '/export.json', id() + '.json')">⬇ Exporter le journal (JSON)</button>
      @if (superAdmin) {
        @if (t.statut === 'actif') { <button class="danger" (click)="suspendre()">⛔ Suspendre la tontine</button> }
        @else { <button class="secondaire" (click)="action('/reactiver')">✅ Réactiver la tontine</button> }
        <button class="secondaire" (click)="action('/renouveler-lien', 'Remplacer le lien de consultation ? L’ancien ne marchera plus.')">🔗 Remplacer le lien de consultation</button>
        <form class="carte" (ngSubmit)="transferer()">
          <label for="tel">Transférer à un autre trésorier (numéro de son compte)</label>
          <input id="tel" name="tel" type="tel" [(ngModel)]="telTransfert" placeholder="70 00 00 00">
          <button type="submit" class="secondaire" [disabled]="!telTransfert.trim()">🔁 Transférer</button>
        </form>
      }

      @if (etat(); as e) {
        <h2>Tour en cours</h2>
        @if (tour(); as tc) {
          <div class="carte">Tour {{ tc.numero }} · {{ D(tc.date) }} · {{ tc.beneficiaire.nom }} · {{ F(tc.collecte) }} / {{ F(tc.pot) }}
            @if (tc.manquants.length) { <div class="ko">Manque : {{ noms(tc.manquants) }}</div> }</div>
        }
        <h2>Membres</h2>
        <div class="carte"><ul class="liste">
          @for (m of membres(); track m.id) {
            <li><span><strong>{{ m.nom }}</strong> <span class="discret">{{ T(m.tel) }}</span><br><span class="discret">Versé {{ F(m.verse) }} · tour n°{{ m.tour }}</span></span>
              @if (m.retard) { <span class="badge ko">Retard</span> } @else { <span class="badge ok">À jour</span> }</li>
          }
        </ul></div>
        <h2>Historique complet</h2>
        <div class="carte"><ul class="liste journal">
          @for (l of historique(); track l.id) { <li><span class="discret">{{ DH(l.date) }}</span><span>{{ l.texte }}</span></li> }
        </ul></div>
      }
    }
  `,
})
export class AdminTontine {
  admin = inject(AdminService);
  id = input.required<string>();
  F = F; D = D; DH = DH; C = C; T = T; N = N;
  superAdmin = this.admin.estSuperAdmin();
  t = signal<Ligne | null>(null);
  journal = signal<Evenement[]>([]);
  erreur = signal<string | null>(null);
  message = signal<string | null>(null);
  com = { mode: 'aucune', valeur: 0, base: 'tour', motif: '' };
  telTransfert = '';

  etat = computed(() => etatGroupe(this.journal()));
  tour = computed(() => tourEnCours(this.etat()));
  frequence = computed(() => { const f = this.t()?.['frequence'] as keyof typeof FREQUENCES; return f ? FREQUENCES[f].label.toLowerCase() : ''; });
  membres = computed(() => { const e = this.etat(); const cal = calendrier(e); return e.membres.map((m, i) => {
    const r = releveMembre(e, m.id)!; return { id: m.id, nom: m.nom, tel: m.tel, verse: r.totalVerse, tour: cal[i].numero, retard: r.toursEnRetard.length > 0 }; }); });
  historique = computed(() => { const e = this.etat(); const nom = (id: string) => e.membres.find((m) => m.id === id)?.nom ?? '?';
    return [...this.journal()].reverse().map((ev) => ({ id: ev.id, date: ev.date, texte: libelle(ev, nom) })); });
  noms = (l: { nom: string }[]) => l.map((m) => m.nom).join(', ');

  ngOnInit() { void this.charger(); }
  private afficher(t: Ligne) {
    this.t.set(t);
    this.journal.set((t['journal'] as LigneServeur[]).map(depuisServeur));
    const c = t['commission'];
    this.com = c ? { mode: c.mode, valeur: c.valeur, base: c.base, motif: '' } : { mode: 'aucune', valeur: 0, base: 'tour', motif: '' };
  }
  async charger() {
    try { this.afficher(await this.admin.get(`/tontines/${this.id()}`)); } catch (e) { this.erreur.set(messageErreur(e)); }
  }
  private async faire(p: Promise<Ligne>, ok: string) {
    this.erreur.set(null); this.message.set(null);
    try { const r = await p; if (r?.['journal']) this.afficher(r); else await this.charger(); this.message.set(r?.['message'] ?? ok); }
    catch (e) { this.erreur.set(messageErreur(e)); }
  }
  fixerCommission() {
    if (!confirm('Appliquer cette commission ? Les membres la verront dans l’historique.')) return;
    void this.faire(this.admin.put(`/tontines/${this.id()}/commission`, { ...this.com, valeur: Number(this.com.valeur) }), 'Commission appliquée.');
  }
  suspendre() {
    const motif = prompt('Motif de la suspension :');
    if (motif === null) return;
    void this.faire(this.admin.post(`/tontines/${this.id()}/suspendre`, { motif }), 'Tontine suspendue.');
  }
  action(chemin: string, question?: string) {
    if (question && !confirm(question)) return;
    void this.faire(this.admin.post(`/tontines/${this.id()}${chemin}`), 'Fait.');
  }
  transferer() {
    if (!confirm('Transférer cette tontine ? Le trésorier actuel ne pourra plus la modifier.')) return;
    void this.faire(this.admin.post(`/tontines/${this.id()}/transferer`, { telephone: this.telTransfert }), 'Tontine transférée.');
  }
}
