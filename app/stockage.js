// Stockage local sur le téléphone (localStorage). Une seule interface pour
// pouvoir brancher plus tard une synchronisation serveur (Supabase / PostgreSQL)
// sans toucher aux écrans : seules ces fonctions changeront.
const CLE = 'tontine-claire-v1';

function lire() {
  try { return JSON.parse(localStorage.getItem(CLE)) || { groupes: {} }; }
  catch { return { groupes: {} }; }
}
function ecrire(d) { localStorage.setItem(CLE, JSON.stringify(d)); }

export function listeGroupes() {
  return Object.entries(lire().groupes).map(([id, g]) => ({ id, journal: g.journal }));
}
export function journal(groupeId) {
  return lire().groupes[groupeId]?.journal || [];
}
export function creerGroupe(groupeId, premierEvenement) {
  const d = lire();
  d.groupes[groupeId] = { journal: [premierEvenement] };
  ecrire(d);
}
// Seule opération d'écriture : ajouter à la fin. Jamais de modification ni de suppression.
export function ajouter(groupeId, ev) {
  const d = lire();
  d.groupes[groupeId].journal.push(ev);
  ecrire(d);
}
export function exporter() { return JSON.stringify(lire(), null, 2); }
export function importer(texte) {
  const d = JSON.parse(texte);
  if (!d || typeof d.groupes !== 'object') throw new Error('Fichier non reconnu');
  ecrire(d);
}
