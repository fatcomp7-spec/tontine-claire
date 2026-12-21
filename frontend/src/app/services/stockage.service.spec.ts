import { describe, it, expect, beforeEach } from 'vitest';
import { StockageService } from './stockage.service';
import { Evenement } from '../domaine/tontine';

const ev = (id: string, date: string, membreId: string, nom: string): Evenement =>
  ({ id, date, type: 'membre_ajoute', membreId, nom, tel: '' }) as Evenement;

describe('sauvegarde et restauration', () => {
  beforeEach(() => localStorage.clear());

  it('fusionne une copie sans effacer les groupes déjà sur le téléphone', () => {
    const s = new StockageService();
    s.ajouter('g_local', ev('ev_local', '2027-01-02T00:00:00Z', 'a', 'Awa'));
    s.importer(JSON.stringify({ groupes: {
      g_local: { journal: [
        ev('ev_ancien', '2027-01-01T00:00:00Z', 'b', 'Bila'),
        ev('ev_local', '2027-01-02T00:00:00Z', 'a', 'Awa'),
      ] },
      g_copie: { journal: [ev('ev_copie', '2027-01-03T00:00:00Z', 'c', 'Céline')] },
    } }));
    expect(s.journal('g_local').map((e) => e.id)).toEqual(['ev_ancien', 'ev_local']);
    expect(s.journal('g_copie').map((e) => e.id)).toEqual(['ev_copie']);
  });

  it('refuse un fichier non reconnu sans rien effacer', () => {
    const s = new StockageService();
    s.ajouter('g1', ev('ev_1', '2027-01-01T00:00:00Z', 'a', 'Awa'));
    expect(() => s.importer('{"groupes":{"g1":{"journal":[{"id":"x"}]}}}')).toThrow('Fichier non reconnu');
    expect(() => s.importer('pas du json')).toThrow('Fichier non reconnu');
    expect(s.journal('g1').length).toBe(1);
  });
});
