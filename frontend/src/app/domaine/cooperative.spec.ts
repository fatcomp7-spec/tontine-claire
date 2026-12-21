import { describe, it, expect } from 'vitest';
import * as T from './tontine';
import * as C from './cooperative';

const ev = (o: object, date = '2027-01-05T08:00:00Z') => ({ id: 'ev_' + Math.random().toString(36).slice(2), date, ...o }) as T.Evenement;
function coop(): T.Evenement[] {
  return [
    ev({ type: 'groupe_cree', genre: 'cooperative', nom: 'Coopérative de Koudougou', produits: ['Sésame', 'Karité'] }),
    ev({ type: 'membre_ajoute', membreId: 'p1', nom: 'Adama', tel: '70000001', village: 'Sabou' }),
    ev({ type: 'membre_ajoute', membreId: 'p2', nom: 'Rasmata', tel: '', village: 'Poa' }),
    ev({ type: 'prix_fixe', produit: 'Sésame', qualite: 'A', prixKg: 650 }),
    ev({ type: 'collecte', collecteId: 'k1', producteurId: 'p1', produit: 'Sésame', qualite: 'A', poidsKg: 120.5, prixKg: 650 }),
    ev({ type: 'collecte', collecteId: 'k2', producteurId: 'p2', produit: 'Karité', qualite: 'B', poidsKg: 80, prixKg: 200 }),
  ];
}

describe('coopérative agricole', () => {
  it('reconnaît une coopérative et ne la confond pas avec une tontine', () => {
    expect(C.estCooperative(coop())).toBe(true);
    expect(T.etatGroupe(coop()).groupe).toBeNull();
  });
  it('valeur des collectes, paiements et reste dû', () => {
    const j = [...coop(), ev({ type: 'paiement_producteur', paiementId: 'x', producteurId: 'p1', montant: 50000, mode: 'orange', ref: 'OM9' })];
    const e = C.etatCooperative(j)!;
    const a = C.compteProducteur(e, 'p1')!;
    expect(a.du).toBe(78325);
    expect(a.reste).toBe(28325);
    expect(C.resumeCoop(e)).toMatchObject({ kg: 200.5, du: 94325, paye: 50000, reste: 44325, producteursAPayer: 2 });
    expect(e.prix['Sésame'].A).toBe(650);
  });
  it('collecte annulée exclue des totaux', () => {
    const e = C.etatCooperative([...coop(), ev({ type: 'collecte_annulee', collecteId: 'k2', motif: 'Balance mal réglée' })])!;
    const t = C.totauxParProduit(e);
    expect(t.find((x) => x.produit === 'Karité')!.kg).toBe(0);
    expect(t.find((x) => x.produit === 'Sésame')!.parQualite.A).toBe(120.5);
  });
  it('contrôles : pas de paiement au-delà du dû, référence unique', () => {
    const e = C.etatCooperative([...coop(), ev({ type: 'paiement_producteur', paiementId: 'x', producteurId: 'p2', montant: 1000, mode: 'orange', ref: 'OM1' })])!;
    expect(C.verifierPaiement(e, 'p1', 999999, 'especes', '')[0]).toContain('ne doit que');
    expect(C.verifierPaiement(e, 'p1', 1000, 'orange', 'om1')).toContain('Cette référence est déjà enregistrée.');
    expect(C.verifierCollecte(e, { producteurId: 'p1', produit: 'Maïs', qualite: 'A', poidsKg: 10, prixKg: 100 })).toContain('Choisissez un produit.');
  });
  it('bon de pesée pour SMS', () => {
    const e = C.etatCooperative(coop())!;
    const t = C.texteBon(e, 'k1');
    expect(t).toContain('120,5 kg Sésame qualite A');
    expect(t).toContain('78 325 F');
  });
});

