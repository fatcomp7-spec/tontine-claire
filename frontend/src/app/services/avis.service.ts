import { Injectable, signal } from '@angular/core';

/** Court message de confirmation après une saisie (« Membre ajouté »), lu aussi par les lecteurs d'écran. */
@Injectable({ providedIn: 'root' })
export class AvisService {
  readonly message = signal<string | null>(null);
  private minuteur?: ReturnType<typeof setTimeout>;

  montrer(message: string) {
    this.message.set(message);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.message.set(null), 3500);
  }
}
