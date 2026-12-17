// Coopérative agricole : collecte (pesée), prix au kg, dettes et paiements aux producteurs.
// Même principe que la tontine : on rejoue le journal, rien ne s'efface.
import { Evenement, Membre, Mode, Qualite, dateFr, fcfa, kg } from './tontine';

export const QUALITES: Record<Qualite, string> = { A: 'Qualité A (supérieure)', B: 'Qualité B (moyenne)', C: 'Qualité C (inférieure)' };

export interface Producteur extends Membre { village: string }
export interface Collecte {
  id: string; producteurId: string; produit: string; qualite: Qualite; poidsKg: number; prixKg: number; montant: number; date: string;
  annulee: { motif: string; date: string } | null;
}
export interface Paiement { id: string; producteurId: string; montant: number; mode: Mode; ref: string; date: string }
export interface EtatCoop {
  nom: string; produits: string[]; creeLe: string;
  producteurs: Producteur[];
  /** prix[produit][qualité] = F CFA par kg */
  prix: Record<string, Partial<Record<Qualite, number>>>;
  collectes: Collecte[]; paiements: Paiement[];
}

export function estCooperative(journal: readonly Evenement[]): boolean {
  const g = journal.find((e) => e.type === 'groupe_cree');
  return !!g && g.type === 'groupe_cree' && g.genre === 'cooperative';
}

export function etatCooperative(journal: readonly Evenement[]): EtatCoop | null {
  let etat: EtatCoop | null = null;
  for (const ev of journal) {
    if (ev.type === 'groupe_cree' && ev.genre === 'cooperative') {
      etat = { nom: ev.nom, produits: ev.produits, creeLe: ev.date, producteurs: [], prix: {}, collectes: [], paiements: [] };
      continue;
    }
    if (!etat) continue;
    switch (ev.type) {
      case 'membre_ajoute': etat.producteurs.push({ id: ev.membreId, nom: ev.nom, tel: ev.tel || '', village: ev.village || '' }); break;
      case 'membre_modifie': {
        const p = etat.producteurs.find((x) => x.id === ev.membreId);
        if (p) Object.assign(p, { nom: ev.nom, tel: ev.tel || '', village: ev.village ?? p.village });
        break;
      }
      case 'prix_fixe': (etat.prix[ev.produit] ??= {})[ev.qualite] = ev.prixKg; break;
      case 'collecte':
        etat.collectes.push({ id: ev.collecteId, producteurId: ev.producteurId, produit: ev.produit, qualite: ev.qualite, poidsKg: ev.poidsKg,
          prixKg: ev.prixKg, montant: Math.round(ev.poidsKg * ev.prixKg), date: ev.date, annulee: null });
        break;
      case 'collecte_annulee': {
        const c = etat.collectes.find((x) => x.id === ev.collecteId);
        if (c && !c.annulee) c.annulee = { motif: ev.motif, date: ev.date };
        break;
      }
      case 'paiement_producteur':
        etat.paiements.push({ id: ev.paiementId, producteurId: ev.producteurId, montant: ev.montant, mode: ev.mode, ref: ev.ref || '', date: ev.date });
        break;
    }
  }
  return etat;
}

export const collectesValides = (e: EtatCoop) => e.collectes.filter((c) => !c.annulee);

export interface CompteProducteur { producteur: Producteur; kg: number; du: number; paye: number; reste: number; collectes: Collecte[]; paiements: Paiement[] }

/** Ce que la coopérative doit à chaque producteur : valeur des collectes moins les paiements. */
export function compteProducteur(e: EtatCoop, id: string): CompteProducteur | null {
  const producteur = e.producteurs.find((p) => p.id === id);
  if (!producteur) return null;
  const collectes = e.collectes.filter((c) => c.producteurId === id);
  const valides = collectes.filter((c) => !c.annulee);
  const paiements = e.paiements.filter((p) => p.producteurId === id);
  const du = valides.reduce((s, c) => s + c.montant, 0);
  const paye = paiements.reduce((s, p) => s + p.montant, 0);
  return { producteur, kg: valides.reduce((s, c) => s + c.poidsKg, 0), du, paye, reste: du - paye, collectes, paiements };
}