describe('coopérative : stock, ventes, avances, campagnes', () => {
  it('stock, vente avec marge et contrôle du stock', () => {
    const j = [...coop(), ev({ type: 'vente', venteId: 'v1', acheteur: 'SOFITEX', produit: 'Sésame', poidsKg: 100, prixKg: 800, mode: 'especes', ref: '' })];
    const e = C.etatCooperative(j)!;
    expect(C.stocks(e)[0]).toEqual({ produit: 'Sésame', collecteKg: 120.5, venduKg: 100, stockKg: 20.5, prixMoyenAchat: 650 });
    const v = C.ventesAvecMarge(e);
    expect(v.total).toBe(80000);
    expect(v.marge).toBe(15000);
    expect(C.verifierVente(e, { acheteur: 'X', produit: 'Sésame', poidsKg: 30, prixKg: 800, mode: 'especes', ref: '' }))
      .toContain("Il n'y a que 20,5 kg de Sésame en stock.");
  });

  it("une avance est déduite de ce que la coopérative doit", () => {
    const e = C.etatCooperative([...coop(), ev({ type: 'avance_producteur', avanceId: 'a1', producteurId: 'p2', montant: 20000, motif: 'Engrais', mode: 'especes', ref: '' })])!;
    expect(C.compteProducteur(e, 'p2')).toMatchObject({ du: 16000, avance: 20000, reste: -4000 });
    expect(C.resumeCoop(e).producteursAPayer).toBe(1);
    expect(C.texteReleveProducteur(e, C.compteProducteur(e, 'p2')!)).toContain('Avance a rembourser: 4 000 F');
    expect(C.verifierAvance(e, 'p2', 1000, '', 'especes', '')).toContain("Indiquez l'objet de l'avance (engrais, semences…).");
  });

  it('historique des prix, classement, villages, recherche', () => {
    const e = C.etatCooperative([...coop(), ev({ type: 'prix_fixe', produit: 'Sésame', qualite: 'A', prixKg: 700 }, '2027-02-01T08:00:00Z'),
      ev({ type: 'membre_ajoute', membreId: 'p3', nom: 'Éric', tel: '', village: 'Sabou' })])!;
    expect(C.historiquePrix(e, 'Sésame', 'A').map((p) => p.prixKg)).toEqual([650, 700]);
    expect(C.classementProducteurs(e).map((c) => c.producteur.nom)).toEqual(['Adama', 'Rasmata', 'Éric']);
    expect(C.parVillage(e)[0]).toMatchObject({ village: 'Sabou', producteurs: 2, kg: 120.5 });
    expect(C.chercherProducteurs(e, 'eric').map((p) => p.id)).toEqual(['p3']);
    expect(C.chercherProducteurs(e, 'POA').map((p) => p.id)).toEqual(['p2']);
  });

  it("objectifs de la campagne en cours", () => {
    const j = [...coop(), ev({ type: 'objectif_fixe', produit: 'Sésame', kg: 1000 }),
      ev({ type: 'campagne_ouverte', nom: 'Campagne 2027-2028' }, '2027-03-01T08:00:00Z'),
      ev({ type: 'objectif_fixe', produit: 'Sésame', kg: 200 }, '2027-03-01T09:00:00Z'),
      ev({ type: 'collecte', collecteId: 'k3', producteurId: 'p1', produit: 'Sésame', qualite: 'A', poidsKg: 50, prixKg: 700 }, '2027-03-02T08:00:00Z')];
    const e = C.etatCooperative(j)!;
    expect(C.campagneEnCours(e)?.nom).toBe('Campagne 2027-2028');
    expect(C.progressionObjectifs(e)).toEqual([{ produit: 'Sésame', objectif: 200, collecte: 50, pourcent: 25 }]);
    // Pesée du même jour, mais avant l'ouverture de la campagne : pas comptée.
    const avant = C.etatCooperative([...j, ev({ type: 'collecte', collecteId: 'k4', producteurId: 'p2', produit: 'Sésame', qualite: 'A', poidsKg: 10, prixKg: 700 }, '2027-03-01T07:00:00Z')])!;
    expect(C.progressionObjectifs(avant)[0].collecte).toBe(50);
  });

  it('bon de paiement', () => {
    const e = C.etatCooperative([...coop(), ev({ type: 'paiement_producteur', paiementId: 'pp1', producteurId: 'p1', montant: 50000, mode: 'orange', ref: 'OM1' })])!;
    const t = C.texteBonPaiement(e, 'pp1');
    expect(t).toContain('Adama a recu 50 000 F');
    expect(t).toContain('Reste du par la cooperative: 28 325 F');
  });

  it('une référence Mobile Money déjà utilisée est refusée partout', () => {
    const j = [...coop(),
      ev({ type: 'paiement_producteur', paiementId: 'pp1', producteurId: 'p1', montant: 1000, mode: 'orange', ref: 'OM.1' }),
      ev({ type: 'avance_producteur', avanceId: 'a1', producteurId: 'p2', montant: 1000, motif: 'Engrais', mode: 'moov', ref: 'MM1' }),
      ev({ type: 'vente', venteId: 'v1', acheteur: 'Client', produit: 'Karité', poidsKg: 10, prixKg: 300, mode: 'orange', ref: 'VT1' })];
    const e = C.etatCooperative(j)!;
    expect(C.verifierVente(e, { acheteur: 'Autre', produit: 'Sésame', poidsKg: 1, prixKg: 800, mode: 'orange', ref: 'om1' }))
      .toContain('Cette référence est déjà enregistrée.');
    expect(C.verifierAvance(e, 'p1', 1000, 'Semences', 'moov', 'mm-1'))
      .toContain('Cette référence est déjà enregistrée.');
    expect(C.verifierPaiement(e, 'p1', 1000, 'especes', 'vt1'))
      .toContain('Cette référence est déjà enregistrée.');
  });
});
