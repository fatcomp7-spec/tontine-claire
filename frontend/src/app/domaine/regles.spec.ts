import { describe, it, expect } from 'vitest';
import * as T from './tontine';
import * as R from './regles';

const ev = (o: object, date = '2027-01-01T00:00:00Z') => ({ id: 'ev_' + Math.random().toString(36).slice(2), date, ...o }) as T.Evenement;
function base(): T.Evenement[] {
  return [
    ev({ type: 'groupe_cree', nom: 'Tontine', montant: 5000, frequence: 'mensuel', debut: '2027-01-10' }),
    ev({ type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '70000001' }),
    ev({ type: 'membre_ajoute', membreId: 'b', nom: 'Bila', tel: '' }),
    ev({ type: 'reglement_fixe', delaiGraceJours: 3, penalite: 500, texte: 'Cotiser avant la réunion' }),
  ];
}
const cot = (id: string, membreId: string, tour: number, date: string) =>
  ev({ type: 'cotisation', cotisationId: id, membreId, tour, montant: 5000, mode: 'especes', ref: '' }, date);

describe('pénalités de retard', () => {
  it('rien avant la fin du délai de grâce', () => {
    const e = T.etatGroupe(base());
    expect(R.penalitesMembre(e, 'a', '2027-01-13').retards).toEqual([]);
  });
  it('impayé après le délai : une pénalité ; payé en retard : une pénalité aussi', () => {
    const e = T.etatGroupe([...base(), cot('c1', 'a', 1, '2027-01-20T00:00:00Z'), cot('c2', 'b', 1, '2027-01-11T00:00:00Z')]);
    const a = R.penalitesMembre(e, 'a', '2027-02-20');
    expect(a.retards.map((r) => [r.tour, r.nature])).toEqual([[1, 'tardif'], [2, 'impaye']]);
    expect(a.due).toBe(1000);
    const b = R.penalitesMembre(e, 'b', '2027-02-20');
    expect(b.due).toBe(500); // tour 2 impayé seulement
  });
  it('les pénalités payées vont dans la caisse et réduisent le reste dû', () => {
    const e = T.etatGroupe([...base(), ev({ type: 'penalite_payee', penaliteId: 'p1', membreId: 'b', montant: 500, mode: 'especes', ref: '' })]);
    expect(R.penalitesMembre(e, 'b', '2027-02-20').reste).toBe(500);
    expect(R.soldeCaisse(e)).toBe(500);
  });
  it('la liste des retards et le rappel SMS', () => {
    const e = T.etatGroupe(base());
    const l = R.membresEnRetard(e, '2027-01-20');
    expect(l.map((x) => x.membre.nom)).toEqual(['Awa', 'Bila']);
    const sms = R.texteRappel(e, l[0]);
    expect(sms).toContain('tour 1');
    expect(sms).toContain('500 F');
  });
});

describe('caisse et prêts', () => {
  const avecCaisse = () => [...base(), ev({ type: 'caisse_mouvement', mouvementId: 'm1', sens: 'entree', montant: 20000, motif: 'Apport initial' })];
  it('prêt avec intérêt, remboursements partiels et solde de caisse', () => {
    const j = [...avecCaisse(),
      ev({ type: 'pret_accorde', pretId: 'p', membreId: 'a', montant: 10000, taux: 10, echeance: '2027-03-01', mode: 'especes', ref: '' }),
      ev({ type: 'remboursement', remboursementId: 'r1', pretId: 'p', montant: 4000, mode: 'orange', ref: 'OM1' })];
    const e = T.etatGroupe(j);
    expect(e.prets[0].du).toBe(11000);
    expect(e.prets[0].reste).toBe(7000);
    expect(R.soldeCaisse(e)).toBe(14000);
    expect(R.pretsEnRetard(e, '2027-03-02').length).toBe(1);
    expect(R.pretsEnRetard(e, '2027-02-01').length).toBe(0);
  });
  it('contrôles avant un prêt', () => {
    const e = T.etatGroupe(avecCaisse());
    expect(R.verifierPret(e, { membreId: 'a', montant: 50000, taux: 5, echeance: '2027-06-01' }, '2027-01-02')).toContain('La caisse ne contient que 20 000 F.');
    expect(R.verifierPret(e, { membreId: 'a', montant: 5000, taux: 5, echeance: '2027-06-01' }, '2027-01-02')).toEqual([]);
  });
  it('reçu de cotisation', () => {
    const e = T.etatGroupe([...base(), cot('c1abcdefgh', 'a', 1, '2027-01-10T09:00:00Z')]);
    expect(R.texteRecu(e, 'c1abcdefgh')).toContain('Awa a verse 5 000 F pour le tour 1');
  });
  it('contrôles avant un remboursement et un encaissement de pénalité', () => {
    const e = T.etatGroupe([...avecCaisse(),
      ev({ type: 'pret_accorde', pretId: 'p', membreId: 'a', montant: 10000, taux: 10, echeance: '2027-03-01', mode: 'especes', ref: '' })]);
    expect(R.verifierRemboursement(e, 'p', 0)).toContain('Le montant doit être positif.');
    expect(R.verifierRemboursement(e, 'p', 12000)).toContain('Le reste à rembourser est de 11 000 F.');
    expect(R.verifierRemboursement(e, 'p', 5000, 'orange', '')).toContain('Saisissez la référence de la transaction Mobile Money.');
    expect(R.verifierRemboursement(e, 'inconnu', 5000)).toContain('Prêt introuvable.');
    expect(R.verifierRemboursement(e, 'p', 5000, 'orange', 'OM1')).toEqual([]);
    expect(R.verifierEncaissementPenalite(0, 500, 'especes', '')).toContain('Le montant doit être positif.');
    expect(R.verifierEncaissementPenalite(600, 500, 'especes', '')).toContain('Le membre ne doit que 500 F de pénalités.');
    expect(R.verifierEncaissementPenalite(500, 500, 'moov', '')).toContain('Saisissez la référence de la transaction Mobile Money.');
    expect(R.verifierEncaissementPenalite(500, 500, 'moov', 'MM1')).toEqual([]);
  });
});
