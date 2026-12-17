// Réunions du groupe : date, présents, décisions. Valable pour tous les types de groupes.
import { Evenement } from './tontine';

export interface Reunion { id: string; jour: string; presents: string[]; notes: string; date: string }

export function reunions(journal: readonly Evenement[]): Reunion[] {
  return journal.flatMap((e) => (e.type === 'reunion' ? [{ id: e.reunionId, jour: e.jour, presents: e.presents, notes: e.notes, date: e.date }] : []))
    .sort((a, b) => b.jour.localeCompare(a.jour));
}

/** Taux de présence de chaque membre (0 à 1) sur toutes les réunions. */
export function presence(journal: readonly Evenement[], membreIds: string[]): Record<string, number> {
  const rs = reunions(journal);
  const r: Record<string, number> = {};
  for (const id of membreIds) r[id] = rs.length ? rs.filter((x) => x.presents.includes(id)).length / rs.length : 1;
  return r;
}
