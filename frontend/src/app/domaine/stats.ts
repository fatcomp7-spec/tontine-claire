// Statistiques et documents d'une tontine. Aucune dépendance à Angular : testable seul.
import { membresEnRetard, penalitesMembre, soldeCaisse } from './regles';
import {
  Etat, MODES, Membre, ajouterJours, ajouterPeriode, aujourdhui, calendrier, cotisationsValides, dateFr, fcfa, nomMembre,
} from './tontine';

export interface LigneClassement {
  membre: Membre; aTemps: number; enRetard: number; impayes: number;
  /** Part des tours échus payés à temps, en % (100 si aucun tour échu). */
  ponctualite: number;
}
export interface Statistiques {
  totalCollecte: number; totalAttenduEchu: number;
  /** Cotisations des tours échus payées à temps (date du tour + délai de grâce), en %. */
  tauxPonctualite: number;
  parTour: { numero: number; date: string; collecte: number; pot: number; verse: boolean }[];
  classement: LigneClassement[];
  toursVerses: number; toursRestants: number;
  finCycle: string | null;
  /** Ce qu'il reste à collecter jusqu'à la fin du cycle. */
  resteACollecter: number;
  totalCommissions: number;
}

export function statistiques(etat: Etat, jour = aujourdhui()): Statistiques {
  const cal = calendrier(etat);
  const valides = cotisationsValides(etat);
  const grace = etat.reglement.delaiGraceJours;
  const echus = cal.filter((t) => t.date <= jour);
  const classement = etat.membres.map((membre) => {
    let aTemps = 0, enRetard = 0, impayes = 0;
    for (const t of echus) {
      const c = valides.find((x) => x.membreId === membre.id && x.tour === t.numero);
      if (!c) impayes++;
      else if (c.date.slice(0, 10) <= ajouterJours(t.date, grace)) aTemps++;
      else enRetard++;
    }
    const n = aTemps + enRetard + impayes;
    return { membre, aTemps, enRetard, impayes, ponctualite: n ? Math.round((aTemps / n) * 100) : 100 };
  }).sort((a, b) => b.ponctualite - a.ponctualite || a.impayes - b.impayes || a.membre.nom.localeCompare(b.membre.nom));
  const attendus = echus.length * etat.membres.length;
  const aTemps = classement.reduce((s, l) => s + l.aTemps, 0);
  const totalCollecte = valides.reduce((s, c) => s + c.montant, 0);
  const montant = etat.groupe?.montant ?? 0;
  return {
    totalCollecte,
    totalAttenduEchu: attendus * montant,
    tauxPonctualite: attendus ? Math.round((aTemps / attendus) * 100) : 100,
    parTour: cal.map((t) => ({ numero: t.numero, date: t.date, collecte: t.collecte, pot: t.pot, verse: !!t.versement })),
    classement,
    toursVerses: etat.versements.length,
    toursRestants: cal.length - etat.versements.length,
    finCycle: cal.at(-1)?.date ?? null,
    resteACollecter: Math.max(0, montant * etat.membres.length * cal.length - totalCollecte),
    totalCommissions: etat.versements.reduce((s, v) => s + v.commission, 0),
  };
}

