// Coopérative agricole : collecte (pesée), prix au kg, dettes et paiements aux producteurs.
// Même principe que la tontine : on rejoue le journal, rien ne s'efface.
import { Evenement, MODES, Membre, Mode, Qualite, cleRef, dateFr, fcfa, kg, sansAccent } from './tontine';

export const QUALITES: Record<Qualite, string> = { A: 'Qualité A (supérieure)', B: 'Qualité B (moyenne)', C: 'Qualité C (inférieure)' };

export interface Producteur extends Membre { village: string }
export interface Collecte {
  id: string; producteurId: string; produit: string; qualite: Qualite; poidsKg: number; prixKg: number; montant: number; date: string;
  annulee: { motif: string; date: string } | null;
}
export interface Paiement { id: string; producteurId: string; montant: number; mode: Mode; ref: string; date: string }
/** Avance (intrants, semences, argent) faite à un producteur : déduite de ce que la coopérative lui doit. */
export interface Avance { id: string; producteurId: string; montant: number; motif: string; mode: Mode; ref: string; date: string }
export interface Vente { id: string; acheteur: string; produit: string; poidsKg: number; prixKg: number; montant: number; mode: Mode; ref: string; date: string }
export interface Campagne { nom: string; debut: string }
export interface PrixDate { date: string; produit: string; qualite: Qualite; prixKg: number }
export interface EtatCoop {
  nom: string; produits: string[]; creeLe: string;
  producteurs: Producteur[];
  /** prix[produit][qualité] = F CFA par kg */
  prix: Record<string, Partial<Record<Qualite, number>>>;
  collectes: Collecte[]; paiements: Paiement[];
  avances: Avance[]; ventes: Vente[];
  /** Objectif de collecte (kg) par produit, pour la campagne en cours. */
  objectifs: Record<string, number>;
  campagnes: Campagne[];
  historiquePrix: PrixDate[];
}

export type Genre = 'tontine' | 'cooperative' | 'epargne';
export function genre(journal: readonly Evenement[]): Genre {
  const g = journal.find((e) => e.type === 'groupe_cree');
  return g && g.type === 'groupe_cree' && g.genre ? g.genre : 'tontine';
}
export function estCooperative(journal: readonly Evenement[]): boolean { return genre(journal) === 'cooperative'; }

