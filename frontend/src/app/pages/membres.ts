import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { calendrier, dateFr, nouvelId, releveMembre, sansAccent, telAffiche } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-membres',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Membres ({{ lignes().length }})</h1>
    @if (lignes().length > 5) {
      <label for="cherche">Chercher un membre</label>
      <input id="cherche" type="search" [ngModel]="cherche()" (ngModelChange)="cherche.set($event)" placeholder="Nom ou numéro" autocomplete="off">
    }
    <div class="carte"><ul class="liste">
      @for (l of trouves(); track l.id) {
        <li><a [routerLink]="['/g', gid(), 'm', l.id]"><strong>{{ l.rang }}. {{ l.nom }}</strong><br>
          <span class="discret">Tour le {{ l.date }}{{ l.tel ? ' · ' + telAffiche(l.tel) : '' }}</span></a>
          @if (l.retard) { <span class="badge ko">Retard</span> } @else { <span class="badge ok">À jour</span> }
        </li>
      } @empty { <li class="discret">{{ lignes().length ? 'Aucun membre ne correspond.' : 'Aucun membre.' }}</li> }
    </ul></div>
    <form class="carte" #f="ngForm" (ngSubmit)="ajouter(f)">
      <h2 class="sans-marge">Ajouter un membre</h2>
      <p class="discret">L'ordre d'ajout donne l'ordre des tours. Vous pourrez le changer dans « Tours ».</p>
      <label for="nom">Nom</label><input #champNom id="nom" name="nom" ngModel required autocomplete="off">
      <label for="tel">Téléphone (pour le relevé par SMS)</label>
      <input id="tel" name="tel" type="tel" inputmode="tel" ngModel placeholder="70 00 00 00">
      <button type="submit" [disabled]="f.invalid">➕ Ajouter</button>
    </form>
    <p class="discret">Pour corriger un nom ou un numéro, ou retirer un membre, ouvrez sa fiche.</p>
  `,
})
export class Membres {
  private service = inject(GroupesService);
  private avis = inject(AvisService);
  gid = input.required<string>();
  telAffiche = telAffiche;
  champNom = viewChild<ElementRef<HTMLInputElement>>('champNom');

  lignes = computed(() => {
    this.service.version();
    const etat = this.service.etat(this.gid());
    const cal = calendrier(etat);
    return etat.membres.map((m, i) => ({
      ...m, rang: i + 1, date: dateFr(cal[i].date), retard: !!releveMembre(etat, m.id)?.toursEnRetard.length,
    }));
  });
  cherche = signal('');
  /** Recherche sans accents ni majuscules, sur le nom ou le numéro. */
  trouves = computed(() => {
    const q = sansAccent(this.cherche().trim());
    if (!q) return this.lignes();
    const chiffres = q.replace(/\D/g, '');
    return this.lignes().filter((l) => sansAccent(l.nom).includes(q) || (chiffres.length >= 2 && l.tel.replace(/\D/g, '').includes(chiffres)));
  });

  ajouter(f: NgForm) {
    const { nom, tel } = f.value as { nom: string; tel: string };
    this.service.ajouter(this.gid(), { type: 'membre_ajoute', membreId: nouvelId('m'), nom: nom.trim(), tel: (tel ?? '').trim() });
    this.avis.montrer(`Membre ajouté : ${nom.trim()}`);
    f.resetForm();
    this.champNom()?.nativeElement.focus();
  }
}
