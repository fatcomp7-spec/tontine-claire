// Outils de confiance : lecture du SMS Mobile Money, références déjà utilisées,
// vérification d'un reçu par son numéro, contrôle de caisse.
import { Etat, Evenement, Mode, cleRef, cotisationsValides, fcfa } from './tontine';
import { soldeCaisse } from './regles';
import { EtatEpargne, solde } from './epargne';

export interface LectureSms { mode?: Mode; montant?: number; ref?: string; telephone?: string }

const MONTANT = /(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+)(?:[.,]\d{1,2})?\s*(?:F\s?CFA|FCFA|XOF|F)(?![A-Za-z])/gi;
const REF = /(?:trans(?:action)?\s*id|txn\s*id|id\s*trans(?:action)?|r[ée]f[ée]rence|r[ée]f|id)\s*[:.=]?\s*([A-Z0-9][A-Z0-9.\-]{5,})/i;
const TEL = /(?:(?<!\d)\+?226[\s.]?|(?<!\d))([0-7]\d(?:[\s.]?\d{2}){3})(?!\d)/;

/**
 * Lit le SMS de confirmation copié depuis le téléphone (Orange Money, Moov Money…).
 * Les formats changent selon l'opérateur : c'est une aide à la saisie, le trésorier vérifie toujours.
 */
export function lireSms(texte: string): LectureSms {
  const r: LectureSms = {};
  if (/orange/i.test(texte)) r.mode = 'orange';
  else if (/moov|flooz/i.test(texte)) r.mode = 'moov';
  for (const m of texte.matchAll(MONTANT)) {
    const avant = texte.slice(Math.max(0, (m.index ?? 0) - 25), m.index).toLowerCase().split(/[.;!]\s/).pop()!;
    if (/solde|frais|balance|fee|commission/.test(avant)) continue;
    r.montant = Number(m[1].replace(/\D/g, ''));
    break;
  }
  const ref = texte.match(REF);
  if (ref) r.ref = ref[1].replace(/[.\-]$/, '');
  const sansRef = r.ref ? texte.replace(r.ref, ' ') : texte;
  const tel = sansRef.match(TEL);
  if (tel) r.telephone = tel[1].replace(/\D/g, '');
  return r;
}

/** Si cette référence Mobile Money a déjà servi dans le groupe, dit pour quoi. */
export function refDejaUtilisee(journal: readonly Evenement[], ref: string): string | null {
  if (!ref.trim()) return null;
  const k = cleRef(ref);
  const annulees = new Set(journal.filter((e) => e.type === 'cotisation_annulee').map((e) => (e as { cotisationId: string }).cotisationId));
  for (const e of journal) {
    if (!('ref' in e) || !e.ref || cleRef(e.ref) !== k) continue;
    if (e.type === 'cotisation' && annulees.has(e.cotisationId)) continue;
    const montant = e.type === 'vente' ? Math.round(e.poidsKg * e.prixKg) : ((e as { montant?: number }).montant ?? 0);
    return `Cette référence a déjà été enregistrée le ${new Date(e.date).toLocaleDateString('fr-FR')} (${e.type.replace('_', ' ')}, ${fcfa(montant)}).`;
  }
  return null;
}

/** Numéro imprimé sur le reçu : les 8 derniers caractères de l'identifiant de cotisation. */
export const numeroRecu = (cotisationId: string) => cotisationId.slice(-8).toUpperCase();

export function verifierRecu(etat: Etat, numero: string) {
  const n = numero.trim().toUpperCase().replace(/^N°\s*/, '');
  if (n.length < 4) return null;
  return etat.cotisations.find((c) => numeroRecu(c.id) === n) ?? null;
}

/** Argent que le trésorier doit avoir en main (espèces + Mobile Money) pour une tontine. */
export function attenduTontine(etat: Etat): number {
  const cotise = cotisationsValides(etat).reduce((s, c) => s + c.montant, 0);
  const verse = etat.versements.reduce((s, v) => s + v.montant, 0);
  return cotise - verse + soldeCaisse(etat);
}

/** Pour un groupe d'épargne : caisse d'épargne + fonds social. */
export const attenduEpargne = (e: EtatEpargne) => solde(e.caisse) + solde(e.fondsSocial);

export function dernierControle(journal: readonly Evenement[]) {
  const c = [...journal].reverse().find((e) => e.type === 'controle_caisse');
  return c && c.type === 'controle_caisse' ? { date: c.date, compte: c.compte, attendu: c.attendu, ecart: c.compte - c.attendu, notes: c.notes } : null;
}
