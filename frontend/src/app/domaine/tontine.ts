// Règles métier de la tontine. Aucune dépendance à Angular : testable seul.
//
// Principe de transparence : on ne modifie ni ne supprime jamais rien.
// Chaque action est un « événement » ajouté au journal. L'état du groupe
// est recalculé en relisant le journal. Une erreur se corrige par une annulation visible.

export type Frequence = 'hebdo' | 'quinzaine' | 'mensuel';
export type Mode = 'especes' | 'orange' | 'moov' | 'autre';

/**
 * Commission de la plateforme, fixée par l'administration pour chaque tontine.
 * - pourcentage : valeur en % du montant versé au bénéficiaire ;
 * - fixe : valeur en F CFA, par tour versé ou par cotisation reçue.
 * Elle est prélevée au moment du versement et apparaît dans l'historique, visible de tous.
 */
export interface RegleCommission { mode: 'aucune' | 'pourcentage' | 'fixe'; valeur: number; base: 'tour' | 'cotisation'; par?: string; motif?: string }
export const SANS_COMMISSION: RegleCommission = { mode: 'aucune', valeur: 0, base: 'tour' };

export const FREQUENCES: Record<Frequence, { label: string; jours?: number; mois?: number }> = {
  hebdo: { label: 'Chaque semaine', jours: 7 },
  quinzaine: { label: 'Toutes les 2 semaines', jours: 14 },
  mensuel: { label: 'Chaque mois', mois: 1 },
};

export const MODES: Record<Mode, string> = {
  especes: 'Espèces',
  orange: 'Orange Money',
  moov: 'Moov Money',
  autre: 'Autre',
};

interface Base { id: string; date: string }
export type Evenement = Base & (
  | { type: 'groupe_cree'; nom: string; montant: number; frequence: Frequence; debut: string; genre?: 'tontine' }
  | { type: 'groupe_cree'; nom: string; genre: 'cooperative'; produits: string[]; montant?: undefined; frequence?: undefined; debut?: undefined }
  | { type: 'groupe_cree'; nom: string; genre: 'epargne'; valeurPart: number; partsMax: number; fondsSocial: number; tauxPret: number; montant?: undefined; frequence?: undefined; debut?: undefined }
  | { type: 'membre_ajoute'; membreId: string; nom: string; tel: string; village?: string }
  | { type: 'ordre_modifie'; ordre: string[] }
  | { type: 'cotisation'; cotisationId: string; membreId: string; tour: number; montant: number; mode: Mode; ref: string }
  | { type: 'cotisation_annulee'; cotisationId: string; motif: string }
  | { type: 'tour_verse'; tour: number; montant: number; mode: Mode; ref: string; commission?: number }
  | ({ type: 'commission_fixee' } & RegleCommission)
  | { type: 'tresorier_change'; nom: string; par?: string }
  | { type: 'reglement_fixe'; delaiGraceJours: number; penalite: number; texte: string }
  | { type: 'penalite_payee'; penaliteId: string; membreId: string; montant: number; mode: Mode; ref: string }
  | { type: 'pret_accorde'; pretId: string; membreId: string; montant: number; taux: number; echeance: string; mode: Mode; ref: string }
  | { type: 'remboursement'; remboursementId: string; pretId: string; montant: number; mode: Mode; ref: string }
  | { type: 'caisse_mouvement'; mouvementId: string; sens: 'entree' | 'sortie'; montant: number; motif: string }
  // Coopérative agricole
  | { type: 'prix_fixe'; produit: string; qualite: Qualite; prixKg: number }
  | { type: 'collecte'; collecteId: string; producteurId: string; produit: string; qualite: Qualite; poidsKg: number; prixKg: number }
  | { type: 'collecte_annulee'; collecteId: string; motif: string }
  | { type: 'paiement_producteur'; paiementId: string; producteurId: string; montant: number; mode: Mode; ref: string }
  // Réunions (tous les groupes)
  | { type: 'reunion'; reunionId: string; jour: string; presents: string[]; notes: string }
  // Groupe d'épargne (AVEC)
  | { type: 'achat_parts'; achatId: string; membreId: string; parts: number; reunionId?: string }
  | { type: 'fonds_social'; versementId: string; membreId: string; montant: number; reunionId?: string }
  | { type: 'aide_sociale'; aideId: string; membreId: string; montant: number; motif: string }
  | { type: 'amende'; amendeId: string; membreId: string; montant: number; motif: string }
  // Contrôle de caisse : argent compté devant témoins comparé à ce que dit l'application
  | { type: 'controle_caisse'; controleId: string; compte: number; attendu: number; notes: string }
  | { type: 'partage'; partageId: string; montants: Record<string, number>; total: number }
);
export type Qualite = 'A' | 'B' | 'C';

