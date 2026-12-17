import { Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { calendrier, dateFr, nouvelId, releveMembre, telAffiche } from '../domaine/tontine';
import { AvisService } from '../services/avis.service';
import { GroupesService } from '../services/groupes.service';

@Component({
  selector: 'app-membres',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="retour" [routerLink]="['/g', gid()]">← Retour</a>
    <h1>Membres ({{ lignes().length }})</h1>
    <div class="carte"><ul class="liste">
      @for (l of lignes(); track l.id; let i = $index) {
        <li><a [routerLink]="['/g', gid(), 'm', l.id]"><strong>{{ i + 1 }}. {{ l.nom }}</strong><br>
          <span class="discret">Tour le {{ l.date }}{{ l.tel ? ' · ' + telAffiche(l.tel) : '' }}</span></a>
          @if (l.retard) { <span class="badge ko">Retard</span> } @else { <span class="badge ok">À jour</span> }
        </li>
      } @empty { <li class="discret">Aucun membre.</li> }
    </ul></div>
    <form class="carte" #f="ngForm" (ngSubmit)="ajouter(f)">
      <h2 class="sans-marge">Ajouter un membre</h2>
      <p class="discret">L'ordre d'ajout donne l'ordre des tours. Vous pourrez le changer dans « Tours ».</p>
      <label for="nom">Nom</label><input #champNom id="nom" name="nom" ngModel required autocomplete="off">
      <label for="tel">Téléphone (pour le relevé par SMS)</label>
      <input id="tel" name="tel" type="tel" inputmode="tel" ngModel placeholder="70 00 00 00">
      <button type="submit" [disabled]="f.invalid">➕ Ajouter</button>
    </form>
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
      ...m, date: dateFr(cal[i].date), retard: !!releveMembre(etat, m.id)?.toursEnRetard.length,
    }));
  });

  ajouter(f: NgForm) {
    const { nom, tel } = f.value as { nom: string; tel: string };
    this.service.ajouter(this.gid(), { type: 'membre_ajoute', membreId: nouvelId('m'), nom: nom.trim(), tel: (tel ?? '').trim() });
    this.avis.montrer(`Membre ajouté : ${nom.trim()}`);
    f.resetForm();
    this.champNom()?.nativeElement.focus();
  }
}
