// The shared module of combat and the engagement (#2649, #2650, Rulebook › Other Important Rules › Combat and
// Engagements, pp. 13–14): the queries that the game halves of `combat`, `join` and `preventEngagement`
// (`game/instructions/`) and the readers outside a stage share. Which groups may begin a combat or an engagement
// (`beginGroupsOf`, `mayBegin`), the totals (`beginTotalOf`, `combatTotalOf`, `engagementTotalOf`) with their additions
// (`combatTotals`, `withCombatAddition`), the combat in progress (`combatsInProgressOf`, `strengthCombatOf`), the
// engagement a ship may join (`joinableEngagementOf`, `joinCandidatesOf`), and the change to the records of the effect
// that began it (`withEngagementRecords`). The runs of the stages are in the game halves, with the rules of each.
//
// An addition to the player's total (#2655, Vision of Violence's "add the Strength of a [Baj] personnel in your discard
// pile to your total Strength") belongs to no card: it outlasts a stop or a leave of an involved personnel. It is the
// verb modify of another effect, played on top while the combat waits for its result, so it cannot live in the
// combat's records: it lives on the table's `combatTotals`, keyed to the combat by its begin (`combatKeyOf`). The result
// adds it to the total, and the end removes it, so a second combat of the same turn starts with none.

import { downloadTakes, type CombatInstruction, type JoinInstruction } from '../../../../lib/effectSteps';
import { engagesAtHeadquartersOf } from '../../../../lib/modifiers';
import { isHeadquarters } from '../../../../lib/playPlaces/words';
import type { TimedChange } from '../../../../lib/modifiers/model';
import { personnelAttributesOnTable, shipAttributesOnTable } from '../attributeModels';
import type { CardInstance, TableState } from '../tableReducer';
import type { EffectStepRecord } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { placedShipIdOf } from './placeTo';
import { isStaffed } from './staffed';
import { combatInProgressOf, combatsInProgressOf, type CombatBeginRecord } from './combatsInProgress';

export { combatBeginOf, combatInProgressOf, combatsInProgressOf, type CombatBeginRecord, type CombatInProgress } from './combatsInProgress';

/** A group that may begin combat: an away team (no `shipId`) or a ship's crew, at a mission, and its involved personnel. */
export interface CombatGroup {
  missionIndex: number;
  shipId?: string;
  involved: CardInstance[];
}

const isPersonnel = (c: CardInstance): boolean => c.card?.type === 'personnel';

/** The unstopped personnel of a group, those a combat there involves. */
export const unstoppedPersonnel = (cards: CardInstance[]): CardInstance[] => cards.filter((c) => isPersonnel(c) && !c.stopped);

/**
 * The groups that may begin the combat of `step` (#2649), in slot order, the away team before the crews: at a mission
 * that is not a headquarters mission, with at least `involving.count` unstopped personnel that pass its test.
 */
export function combatGroupsOf(table: TableState, step: Pick<CombatInstruction, 'involving'>): CombatGroup[] {
  const meets = (involved: CardInstance[]) =>
    involved.filter((c) => downloadTakes({ test: step.involving.test }, c.card)).length >= step.involving.count;
  return table.missions.flatMap((slot, missionIndex): CombatGroup[] => {
    if (!slot.mission || isHeadquarters(slot.mission.card)) return [];
    const groups: CombatGroup[] = [{ missionIndex, involved: unstoppedPersonnel(slot.awayTeam) }];
    for (const ship of slot.ships) groups.push({ missionIndex, shipId: ship.id, involved: unstoppedPersonnel(ship.crew ?? []) });
    return groups.filter((g) => g.involved.length > 0 && meets(g.involved));
  });
}

/**
 * The ships that may begin the engagement of `step` (#2650), as groups of one ship and the unstopped personnel aboard,
 * in slot order: a staffed ship at a mission that is not a headquarters mission ("You cannot begin an engagement at a
 * headquarters mission.", p. 14), where the ship itself or at least `involving.count` of those personnel pass its test.
 * A ship whose own text lifts that rule (#3068, Queen's Borg Cube's "even if it is at a headquarters mission",
 * `engagesAtHeadquartersOf`) may at a headquarters mission too; every begin on the table is by a card.
 */