/** Règles décidées par le groupe. La pénalité s'applique aux tours dont la date est postérieure au règlement. */
export interface Reglement { delaiGraceJours: number; penalite: number; texte: string; depuis: string }
export const SANS_REGLEMENT: Reglement = { delaiGraceJours: 0, penalite: 0, texte: '', depuis: '9999-12-31' };

export interface Pret {
  id: string; membreId: string; montant: number; taux: number; echeance: string; date: string;
  /** Montant à rembourser : capital + intérêt simple (taux en %). */
  du: number; rembourse: number; reste: number;
}
export interface MouvementCaisse { date: string; sens: 'entree' | 'sortie'; montant: number; motif: string }
type SansBase<T> = T extends unknown ? Omit<T, 'id' | 'date'> : never;
export type NouvelEvenement = SansBase<Evenement>;

export interface Groupe { nom: string; montant: number; frequence: Frequence; debut: string; creeLe: string }
export interface Membre { id: string; nom: string; tel: string }
export interface Cotisation {
  id: string; membreId: string; tour: number; montant: number; mode: Mode; ref: string; date: string;
  annulee: { motif: string; date: string } | null;
}
export interface Versement { tour: number; montant: number; commission: number; net: number; mode: Mode; ref: string; date: string }
export interface Etat {
  groupe: Groupe | null; membres: Membre[]; cotisations: Cotisation[]; versements: Versement[]; commission: RegleCommission;
  reglement: Reglement; penalitesPayees: { id: string; membreId: string; montant: number; date: string; mode: Mode; ref: string }[];
  prets: Pret[]; caisse: MouvementCaisse[]; erreurs: string[];
}
export interface Tour {
  numero: number; date: string; beneficiaire: Membre; pot: number; collecte: number; manquants: Membre[]; versement: Versement | null;
  /** Commission qui serait prélevée si le tour était versé maintenant (règle en vigueur). */
  commissionPrevue: number;
}

/** Montant de la commission pour un versement : jamais plus que la somme collectée. */
export function calculerCommission(regle: RegleCommission, collecte: number, nbCotisations: number): number {
  let c = 0;
  if (regle.mode === 'pourcentage') c = Math.round((collecte * regle.valeur) / 100);
  else if (regle.mode === 'fixe') c = regle.base === 'cotisation' ? regle.valeur * nbCotisations : regle.valeur;
  return Math.max(0, Math.min(collecte, c));
}

export function texteCommission(r: RegleCommission): string {
  if (r.mode === 'aucune') return 'Aucune commission';
  if (r.mode === 'pourcentage') return `${r.valeur} % du montant versé`;
  return `${fcfa(r.valeur)} ${r.base === 'cotisation' ? 'par cotisation' : 'par tour versé'}`;
}

