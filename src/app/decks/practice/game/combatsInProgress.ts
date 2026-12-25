// The combats and engagements in progress (#2649, #2650), read from the records of the effects in progress. A module
// with no runtime import, so the table view (`tableView.ts`) reads them: `combat.ts` imports the attribute models,
// which import the table view.

import type { TableState } from '../tableReducer';
import type { EffectStepRecord } from './record/entries';

/** The begin record of a combat (#2649). */
export type CombatBeginRecord = Extract<EffectStepRecord, { step: 'combat'; involved: string[] }>;

/** The begin record of the latest combat among an effect's records, or null with none. */
export function combatBeginOf(records: readonly EffectStepRecord[]): CombatBeginRecord | null {
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (r.step === 'combat' && 'involved' in r) return r;
  }
  return null;
}

/** The combat in progress among an effect's records: its begin, while no end has followed it. Null otherwise. */
export function combatInProgressOf(records: readonly EffectStepRecord[]): CombatBeginRecord | null {
  const begin = combatBeginOf(records);
  if (!begin) return null;
  const after = records.slice(records.lastIndexOf(begin) + 1);
  return after.some((r) => r.step === 'combatEnd') ? null : begin;
}

/** A combat in progress: its begin, and whether its result is recorded yet. */
export interface CombatInProgress {
  begin: CombatBeginRecord;
  resulted: boolean;
}

/**
 * The combats and engagements in progress on `table` (#2649, #2650), one for each effect in progress whose records hold
 * a begin and no end: the order's, the trigger's, the plays' and the resolving cards'.
 */
export function combatsInProgressOf(table: Pick<TableState, 'effect'>): CombatInProgress[] {
  const effect = table.effect;
  const records = [
    effect?.order?.steps,
    effect?.trigger?.steps,
    ...(effect?.plays ?? []).map((p) => p.steps),
    ...(effect?.resolving ?? []).flatMap((r) => [r.steps, r.held?.order?.steps, r.held?.trigger?.steps]),
  ];
  return records.flatMap((steps): CombatInProgress[] => {
    const begin = steps ? combatInProgressOf(steps) : null;
    if (!begin) return [];
    const resulted = steps!.slice(steps!.lastIndexOf(begin) + 1).some((r) => r.step === 'combatResult');
    return [{ begin, resulted }];
  });
}

/** The cards involved in the combats, or the engagements, in progress, by instance id. */
export interface InvolvedCards {
  personnel: string[];
  ships: string[];
}

/**
 * The cards involved in the combats in progress and those in the engagements in progress (#3066), apart: "while in
 * combat" does not hold in an engagement (Other Important Rules › Combat and Engagements, pp. 13–14). A combat involves
 * the personnel of its begin; an engagement its ships, and the personnel aboard them now, those of the begin first, as
 * the `inEngagement` span reads them. Each holds until the end, its result recorded or not. Null: none in progress.
 */
export function involvedInProgressOf(table: Pick<TableState, 'effect' | 'missions'>): {
  combat: InvolvedCards | null;
  engagement: InvolvedCards | null;
} {
  const combat: string[] = [];
  const engaged: string[] = [];
  const ships: string[] = [];
  let anyCombat = false;
  let anyEngagement = false;
  for (const { begin } of combatsInProgressOf(table)) {
    if (begin.ships) {
      anyEngagement = true;
      const involved = table.missions[begin.missionIndex]?.ships.filter((s) => begin.ships!.includes(s.id)) ?? [];
      const aboard = involved.flatMap((s) => (s.crew ?? []).filter((c) => c.card?.type === 'personnel').map((c) => c.id));
      engaged.push(...begin.involved, ...aboard);
      ships.push(...begin.ships);
    } else {
      anyCombat = true;
      combat.push(...begin.involved);
    }
  }
  return {
    combat: anyCombat ? { personnel: [...new Set(combat)], ships: [] } : null,
    engagement: anyEngagement ? { personnel: [...new Set(engaged)], ships: [...new Set(ships)] } : null,
  };
}
