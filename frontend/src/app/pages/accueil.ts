import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FREQUENCES, fcfa, telAffiche, tourEnCours } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { etatCooperative } from '../domaine/cooperative';
import { resumeGroupes } from '../domaine/stats';
import { etatEpargne } from '../domaine/epargne';
import { StockageService } from '../services/stockage.service';
import { AvisService } from '../services/avis.service';
import { RappelsService } from '../services/rappels.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink],
  template: `
    <h1>Mes groupes</h1>
    @if (resume(); as r) {
      <div class="carte resume" aria-label="Résumé de tous mes groupes">
        <div><strong>{{ r.tontines + r.cooperatives + r.epargnes }}</strong><span>groupe{{ r.tontines + r.cooperatives + r.epargnes > 1 ? 's' : '' }}</span></div>
        <div><strong>{{ fcfa(r.collecteMois) }}</strong><span>collectés ce mois</span></div>
        <div><strong [class.ko]="r.retards">{{ r.retards }}</strong><span>en retard</span></div>
      </div>
    }
    @if (rappels.echeances().length) {
      <section class="carte echeances" aria-labelledby="titre-echeances">
        <h2 id="titre-echeances" class="sans-marge">⏰ Échéances proches</h2>
        <ul class="liste">
          @for (e of rappels.echeances(); track e.gid + e.numero) {
            <li><a [routerLink]="['/g', e.gid, 'cotiser']"><strong>{{ e.groupe }}</strong> · tour {{ e.numero }}
              {{ e.aujourdhui ? "aujourd'hui" : 'demain' }}<br><span class="discret">{{ e.beneficiaire }} reçoit le pot · {{ fcfa(e.montant) }} par membre</span></a></li>
          }
        </ul>
      </section>
    }
    @for (g of groupes(); track g.id) {
      <a class="carte lien-carte" [routerLink]="[g.lien, g.id]">
        <div class="titre-carte">{{ g.icone }} {{ g.nom }}</div>
        <div class="discret">{{ g.detail }}</div>
        @if (g.tour; as t) {
          <div class="ligne-tour">Tour {{ t.numero }} · {{ t.beneficiaire.nom }} : <strong>{{ fcfa(t.collecte) }}</strong> / {{ fcfa(t.pot) }}</div>
          <div class="barre petite" aria-hidden="true"><div [style.width.%]="t.pot ? (t.collecte / t.pot) * 100 : 0"></div></div>
        }
      </a>
    } @empty {
      <div class="carte vide"><p><span aria-hidden="true">📒</span> Aucun groupe pour l'instant.</p>
        <p class="discret">Créez le premier : une tontine (montant, date du premier tour) ou une coopérative (produits collectés). Les membres viennent ensuite.</p>
        <a routerLink="/aide">❓ Premiers pas : l'aide pas à pas</a></div>
    }
    <a class="bouton" routerLink="/nouveau">➕ Nouvelle tontine, coopérative ou épargne</a>
    @if (!session()) { <p class="discret">Un compte trésorier (numéro vérifié par SMS) est nécessaire pour créer un groupe.</p> }

    <h2>Compte trésorier</h2>
    @if (session(); as s) {
      <p>Connecté : <strong>{{ s.utilisateur.nom }}</strong> ({{ telAffiche(s.utilisateur.telephone) }}).
        <br><span class="discret">Vos tontines sont sauvegardées en ligne.</span></p>
      @if (s.utilisateur.role !== 'tresorier') {
        <a class="bouton" routerLink="/admin">🛡 Espace administration</a>
      }
      <a class="bouton secondaire" routerLink="/compte/pin">🔑 Changer mon code</a>
      <button class="secondaire" (click)="deconnecter()">Se déconnecter de ce téléphone</button>
    } @else {
      <p class="discret">Créez un compte (numéro + code secret, vérifié par SMS) pour créer des groupes, sauvegarder en ligne, partager les comptes avec les membres et retrouver vos tontines sur un autre téléphone.</p>
      <a class="bouton secondaire" routerLink="/compte">🔐 Se connecter / créer un compte</a>
    }

    <h2>Rappels</h2>
    @if (rappels.actifs()) {
      <p>🔔 Rappels activés : une notification la veille et le jour de chaque tour, quand vous ouvrez l'application.</p>
      <button class="secondaire" (click)="rappels.desactiver()">Arrêter les rappels</button>
    } @else if (rappels.disponibles() && rappels.permission() !== 'denied') {
      <button class="secondaire" (click)="activerRappels()">🔔 Activer les rappels des tours</button>
    } @else {
      <p class="discret">Les notifications sont bloquées sur ce téléphone : les échéances proches restent affichées en haut de cette page.</p>
    }

    <h2>Copie de sécurité</h2>
    <button class="secondaire" (click)="exporter()">💾 Enregistrer une copie</button>
    <label class="bouton secondaire">📂 Restaurer une copie
      <input type="file" accept="application/json" hidden (change)="importer($event)"></label>
  `,
})
export class Accueil {
  private service = inject(GroupesService);
  private stockage = inject(StockageService);
  private avis = inject(AvisService);
  rappels = inject(RappelsService);
  async activerRappels() {
    this.avis.montrer((await this.rappels.activer()) ? 'Rappels activés' : 'Rappels refusés par le téléphone');
  }

  fcfa = fcfa; telAffiche = telAffiche;
  resume = computed(() => {
    this.service.version();
    const ids = this.service.ids();
    if (ids.length < 2) return null; // utile seulement avec plusieurs groupes
    const coops = ids.filter((id) => etatCooperative(this.service.journal(id))).length;
    const epargnes = ids.filter((id) => etatEpargne(this.service.journal(id))).length;
    const tontines = ids.map((id) => this.service.etat(id)).filter((e) => e.groupe);
    return resumeGroupes(tontines, coops, undefined, epargnes);
  });
  session = computed(() => (this.service.version(), this.service.session()));
  groupes = computed(() => {
    this.service.version();
    return this.service.ids().map((id) => {
      const j = this.service.journal(id);
      const c = etatCooperative(j);
      if (c) return { id, lien: '/c', icone: '🌾', tour: null, nom: c.nom, detail: `Coopérative · ${c.producteurs.length} producteurs · ${c.produits.join(', ')}` };
      const ep = etatEpargne(j);
      if (ep) return { id, lien: '/e', icone: '💰', tour: null, nom: ep.config.nom, detail: `Groupe d'épargne · ${ep.membres.length} ${ep.membres.length > 1 ? 'membres' : 'membre'} · cycle ${ep.cycle}` };
      const e = this.service.etat(id);
      return { id, lien: '/g', icone: '🤝', tour: tourEnCours(e), nom: e.groupe?.nom ?? '?',
        detail: `${e.membres.length} ${e.membres.length > 1 ? 'membres' : 'membre'} · ${fcfa(e.groupe?.montant ?? 0)} ${e.groupe ? FREQUENCES[e.groupe.frequence].label.toLowerCase() : ''}` };
    });
  });

  deconnecter() {
    if (confirm('Se déconnecter ? Les tontines restent sur ce téléphone.')) this.stockage.enregistrerSession(null);
  }
  exporter() {
    const url = URL.createObjectURL(new Blob([this.stockage.exporter()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `tontines-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async importer(ev: Event) {
    const champ = ev.target as HTMLInputElement;
    const f = champ.files?.[0];
    if (!f) return;
    try {
      this.stockage.importer(await f.text());
      this.avis.montrer('Copie restaurée : les groupes et l’historique ont été fusionnés');
    } catch (e) { alert('Impossible de lire ce fichier : ' + (e as Error).message); }
    champ.value = '';
  }
}
