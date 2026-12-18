import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FREQUENCES, fcfa } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { etatCooperative } from '../domaine/cooperative';
import { etatEpargne } from '../domaine/epargne';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink],
  template: `
    <h1>Mes groupes</h1>
    @for (g of groupes(); track g.id) {
      <a class="carte lien-carte" [routerLink]="[g.lien, g.id]">
        <div class="titre-carte">{{ g.icone }} {{ g.nom }}</div>
        <div class="discret">{{ g.detail }}</div>
      </a>
    } @empty {
      <p class="discret">Aucun groupe pour l'instant.</p>
    }
    <a class="bouton" routerLink="/nouveau">➕ Nouveau groupe</a>

    <h2>Compte trésorier</h2>
    @if (session(); as s) {
      <p>Connecté : <strong>{{ s.utilisateur.nom }}</strong> ({{ s.utilisateur.telephone }}).
        <br><span class="discret">Vos tontines sont sauvegardées en ligne.</span></p>
      @if (s.utilisateur.role !== 'tresorier') {
        <a class="bouton" routerLink="/admin">🛡 Espace administration</a>
      }
      <a class="bouton secondaire" routerLink="/compte/pin">🔑 Changer mon code</a>
      <button class="secondaire" (click)="deconnecter()">Se déconnecter de ce téléphone</button>
    } @else {
      <p class="discret">Créez un compte (numéro + code) pour sauvegarder en ligne, partager les comptes avec les membres et retrouver vos tontines sur un autre téléphone.</p>
      <a class="bouton secondaire" routerLink="/compte">🔐 Se connecter / créer un compte</a>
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

  session = computed(() => (this.service.version(), this.service.session()));
  groupes = computed(() => {
    this.service.version();
    return this.service.ids().map((id) => {
      const j = this.service.journal(id);
      const c = etatCooperative(j);
      if (c) return { id, lien: '/c', icone: '🌾', nom: c.nom, detail: `Coopérative · ${c.producteurs.length} producteurs · ${c.produits.join(', ')}` };
      const ep = etatEpargne(j);
      if (ep) return { id, lien: '/e', icone: '💰', nom: ep.config.nom, detail: `Groupe d'épargne · ${ep.membres.length} membres · cycle ${ep.cycle}` };
      const e = this.service.etat(id);
      return { id, lien: '/g', icone: '🤝', nom: e.groupe?.nom ?? '?',
        detail: `${e.membres.length} membres · ${fcfa(e.groupe?.montant ?? 0)} ${e.groupe ? FREQUENCES[e.groupe.frequence].label.toLowerCase() : ''}` };
    });
  });

  deconnecter() {
    if (confirm('Se déconnecter ? Les tontines restent sur ce téléphone.')) this.stockage.enregistrerSession(null);
  }
  exporter() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([this.stockage.exporter()], { type: 'application/json' }));
    a.download = `tontines-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }
  async importer(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { this.stockage.importer(await f.text()); } catch (e) { alert('Impossible de lire ce fichier : ' + (e as Error).message); }
  }
}
