// Groupe d'épargne et de crédit (type AVEC / VSLA, très répandu au Burkina avec les ONG) :
// les membres achètent des parts à chaque réunion, le groupe prête sur son épargne,
// et à la fin du cycle tout est partagé au prorata des parts.
import { Evenement, Membre, Mode, fcfa } from './tontine';

export interface ConfigEpargne { nom: string; valeurPart: number; partsMax: number; fondsSocial: number; tauxPret: number; creeLe: string }
export interface PretEpargne { id: string; membreId: string; montant: number; taux: number; echeance: string; date: string; du: number; rembourse: number; reste: number }
export interface Mouvement { date: string; montant: number; motif: string }

export interface EtatEpargne {
  config: ConfigEpargne; membres: Membre[]; cycle: number;
  /** Parts achetées dans le cycle en cours, par membre. */
  parts: Record<string, number>;
  caisse: Mouvement[];      // caisse d'épargne et de crédit (montants signés)
  fondsSocial: Mouvement[]; // caisse de solidarité, séparée
  prets: PretEpargne[];
  amendes: { membreId: string; montant: number; motif: string; date: string }[];
  partages: { date: string; total: number; montants: Record<string, number> }[];
}

export function etatEpargne(journal: readonly Evenement[]): EtatEpargne | null {
  let e: EtatEpargne | null = null;
  const nom = (id: string) => e?.membres.find((m) => m.id === id)?.nom ?? '?';
  for (const ev of journal) {
    if (ev.type === 'groupe_cree' && ev.genre === 'epargne') {
      e = { config: { nom: ev.nom, valeurPart: ev.valeurPart, partsMax: ev.partsMax, fondsSocial: ev.fondsSocial, tauxPret: ev.tauxPret, creeLe: ev.date },
        membres: [], cycle: 1, parts: {}, caisse: [], fondsSocial: [], prets: [], amendes: [], partages: [] };
      continue;
    }
    if (!e) continue;
    switch (ev.type) {
      case 'membre_ajoute': e.membres.push({ id: ev.membreId, nom: ev.nom, tel: ev.tel || '' }); break;
      case 'achat_parts':
        e.parts[ev.membreId] = (e.parts[ev.membreId] ?? 0) + ev.parts;
        e.caisse.push({ date: ev.date, montant: ev.parts * e.config.valeurPart, motif: `${ev.parts} part(s) de ${nom(ev.membreId)}` });
        break;
      case 'fonds_social': e.fondsSocial.push({ date: ev.date, montant: ev.montant, motif: `Versement de ${nom(ev.membreId)}` }); break;
      case 'aide_sociale': e.fondsSocial.push({ date: ev.date, montant: -ev.montant, motif: `Aide à ${nom(ev.membreId)} : ${ev.motif}` }); break;
      case 'amende':
        e.amendes.push({ membreId: ev.membreId, montant: ev.montant, motif: ev.motif, date: ev.date });
        e.caisse.push({ date: ev.date, montant: ev.montant, motif: `Amende de ${nom(ev.membreId)}` });
        break;
      case 'pret_accorde': {
        const du = Math.round(ev.montant * (1 + ev.taux / 100));
        e.prets.push({ id: ev.pretId, membreId: ev.membreId, montant: ev.montant, taux: ev.taux, echeance: ev.echeance, date: ev.date, du, rembourse: 0, reste: du });
        e.caisse.push({ date: ev.date, montant: -ev.montant, motif: `Prêt à ${nom(ev.membreId)}` });
        break;
      }
      case 'remboursement': {
        const p = e.prets.find((x) => x.id === ev.pretId);
        if (!p) break;
        p.rembourse += ev.montant;
        p.reste = Math.max(0, p.du - p.rembourse);
        e.caisse.push({ date: ev.date, montant: ev.montant, motif: `Remboursement de ${nom(p.membreId)}` });
        break;
      }
      case 'partage':
        e.partages.push({ date: ev.date, total: ev.total, montants: ev.montants });
        e.caisse.push({ date: ev.date, montant: -ev.total, motif: `Partage de fin du cycle ${e.cycle}` });
        e.cycle += 1;
        e.parts = {};
        break;
    }
  }
  return e;
}

export const solde = (l: Mouvement[]) => l.reduce((s, m) => s + m.montant, 0);
export const totalParts = (e: EtatEpargne) => Object.values(e.parts).reduce((s, n) => s + n, 0);
export const pretsEnCoursEpargne = (e: EtatEpargne) => e.prets.filter((p) => p.reste > 0);