export function nouvelId(prefixe: string): string {
  return prefixe + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function evenement(e: NouvelEvenement, date = new Date()): Evenement {
  return { id: nouvelId('ev'), date: date.toISOString(), ...e } as Evenement;
}

export function etatGroupe(journal: readonly Evenement[]): Etat {
  const etat: Etat = { groupe: null, membres: [], cotisations: [], versements: [], commission: SANS_COMMISSION,
    reglement: SANS_REGLEMENT, penalitesPayees: [], prets: [], caisse: [], erreurs: [] };
  for (const ev of journal) {
    switch (ev.type) {
      case 'groupe_cree':
        if (ev.genre === 'cooperative' || ev.genre === 'epargne') break; // lu par etatCooperative / etatEpargne
        etat.groupe = { nom: ev.nom, montant: ev.montant, frequence: ev.frequence, debut: ev.debut, creeLe: ev.date };
        break;
      case 'prix_fixe': case 'collecte': case 'collecte_annulee': case 'paiement_producteur':
      case 'reunion': case 'achat_parts': case 'fonds_social': case 'aide_sociale': case 'amende': case 'partage':
      case 'controle_caisse':
        break;
      case 'membre_ajoute':
        etat.membres.push({ id: ev.membreId, nom: ev.nom, tel: ev.tel || '' });
        break;
      case 'ordre_modifie': {
        const parId = new Map(etat.membres.map((m) => [m.id, m]));
        const ordre = ev.ordre.map((id) => parId.get(id)).filter((m): m is Membre => !!m);
        if (ordre.length === etat.membres.length) etat.membres = ordre;
        else etat.erreurs.push(`Ordre ignoré (${ev.id}) : liste de membres incomplète.`);
        break;
      }
      case 'cotisation':
        etat.cotisations.push({
          id: ev.cotisationId, membreId: ev.membreId, tour: ev.tour, montant: ev.montant,
          mode: ev.mode, ref: ev.ref || '', date: ev.date, annulee: null,
        });
        break;
      case 'cotisation_annulee': {
        const c = etat.cotisations.find((x) => x.id === ev.cotisationId);
        if (c && !c.annulee) c.annulee = { motif: ev.motif, date: ev.date };
        else etat.erreurs.push(`Annulation ignorée (${ev.id}).`);
        break;
      }
      case 'tour_verse': {
        const commission = ev.commission ?? 0;
        etat.versements.push({ tour: ev.tour, montant: ev.montant, commission, net: ev.montant - commission, mode: ev.mode, ref: ev.ref || '', date: ev.date });
        break;
      }
      case 'commission_fixee':
        etat.commission = { mode: ev.mode, valeur: ev.valeur, base: ev.base, par: ev.par, motif: ev.motif };
        break;
      case 'tresorier_change':
        break;
      case 'reglement_fixe':
        etat.reglement = { delaiGraceJours: ev.delaiGraceJours, penalite: ev.penalite, texte: ev.texte,
          depuis: etat.reglement.depuis !== SANS_REGLEMENT.depuis && etat.reglement.penalite > 0 ? etat.reglement.depuis : ev.date.slice(0, 10) };
        break;
      case 'penalite_payee':
        etat.penalitesPayees.push({ id: ev.penaliteId, membreId: ev.membreId, montant: ev.montant, date: ev.date, mode: ev.mode, ref: ev.ref || '' });
        etat.caisse.push({ date: ev.date, sens: 'entree', montant: ev.montant, motif: `Pénalité de ${nomDe(etat, ev.membreId)}` });
        break;
      case 'pret_accorde': {
        const du = Math.round(ev.montant * (1 + ev.taux / 100));
        etat.prets.push({ id: ev.pretId, membreId: ev.membreId, montant: ev.montant, taux: ev.taux, echeance: ev.echeance, date: ev.date, du, rembourse: 0, reste: du });
        etat.caisse.push({ date: ev.date, sens: 'sortie', montant: ev.montant, motif: `Prêt à ${nomDe(etat, ev.membreId)}` });
        break;
      }
      case 'remboursement': {
        const p = etat.prets.find((x) => x.id === ev.pretId);
        if (!p) { etat.erreurs.push(`Remboursement ignoré (${ev.id}) : prêt inconnu.`); break; }
        p.rembourse += ev.montant;
        p.reste = Math.max(0, p.du - p.rembourse);
        etat.caisse.push({ date: ev.date, sens: 'entree', montant: ev.montant, motif: `Remboursement de ${nomDe(etat, p.membreId)}` });
        break;
      }
      case 'caisse_mouvement':
        etat.caisse.push({ date: ev.date, sens: ev.sens, montant: ev.montant, motif: ev.motif });
        break;
      default:
        etat.erreurs.push(`Événement inconnu : ${(ev as Evenement).type}`);
    }
  }
  return etat;
}

function nomDe(etat: Etat, id: string) { return etat.membres.find((m) => m.id === id)?.nom ?? '?'; }

export function ajouterPeriode(dateIso: string, frequence: Frequence, n: number): string {
  const [a, m, j] = dateIso.split('-').map(Number);
  const f = FREQUENCES[frequence];
  let d: Date;
  if (f.mois) {
    // Garde le même jour du mois ; si le mois est plus court, prend le dernier jour.
    const mois = m - 1 + n * f.mois;
    const dernierJour = new Date(Date.UTC(a, mois + 1, 0)).getUTCDate();
    d = new Date(Date.UTC(a, mois, Math.min(j, dernierJour)));
  } else {
    d = new Date(Date.UTC(a, m - 1, j + n * (f.jours ?? 0)));
  }
  return d.toISOString().slice(0, 10);
}

export function cotisationsValides(etat: Etat): Cotisation[] {
  return etat.cotisations.filter((c) => !c.annulee);
}

/** Un tour par membre, dans l'ordre de la liste. Tours numérotés à partir de 1. */
export function calendrier(etat: Etat): Tour[] {
  const { groupe, membres } = etat;
  if (!groupe) return [];
  const pot = groupe.montant * membres.length;
  const valides = cotisationsValides(etat);
  return membres.map((m, i) => {
    const numero = i + 1;
    const payes = valides.filter((c) => c.tour === numero);
    const ontPaye = new Set(payes.map((c) => c.membreId));
    return {
      numero,
      date: ajouterPeriode(groupe.debut, groupe.frequence, i),
      beneficiaire: m,
      pot,
      collecte: payes.reduce((s, c) => s + c.montant, 0),
      manquants: membres.filter((x) => !ontPaye.has(x.id)),
      versement: etat.versements.find((v) => v.tour === numero) ?? null,
      commissionPrevue: calculerCommission(etat.commission, payes.reduce((s, c) => s + c.montant, 0), payes.length),
    };
  });
}

export function ajouterJours(dateIso: string, n: number): string {
  const [a, m, j] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

export const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Le tour en cours est le dernier dont la date est passée (ou le premier si rien n'a commencé). */
export function tourEnCours(etat: Etat, jour = aujourdhui()): Tour | null {
  const cal = calendrier(etat);
  if (!cal.length) return null;
  let courant = cal[0];
  for (const t of cal) if (t.date <= jour) courant = t;
  return courant;
}

export interface Releve {
  membre: Membre; totalVerse: number; attendu: number; toursEnRetard: number[];
  sonTour: Tour | undefined; recu: Versement | null; cotisations: Cotisation[]; annulees: Cotisation[];
}

export function releveMembre(etat: Etat, membreId: string, jour = aujourdhui()): Releve | null {
  const membre = etat.membres.find((m) => m.id === membreId);
  if (!membre || !etat.groupe) return null;
  const cal = calendrier(etat);
  const toursEchus = cal.filter((t) => t.date <= jour).map((t) => t.numero);
  const siennes = cotisationsValides(etat).filter((c) => c.membreId === membreId);
  const toursPayes = new Set(siennes.map((c) => c.tour));
  const sonTour = cal.find((t) => t.beneficiaire.id === membreId);
  return {
    membre,
    totalVerse: siennes.reduce((s, c) => s + c.montant, 0),
    attendu: toursEchus.length * etat.groupe.montant,
    toursEnRetard: toursEchus.filter((n) => !toursPayes.has(n)),
    sonTour,
    recu: sonTour?.versement ?? null,
    cotisations: siennes,
    annulees: etat.cotisations.filter((c) => c.membreId === membreId && c.annulee),
  };
}

export function fcfa(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
}

export function kg(n: number): string {
  return (Math.round(n * 10) / 10).toString().replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' kg';
}

export function dateFr(iso: string): string {
  const [a, m, j] = iso.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

/** Texte court pour SMS : pas d'accents superflus ni d'emoji. */
export function texteReleve(etat: Etat, r: Releve, lien?: string): string {
  const lignes = [
    `${etat.groupe!.nom} - ${r.membre.nom}`,
    `Verse: ${fcfa(r.totalVerse)} / attendu ${fcfa(r.attendu)}`,
    r.toursEnRetard.length ? `Retard: tour ${r.toursEnRetard.join(', ')}` : 'A jour',
  ];
  if (r.sonTour) lignes.push(`Votre tour: n°${r.sonTour.numero} le ${dateFr(r.sonTour.date)} (${fcfa(r.sonTour.pot)})`);
  if (lien) lignes.push(`Comptes: ${lien}`);
  return lignes.join('\n');
}

export interface SaisieCotisation { membreId: string; tour: number; montant: number; mode: Mode; ref: string }

/** Contrôles avant d'enregistrer une cotisation. Renvoie une liste de messages (vide = OK). */
export function verifierCotisation(etat: Etat, s: SaisieCotisation): string[] {
  const pb: string[] = [];
  const valides = cotisationsValides(etat);
  if (!etat.membres.some((m) => m.id === s.membreId)) pb.push('Choisissez un membre.');
  if (!(s.tour >= 1 && s.tour <= etat.membres.length)) pb.push('Tour invalide.');
  if (!(s.montant > 0)) pb.push('Le montant doit être positif.');
  if (!MODES[s.mode]) pb.push('Choisissez un mode de paiement.');
  if ((s.mode === 'orange' || s.mode === 'moov') && !s.ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (s.ref && valides.some((c) => c.ref && c.ref.trim().toUpperCase() === s.ref.trim().toUpperCase()))
    pb.push('Cette référence Mobile Money est déjà enregistrée.');
  if (valides.some((c) => c.membreId === s.membreId && c.tour === s.tour)) pb.push('Ce membre a déjà cotisé pour ce tour.');
  return pb;
}

/** Libellé lisible d'un événement, pour l'historique. */
export function libelle(e: Evenement, nomMembre: (id: string) => string): string {
  switch (e.type) {
    case 'groupe_cree':
      if (e.genre === 'cooperative') return `Coopérative créée : ${e.produits.join(', ')}`;
      if (e.genre === 'epargne') return `Groupe d'épargne créé : part à ${fcfa(e.valeurPart)}, ${e.partsMax} parts au plus par réunion, fonds social ${fcfa(e.fondsSocial)}`;
      return `Tontine créée : ${fcfa(e.montant)}, ${FREQUENCES[e.frequence].label.toLowerCase()}`;
    case 'reunion': return `Réunion du ${dateFr(e.jour)} : ${e.presents.length} présent(s)${e.notes ? ' · ' + e.notes : ''}`;
    case 'achat_parts': return `${nomMembre(e.membreId)} achète ${e.parts} part(s)`;
    case 'fonds_social': return `Fonds social : ${nomMembre(e.membreId)} verse ${fcfa(e.montant)}`;
    case 'aide_sociale': return `Aide du fonds social à ${nomMembre(e.membreId)} : ${fcfa(e.montant)} (${e.motif})`;
    case 'amende': return `Amende de ${nomMembre(e.membreId)} : ${fcfa(e.montant)} (${e.motif})`;
    case 'partage': return `Partage de fin de cycle : ${fcfa(e.total)} redistribués`;
    case 'controle_caisse': { const d = e.compte - e.attendu;
      return `Contrôle de caisse : ${fcfa(e.compte)} comptés pour ${fcfa(e.attendu)} attendus · ${d === 0 ? 'juste ✅' : (d > 0 ? 'surplus de ' : 'manque de ') + fcfa(Math.abs(d))}${e.notes ? ' · ' + e.notes : ''}`; }
    case 'membre_ajoute': return `Membre ajouté : ${e.nom}${e.village ? ' (' + e.village + ')' : ''}`;
    case 'ordre_modifie': return 'Ordre des tours modifié';
    case 'cotisation': return `Cotisation de ${nomMembre(e.membreId)} : ${fcfa(e.montant)} pour le tour ${e.tour} (${MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`;
    case 'cotisation_annulee': return `Cotisation annulée. Motif : ${e.motif}`;
    case 'tour_verse': return `Tour ${e.tour} versé : ${fcfa(e.montant - (e.commission ?? 0))}${e.commission ? ` (collecte ${fcfa(e.montant)} − commission ${fcfa(e.commission)})` : ''} · ${MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''}`;
    case 'commission_fixee': return `Commission fixée par ${e.par ?? 'la plateforme'} : ${texteCommission(e).toLowerCase()}${e.motif ? ` (${e.motif})` : ''}`;
    case 'tresorier_change': return `Nouveau trésorier : ${e.nom}`;
    case 'reglement_fixe': return `Règlement : ${e.penalite ? `pénalité de ${fcfa(e.penalite)} par retard après ${e.delaiGraceJours} jour(s) de grâce` : 'pas de pénalité de retard'}${e.texte ? ' · ' + e.texte : ''}`;
    case 'penalite_payee': return `Pénalité payée par ${nomMembre(e.membreId)} : ${fcfa(e.montant)} (${MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`;
    case 'pret_accorde': return `Prêt à ${nomMembre(e.membreId)} : ${fcfa(e.montant)}${e.taux ? ` à ${e.taux} %` : ' sans intérêt'}, à rembourser avant le ${dateFr(e.echeance)}`;
    case 'remboursement': return `Remboursement de prêt : ${fcfa(e.montant)} (${MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`;
    case 'prix_fixe': return `Prix fixé : ${e.produit} qualité ${e.qualite} à ${fcfa(e.prixKg)} le kg`;
    case 'collecte': return `Collecte de ${nomMembre(e.producteurId)} : ${kg(e.poidsKg)} de ${e.produit} (qualité ${e.qualite}) à ${fcfa(e.prixKg)}/kg = ${fcfa(Math.round(e.poidsKg * e.prixKg))}`;
    case 'collecte_annulee': return `Collecte annulée. Motif : ${e.motif}`;
    case 'paiement_producteur': return `Paiement à ${nomMembre(e.producteurId)} : ${fcfa(e.montant)} (${MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`;
    case 'caisse_mouvement': return `Caisse : ${e.sens === 'entree' ? 'entrée' : 'sortie'} de ${fcfa(e.montant)} · ${e.motif}`;
  }
}