export function etatCooperative(journal: readonly Evenement[]): EtatCoop | null {
  let etat: EtatCoop | null = null;
  for (const ev of journal) {
    if (ev.type === 'groupe_cree' && ev.genre === 'cooperative') {
      etat = { nom: ev.nom, produits: ev.produits, creeLe: ev.date, producteurs: [], prix: {}, collectes: [], paiements: [],
        avances: [], ventes: [], objectifs: {}, campagnes: [], historiquePrix: [] };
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
      case 'prix_fixe':
        (etat.prix[ev.produit] ??= {})[ev.qualite] = ev.prixKg;
        etat.historiquePrix.push({ date: ev.date, produit: ev.produit, qualite: ev.qualite, prixKg: ev.prixKg });
        break;
      case 'avance_producteur':
        etat.avances.push({ id: ev.avanceId, producteurId: ev.producteurId, montant: ev.montant, motif: ev.motif, mode: ev.mode, ref: ev.ref || '', date: ev.date });
        break;
      case 'vente':
        etat.ventes.push({ id: ev.venteId, acheteur: ev.acheteur, produit: ev.produit, poidsKg: ev.poidsKg, prixKg: ev.prixKg,
          montant: Math.round(ev.poidsKg * ev.prixKg), mode: ev.mode, ref: ev.ref || '', date: ev.date });
        break;
      case 'objectif_fixe': etat.objectifs[ev.produit] = ev.kg; break;
      case 'campagne_ouverte': etat.campagnes.push({ nom: ev.nom, debut: ev.date }); etat.objectifs = {}; break;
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

export interface CompteProducteur {
  producteur: Producteur; kg: number; du: number; paye: number;
  /** Avances déjà faites, déduites du reste. */
  avance: number;
  /** du − payé − avances. Négatif : le producteur doit encore une avance à la coopérative. */
  reste: number;
  collectes: Collecte[]; paiements: Paiement[]; avances: Avance[];
}

/** Ce que la coopérative doit à chaque producteur : valeur des collectes moins les paiements. */
export function compteProducteur(e: EtatCoop, id: string): CompteProducteur | null {
  const producteur = e.producteurs.find((p) => p.id === id);
  if (!producteur) return null;
  const collectes = e.collectes.filter((c) => c.producteurId === id);
  const valides = collectes.filter((c) => !c.annulee);
  const paiements = e.paiements.filter((p) => p.producteurId === id);
  const du = valides.reduce((s, c) => s + c.montant, 0);
  const paye = paiements.reduce((s, p) => s + p.montant, 0);
  const avances = e.avances.filter((a) => a.producteurId === id);
  const avance = avances.reduce((s, a) => s + a.montant, 0);
  return { producteur, kg: valides.reduce((s, c) => s + c.poidsKg, 0), du, paye, avance, reste: du - paye - avance, collectes, paiements, avances };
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
  return { kg: cs.reduce((s, c) => s + c.kg, 0), du, paye, avances: cs.reduce((s, c) => s + c.avance, 0),
    reste: cs.reduce((s, c) => s + Math.max(0, c.reste), 0), producteursAPayer: cs.filter((c) => c.reste > 0).length };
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

/** Une référence Mobile Money déjà utilisée dans la coopérative (paiement, avance ou vente). */
function refCoopUtilisee(e: EtatCoop, ref: string): boolean {
  const k = cleRef(ref);
  if (!k) return false;
  return [...e.paiements, ...e.avances, ...e.ventes].some((x) => cleRef(x.ref) === k);
}

export function verifierPaiement(e: EtatCoop, producteurId: string, montant: number, mode: Mode, ref: string): string[] {
  const pb: string[] = [];
  const c = compteProducteur(e, producteurId);
  if (!c) pb.push('Producteur inconnu.');
  else if (montant > c.reste) pb.push(`La coopérative ne doit que ${fcfa(c.reste)} à ce producteur.`);
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  if ((mode === 'orange' || mode === 'moov') && !ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (ref.trim() && refCoopUtilisee(e, ref)) pb.push('Cette référence est déjà enregistrée.');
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
    c.avance ? `Paye: ${fcfa(c.paye)} - Avances: ${fcfa(c.avance)}` : `Paye: ${fcfa(c.paye)}`,
    c.reste >= 0 ? `Reste: ${fcfa(c.reste)}` : `Avance a rembourser: ${fcfa(-c.reste)}`,
  ].join('\n');
}

// ——— Lot C : stock, ventes, avances, prix, classement, villages, objectifs, campagnes ———

export interface Stock { produit: string; collecteKg: number; venduKg: number; stockKg: number; prixMoyenAchat: number }

/** Stock en magasin : pesées valides moins ventes. Prix moyen d'achat pondéré par le poids. */
export function stocks(e: EtatCoop): Stock[] {
  return e.produits.map((produit) => {
    const cs = collectesValides(e).filter((c) => c.produit === produit);
    const collecteKg = cs.reduce((s, c) => s + c.poidsKg, 0);
    const venduKg = e.ventes.filter((v) => v.produit === produit).reduce((s, v) => s + v.poidsKg, 0);
    return { produit, collecteKg, venduKg, stockKg: Math.round((collecteKg - venduKg) * 10) / 10,
      prixMoyenAchat: collecteKg ? Math.round(cs.reduce((s, c) => s + c.montant, 0) / collecteKg) : 0 };
  });
}

export interface LigneVente extends Vente { cout: number; marge: number }

/** Marge d'une vente : prix de vente moins prix moyen d'achat aux producteurs. */
export function ventesAvecMarge(e: EtatCoop): { lignes: LigneVente[]; total: number; marge: number } {
  const prix = new Map(stocks(e).map((s) => [s.produit, s.prixMoyenAchat]));
  const lignes = e.ventes.map((v) => {
    const cout = Math.round(v.poidsKg * (prix.get(v.produit) ?? 0));
    return { ...v, cout, marge: v.montant - cout };
  });
  return { lignes, total: lignes.reduce((s, l) => s + l.montant, 0), marge: lignes.reduce((s, l) => s + l.marge, 0) };
}

export interface SaisieVente { acheteur: string; produit: string; poidsKg: number; prixKg: number; mode: Mode; ref: string }

export function verifierVente(e: EtatCoop, s: SaisieVente): string[] {
  const pb: string[] = [];
  const stock = stocks(e).find((x) => x.produit === s.produit);
  if (!s.acheteur.trim()) pb.push("Indiquez l'acheteur.");
  if (!stock) pb.push('Choisissez un produit.');
  if (!(s.poidsKg > 0)) pb.push('Le poids doit être positif.');
  else if (stock && s.poidsKg > stock.stockKg) pb.push(`Il n'y a que ${kg(stock.stockKg)} de ${s.produit} en stock.`);
  if (!(s.prixKg > 0)) pb.push('Le prix au kg doit être positif.');
  if ((s.mode === 'orange' || s.mode === 'moov') && !s.ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (s.ref.trim() && refCoopUtilisee(e, s.ref)) pb.push('Cette référence est déjà enregistrée.');
  return pb;
}

export function verifierAvance(e: EtatCoop, producteurId: string, montant: number, motif: string, mode: Mode, ref: string): string[] {
  const pb: string[] = [];
  if (!e.producteurs.some((p) => p.id === producteurId)) pb.push('Producteur inconnu.');
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  if (!motif.trim()) pb.push("Indiquez l'objet de l'avance (engrais, semences…).");
  if ((mode === 'orange' || mode === 'moov') && !ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (ref.trim() && refCoopUtilisee(e, ref)) pb.push('Cette référence est déjà enregistrée.');
  return pb;
}

/** Évolution d'un prix : une valeur par changement, dans l'ordre. */
export function historiquePrix(e: EtatCoop, produit: string, qualite: Qualite): PrixDate[] {
  return e.historiquePrix.filter((p) => p.produit === produit && p.qualite === qualite);
}

/** Producteurs classés par kilos livrés. */
export function classementProducteurs(e: EtatCoop): CompteProducteur[] {
  return comptes(e).sort((a, b) => b.kg - a.kg || a.producteur.nom.localeCompare(b.producteur.nom));
}

export interface LigneVillage { village: string; producteurs: number; kg: number; montant: number; reste: number }

export function parVillage(e: EtatCoop): LigneVillage[] {
  const m = new Map<string, LigneVillage>();
  for (const c of comptes(e)) {
    const v = c.producteur.village.trim() || 'Sans village';
    const l = m.get(v) ?? { village: v, producteurs: 0, kg: 0, montant: 0, reste: 0 };
    l.producteurs++; l.kg += c.kg; l.montant += c.du; l.reste += Math.max(0, c.reste);
    m.set(v, l);
  }
  return [...m.values()].sort((a, b) => b.kg - a.kg);
}

/** Recherche d'un producteur par nom ou village, sans accents. */
export function chercherProducteurs(e: EtatCoop, q: string): Producteur[] {
  const t = sansAccent(q.trim());
  return t ? e.producteurs.filter((p) => sansAccent(p.nom).includes(t) || sansAccent(p.village).includes(t)) : e.producteurs;
}

export function campagneEnCours(e: EtatCoop): Campagne | null { return e.campagnes.at(-1) ?? null; }

export interface Progression { produit: string; objectif: number; collecte: number; pourcent: number }

/** Avancement vers les objectifs de la campagne en cours (ou depuis le début s'il n'y a pas de campagne). */
export function progressionObjectifs(e: EtatCoop): Progression[] {
  // Comparaison à l'heure près : une campagne ouverte en cours de journée ne compte pas les pesées faites avant.
  const depuis = campagneEnCours(e)?.debut ?? '';
  const valides = collectesValides(e).filter((c) => c.date >= depuis);
  return Object.entries(e.objectifs).filter(([, o]) => o > 0).map(([produit, objectif]) => {
    const collecte = valides.filter((c) => c.produit === produit).reduce((s, c) => s + c.poidsKg, 0);
    return { produit, objectif, collecte, pourcent: Math.min(100, Math.round((collecte / objectif) * 100)) };
  });
}

/** Bon de paiement à envoyer au producteur. */
export function texteBonPaiement(e: EtatCoop, paiementId: string): string {
  const p = e.paiements.find((x) => x.id === paiementId)!;
  const prod = e.producteurs.find((x) => x.id === p.producteurId)!;
  const c = compteProducteur(e, prod.id)!;
  return [
    `${e.nom} - BON DE PAIEMENT N° ${p.id.slice(-8).toUpperCase()}`,
    `${prod.nom} a recu ${fcfa(p.montant)} le ${dateFr(p.date)}`,
    `(${MODES[p.mode]}${p.ref ? ' ' + p.ref : ''})`,
    c.reste > 0 ? `Reste du par la cooperative: ${fcfa(c.reste)}` : 'Solde: tout est paye',
  ].join('\n');
}
