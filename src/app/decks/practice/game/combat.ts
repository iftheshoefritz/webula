// The verb begin combat of the shared interpreter (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14), the
// stages of a `combat` step (`CombatStep` in `src/lib/effectSteps.ts`). Combat is resolved by hand (#2648): the table
// does the player's half, and the opponent's total comes in through the one input `opponentTotal`, so a modelled
// opponent (#2242) can supply it later. "Choose one of your personnel present with one or more of an opponent's
// personnel … The combat involves all of your unstopped personnel there" (p. 13): the opponent's personnel are not on
// the table, so the player's pick of the group confirms they are there.
//
// The group is one away team or one ship's crew: "If a card is aboard a ship, it is present with" only the cards on
// that ship (Other Important Rules › Present, p. 13). The begin record fixes the involved personnel by instance id, so
// a later stop or move does not change who was involved, and an undo, a redo and a reload agree.
//
// The end stops them on the set primitive of the verb stop (`setStatus`): "When combat ends, all your personnel who
// were involved are stopped." (p. 14).

import { downloadTakes, type CombatStep } from '../../../../lib/effectSteps';
import { isHeadquarters } from '../../../../lib/playPlaces/words';
import { personnelAttributesOnTable } from '../attributeModels';
import type { CardInstance, TableState } from '../tableReducer';
import type { CombatResult, EffectStepRecord } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { setStatus } from './stop';

/** A group that may begin combat: an away team (no `shipId`) or a ship's crew, at a mission, and its involved personnel. */
export interface CombatGroup {
  missionIndex: number;
  shipId?: string;
  involved: CardInstance[];
}

/** The begin record of a combat (#2649). */
export type CombatBeginRecord = Extract<EffectStepRecord, { step: 'combat'; involved: string[] }>;

const isPersonnel = (c: CardInstance): boolean => c.card?.type === 'personnel';

/** The unstopped personnel of a group, those a combat there involves. */
const unstoppedPersonnel = (cards: CardInstance[]): CardInstance[] => cards.filter((c) => isPersonnel(c) && !c.stopped);

/**
 * The groups that may begin the combat of `step` (#2649), in slot order, the away team before the crews: at a mission
 * that is not a headquarters mission, with at least `involving.count` unstopped personnel that pass its test.
 */
export function combatGroupsOf(table: TableState, step: Pick<CombatStep, 'involving'>): CombatGroup[] {
  const meets = (involved: CardInstance[]) =>
    involved.filter((c) => downloadTakes({ test: step.involving.test }, c.card)).length >= step.involving.count;
  return table.missions.flatMap((slot, missionIndex): CombatGroup[] => {
    if (!slot.mission || isHeadquarters(slot.mission.card)) return [];
    const groups: CombatGroup[] = [{ missionIndex, involved: unstoppedPersonnel(slot.awayTeam) }];
    for (const ship of slot.ships) groups.push({ missionIndex, shipId: ship.id, involved: unstoppedPersonnel(ship.crew ?? []) });
    return groups.filter((g) => g.involved.length > 0 && meets(g.involved));
  });
}

/** The group's words, for the panel: "the away team at Moab IV", "the crew of U.S.S. Defiant at Bilana System". */
export const combatGroupText = (table: TableState, group: Pick<CombatGroup, 'missionIndex' | 'shipId'>): string =>
  `${group.shipId ? `the crew of ${cardName(table, group.shipId)}` : 'the away team'} at ${missionName(table, group.missionIndex)}`;

/** The personnel of the table's away teams and crews, by instance id. */
function personnelInPlay(table: TableState): Map<string, CardInstance> {
  const found = new Map<string, CardInstance>();
  for (const slot of table.missions) {
    slot.awayTeam.forEach((c) => found.set(c.id, c));
    slot.ships.forEach((ship) => (ship.crew ?? []).forEach((c) => found.set(c.id, c)));
  }
  return found;
}

/**
 * The player's total (#2649): "the total STRENGTH of all of your personnel involved" (p. 14), each as the table reads it
 * now, with every change in effect. An involved personnel no longer in play adds nothing.
 */
export function combatTotalOf(table: TableState, involved: readonly string[]): number {
  const inPlay = personnelInPlay(table);
  return involved.reduce((sum, id) => {
    const p = inPlay.get(id);
    return p ? sum + personnelAttributesOnTable(table, p).strength : sum;
  }, 0);
}

/** "The player with the higher total is the winner. If the totals are tied, there is no winner." (p. 14) */
export const combatResultOf = (total: number, opponent: number): CombatResult =>
  total > opponent ? 'won' : total < opponent ? 'lost' : 'tied';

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

/** The input of a combat stage: the group of the begin, and the opponent's total of the result. */
export interface CombatInput {
  missionIndex?: number;
  shipId?: string;
  opponentTotal?: number;
}

/**
 * Runs the combat stage `step` leads on `table`, with the effect's records so far: null when the input does not fit,
 * so a stale dispatch changes nothing.
 */
export function runCombat(
  table: TableState,
  step: CombatStep,
  input: CombatInput,
  records: readonly EffectStepRecord[],
): { table: TableState; record: EffectStepRecord } | null {
  if (!step.stage) {
    const group = combatGroupsOf(table, step).find((g) => g.missionIndex === input.missionIndex && g.shipId === input.shipId);
    if (!group) return null;
    return {
      table,
      record: {
        step: 'combat',
        missionIndex: group.missionIndex,
        mission: missionName(table, group.missionIndex),
        ...(group.shipId ? { ship: cardName(table, group.shipId) } : {}),
        involved: group.involved.map((c) => c.id),
        cards: group.involved.map((c) => cardName(table, c.id)),
      },
    };
  }
  const begin = combatInProgressOf(records);
  if (!begin) return null;
  if (step.stage === 'result') {
    const opponent = input.opponentTotal;
    if (typeof opponent !== 'number' || !Number.isFinite(opponent) || opponent < 0) return null;
    const total = combatTotalOf(table, begin.involved);
    const result = combatResultOf(total, opponent);
    return {
      table,
      record: {
        step: 'combatResult',
        missionIndex: begin.missionIndex,
        total,
        opponent,
        result,
        ...(result === 'won' && step.ifWinByHand ? { byHand: step.ifWinByHand } : {}),
      },
    };
  }
  const inPlay = personnelInPlay(table);
  const ids = begin.involved.filter((id) => inPlay.has(id) && !inPlay.get(id)!.stopped);
  return {
    table: setStatus(table, ids, { stopped: true }),
    record: { step: 'combatEnd', missionIndex: begin.missionIndex, cards: ids.map((id) => cardName(table, id)) },
  };
}
