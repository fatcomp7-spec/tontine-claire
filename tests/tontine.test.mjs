import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../app/tontine.js';

function groupeDemo() {
  const j = [
    { type: 'groupe_cree', nom: 'Tontine du marché', montant: 5000, frequence: 'mensuel', debut: '2027-01-31', date: '2027-01-01T00:00:00Z' },
    { type: 'membre_ajoute', membreId: 'a', nom: 'Awa', tel: '70000001' },
    { type: 'membre_ajoute', membreId: 'b', nom: 'Boukary', tel: '70000002' },
    { type: 'membre_ajoute', membreId: 'c', nom: 'Céline', tel: '' },
  ];
  return j;
}

test('calendrier mensuel garde la fin de mois', () => {
  const cal = T.calendrier(T.etatGroupe(groupeDemo()));
  assert.deepEqual(cal.map((t) => t.date), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.equal(cal[0].pot, 15000);
  assert.equal(cal[2].beneficiaire.nom, 'Céline');
});

test('calendrier hebdomadaire', () => {
  assert.equal(T.ajouterPeriode('2026-12-28', 'hebdo', 1), '2027-01-04');
  assert.equal(T.ajouterPeriode('2026-12-28', 'quinzaine', 2), '2027-01-25');
});

test('une cotisation annulée ne compte plus', () => {
  const j = groupeDemo();
  j.push({ type: 'cotisation', cotisationId: 'c1', membreId: 'a', tour: 1, montant: 5000, mode: 'orange', ref: 'OM123' });
  j.push({ type: 'cotisation', cotisationId: 'c2', membreId: 'b', tour: 1, montant: 5000, mode: 'especes' });
  j.push({ type: 'cotisation_annulee', cotisationId: 'c2', motif: 'erreur de saisie' });
  const e = T.etatGroupe(j);
  const t1 = T.calendrier(e)[0];
  assert.equal(t1.collecte, 5000);
  assert.deepEqual(t1.manquants.map((m) => m.id), ['b', 'c']);
  assert.equal(e.cotisations.length, 2, "l'annulation reste visible dans l'historique");
});

test('relevé : retard et tour à venir', () => {
  const j = groupeDemo();
  j.push({ type: 'cotisation', cotisationId: 'c1', membreId: 'b', tour: 1, montant: 5000, mode: 'moov', ref: 'MV1' });
  const e = T.etatGroupe(j);
  const r = T.releveMembre(e, 'b', '2027-03-01');
  assert.equal(r.totalVerse, 5000);
  assert.equal(r.attendu, 10000);
  assert.deepEqual(r.toursEnRetard, [2]);
  assert.equal(r.sonTour.numero, 2);
  const sms = T.texteReleve(e, r);
  assert.match(sms, /Retard: tour 2/);
  assert.ok(sms.length < 200, sms);
});

test('contrôles de saisie', () => {
  const j = groupeDemo();
  j.push({ type: 'cotisation', cotisationId: 'c1', membreId: 'a', tour: 1, montant: 5000, mode: 'orange', ref: 'OM123' });
  const e = T.etatGroupe(j);
  assert.deepEqual(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'orange', ref: '' }),
    ['Saisissez la référence de la transaction Mobile Money.']);
  assert.ok(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'orange', ref: 'om123' })
    .includes('Cette référence Mobile Money est déjà enregistrée.'));
  assert.ok(T.verifierCotisation(e, { membreId: 'a', tour: 1, montant: 5000, mode: 'especes' })
    .includes('Ce membre a déjà cotisé pour ce tour.'));
  assert.deepEqual(T.verifierCotisation(e, { membreId: 'b', tour: 1, montant: 5000, mode: 'especes' }), []);
});

test('réordonner les tours', () => {
  const j = groupeDemo();
  j.push({ type: 'ordre_modifie', ordre: ['c', 'a', 'b'] });
  assert.equal(T.calendrier(T.etatGroupe(j))[0].beneficiaire.nom, 'Céline');
});

test('format FCFA', () => {
  assert.equal(T.fcfa(1250000), '1 250 000 F');
});
