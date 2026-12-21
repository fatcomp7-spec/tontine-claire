import { describe, it, expect } from 'vitest';
import * as T from './tontine';
import * as E from './epargne';
import { reunions, presence } from './reunions';
import { genre } from './cooperative';

let n = 0;
const ev = (o: object, date = '2027-01-05T08:00:00Z') => ({ id: 'ev_' + n++, date, ...o }) as T.Evenement;
function avec(): T.Evenement[] {
  return [
    ev({ type: 'groupe_cree', genre: 'epargne', nom: 'AVEC Wend Panga', valeurPart: 500, partsMax: 5, fondsSocial: 100, tauxPret: 10 }),
    ev({ type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '' }),
    ev({ type: 'membre_ajoute', membreId: 'b', nom: 'Bila', tel: '' }),
    ev({ type: 'reunion', reunionId: 'r1', jour: '2027-01-05', presents: ['a', 'b'], notes: '' }),
    ev({ type: 'achat_parts', achatId: 'x1', membreId: 'a', parts: 4, reunionId: 'r1' }),
    ev({ type: 'achat_parts', achatId: 'x2', membreId: 'b', parts: 2, reunionId: 'r1' }),
    ev({ type: 'fonds_social', versementId: 'f1', membreId: 'a', montant: 100 }),
    ev({ type: 'reunion', reunionId: 'r2', jour: '2027-01-12', presents: ['a'], notes: 'Bila excusée' }),
  ];
}

describe("groupe d'épargne (AVEC)", () => {
  it('genre, parts, caisse et fonds social séparés', () => {
    expect(genre(avec())).toBe('epargne');
    const e = E.etatEpargne(avec())!;
    expect(E.totalParts(e)).toBe(6);
    expect(E.solde(e.caisse)).toBe(3000);
    expect(E.solde(e.fondsSocial)).toBe(100);
    expect(T.etatGroupe(avec()).groupe).toBeNull();
  });
  it('prêt avec intérêt : la valeur de la part augmente', () => {
    const j = [...avec(),
      ev({ type: 'pret_accorde', pretId: 'p', membreId: 'b', montant: 2000, taux: 10, echeance: '2027-03-01', mode: 'especes', ref: '' }),
      ev({ type: 'remboursement', remboursementId: 'r', pretId: 'p', montant: 2200, mode: 'especes', ref: '' })];
    const e = E.etatEpargne(j)!;
    expect(E.solde(e.caisse)).toBe(3200);
    expect(E.valeurPartActuelle(e)).toBeCloseTo(533.33, 1);
  });
  it('plafond de prêt à 3 fois l’épargne', () => {
    const e = E.etatEpargne(avec())!;
    const pb = E.verifierPretEpargne(e, { membreId: 'b', montant: 3100, echeance: '2027-03-01' }, '2027-01-20');
    expect(pb).toContain("Plafond : 3 fois l'épargne du membre, soit 3 000 F.");
    expect(pb).toContain('La caisse ne contient que 3 000 F.');
    expect(E.verifierPretEpargne(e, { membreId: 'b', montant: 2000, echeance: '2027-03-01' }, '2027-01-20')).toEqual([]);
  });
  it('partage au prorata des parts, total juste, bloqué si prêt en cours', () => {
    const j = [...avec(), ev({ type: 'amende', amendeId: 'm', membreId: 'b', montant: 100, motif: 'Retard' })];
    const p = E.proposerPartage(E.etatEpargne(j)!);
    expect(p.bloquants).toEqual([]);
    expect(p.total).toBe(3100);
    expect(p.lignes.map((l) => l.recoit)).toEqual([2067, 1033]);
    expect(p.lignes.reduce((s, l) => s + l.recoit, 0)).toBe(3100);
    const avecPret = E.etatEpargne([...j, ev({ type: 'pret_accorde', pretId: 'p', membreId: 'a', montant: 1000, taux: 10, echeance: '2027-03-01', mode: 'especes', ref: '' })])!;
    expect(E.proposerPartage(avecPret).bloquants.length).toBe(1);
  });
  it('après le partage : nouveau cycle, parts remises à zéro, caisse vidée', () => {
    const j = avec();
    const p = E.proposerPartage(E.etatEpargne(j)!);
    j.push(ev({ type: 'partage', partageId: 'pa', total: p.total, montants: Object.fromEntries(p.lignes.map((l) => [l.membre.id, l.recoit])) }));
    const e = E.etatEpargne(j)!;
    expect(e.cycle).toBe(2);
    expect(E.totalParts(e)).toBe(0);
    expect(E.solde(e.caisse)).toBe(0);
  });
  it('réunions et présence', () => {
    expect(reunions(avec()).map((r) => r.jour)).toEqual(['2027-01-12', '2027-01-05']);
    expect(presence(avec(), ['a', 'b'])).toEqual({ a: 1, b: 0.5 });
  });
  it('contrôles avant un remboursement de prêt', () => {
    const e = E.etatEpargne([...avec(),
      ev({ type: 'pret_accorde', pretId: 'p', membreId: 'b', montant: 2000, taux: 10, echeance: '2027-03-01', mode: 'especes', ref: '' })])!;
    expect(E.verifierRemboursementEpargne(e, 'p', 0)).toContain('Le montant doit être positif.');
    expect(E.verifierRemboursementEpargne(e, 'p', 3000)).toContain('Le reste à rembourser est de 2 200 F.');
    expect(E.verifierRemboursementEpargne(e, 'inconnu', 500)).toContain('Prêt introuvable.');
    expect(E.verifierRemboursementEpargne(e, 'p', 500)).toEqual([]);
  });
});
