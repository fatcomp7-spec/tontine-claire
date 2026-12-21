// Pénalités de retard, prêts internes et caisse du groupe : calculés à partir de l'état.
import { Etat, Membre, Mode, Pret, ajouterJours, aujourdhui, calendrier, cotisationsValides, dateFr, fcfa } from './tontine';

export interface Retard {
  tour: number; dateTour: string; dateLimite: string;
  /** « impaye » : toujours pas payé ; « tardif » : payé après la date limite. */
  nature: 'impaye' | 'tardif';
}

/** Tours pour lesquels le membre est en retard au regard du règlement (date du tour + délai de grâce). */
export function retardsMembre(etat: Etat, membreId: string, jour = aujourdhui()): Retard[] {
  const r = etat.reglement;
  const siennes = cotisationsValides(etat).filter((c) => c.membreId === membreId);
  const res: Retard[] = [];
  for (const t of calendrier(etat)) {
    const limite = ajouterJours(t.date, r.delaiGraceJours);
    if (limite >= jour) continue; // pas encore en retard
    const c = siennes.find((x) => x.tour === t.numero);
    if (!c) res.push({ tour: t.numero, dateTour: t.date, dateLimite: limite, nature: 'impaye' });
    else if (c.date.slice(0, 10) > limite) res.push({ tour: t.numero, dateTour: t.date, dateLimite: limite, nature: 'tardif' });
  }
  return res;
}

export interface SituationPenalites { retards: Retard[]; nbPenalisables: number; due: number; payee: number; reste: number }

/** Pénalités : une par tour en retard, pour les tours postérieurs au règlement. */
export function penalitesMembre(etat: Etat, membreId: string, jour = aujourdhui()): SituationPenalites {
  const retards = retardsMembre(etat, membreId, jour);
  const r = etat.reglement;
  const nbPenalisables = r.penalite > 0 ? retards.filter((x) => x.dateTour >= r.depuis).length : 0;
  const due = nbPenalisables * r.penalite;
  const payee = etat.penalitesPayees.filter((p) => p.membreId === membreId).reduce((s, p) => s + p.montant, 0);
  return { retards, nbPenalisables, due, payee, reste: Math.max(0, due - payee) };
}

export interface LigneRetard { membre: Membre; impayes: number[]; penalites: SituationPenalites; pretsEnRetard: Pret[] }

/** Tous les membres qui ont quelque chose à régler : cotisation, pénalité ou prêt échu. */
export function membresEnRetard(etat: Etat, jour = aujourdhui()): LigneRetard[] {
  return etat.membres
    .map((membre) => {
      const penalites = penalitesMembre(etat, membre.id, jour);
      return {
        membre,
        impayes: penalites.retards.filter((x) => x.nature === 'impaye').map((x) => x.tour),
        penalites,
        pretsEnRetard: pretsEnRetard(etat, jour).filter((p) => p.membreId === membre.id),
      };
    })
    .filter((l) => l.impayes.length || l.penalites.reste || l.pretsEnRetard.length);
}

export function pretsEnCours(etat: Etat): Pret[] { return etat.prets.filter((p) => p.reste > 0); }
export function pretsEnRetard(etat: Etat, jour = aujourdhui()): Pret[] { return pretsEnCours(etat).filter((p) => p.echeance < jour); }

export function soldeCaisse(etat: Etat): number {
  return etat.caisse.reduce((s, m) => s + (m.sens === 'entree' ? m.montant : -m.montant), 0);
}

/** Message de rappel court et poli, pour SMS ou WhatsApp. */
export function texteRappel(etat: Etat, l: LigneRetard): string {
  const g = etat.groupe!;
  const lignes = [`${g.nom} - Rappel pour ${l.membre.nom}`];
  if (l.impayes.length) lignes.push(`Cotisation non recue: tour ${l.impayes.join(', ')} (${fcfa(l.impayes.length * g.montant)})`);
  if (l.penalites.reste) lignes.push(`Penalites de retard: ${fcfa(l.penalites.reste)}`);
  for (const p of l.pretsEnRetard) lignes.push(`Pret: reste ${fcfa(p.reste)}, echeance ${dateFr(p.echeance)} depassee`);
  lignes.push('Merci de regulariser aupres du tresorier.');
  return lignes.join('\n');
}

/** Reçu de cotisation à envoyer au membre. */
export function texteRecu(etat: Etat, cotisationId: string): string {
  const c = etat.cotisations.find((x) => x.id === cotisationId)!;
  const m = etat.membres.find((x) => x.id === c.membreId)!;
  const modes: Record<string, string> = { especes: 'especes', orange: 'Orange Money', moov: 'Moov Money', autre: 'autre' };
  // Plusieurs tours payés ensemble : un seul reçu pour le lot.
  const lot = c.lot ? etat.cotisations.filter((x) => x.lot === c.lot && !x.annulee) : [c];
  const total = lot.reduce((t, x) => t + x.montant, 0);
  return [
    `${etat.groupe!.nom} - RECU`,
    lot.length > 1 ? `${m.nom} a verse ${fcfa(total)} pour les tours ${lot.map((x) => x.tour).join(', ')}`
      : `${m.nom} a verse ${fcfa(c.montant)} pour le tour ${c.tour}`,
    `le ${dateFr(c.date)} (${modes[c.mode]}${c.ref ? ' ' + c.ref : ''})`,
    `N° ${c.id.slice(-8).toUpperCase()} (verifiable avec le lien du groupe)`,
  ].join('\n');
}

/** Contrôles avant d'enregistrer le remboursement d'un prêt. */
export function verifierRemboursement(etat: Etat, pretId: string, montant: number, mode: Mode = 'especes', ref = ''): string[] {
  const pb: string[] = [];
  const p = etat.prets.find((x) => x.id === pretId);
  if (!p) pb.push('Prêt introuvable.');
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  else if (p && montant > p.reste) pb.push(`Le reste à rembourser est de ${fcfa(p.reste)}.`);
  if ((mode === 'orange' || mode === 'moov') && !ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  return pb;
}

/** Contrôles avant d'encaisser une pénalité de retard. */
export function verifierEncaissementPenalite(montant: number, reste: number, mode: Mode, ref: string): string[] {
  const pb: string[] = [];
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  else if (montant > reste) pb.push(`Le membre ne doit que ${fcfa(reste)} de pénalités.`);
  if ((mode === 'orange' || mode === 'moov') && !ref.trim()) pb.push('Saisissez la référence de la transaction Mobile Money.');
  return pb;
}

export function verifierPret(etat: Etat, s: { membreId: string; montant: number; taux: number; echeance: string }, jour = aujourdhui()): string[] {
  const pb: string[] = [];
  if (!etat.membres.some((m) => m.id === s.membreId)) pb.push('Choisissez un membre.');
  if (!(s.montant > 0)) pb.push('Le montant doit être positif.');
  if (s.montant > soldeCaisse(etat)) pb.push(`La caisse ne contient que ${fcfa(soldeCaisse(etat))}.`);
  if (!(s.taux >= 0 && s.taux <= 50)) pb.push("Le taux d'intérêt doit être entre 0 et 50 %.");
  if (!s.echeance || s.echeance <= jour) pb.push("L'échéance doit être dans le futur.");
  if (pretsEnCours(etat).some((p) => p.membreId === s.membreId)) pb.push('Ce membre a déjà un prêt en cours.');
  return pb;
}