/** Valeur de tout ce que le groupe possède : caisse + ce qui reste à rembourser sur les prêts. */
export function actifTotal(e: EtatEpargne): number {
  return solde(e.caisse) + pretsEnCoursEpargne(e).reduce((s, p) => s + p.reste, 0);
}

/** Valeur actuelle d'une part (elle grandit avec les intérêts et les amendes). */
export function valeurPartActuelle(e: EtatEpargne): number {
  const n = totalParts(e);
  return n ? actifTotal(e) / n : e.config.valeurPart;
}

export interface LignePartage { membre: Membre; parts: number; epargne: number; recoit: number; gain: number }

/**
 * Proposition de partage : la caisse est répartie au prorata des parts.
 * Les arrondis sont donnés au membre qui a le plus de parts, pour que le total tombe juste.
 */
export function proposerPartage(e: EtatEpargne): { lignes: LignePartage[]; total: number; bloquants: string[] } {
  const bloquants: string[] = [];
  const encours = pretsEnCoursEpargne(e);
  if (encours.length) bloquants.push(`${encours.length} prêt(s) pas encore remboursé(s) : à solder avant le partage.`);
  const n = totalParts(e);
  if (!n) bloquants.push('Aucune part achetée pendant ce cycle.');
  const total = Math.max(0, solde(e.caisse));
  const lignes = e.membres.map((membre) => {
    const parts = e.parts[membre.id] ?? 0;
    const recoit = n ? Math.floor((total * parts) / n) : 0;
    return { membre, parts, epargne: parts * e.config.valeurPart, recoit, gain: 0 };
  });
  const reste = total - lignes.reduce((s, l) => s + l.recoit, 0);
  if (reste > 0 && lignes.length) lignes.reduce((a, b) => (b.parts > a.parts ? b : a)).recoit += reste;
  for (const l of lignes) l.gain = l.recoit - l.epargne;
  return { lignes, total, bloquants };
}

export function verifierPretEpargne(e: EtatEpargne, s: { membreId: string; montant: number; echeance: string }, jour: string): string[] {
  const pb: string[] = [];
  const dispo = solde(e.caisse);
  if (!e.membres.some((m) => m.id === s.membreId)) pb.push('Choisissez un membre.');
  if (!(s.montant > 0)) pb.push('Le montant doit être positif.');
  if (s.montant > dispo) pb.push(`La caisse ne contient que ${fcfa(dispo)}.`);
  // Règle courante des AVEC : on n'emprunte pas plus de 3 fois son épargne.
  const plafond = 3 * (e.parts[s.membreId] ?? 0) * e.config.valeurPart;
  if (s.montant > plafond) pb.push(`Plafond : 3 fois l'épargne du membre, soit ${fcfa(plafond)}.`);
  if (!s.echeance || s.echeance <= jour) pb.push("L'échéance doit être dans le futur.");
  if (pretsEnCoursEpargne(e).some((p) => p.membreId === s.membreId)) pb.push('Ce membre a déjà un prêt en cours.');
  return pb;
}

/** Contrôles avant d'enregistrer le remboursement d'un prêt du groupe d'épargne. */
export function verifierRemboursementEpargne(e: EtatEpargne, pretId: string, montant: number): string[] {
  const pb: string[] = [];
  const p = e.prets.find((x) => x.id === pretId);
  if (!p) pb.push('Prêt introuvable.');
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  else if (p && montant > p.reste) pb.push(`Le reste à rembourser est de ${fcfa(p.reste)}.`);
  return pb;
}

export interface SaisieReunion { membreId: string; present: boolean; parts: number; fondsSocial: boolean }

export function verifierReunion(e: EtatEpargne, lignes: SaisieReunion[]): string[] {
  const pb: string[] = [];
  for (const l of lignes) {
    if (l.parts < 0 || l.parts > e.config.partsMax || !Number.isInteger(l.parts)) pb.push(`Parts invalides pour ${e.membres.find((m) => m.id === l.membreId)?.nom} (0 à ${e.config.partsMax}).`);
  }
  return pb;
}

export function texteSituation(e: EtatEpargne, membreId: string): string {
  const m = e.membres.find((x) => x.id === membreId)!;
  const parts = e.parts[membreId] ?? 0;
  const pret = pretsEnCoursEpargne(e).find((p) => p.membreId === membreId);
  return [
    `${e.config.nom} - ${m.nom}`,
    `Cycle ${e.cycle}: ${parts} part(s) = ${fcfa(parts * e.config.valeurPart)} epargnes`,
    `Valeur actuelle: ${fcfa(Math.floor(parts * valeurPartActuelle(e)))}`,
    pret ? `Pret: reste ${fcfa(pret.reste)}` : 'Pas de pret en cours',
  ].join('\n');
}

export type { Mode };
