import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FREQUENCES, fcfa, telAffiche, tourEnCours } from '../domaine/tontine';
import { GroupesService } from '../services/groupes.service';
import { StockageService } from '../services/stockage.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink],
  template: `
    <h1>Mes tontines</h1>
    @for (g of groupes(); track g.id) {
      <a class="carte lien-carte" [routerLink]="['/g', g.id]">
        <div class="titre-carte">{{ g.nom }}</div>
        <div class="discret">{{ g.nb }} {{ g.nb > 1 ? 'membres' : 'membre' }} · {{ g.montant }} {{ g.frequence }}</div>
        @if (g.tour; as t) {
          <div class="ligne-tour">Tour {{ t.numero }} · {{ t.beneficiaire.nom }} : <strong>{{ fcfa(t.collecte) }}</strong> / {{ fcfa(t.pot) }}</div>
          <div class="barre petite" aria-hidden="true"><div [style.width.%]="t.pot ? (t.collecte / t.pot) * 100 : 0"></div></div>
        }
      </a>
    } @empty {
      <div class="carte vide"><p><span aria-hidden="true">📒</span> Aucune tontine pour l'instant.</p>
        <p class="discret">Créez la première : nom du groupe, montant, date du premier tour. Les membres viennent ensuite.</p></div>
    }
    <a class="bouton" routerLink="/nouveau">➕ Nouvelle tontine</a>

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

  fcfa = fcfa; telAffiche = telAffiche;
  session = computed(() => (this.service.version(), this.service.session()));
  groupes = computed(() => {
    this.service.version();
    return this.service.ids().map((id) => {
      const e = this.service.etat(id);
      return { id, nom: e.groupe?.nom ?? '?', nb: e.membres.length,
        montant: fcfa(e.groupe?.montant ?? 0), tour: tourEnCours(e), frequence: e.groupe ? FREQUENCES[e.groupe.frequence].label.toLowerCase() : '' };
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
