import { Injectable, computed, inject, signal } from '@angular/core';
import { aujourdhui, dateFr, echeancesProches, fcfa } from '../domaine/tontine';
import { GroupesService } from './groupes.service';

export interface Echeance { gid: string; groupe: string; numero: number; date: string; beneficiaire: string; montant: number; aujourdhui: boolean }

/**
 * Rappels des tours d'aujourd'hui et de demain.
 * Sans serveur de notifications : le rappel s'affiche quand l'application est ouverte (bandeau sur l'accueil
 * et, si le trésorier l'a autorisé, une notification du téléphone, une seule fois par tour et par jour).
 */
@Injectable({ providedIn: 'root' })
export class RappelsService {
  private groupes = inject(GroupesService);
  readonly actifs = signal(localStorage.getItem('tc:rappels') === 'oui' && this.permission() === 'granted');

  readonly echeances = computed<Echeance[]>(() => {
    this.groupes.version();
    const jour = aujourdhui();
    return this.groupes.ids().flatMap((gid) => {
      const e = this.groupes.etat(gid);
      if (!e.groupe) return [];
      return echeancesProches(e, jour, 1).map((t) => ({ gid, groupe: e.groupe!.nom, numero: t.numero, date: t.date,
        beneficiaire: t.beneficiaire.nom, montant: e.groupe!.montant, aujourdhui: t.date === jour }));
    });
  });

  disponibles() { return typeof Notification !== 'undefined'; }
  permission(): NotificationPermission { return typeof Notification === 'undefined' ? 'denied' : Notification.permission; }

  async activer(): Promise<boolean> {
    if (!this.disponibles()) return false;
    const ok = (await Notification.requestPermission()) === 'granted';
    localStorage.setItem('tc:rappels', ok ? 'oui' : 'non');
    this.actifs.set(ok);
    if (ok) await this.notifier();
    return ok;
  }

  desactiver() { localStorage.setItem('tc:rappels', 'non'); this.actifs.set(false); }

  /** Montre une notification par échéance pas encore signalée aujourd'hui. */
  async notifier() {
    if (!this.actifs()) return;
    const jour = aujourdhui();
    let vus: string[] = [];
    try {
      const brut = JSON.parse(localStorage.getItem('tc:rappels-vus') ?? '[]');
      if (Array.isArray(brut)) vus = brut.filter((v): v is string => typeof v === 'string');
    } catch { vus = []; }
    const nouveaux = this.echeances().filter((e) => !vus.includes(`${e.gid}:${e.numero}:${jour}`));
    for (const e of nouveaux) {
      const titre = `${e.groupe} : tour ${e.numero} ${e.aujourdhui ? "aujourd'hui" : 'demain'}`;
      const corps = `${e.beneficiaire} reçoit le pot. Cotisation de ${fcfa(e.montant)} (${dateFr(e.date)}).`;
      try {
        const sw = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
        if (sw) await sw.showNotification(titre, { body: corps, tag: `${e.gid}:${e.numero}`, icon: 'icons/icon-192x192.png' });
        else new Notification(titre, { body: corps, tag: `${e.gid}:${e.numero}` });
      } catch { /* notifications refusées par le navigateur : le bandeau de l'accueil suffit */ }
      vus.push(`${e.gid}:${e.numero}:${jour}`);
    }
    localStorage.setItem('tc:rappels-vus', JSON.stringify(vus.filter((v) => v.endsWith(jour))));
  }
}