export function engagementShipsOf(table: TableState, step: Pick<CombatInstruction, 'involving'>): CombatGroup[] {
  const passes = (c: CardInstance) => downloadTakes({ test: step.involving.test }, c.card);
  return table.missions.flatMap((slot, missionIndex): CombatGroup[] =>
    !slot.mission
      ? []
      : slot.ships.flatMap((ship): CombatGroup[] => {
          if (!isStaffed(ship, table)) return [];
          if (isHeadquarters(slot.mission!.card) && !(ship.card && engagesAtHeadquartersOf(ship.card))) return [];
          const involved = unstoppedPersonnel(ship.crew ?? []);
          return [ship, ...involved].filter(passes).length >= step.involving.count ? [{ missionIndex, shipId: ship.id, involved }] : [];
        }),
  );
}

/**
 * Whether the group `g` meets the begin's tie to its own card `sourceId` (#3068, `CombatInstruction.source`): at the mission of
 * the source mission card ("at this mission"), or with the source among the involved ("involving this personnel"). With
 * no source known, no group does.
 */
const meetsSource = (table: TableState, step: Pick<CombatInstruction, 'source'>, g: CombatGroup, sourceId?: string): boolean =>
  !step.source ||
  (sourceId !== undefined &&
    (step.source === 'atMission' ? table.missions[g.missionIndex]?.mission?.id === sourceId : g.involved.some((c) => c.id === sourceId)));

/** Whether the player can begin no combat and no engagement this turn (#3070, a `forbid` of the verb begin combat). */
const forbidsCombat = (table: TableState): boolean => (table.turnTimed ?? []).some((t) => t.cannotBeginCombat);

/**
 * The groups that may begin `step`: an engagement's ships, or a combat's groups. An engagement of the cost's ship
 * (`costShip`, #2737) with the ship `costShip` the order's cost recorded: that ship alone. Without it, as before the cost
 * is paid, every ship, since the cost's candidates hold only ships that may begin it. An engagement of the placed ship
 * (`placedShip`, #2738) with the effect's `records`: the ship its place put on a ship row alone, none with no such place.
 * A begin tied to its own card (`source`, #3068) with that card `sourceId`: the groups that meet the tie alone. None
 * while the player can begin no combat (`forbidsCombat`).
 */
export const beginGroupsOf = (
  table: TableState,
  step: Pick<CombatInstruction, 'involving' | 'engagement' | 'source'>,
  costShip?: string,
  records?: readonly EffectStepRecord[],
  sourceId?: string,
): CombatGroup[] => {
  if (forbidsCombat(table)) return [];
  if (!step.engagement) return combatGroupsOf(table, step).filter((g) => meetsSource(table, step, g, sourceId));
  const placed = step.engagement.placedShip && records ? (placedShipIdOf(records) ?? '') : undefined;
  return engagementShipsOf(table, step).filter(
    (g) =>
      (!step.engagement?.costShip || costShip === undefined || g.shipId === costShip) &&
      (placed === undefined || g.shipId === placed) &&
      meetsSource(table, step, g, sourceId),
  );
};

/**
 * Whether an order or an option of the card `sourceId` may begin `step` now (#2649, #2652): a group may. An engagement
 * of the placed ship (#2738) may once its place runs, so it is not asked before: the order's condition and its place
 * stand for it.
 */
export const mayBegin = (
  table: TableState,
  step: Pick<CombatInstruction, 'involving' | 'engagement' | 'source'>,
  sourceId?: string,
): boolean =>
  (!!step.engagement?.placedShip && !forbidsCombat(table)) || beginGroupsOf(table, step, undefined, undefined, sourceId).length > 0;

/** The group's words, for the panel: "the away team at Moab IV", "the crew of U.S.S. Defiant at Bilana System". */
export const combatGroupText = (table: TableState, group: Pick<CombatGroup, 'missionIndex' | 'shipId'>): string =>
  `${group.shipId ? `the crew of ${cardName(table, group.shipId)}` : 'the away team'} at ${missionName(table, group.missionIndex)}`;

