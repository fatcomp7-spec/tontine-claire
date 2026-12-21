import { Component, Directive, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MODES, Mode, aujourdhui, dateFr, fcfa, libelle, nouvelId } from '../../domaine/tontine';
import {
  PretEpargne, SaisieReunion, actifTotal, etatEpargne, pretsEnCoursEpargne, proposerPartage, solde, texteSituation,
  totalParts, valeurPartActuelle, verifierPretEpargne, verifierRemboursementEpargne, verifierReunion,
} from '../../domaine/epargne';
import { presence } from '../../domaine/reunions';
import { messageErreur } from '../../services/api.service';
import { GroupesService } from '../../services/groupes.service';

@Directive()
abstract class PageEpargne {
  protected service = inject(GroupesService);
  gid = input.required<string>();
  fcfa = fcfa; dateFr = dateFr; modes = MODES; listeModes = Object.entries(MODES); jour = aujourdhui();
  e = computed(() => (this.service.version(), etatEpargne(this.service.journal(this.gid()))!));
  nom = (id: string) => this.e().membres.find((m) => m.id === id)?.nom ?? '?';
  tel = (t: string) => t.replace(/\D/g, '');
}

@Component({
  selector: 'app-ep-tableau',
  imports: [RouterLink],
  template: `
    <a class="retour" routerLink="/">← Mes groupes</a>
    <h1>💰 {{ e().config.nom }}</h1>
    <div class="carte">
      <div class="discret">Cycle {{ e().cycle }} · {{ parts() }} parts achetées</div>
      <div class="gros">{{ fcfa(caisse()) }} <span class="discret">en caisse</span></div>
      <div>Prêté et à rembourser : {{ fcfa(prete()) }} · Avoir total : <strong>{{ fcfa(actif()) }}</strong></div>
      <div>Une part de {{ fcfa(e().config.valeurPart) }} vaut aujourd'hui <strong>{{ fcfa(valeurPart()) }}</strong></div>
      <div class="discret">Fonds social (solidarité) : {{ fcfa(social()) }}</div>
    </div>
    <a class="bouton" [routerLink]="['/e', gid(), 'reunion']">🗓 Tenir la réunion</a>
    <div class="grille">
      <a class="bouton" [routerLink]="['/e', gid(), 'membres']"><span>👥</span>Membres</a>
      <a class="bouton" [routerLink]="['/e', gid(), 'prets']"><span>🤝</span>Prêts{{ encours() ? ' (' + encours() + ')' : '' }}</a>
      <a class="bouton" [routerLink]="['/e', gid(), 'social']"><span>❤️</span>Fonds social</a>
      <a class="bouton" [routerLink]="['/e', gid(), 'journal']"><span>📖</span>Historique</a>
    </div>
    <a class="bouton secondaire" [routerLink]="['/e', gid(), 'partage']">🎉 Partage de fin de cycle</a>
    <a class="bouton secondaire" [routerLink]="['/reunions', gid()]">📋 Réunions et présence</a>
    <a class="bouton secondaire" [routerLink]="['/controle', gid()]">🧮 Contrôle de caisse</a>
    <a class="bouton secondaire" [routerLink]="['/rapport', gid()]">📄 Rapport pour les partenaires</a>
    @if (connecte()) {
      <p [class]="attente() ? 'discret ko' : 'discret ok'">{{ attente() ? '⏳ ' + attente() + " action(s) en attente d'envoi" : '☁️ Tout est sauvegardé en ligne' }}</p>
      <button class="secondaire" (click)="partager()">🔗 Partager le lien de consultation</button>
      @if (erreur()) { <div class="erreurs">{{ erreur() }}</div> }
    }
  `,
})
export class EpTableau extends PageEpargne {
  parts = computed(() => totalParts(this.e()));
  caisse = computed(() => solde(this.e().caisse));
  social = computed(() => solde(this.e().fondsSocial));
  actif = computed(() => actifTotal(this.e()));
  prete = computed(() => pretsEnCoursEpargne(this.e()).reduce((s, p) => s + p.reste, 0));
  encours = computed(() => pretsEnCoursEpargne(this.e()).length);
  valeurPart = computed(() => Math.floor(valeurPartActuelle(this.e())));
  connecte = computed(() => (this.service.version(), !!this.service.session()));
  attente = computed(() => (this.service.version(), this.service.enAttente(this.gid())));
  erreur = signal<string | null>(null);
  ngOnInit() { void this.service.synchroniser(this.gid()); }
  async partager() {
    try {
      const lien = await this.service.lienConsultation(this.gid());
      location.href = `https://wa.me/?text=${encodeURIComponent(`${this.e().config.nom} : nos comptes d'épargne, visibles par tous. ${lien}`)}`;
    } catch (e) { this.erreur.set(messageErreur(e)); }
  }
}