/** Fichier CSV pour Excel (séparateur « ; », virgule décimale, BOM pour les accents). */
export function csvJournal(etat: Etat): string {
  const nom = nomMembre(etat);
  const champ = (v: string | number) => {
    const brut = String(v);
    // Un texte qui commence par =, +, - ou @ peut être exécuté comme formule par Excel : on le neutralise.
    const t = typeof v === 'string' && /^[=+\-@\t\r]/.test(brut) ? "'" + brut : brut;
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lignes: (string | number)[][] = [['Date', 'Opération', 'Membre', 'Tour', 'Montant (F CFA)', 'Mode', 'Référence', 'Note', 'Statut']];
  for (const c of etat.cotisations)
    lignes.push([dateFr(c.date), 'Cotisation', nom(c.membreId), c.tour, c.montant, MODES[c.mode], c.ref, c.note ?? '', c.annulee ? `Annulée : ${c.annulee.motif}` : 'Valide']);
  const cal = calendrier(etat);
  for (const v of etat.versements)
    lignes.push([dateFr(v.date), 'Tour versé', cal[v.tour - 1]?.beneficiaire.nom ?? '', v.tour, v.net, MODES[v.mode], v.ref, v.commission ? `Commission ${v.commission}` : '', 'Valide']);
  for (const p of etat.penalitesPayees)
    lignes.push([dateFr(p.date), 'Pénalité', nom(p.membreId), '', p.montant, MODES[p.mode], p.ref, '', 'Valide']);
  for (const m of etat.caisse.filter((x) => !x.motif.startsWith('Pénalité')))
    lignes.push([dateFr(m.date), m.sens === 'entree' ? 'Caisse : entrée' : 'Caisse : sortie', '', '', m.montant, '', '', m.motif, 'Valide']);
  const tri = (l: (string | number)[]) => String(l[0]).split('/').reverse().join('');
  const [entete, ...corps] = lignes;
  corps.sort((a, b) => tri(a).localeCompare(tri(b)));
  return '﻿' + [entete, ...corps].map((l) => l.map(champ).join(';')).join('\r\n') + '\r\n';
}

export interface ReleveAnnuel {
  membre: Membre; annee: number; cotisations: { date: string; tour: number; montant: number; mode: string }[];
  total: number; penalites: number; recu: number;
}

/** Ce qu'un membre a versé et reçu pendant une année civile. */
export function releveAnnuel(etat: Etat, membreId: string, annee: number): ReleveAnnuel | null {
  const membre = etat.membres.find((m) => m.id === membreId);
  if (!membre) return null;
  const dans = (d: string) => d.startsWith(String(annee));
  const cotisations = cotisationsValides(etat).filter((c) => c.membreId === membreId && dans(c.date))
    .map((c) => ({ date: c.date, tour: c.tour, montant: c.montant, mode: MODES[c.mode] }));
  const cal = calendrier(etat);
  const sonTour = cal.find((t) => t.beneficiaire.id === membreId);
  const recu = sonTour?.versement && dans(sonTour.versement.date) ? sonTour.versement.net : 0;
  return {
    membre, annee, cotisations, total: cotisations.reduce((s, c) => s + c.montant, 0),
    penalites: etat.penalitesPayees.filter((p) => p.membreId === membreId && dans(p.date)).reduce((s, p) => s + p.montant, 0),
    recu,
  };
}

/** Texte de l'attestation de versement d'un tour (à partager ou imprimer). */
export function texteAttestation(etat: Etat, tour: number): string | null {
  const t = calendrier(etat).find((x) => x.numero === tour);
  if (!t?.versement || !etat.groupe) return null;
  const v = t.versement;
  return [
    `${etat.groupe.nom} - ATTESTATION DE VERSEMENT`,
    `${t.beneficiaire.nom} a recu ${fcfa(v.net)} pour le tour ${tour}`,
    `le ${dateFr(v.date)} (${MODES[v.mode]}${v.ref ? ' ' + v.ref : ''})`,
    v.commission ? `Collecte ${fcfa(v.montant)}, commission ${fcfa(v.commission)}` : `Collecte ${fcfa(v.montant)}`,
  ].join('\n');
}

export interface LigneBilan { membre: Membre; verse: number; recu: number; solde: number; penalitesDues: number }
export interface Bilan {
  termine: boolean; lignes: LigneBilan[]; totalVerse: number; totalRecu: number; totalCommissions: number; soldeCaisse: number;
  /** Date du premier tour du cycle suivant (même rythme). */
  debutSuivant: string | null;
}

/** Bilan du cycle : pour chacun, ce qu'il a versé et ce qu'il a reçu. */
export function bilanCycle(etat: Etat, jour = aujourdhui()): Bilan {
  const valides = cotisationsValides(etat);
  const cal = calendrier(etat);
  const lignes = etat.membres.map((membre) => {
    const verse = valides.filter((c) => c.membreId === membre.id).reduce((s, c) => s + c.montant, 0);
    const recu = cal.find((t) => t.beneficiaire.id === membre.id)?.versement?.net ?? 0;
    return { membre, verse, recu, solde: recu - verse, penalitesDues: penalitesMembre(etat, membre.id, jour).reste };
  });
  const g = etat.groupe;
  return {
    termine: cal.length > 0 && cal.every((t) => t.versement),
    lignes,
    totalVerse: lignes.reduce((s, l) => s + l.verse, 0),
    totalRecu: lignes.reduce((s, l) => s + l.recu, 0),
    totalCommissions: etat.versements.reduce((s, v) => s + v.commission, 0),
    soldeCaisse: soldeCaisse(etat),
    debutSuivant: g && cal.length ? ajouterPeriode(g.debut, g.frequence, cal.length) : null,
  };
}

export interface ResumeGroupes {
  tontines: number; cooperatives: number; epargnes: number; membres: number; collecteMois: number; retards: number;
}

/** Résumé de tous les groupes du téléphone, pour l'accueil. */
export function resumeGroupes(tontines: Etat[], nbCooperatives: number, jour = aujourdhui(), nbEpargnes = 0): ResumeGroupes {
  const mois = jour.slice(0, 7);
  return {
    tontines: tontines.length,
    cooperatives: nbCooperatives,
    epargnes: nbEpargnes,
    membres: tontines.reduce((s, e) => s + e.membres.length, 0),
    collecteMois: tontines.reduce((s, e) => s + cotisationsValides(e).filter((c) => c.date.startsWith(mois)).reduce((t, c) => t + c.montant, 0), 0),
    retards: tontines.reduce((s, e) => s + membresEnRetard(e, jour).length, 0),
  };
}