/** An engagement's ship's words, for the panel: "I.K.S. Lukara at Moab IV". */
export const engagementShipText = (table: TableState, group: Pick<CombatGroup, 'missionIndex' | 'shipId'>): string =>
  `${cardName(table, group.shipId ?? '')} at ${missionName(table, group.missionIndex)}`;

/** The ships of the table's missions, by instance id. */
export function shipsInPlay(table: TableState): Map<string, CardInstance> {
  return new Map(table.missions.flatMap((slot) => slot.ships.map((ship): [string, CardInstance] => [ship.id, ship])));
}

/**
 * The player's total of an engagement (#2650): "Total the Weapons of all your ships involved in the engagement." (p. 14),
 * each ship's Weapons as the table reads it now, the change for the engagement too. A ship no longer in play adds nothing.
 */
export function engagementTotalOf(table: TableState, ships: readonly string[]): number {
  const inPlay = shipsInPlay(table);
  return ships.reduce((sum, id) => {
    const ship = inPlay.get(id);
    return ship ? sum + shipAttributesOnTable(table, ship).weapons : sum;
  }, 0);
}

/**
 * The key of the combat or engagement `begin` began (#2655), for its additions to the total: its mission, its first ship
 * and its first involved personnel. A ship that joins (#2726) is added after them, so the key holds. A combat that ends
 * removes its additions, so a later combat of the same group starts with none.
 */
export const combatKeyOf = (begin: Pick<CombatBeginRecord, 'missionIndex' | 'involved' | 'ships'>): string =>
  [begin.missionIndex, begin.ships?.[0] ?? '', begin.involved[0] ?? ''].join('|');

/** The additions to the total of the combat or engagement `begin` began (#2655), summed. */
export const combatAddedOf = (table: TableState, begin: CombatBeginRecord): number => {
  const key = combatKeyOf(begin);
  return (table.combatTotals ?? []).reduce((sum, a) => (a.combat === key ? sum + a.amount : sum), 0);
};

/** The player's total of the combat or engagement `begin` began, with the additions to it (#2655). */
export const beginTotalOf = (table: TableState, begin: CombatBeginRecord): number =>
  (begin.ships ? engagementTotalOf(table, begin.ships) : combatTotalOf(table, begin.involved, begin.compare)) + combatAddedOf(table, begin);

/**
 * The value of `quantity` of the card `id` in play, as the table reads it now (#3067, I.K.S. Lukara's "this ship's
 * Weapons"): a ship's Weapons or Shields, a personnel's Integrity, Cunning or Strength, every change in effect. 0 for a
 * card no longer in play, or a quantity it has not.
 */
export function ownAttributeOf(table: TableState, id: string, quantity: string): number {
  const ship = shipsInPlay(table).get(id);
  if (ship) return (shipAttributesOnTable(table, ship) as unknown as Record<string, number>)[quantity] ?? 0;
  const p = personnelInPlay(table).get(id);
  return p ? ((personnelAttributesOnTable(table, p) as unknown as Record<string, number>)[quantity] ?? 0) : 0;
}

/** The table with an addition of `amount` to the total of the combat `begin` began (#2655), by the card of `by`. */
export const withCombatAddition = (
  table: TableState,
  begin: CombatBeginRecord,
  amount: number,
  by: Pick<TimedChange, 'title' | 'sourceId'>,
): TableState => ({ ...table, combatTotals: [...(table.combatTotals ?? []), { ...by, combat: combatKeyOf(begin), amount }] });

/** The personnel of the table's away teams and crews, by instance id. */
export function personnelInPlay(table: TableState): Map<string, CardInstance> {
  const found = new Map<string, CardInstance>();
  for (const slot of table.missions) {
    slot.awayTeam.forEach((c) => found.set(c.id, c));
    slot.ships.forEach((ship) => (ship.crew ?? []).forEach((c) => found.set(c.id, c)));
  }
  return found;
}

/**
 * The player's total (#2649): "the total STRENGTH of all of your personnel involved" (p. 14), each as the table reads it
 * now, with every change in effect. An involved personnel no longer in play adds nothing. With `compare` `'cost'`
 * (#2736, Bar Brawl's "comparing total cost instead of Strength"), the printed cost of each.
 */