/** L'écran clé d'une AVEC : une ligne par membre, cochée en direct pendant la réunion. */
@Component({
  selector: 'app-ep-reunion',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>🗓 Réunion</h1>
    <form (ngSubmit)="enregistrer()">
      <label for="jour">Date</label>
      <input id="jour" name="jour" type="date" [(ngModel)]="date">
      <p class="discret">Part : {{ fcfa(e().config.valeurPart) }} · {{ e().config.partsMax }} parts au plus · fonds social : {{ fcfa(e().config.fondsSocial) }}</p>
      @for (l of lignes; track l.membreId; let i = $index) {
        <div class="carte ligne-reunion" [class.absent]="!l.present">
          <label class="case"><input type="checkbox" [name]="'p' + i" [(ngModel)]="l.present" (ngModelChange)="!$event && (l.parts = 0) && (l.fondsSocial = false)"> <strong>{{ nom(l.membreId) }}</strong></label>
          @if (l.present) {
            <div class="compteur">
              <button type="button" class="secondaire" (click)="l.parts = max(0, l.parts - 1)">−</button>
              <span>{{ l.parts }} part(s)<br><small>{{ fcfa(l.parts * e().config.valeurPart) }}</small></span>
              <button type="button" class="secondaire" (click)="l.parts = min(e().config.partsMax, l.parts + 1)">+</button>
            </div>
            @if (e().config.fondsSocial) { <label class="case"><input type="checkbox" [name]="'s' + i" [(ngModel)]="l.fondsSocial"> Fonds social payé</label> }
          }
        </div>
      }
      <label for="notes">Décisions et remarques (visibles des membres)</label>
      <textarea id="notes" name="notes" rows="3" [(ngModel)]="notes"></textarea>
      <div class="carte-info">Total : <strong>{{ fcfa(totalEpargne()) }}</strong> d'épargne + {{ fcfa(totalSocial()) }} de fonds social · {{ presents() }} présent(s)</div>
      @if (erreurs().length) { <div class="erreurs">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
      <button type="submit">✅ Clore la réunion</button>
    </form>
  `,
})
export class EpReunion extends PageEpargne {
  private router = inject(Router);
  max = Math.max; min = Math.min;
  date = aujourdhui(); notes = '';
  lignes: SaisieReunion[] = [];
  erreurs = signal<string[]>([]);
  ngOnInit() { this.lignes = this.e().membres.map((m) => ({ membreId: m.id, present: true, parts: 1, fondsSocial: true })); }
  totalEpargne() { return this.lignes.reduce((s, l) => s + l.parts, 0) * this.e().config.valeurPart; }
  totalSocial() { return this.lignes.filter((l) => l.fondsSocial).length * this.e().config.fondsSocial; }
  presents() { return this.lignes.filter((l) => l.present).length; }
  enregistrer() {
    const pb = verifierReunion(this.e(), this.lignes);
    this.erreurs.set(pb);
    if (pb.length) return;
    const reunionId = nouvelId('re');
    this.service.ajouter(this.gid(), { type: 'reunion', reunionId, jour: this.date, presents: this.lignes.filter((l) => l.present).map((l) => l.membreId), notes: this.notes.trim() });
    for (const l of this.lignes) {
      if (l.parts > 0) this.service.ajouter(this.gid(), { type: 'achat_parts', achatId: nouvelId('a'), membreId: l.membreId, parts: l.parts, reunionId });
      if (l.fondsSocial && this.e().config.fondsSocial) this.service.ajouter(this.gid(), { type: 'fonds_social', versementId: nouvelId('fs'), membreId: l.membreId, montant: this.e().config.fondsSocial, reunionId });
    }
    this.router.navigate(['/e', this.gid()]);
  }
}

@Component({
  selector: 'app-ep-membres',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>Membres ({{ e().membres.length }})</h1>
    <div class="carte"><ul class="liste">
      @for (m of lignes(); track m.id) {
        <li><span><strong>{{ m.nom }}</strong><br><span class="discret">{{ m.parts }} part(s) · vaut {{ fcfa(m.valeur) }} · présence {{ m.presence }} %</span>
          @if (m.pret) { <br><span class="ko">Prêt : reste {{ fcfa(m.pret.reste) }}</span> }</span>
          @if (tel(m.tel)) { <a class="badge ok" [href]="'sms:' + tel(m.tel) + '?body=' + m.sms">✉️ SMS</a> }</li>
      } @empty { <li class="discret">Aucun membre.</li> }
    </ul></div>
    <form class="carte" (ngSubmit)="ajouter()">
      <h2 class="sans-marge">Ajouter un membre</h2>
      <label for="nom">Nom</label><input id="nom" name="nom" [(ngModel)]="nomSaisi" required autocomplete="off">
      <label for="tel">Téléphone</label><input id="tel" name="tel" type="tel" inputmode="tel" [(ngModel)]="telSaisi">
      <button type="submit" [disabled]="!nomSaisi.trim()">➕ Ajouter</button>
    </form>
  `,
})
export class EpMembres extends PageEpargne {
  nomSaisi = ''; telSaisi = '';
  lignes = computed(() => {
    const e = this.e();
    const pres = presence(this.service.journal(this.gid()), e.membres.map((m) => m.id));
    const vp = valeurPartActuelle(e);
    return e.membres.map((m) => ({ ...m, parts: e.parts[m.id] ?? 0, valeur: Math.floor((e.parts[m.id] ?? 0) * vp), presence: Math.round(pres[m.id] * 100),
      pret: pretsEnCoursEpargne(e).find((p) => p.membreId === m.id), sms: encodeURIComponent(texteSituation(e, m.id)) }));
  });
  ajouter() {
    this.service.ajouter(this.gid(), { type: 'membre_ajoute', membreId: nouvelId('m'), nom: this.nomSaisi.trim(), tel: this.telSaisi.trim() });
    this.nomSaisi = ''; this.telSaisi = '';
  }
}

@Component({
  selector: 'app-ep-prets',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>🤝 Prêts</h1>
    <p class="discret">Disponible en caisse : <strong>{{ fcfa(caisse()) }}</strong> · intérêt du groupe : {{ e().config.tauxPret }} %</p>
    @for (p of encours(); track p.id) {
      <div class="carte">
        <div><strong>{{ nom(p.membreId) }}</strong> · {{ fcfa(p.montant) }} le {{ dateFr(p.date) }}</div>
        <div>Remboursé {{ fcfa(p.rembourse) }} / {{ fcfa(p.du) }} · <strong>reste {{ fcfa(p.reste) }}</strong></div>
        <div [class]="p.echeance < jour ? 'ko' : 'discret'">Échéance {{ dateFr(p.echeance) }}</div>
        @if (rembOuvert() === p.id) {
          <form (ngSubmit)="rembourser(p)">
            <input name="rm" type="number" inputmode="numeric" [(ngModel)]="rMontant">
            @if (rembErreur().length) { <div class="erreurs" role="alert">@for (x of rembErreur(); track x) { <div>{{ x }}</div> }</div> }
            <button type="submit" [disabled]="!(rMontant > 0) || rMontant > p.reste">✅ Enregistrer</button>
          </form>
        } @else { <button class="secondaire" (click)="rembOuvert.set(p.id); rMontant = p.reste; rembErreur.set([])">💵 Remboursement</button> }
      </div>
    } @empty { <p class="discret">Aucun prêt en cours.</p> }
    <h2>Nouveau prêt</h2>
    <form class="carte" (ngSubmit)="preter()">
      <label for="m">Membre</label>
      <select id="m" name="m" [(ngModel)]="membreId">@for (m of e().membres; track m.id) { <option [value]="m.id">{{ m.nom }} ({{ e().parts[m.id] ?? 0 }} parts)</option> }</select>
      <label for="mt">Montant</label><input id="mt" name="mt" type="number" inputmode="numeric" [(ngModel)]="montant">
      <label for="ech">Échéance</label><input id="ech" name="ech" type="date" [(ngModel)]="echeance">
      @if (montant > 0) { <p class="discret">À rembourser : {{ fcfa(montant * (1 + e().config.tauxPret / 100)) }}</p> }
      @if (erreurs().length) { <div class="erreurs">@for (x of erreurs(); track x) { <div>{{ x }}</div> }</div> }
      <button type="submit">🤝 Accorder</button>
    </form>
    <h2>Amende</h2>
    <form class="carte" (ngSubmit)="amende()">
      <select name="am" [(ngModel)]="amMembre">@for (m of e().membres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }</select>
      <label for="amm">Montant</label><input id="amm" name="amm" type="number" inputmode="numeric" [(ngModel)]="amMontant">
      <label for="amo">Motif</label><input id="amo" name="amo" [(ngModel)]="amMotif" placeholder="Retard, absence, bavardage…">
      <button type="submit" class="secondaire" [disabled]="!(amMontant > 0) || !amMotif.trim()">Enregistrer l'amende payée</button>
    </form>
  `,
})
export class EpPrets extends PageEpargne {
  caisse = computed(() => solde(this.e().caisse));
  encours = computed(() => pretsEnCoursEpargne(this.e()));
  erreurs = signal<string[]>([]);
  rembErreur = signal<string[]>([]);
  rembOuvert = signal<string | null>(null);
  membreId = ''; montant = 0; echeance = ''; rMontant = 0; amMembre = ''; amMontant = 0; amMotif = '';
  ngOnInit() { this.membreId = this.amMembre = this.e().membres[0]?.id ?? ''; }
  preter() {
    const s = { membreId: this.membreId, montant: Number(this.montant), echeance: this.echeance };
    const pb = verifierPretEpargne(this.e(), s, this.jour);
    this.erreurs.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'pret_accorde', pretId: nouvelId('pr'), ...s, taux: this.e().config.tauxPret, mode: 'especes', ref: '' });
    this.montant = 0;
  }
  rembourser(p: PretEpargne) {
    const pb = verifierRemboursementEpargne(this.e(), p.id, Number(this.rMontant));
    this.rembErreur.set(pb);
    if (pb.length) return;
    this.service.ajouter(this.gid(), { type: 'remboursement', remboursementId: nouvelId('r'), pretId: p.id, montant: Number(this.rMontant), mode: 'especes', ref: '' });
    this.rembOuvert.set(null);
  }
  amende() {
    this.service.ajouter(this.gid(), { type: 'amende', amendeId: nouvelId('am'), membreId: this.amMembre, montant: Number(this.amMontant), motif: this.amMotif.trim() });
    this.amMontant = 0; this.amMotif = '';
  }
}

@Component({
  selector: 'app-ep-social',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>❤️ Fonds social</h1>
    <p class="discret">Caisse de solidarité, séparée de l'épargne : aide en cas de maladie, décès, naissance… Elle n'est pas partagée en fin de cycle.</p>
    <div class="carte"><div class="gros">{{ fcfa(social()) }}</div></div>
    <form class="carte" (ngSubmit)="aider()">
      <h2 class="sans-marge">Accorder une aide</h2>
      <select name="m" [(ngModel)]="membreId">@for (m of e().membres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }</select>
      <label for="mt">Montant</label><input id="mt" name="mt" type="number" inputmode="numeric" [(ngModel)]="montant">
      <label for="mo">Motif (visible des membres)</label><input id="mo" name="mo" [(ngModel)]="motif">
      <button type="submit" [disabled]="!(montant > 0) || montant > social() || !motif.trim()">Enregistrer l'aide</button>
    </form>
    <div class="carte"><ul class="liste">
      @for (m of mouvements(); track $index) { <li><span>{{ m.motif }}<br><span class="discret">{{ dateFr(m.date) }}</span></span><strong [class]="m.montant > 0 ? 'ok' : 'ko'">{{ fcfa(m.montant) }}</strong></li> }
    </ul></div>
  `,
})
export class EpSocial extends PageEpargne {
  social = computed(() => solde(this.e().fondsSocial));
  mouvements = computed(() => [...this.e().fondsSocial].reverse());
  membreId = ''; montant = 0; motif = '';
  ngOnInit() { this.membreId = this.e().membres[0]?.id ?? ''; }
  aider() {
    this.service.ajouter(this.gid(), { type: 'aide_sociale', aideId: nouvelId('ai'), membreId: this.membreId, montant: Number(this.montant), motif: this.motif.trim() });
    this.montant = 0; this.motif = '';
  }
}

@Component({
  selector: 'app-ep-partage',
  imports: [RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>🎉 Partage de fin de cycle {{ e().cycle }}</h1>
    <p class="discret">Toute la caisse d'épargne est rendue aux membres, au prorata de leurs parts. Les intérêts et amendes sont ainsi redistribués. Un nouveau cycle commence ensuite.</p>
    @for (b of p().bloquants; track b) { <div class="erreurs">{{ b }}</div> }
    <div class="carte"><ul class="liste">
      @for (l of p().lignes; track l.membre.id) {
        <li><span><strong>{{ l.membre.nom }}</strong><br><span class="discret">{{ l.parts }} parts · épargné {{ fcfa(l.epargne) }}</span></span>
          <span><strong>{{ fcfa(l.recoit) }}</strong><br><span [class]="l.gain >= 0 ? 'ok' : 'ko'">{{ l.gain >= 0 ? '+' : '' }}{{ fcfa(l.gain) }}</span></span></li>
      }
      <li><strong>Total</strong><strong>{{ fcfa(p().total) }}</strong></li>
    </ul></div>
    <button [disabled]="p().bloquants.length" (click)="valider()">✅ Valider le partage (en réunion, devant tous)</button>
  `,
})
export class EpPartage extends PageEpargne {
  private router = inject(Router);
  p = computed(() => proposerPartage(this.e()));
  valider() {
    if (!confirm('Valider le partage ? Le cycle sera clos et un nouveau commencera.')) return;
    const p = this.p();
    this.service.ajouter(this.gid(), { type: 'partage', partageId: nouvelId('pa'), total: p.total, montants: Object.fromEntries(p.lignes.map((l) => [l.membre.id, l.recoit])) });
    this.router.navigate(['/e', this.gid()]);
  }
}

@Component({
  selector: 'app-ep-journal',
  imports: [RouterLink],
  template: `
    <a class="retour" [routerLink]="['/e', gid()]">← Retour</a>
    <h1>Historique</h1>
    <div class="carte"><ul class="liste journal">
      @for (l of lignes(); track l.id) { <li><span class="discret">{{ l.quand }}</span><span>{{ l.texte }}</span></li> }
    </ul></div>
  `,
})
export class EpJournal extends PageEpargne {
  lignes = computed(() => [...this.service.journal(this.gid())].reverse()
    .map((ev) => ({ id: ev.id, quand: `${dateFr(ev.date)} ${ev.date.slice(11, 16)}`, texte: libelle(ev, this.nom) })));
}
