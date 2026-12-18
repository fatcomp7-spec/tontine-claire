import { describe, it, expect } from 'vitest';
import * as T from './tontine';
import * as C from './confiance';
import { etatEpargne } from './epargne';

const ev = (o: object, date = '2027-01-01T00:00:00Z') => ({ id: 'ev_' + Math.random().toString(36).slice(2), date, ...o }) as T.Evenement;
const base = () => [
  ev({ type: 'groupe_cree', nom: 'Tontine', montant: 5000, frequence: 'mensuel', debut: '2027-01-10' }),
  ev({ type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '' }),
  ev({ type: 'membre_ajoute', membreId: 'b', nom: 'Bila', tel: '' }),
];

describe('lecture du SMS Mobile Money', () => {
  it('Orange Money : montant, référence et téléphone, sans prendre le solde', () => {
    const r = C.lireSms('Vous avez recu 5 000 FCFA du 76 12 34 56. Solde: 27 500 FCFA. Trans ID: PP261217.1530.A12345. Orange Money');
    expect(r).toEqual({ mode: 'orange', montant: 5000, ref: 'PP261217.1530.A12345', telephone: '76123456' });
  });
  it('Moov Money : ignore les frais et lit la référence', () => {
    const r = C.lireSms('Moov Money: Frais 0F. Depot de 10000F recu de 22670112233. Ref: MM2612171530ABC');
    expect(r.mode).toBe('moov');
    expect(r.montant).toBe(10000);
    expect(r.ref).toBe('MM2612171530ABC');
    expect(r.telephone).toBe('70112233');
  });
  it('texte sans information : rien deviné', () => {
    expect(C.lireSms('Bonjour, la réunion est samedi')).toEqual({});
  });
});

describe('référence déjà utilisée', () => {
  const j = [...base(), ev({ type: 'cotisation', cotisationId: 'c1', membreId: 'a', tour: 1, montant: 5000, mode: 'orange', ref: 'PP26.1530.A1' })];
  it('repère la même référence, même écrite autrement', () => {
    expect(C.refDejaUtilisee(j, 'pp261530a1')).toContain('déjà été enregistrée');
    expect(C.refDejaUtilisee(j, 'AUTRE123')).toBeNull();
  });
  it('une cotisation annulée libère sa référence', () => {
    expect(C.refDejaUtilisee([...j, ev({ type: 'cotisation_annulee', cotisationId: 'c1', motif: 'erreur' })], 'PP26.1530.A1')).toBeNull();
  });
});

describe('vérification d’un reçu', () => {
  it('retrouve la cotisation par son numéro, qu’elle soit annulée ou non', () => {
    const e = T.etatGroupe([...base(), ev({ type: 'cotisation', cotisationId: 'c_lmno1234abcd', membreId: 'a', tour: 1, montant: 5000, mode: 'especes', ref: '' })]);
    expect(C.verifierRecu(e, 'n° 1234abcd')?.membreId).toBe('a');
    expect(C.verifierRecu(e, 'ZZZZZZZZ')).toBeNull();
  });
});

describe('contrôle de caisse', () => {
  it('tontine : cotisé − versé + caisse', () => {
    const e = T.etatGroupe([...base(),
      ev({ type: 'cotisation', cotisationId: 'c1', membreId: 'a', tour: 1, montant: 5000, mode: 'especes', ref: '' }),
      ev({ type: 'cotisation', cotisationId: 'c2', membreId: 'b', tour: 1, montant: 5000, mode: 'especes', ref: '' }),
      ev({ type: 'tour_verse', tour: 1, montant: 10000, mode: 'especes', ref: '' }),
      ev({ type: 'cotisation', cotisationId: 'c3', membreId: 'a', tour: 2, montant: 5000, mode: 'especes', ref: '' }),
      ev({ type: 'caisse_mouvement', mouvementId: 'm1', sens: 'entree', montant: 700, motif: 'apport' }),
    ]);
    expect(C.attenduTontine(e)).toBe(5700);
  });
  it('épargne : caisse + fonds social ; dernier contrôle et écart', () => {
    const j = [
      ev({ type: 'groupe_cree', nom: 'AVEC', genre: 'epargne', valeurPart: 500, partsMax: 5, fondsSocial: 100, tauxPret: 10 }),
      ev({ type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '' }),
      ev({ type: 'achat_parts', achatId: 'p1', membreId: 'a', parts: 3 }),
      ev({ type: 'fonds_social', versementId: 'f1', membreId: 'a', montant: 100 }),
      ev({ type: 'controle_caisse', controleId: 'k1', compte: 1550, attendu: 1600, notes: '' }),
    ];
    expect(C.attenduEpargne(etatEpargne(j)!)).toBe(1600);
    expect(C.dernierControle(j)?.ecart).toBe(-50);
    expect(T.etatGroupe(j).erreurs).toEqual([]);
  });
});