export function combatTotalOf(table: TableState, involved: readonly string[], compare?: 'cost'): number {
  const inPlay = personnelInPlay(table);
  return involved.reduce((sum, id) => {
    const p = inPlay.get(id);
    if (!p) return sum;
    return sum + (compare === 'cost' ? Number(p.card?.cost) || 0 : personnelAttributesOnTable(table, p).strength);
  }, 0);
}

/**
 * The combat in progress whose total an addition to "your total Strength" changes (#2655), or null: a combat, not an
 * engagement, that totals Strength, so not one "comparing total cost instead of Strength" (#2736), before its result.
 */
export const strengthCombatOf = (table: TableState): CombatBeginRecord | null =>
  combatsInProgressOf(table).find((c) => !c.resulted && !c.begin.ships && !c.begin.compare)?.begin ?? null;

/** Where the engagement a ship may join is (#2726): the order or the trigger in progress, or one held beneath (`held`). */
export interface JoinableEngagement {
  begin: CombatBeginRecord;
  of: 'order' | 'trigger';
  /**
   * The resolving card whose record holds that order or trigger (#2738, `withEffectHeld`): an interrupt's order, Silent
   * Strike's, while the interrupt of the join resolves on top of it. Absent: in progress.
   */
  held?: string;
}

/**
 * The engagement a ship may join (#2726): the begin of an engagement in progress, in the order or the trigger in
 * progress or held beneath a response (#2738), before its result. "When an engagement … begins": once the totals are
 * compared, no ship joins. Null with none.
 */
export function joinableEngagementOf(table: TableState): JoinableEngagement | null {
  const joinable = (records: readonly EffectStepRecord[]): CombatBeginRecord | null => {
    const begin = combatInProgressOf(records);
    return begin?.ships && !records.slice(records.lastIndexOf(begin) + 1).some((r) => r.step === 'combatResult') ? begin : null;
  };
  for (const kind of ['order', 'trigger'] as const) {
    const begin = joinable(table.effect?.[kind]?.steps ?? []);
    if (begin) return { begin, of: kind };
  }
  for (const r of table.effect?.resolving ?? [])
    for (const kind of ['order', 'trigger'] as const) {
      const begin = joinable(r.held?.[kind]?.steps ?? []);
      if (begin) return { begin, of: kind, held: r.id };
    }
  return null;
}

/**
 * The ships that may join the engagement in progress for `step` (#2726), in row order: the player's staffed ships at its
 * mission that are not involved yet ("Only staffed ships may join an engagement.", p. 14). For `aboard`, only the ship
 * `sourceId` is aboard. None with no engagement to join.
 */
export function joinCandidatesOf(table: TableState, step: Pick<JoinInstruction, 'ship'>, sourceId?: string): CardInstance[] {
  const begin = joinableEngagementOf(table)?.begin;
  if (!begin?.ships) return [];
  const involved = new Set(begin.ships);
  return (table.missions[begin.missionIndex]?.ships ?? []).filter(
    (ship) =>
      !involved.has(ship.id) &&
      isStaffed(ship, table) &&
      (step.ship === 'another' || (!!sourceId && (ship.crew ?? []).some((c) => c.id === sourceId))),
  );
}

/** The table with the records of the effect that began `engagement` changed by `change`, or null with no such effect. */
export function withEngagementRecords(
  table: TableState,
  engagement: JoinableEngagement,
  change: (steps: EffectStepRecord[]) => EffectStepRecord[],
): TableState | null {
  const holder = engagement.held === undefined ? undefined : table.effect?.resolving?.find((r) => r.id === engagement.held);
  const effect = holder ? holder.held?.[engagement.of] : table.effect?.[engagement.of];
  if (!effect) return null;
  const changed = { ...effect, steps: change(effect.steps) };
  const resolving = (table.effect?.resolving ?? []).map((r) =>
    r === holder ? { ...r, held: { ...r.held, [engagement.of]: changed } } : r,
  );
  return { ...table, effect: holder ? { ...table.effect, resolving } : { ...table.effect, [engagement.of]: changed } };
}