export function comptes(e: EtatCoop): CompteProducteur[] { return e.producteurs.map((p) => compteProducteur(e, p.id)!); }

export interface TotalProduit { produit: string; kg: number; montant: number; parQualite: Record<Qualite, number> }

export function totauxParProduit(e: EtatCoop, depuis = '0000-00-00'): TotalProduit[] {
  return e.produits.map((produit) => {
    const cs = collectesValides(e).filter((c) => c.produit === produit && c.date.slice(0, 10) >= depuis);
    const parQualite = { A: 0, B: 0, C: 0 } as Record<Qualite, number>;
    for (const c of cs) parQualite[c.qualite] += c.poidsKg;
    return { produit, kg: cs.reduce((s, c) => s + c.poidsKg, 0), montant: cs.reduce((s, c) => s + c.montant, 0), parQualite };
  });
}

export function resumeCoop(e: EtatCoop) {
  const cs = comptes(e);
  const du = cs.reduce((s, c) => s + c.du, 0);
  const paye = cs.reduce((s, c) => s + c.paye, 0);
  return { kg: cs.reduce((s, c) => s + c.kg, 0), du, paye, reste: du - paye, producteursAPayer: cs.filter((c) => c.reste > 0).length };
}

export interface SaisieCollecte { producteurId: string; produit: string; qualite: Qualite; poidsKg: number; prixKg: number }

export function verifierCollecte(e: EtatCoop, s: SaisieCollecte): string[] {
  const pb: string[] = [];
  if (!e.producteurs.some((p) => p.id === s.producteurId)) pb.push('Choisissez un producteur.');
  if (!e.produits.includes(s.produit)) pb.push('Choisissez un produit.');
  if (!(s.poidsKg > 0)) pb.push('Le poids doit être positif.');
  if (s.poidsKg > 100000) pb.push('Poids anormalement élevé : vérifiez la pesée.');
  if (!(s.prixKg > 0)) pb.push('Le prix au kg doit être positif.');
  return pb;
}

export function verifierPaiement(e: EtatCoop, producteurId: string, montant: number, mode: Mode, ref: string): string[] {
  const pb: string[] = [];
  const c = compteProducteur(e, producteurId);
  if (!c) pb.push('Producteur inconnu.');
  else if (montant > c.reste) pb.push(`La coopérative ne doit que ${fcfa(c.reste)} à ce producteur.`);
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  if ((mode === 'orange' || mode === 'moov') && !ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (ref.trim() && e.paiements.some((p) => p.ref.trim().toUpperCase() === ref.trim().toUpperCase())) pb.push('Cette référence est déjà enregistrée.');
  return pb;
}

/** Bon de pesée à envoyer au producteur par SMS. */
export function texteBon(e: EtatCoop, collecteId: string): string {
  const c = e.collectes.find((x) => x.id === collecteId)!;
  const p = e.producteurs.find((x) => x.id === c.producteurId)!;
  const compte = compteProducteur(e, p.id)!;
  return [
    `${e.nom} - BON DE PESEE N° ${c.id.slice(-8).toUpperCase()}`,
    `${p.nom}: ${kg(c.poidsKg)} ${c.produit} qualite ${c.qualite}`,
    `${fcfa(c.prixKg)}/kg = ${fcfa(c.montant)} le ${dateFr(c.date)}`,
    `Reste du par la cooperative: ${fcfa(compte.reste)}`,
  ].join('\n');
}

export function texteReleveProducteur(e: EtatCoop, c: CompteProducteur): string {
  return [
    `${e.nom} - ${c.producteur.nom}`,
    `Livre: ${kg(c.kg)} pour ${fcfa(c.du)}`,
    `Paye: ${fcfa(c.paye)} - Reste: ${fcfa(c.reste)}`,
  ].join('\n');
}
