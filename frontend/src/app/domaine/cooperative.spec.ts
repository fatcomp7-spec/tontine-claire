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
