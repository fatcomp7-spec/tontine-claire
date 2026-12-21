import { describe, it, expect } from 'vitest';
import * as T from './tontine';

function groupeDemo(): T.Evenement[] {
  return [
    { id: 'ev_1', date: '2027-01-01T00:00:00Z', type: 'groupe_cree', nom: 'Tontine du marché', montant: 5000, frequence: 'mensuel', debut: '2027-01-31' },
    { id: 'ev_2', date: '2027-01-01T00:00:00Z', type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '70000001' },
    { id: 'ev_3', date: '2027-01-01T00:00:00Z', type: 'membre_ajoute', membreId: 'b', nom: 'Boukary', tel: '70000002' },
    { id: 'ev_4', date: '2027-01-01T00:00:00Z', type: 'membre_ajoute', membreId: 'c', nom: 'Céline', tel: '' },
  ];
}
const cot = (id: string, membreId: string, tour: number, mode: T.Mode = 'especes', ref = ''): T.Evenement =>
  ({ id: 'ev_' + id, date: '2027-01-02T00:00:00Z', type: 'cotisation', cotisationId: id, membreId, tour, montant: 5000, mode, ref });

describe('règles de la tontine', () => {
  it('calendrier mensuel garde la fin de mois', () => {
    const cal = T.calendrier(T.etatGroupe(groupeDemo()));
    expect(cal.map((t) => t.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(cal[0].pot).toBe(15000);
    expect(cal[2].beneficiaire.nom).toBe('Céline');
  });

  it('calendrier hebdomadaire et par quinzaine', () => {
    expect(T.ajouterPeriode('2026-12-28', 'hebdo', 1)).toBe('2027-01-04');
    expect(T.ajouterPeriode('2026-12-28', 'quinzaine', 2)).toBe('2027-01-25');
  });

  it('une cotisation annulée ne compte plus mais reste visible', () => {
    const j = [...groupeDemo(), cot('c1', 'a', 1, 'orange', 'OM123'), cot('c2', 'b', 1),
      { id: 'ev_x', date: '2027-01-03T00:00:00Z', type: 'cotisation_annulee', cotisationId: 'c2', motif: 'erreur' } as T.Evenement];
    const e = T.etatGroupe(j);
    const t1 = T.calendrier(e)[0];
    expect(t1.collecte).toBe(5000);
    expect(t1.manquants.map((m) => m.id)).toEqual(['b', 'c']);
    expect(e.cotisations.length).toBe(2);
  });

  it('relevé : retard, tour à venir et SMS court', () => {
    const e = T.etatGroupe([...groupeDemo(), cot('c1', 'b', 1, 'moov', 'MV1')]);
    const r = T.releveMembre(e, 'b', '2027-03-01')!;
    expect(r.totalVerse).toBe(5000);
    expect(r.attendu).toBe(10000);
    expect(r.toursEnRetard).toEqual([2]);
    expect(r.sonTour!.numero).toBe(2);
    const sms = T.texteReleve(e, r);
    expect(sms).toMatch(/Retard: tour 2/);
    expect(sms.length).toBeLessThan(200);
  });

  it("relevé : pas en retard le jour même du tour, ni pendant le délai de grâce", () => {
    const e = T.etatGroupe(groupeDemo());
    expect(T.releveMembre(e, 'a', '2027-01-31')!.toursEnRetard).toEqual([]);
    expect(T.releveMembre(e, 'a', '2027-02-01')!.toursEnRetard).toEqual([1]);
    const avecGrace = T.etatGroupe([...groupeDemo(),
      { id: 'ev_r', date: '2027-01-01T00:00:00Z', type: 'reglement_fixe', delaiGraceJours: 3, penalite: 0, texte: '' } as T.Evenement]);
    expect(T.releveMembre(avecGrace, 'a', '2027-02-03')!.toursEnRetard).toEqual([]);
    expect(T.releveMembre(avecGrace, 'a', '2027-02-04')!.toursEnRetard).toEqual([1]);
  });

  it('numéro de téléphone lisible', () => {
    expect(T.telAffiche('70112233')).toBe('70 11 22 33');
    expect(T.telAffiche('70 11-22.33')).toBe('70 11 22 33');
    expect(T.telAffiche('22670112233')).toBe('+226 70 11 22 33');
    expect(T.telAffiche('+33612345678')).toBe('+33612345678');
  });

  it('contrôles de saisie', () => {
    const e = T.etatGroupe([...groupeDemo(), cot('c1', 'a', 1, 'orange', 'OM123')]);
    expect(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'orange', ref: '' }))
      .toEqual(['Saisissez la référence de la transaction Mobile Money.']);
    expect(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'orange', ref: 'om123' }))
      .toContain('Cette référence Mobile Money est déjà enregistrée.');
    expect(T.verifierCotisation(e, { membreId: 'a', tour: 1, montant: 5000, mode: 'especes', ref: '' }))
      .toContain('Ce membre a déjà cotisé pour ce tour.');
    expect(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'especes', ref: '' })).toEqual([]);
  });

  it('réordonner les tours', () => {
    const j = [...groupeDemo(), { id: 'ev_o', date: '2027-01-01T00:00:00Z', type: 'ordre_modifie', ordre: ['c', 'a', 'b'] } as T.Evenement];
    expect(T.calendrier(T.etatGroupe(j))[0].beneficiaire.nom).toBe('Céline');
  });

  it('format FCFA', () => {
    expect(T.fcfa(1250000)).toBe('1 250 000 F');
  });

  it('commission : pourcentage, fixe par tour, fixe par cotisation, plafonnée', () => {
    expect(T.calculerCommission({ mode: 'pourcentage', valeur: 2, base: 'tour' }, 15000, 3)).toBe(300);
    expect(T.calculerCommission({ mode: 'fixe', valeur: 500, base: 'tour' }, 15000, 3)).toBe(500);
    expect(T.calculerCommission({ mode: 'fixe', valeur: 100, base: 'cotisation' }, 15000, 3)).toBe(300);
    expect(T.calculerCommission({ mode: 'fixe', valeur: 99999, base: 'tour' }, 15000, 3)).toBe(15000);
    expect(T.calculerCommission(T.SANS_COMMISSION, 15000, 3)).toBe(0);
  });

  it('commission en vigueur, prévue et enregistrée au versement', () => {
    const j = [...groupeDemo(), cot('c1', 'a', 1), cot('c2', 'b', 1),
      { id: 'ev_cf', date: '2027-01-02T00:00:00Z', type: 'commission_fixee', mode: 'pourcentage', valeur: 1, base: 'tour', par: 'Plateforme' } as T.Evenement];
    let e = T.etatGroupe(j);
    expect(T.calendrier(e)[0].commissionPrevue).toBe(100);
    j.push({ id: 'ev_v', date: '2027-01-03T00:00:00Z', type: 'tour_verse', tour: 1, montant: 10000, commission: 100, mode: 'especes', ref: '' });
    e = T.etatGroupe(j);
    expect(e.versements[0].net).toBe(9900);
    expect(T.libelle(j[j.length - 1], () => '')).toContain('9 900 F');
    expect(T.libelle(j[j.length - 2], () => '')).toContain('1 % du montant versé');
  });
});

