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

// Petit espace clé/valeur pour la synchronisation (session, compteur d'envoi, jetons).
export const memoire = {
  get(k) { try { return JSON.parse(localStorage.getItem('tc-sync:' + k)); } catch { return null; } },
  set(k, v) { localStorage.setItem('tc-sync:' + k, JSON.stringify(v)); },
};
// Copie locale d'un groupe consulté par un membre (pour le revoir sans réseau).
export function vueEnCache(gid) { return memoire.get('vue:' + gid); }
export function garderVue(gid, journal) { memoire.set('vue:' + gid, { journal, le: new Date().toISOString() }); }
