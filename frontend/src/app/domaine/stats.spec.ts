import { describe, it, expect } from 'vitest';
import * as S from './stats';
import * as T from './tontine';

const base = (): T.Evenement[] => [
  { id: 'ev_1', date: '2027-01-01T00:00:00Z', type: 'groupe_cree', nom: 'Tontine du marché', montant: 5000, frequence: 'mensuel', debut: '2027-01-10' },
  { id: 'ev_2', date: '2027-01-01T00:00:00Z', type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '' },
  { id: 'ev_3', date: '2027-01-01T00:00:00Z', type: 'membre_ajoute', membreId: 'b', nom: 'Boukary', tel: '' },
];
const cot = (id: string, membreId: string, tour: number, date: string, extra: Partial<T.Evenement> = {}): T.Evenement =>
  ({ id: 'ev_' + id, date, type: 'cotisation', cotisationId: id, membreId, tour, montant: 5000, mode: 'especes', ref: '', ...extra } as T.Evenement);
const verse = (tour: number, date: string): T.Evenement =>
  ({ id: 'ev_v' + tour, date, type: 'tour_verse', tour, montant: 10000, mode: 'especes', ref: '', commission: 500 } as T.Evenement);

describe('statistiques et documents', () => {
  const j = [...base(), cot('c1', 'a', 1, '2027-01-09T09:00:00Z'), cot('c2', 'b', 1, '2027-01-15T09:00:00Z'),
    cot('c3', 'a', 2, '2027-02-10T09:00:00Z'), verse(1, '2027-01-16T09:00:00Z')];

  it('ponctualité, classement, prévision de fin de cycle', () => {
    const s = S.statistiques(T.etatGroupe(j), '2027-02-20');
    expect(s.totalCollecte).toBe(15000);
    expect(s.totalAttenduEchu).toBe(20000);
    expect(s.tauxPonctualite).toBe(50); // a : 2 à temps ; b : 1 en retard + 1 impayé
    expect(s.classement[0].membre.nom).toBe('Awa');
    expect(s.classement[1]).toMatchObject({ aTemps: 0, enRetard: 1, impayes: 1, ponctualite: 0 });
    expect(s.finCycle).toBe('2027-02-10');
    expect(s.resteACollecter).toBe(5000);
    expect(s.totalCommissions).toBe(500);
    expect(s.parTour[0]).toMatchObject({ numero: 1, collecte: 10000, verse: true });
  });

  it('export CSV pour Excel', () => {
    const csv = S.csvJournal(T.etatGroupe([...j, cot('c4', 'b', 2, '2027-02-11T09:00:00Z', { note: 'payé; en retard' })]));
    expect(csv.startsWith('\uFEFFDate;Opération;Membre')).toBe(true);
    expect(csv).toContain('09/01/2027;Cotisation;Awa;1;5000;Espèces;;;Valide');
    expect(csv).toContain('"payé; en retard"');
    expect(csv).toContain('Tour versé;Awa;1;9500');
  });

  it('export CSV : neutralise les formules Excel dans les textes', () => {
    const csv = S.csvJournal(T.etatGroupe([...base(), cot('c4', 'a', 1, '2027-01-10T09:00:00Z', { note: '=CMD|calc' })]));
    expect(csv).toContain("'=CMD|calc");
    expect(csv).not.toContain(';=CMD|calc');
  });

  it('relevé annuel, attestation et bilan', () => {
    const e = T.etatGroupe(j);
    expect(S.releveAnnuel(e, 'a', 2027)).toMatchObject({ total: 10000, recu: 9500 });
    expect(S.releveAnnuel(e, 'a', 2026)?.total).toBe(0);
    expect(S.texteAttestation(e, 1)).toContain('Awa a recu 9 500 F pour le tour 1');
    expect(S.texteAttestation(e, 2)).toBeNull();
    const b = S.bilanCycle(e, '2027-02-20');
    expect(b.termine).toBe(false);
    expect(b.lignes[0]).toMatchObject({ verse: 10000, recu: 9500, solde: -500 });
    expect(b.debutSuivant).toBe('2027-03-10');
  });

  it("résumé de l'accueil", () => {
    const r = S.resumeGroupes([T.etatGroupe(j)], 1, '2027-02-20', 2);
    expect(r).toEqual({ tontines: 1, cooperatives: 1, epargnes: 2, membres: 2, collecteMois: 5000, retards: 1 });
  });
});