describe('tontine au quotidien', () => {
  const ev = (id: string, e: T.NouvelEvenement): T.Evenement => ({ id: 'ev_' + id, date: '2027-01-02T00:00:00Z', ...e } as T.Evenement);

  it('modifie un membre sans changer son tour', () => {
    const e = T.etatGroupe([...groupeDemo(), ev('m', { type: 'membre_modifie', membreId: 'b', nom: 'Boukary Ouédraogo', tel: '76000000' })]);
    expect(e.membres[1]).toEqual({ id: 'b', nom: 'Boukary Ouédraogo', tel: '76000000' });
  });

  it('retire un membre seulement avant toute cotisation', () => {
    const avant = T.etatGroupe([...groupeDemo(), ev('r', { type: 'membre_retire', membreId: 'b', motif: 'déménage' })]);
    expect(avant.membres.map((m) => m.id)).toEqual(['a', 'c']);
    expect(T.nomMembre(avant)('b')).toBe('Boukary');
    const apres = T.etatGroupe([...groupeDemo(), cot('c1', 'a', 1), ev('r', { type: 'membre_retire', membreId: 'b', motif: 'x' })]);
    expect(apres.membres.length).toBe(3);
    expect(apres.erreurs.length).toBe(1);
  });

  it('échange deux tours pas encore versés', () => {
    const e = T.etatGroupe([...groupeDemo(), ev('x', { type: 'tours_echanges', membreA: 'a', membreB: 'c', motif: 'mariage' })]);
    expect(e.membres.map((m) => m.id)).toEqual(['c', 'b', 'a']);
    const verse = ev('v', { type: 'tour_verse', tour: 1, montant: 15000, mode: 'especes', ref: '' });
    const bloque = T.etatGroupe([...groupeDemo(), verse, ev('x', { type: 'tours_echanges', membreA: 'a', membreB: 'c', motif: 'x' })]);
    expect(bloque.membres.map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(T.peutEchanger(bloque, 'b', 'c')).toBe(true);
  });

  it('plusieurs tours payés ensemble partagent la référence Mobile Money', () => {
    const e = T.etatGroupe([...groupeDemo(), { ...cot('c1', 'a', 1, 'orange', 'OM9'), lot: 'l1' } as T.Evenement]);
    const s = { membreId: 'a', tour: 2, montant: 5000, mode: 'orange' as T.Mode, ref: 'OM9' };
    expect(T.verifierCotisation(e, { ...s, lot: 'l1' })).toEqual([]);
    expect(T.verifierCotisation(e, s)).toContain('Cette référence Mobile Money est déjà enregistrée.');
  });

  it('tirage au sort : même membres, ordre mélangé', () => {
    const l = T.tirageAuSort(['a', 'b', 'c', 'd'], () => 0);
    expect([...l].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(l).toEqual(['b', 'c', 'd', 'a']);
  });

  it('calendrier partageable, agenda et échéances proches', () => {
    const e = T.etatGroupe(groupeDemo());
    expect(T.texteCalendrier(e)).toContain('2. 28/02/2027 - Boukary (15 000 F)');
    const ics = T.agendaIcs(e, new Date('2027-01-01T00:00:00Z'));
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(3);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270131');
    expect(T.echeancesProches(e, '2027-01-30').map((t) => t.numero)).toEqual([1]);
    expect(T.echeancesProches(e, '2027-01-28')).toEqual([]);
  });

  it('référence Mobile Money : même forme avec ou sans séparateurs', () => {
    const e = T.etatGroupe([...groupeDemo(), cot('c1', 'a', 1, 'orange', 'PP26.1530-A1')]);
    expect(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'orange', ref: 'pp261530a1' }))
      .toContain('Cette référence Mobile Money est déjà enregistrée.');
  });

  it('fusion des journaux : garde tout, sans doublon, dans l’ordre des dates', () => {
    const local = [{ ...ev('b', { type: 'membre_ajoute', membreId: 'b', nom: 'Boukary', tel: '' }), date: '2027-01-02T00:00:00Z' }];
    const importe = [{ ...ev('a', { type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '' }), date: '2027-01-01T00:00:00Z' }, local[0]];
    expect(T.fusionnerJournaux(local, importe).map((e) => e.id)).toEqual(['ev_a', 'ev_b']);
    expect(T.fusionnerJournaux([], importe).length).toBe(2);
  });
});
