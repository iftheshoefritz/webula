// The verb begin combat of the shared interpreter (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14), the
// stages of a `combat` instruction (`CombatInstruction` in `src/lib/effectSteps.ts`). Combat is resolved by hand (#2648): the table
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
//
// An engagement (#2650, Other Important Rules › Engagements, p. 14) runs on the same stages: the begin picks one staffed
// ship of the player's (`isStaffed`), its record lists the involved ships (`ships`, a list a later join can add to) and
// the personnel aboard; the total is the ships' Weapons; the end stops the ships and their personnel. "That ship is
// Weapons +1" is a change on the table's `turnTimed` that the end removes, so it holds for the engagement only.
//
// An addition to the player's total (#2655, Vision of Violence's "add the Strength of a [Baj] personnel in your discard
// pile to your total Strength") belongs to no card: it outlasts a stop or a leave of an involved personnel. It is the
// verb modify of another effect, played on top while the combat waits for its result, so it cannot live in the
// combat's records: it lives on the table's `combatTotals`, keyed to the combat by its begin (`combatKeyOf`). The result
// adds it to the total, and the end removes it, so a second combat of the same turn starts with none.
//
// A join (#2726, `JoinInstruction`) answers the begin from another effect, a trigger: it adds a staffed ship to the `ships` of
// the begin record of the engagement in progress, and the personnel aboard to its `involved`, so the total, the end's
// stop, the `inEngagement` span, an undo and a reload read one list. The record keeps its place among its effect's
// records, so the stages that count them do not move.

import { downloadTakes, type CombatInstruction, type JoinInstruction } from '../../../../lib/effectSteps';
import { engagesAtHeadquartersOf } from '../../../../lib/modifiers';
import { isHeadquarters } from '../../../../lib/playPlaces/words';
import type { TimedChange } from '../../../../lib/modifiers/model';
import { personnelAttributesOnTable, shipAttributesOnTable } from '../attributeModels';
import { cannotBeStoppedOn, type CardInstance, type TableState } from '../tableReducer';
import type { CombatResult, EffectStepRecord } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { moveCards } from './move';
import { placedShipIdOf } from './place';
import { isStaffed } from './staffed';
import { combatInProgressOf, combatsInProgressOf, type CombatBeginRecord } from './combatsInProgress';
import { setStatus, setUntil } from './stop';

export { combatBeginOf, combatInProgressOf, combatsInProgressOf, type CombatBeginRecord, type CombatInProgress } from './combatsInProgress';

/** A group that may begin combat: an away team (no `shipId`) or a ship's crew, at a mission, and its involved personnel. */
export interface CombatGroup {
  missionIndex: number;
  shipId?: string;
  involved: CardInstance[];
}

const isPersonnel = (c: CardInstance): boolean => c.card?.type === 'personnel';

/** The unstopped personnel of a group, those a combat there involves. */
const unstoppedPersonnel = (cards: CardInstance[]): CardInstance[] => cards.filter((c) => isPersonnel(c) && !c.stopped);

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
          if (!isStaffed(ship)) return [];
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
function shipsInPlay(table: TableState): Map<string, CardInstance> {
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

/** The table less the additions to the total of the combat `begin` began, at its end (#2655). */
function withoutCombatAdditions(table: TableState, begin: CombatBeginRecord): TableState {
  const key = combatKeyOf(begin);
  const left = (table.combatTotals ?? []).filter((a) => a.combat !== key);
  if (left.length === (table.combatTotals ?? []).length) return table;
  const { combatTotals: _gone, ...rest } = table;
  return left.length ? { ...rest, combatTotals: left } : rest;
}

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

/** "The player with the higher total is the winner. If the totals are tied, there is no winner." (p. 14) */
export const combatResultOf = (total: number, opponent: number): CombatResult =>
  total > opponent ? 'won' : total < opponent ? 'lost' : 'tied';

/**
 * The combat in progress whose total an addition to "your total Strength" changes (#2655), or null: a combat, not an
 * engagement, that totals Strength, so not one "comparing total cost instead of Strength" (#2736), before its result.
 */
export const strengthCombatOf = (table: TableState): CombatBeginRecord | null =>
  combatsInProgressOf(table).find((c) => !c.resulted && !c.begin.ships && !c.begin.compare)?.begin ?? null;

/** The change for the engagement only of `begin` (#2650), "That ship is Weapons +1", on its first ship, by `by`. */
const engagementChangeOf = (begin: CombatBeginRecord, by: Pick<TimedChange, 'title' | 'sourceId'>): TimedChange | null =>
  begin.ships?.length && begin.weapons ? { ...by, targetId: begin.ships[0], changes: { weapons: begin.weapons } } : null;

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
      isStaffed(ship) &&
      (step.ship === 'another' || (!!sourceId && (ship.crew ?? []).some((c) => c.id === sourceId))),
  );
}

/** The table with the records of the effect that began `engagement` changed by `change`, or null with no such effect. */
function withEngagementRecords(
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

/**
 * Prevents the engagement in progress (#3069, `PreventEngagementInstruction`), by the card named `by`: its result is recorded as
 * `prevented` with no totals compared, so the effect that began it goes on to its end, which stops each involved ship and
 * personnel, with no win. No personnel returns to the hand, as with a prevent of the opponent's (#2736). Null with no
 * engagement in progress, or one that has its result.
 */
export function runPreventEngagement(table: TableState, by: string): { table: TableState; record: EffectStepRecord } | null {
  const engagement = joinableEngagementOf(table);
  if (!engagement) return null;
  const { begin } = engagement;
  const result: EffectStepRecord = {
    step: 'combatResult',
    engagement: true,
    missionIndex: begin.missionIndex,
    total: beginTotalOf(table, begin),
    opponent: 0,
    result: 'prevented',
    by,
    involved: begin.involved,
    cards: begin.cards,
    ...(begin.ships ? { ships: begin.ships } : {}),
  };
  const changed = withEngagementRecords(table, engagement, (steps) => [...steps, result]);
  return changed && { table: changed, record: { step: 'preventEngagement', missionIndex: begin.missionIndex, mission: begin.mission } };
}

/**
 * Runs the join `step` (#2726): the ship `shipId` (for `aboard`, the one candidate) joins the engagement in progress,
 * its begin record taking the ship and the unstopped personnel aboard. Null when the ship may not join.
 */
export function runJoin(
  table: TableState,
  step: JoinInstruction,
  input: { shipId?: string },
  sourceId?: string,
): { table: TableState; record: EffectStepRecord } | null {
  const engagement = joinableEngagementOf(table);
  const candidates = joinCandidatesOf(table, step, sourceId);
  const ship = step.ship === 'aboard' ? candidates[0] : candidates.find((c) => c.id === input.shipId);
  if (!engagement || !ship) return null;
  const { begin } = engagement;
  const crew = unstoppedPersonnel(ship.crew ?? []);
  const joined: CombatBeginRecord = {
    ...begin,
    ships: [...(begin.ships ?? []), ship.id],
    involved: [...begin.involved, ...crew.map((c) => c.id)],
    cards: [...begin.cards, ...crew.map((c) => cardName(table, c.id))],
  };
  const changed = withEngagementRecords(table, engagement, (steps) => steps.map((r) => (r === begin ? joined : r)));
  if (!changed) return null;
  return {
    table: changed,
    record: {
      step: 'join',
      missionIndex: begin.missionIndex,
      mission: begin.mission,
      ship: cardName(table, ship.id),
      cards: crew.map((c) => cardName(table, c.id)),
    },
  };
}

/**
 * The input of a combat stage: the group of the begin, and the opponent's total of the result; with it, of a
 * `preventable` combat the player is about to win (#2736), whether the opponent prevents it.
 */
export interface CombatInput {
  missionIndex?: number;
  shipId?: string;
  opponentTotal?: number;
  opponentPrevents?: boolean;
}

/**
 * Runs the combat stage `step` leads on `table`, with the effect's records so far: null when the input does not fit,
 * so a stale dispatch changes nothing.
 */
export function runCombat(
  table: TableState,
  step: CombatInstruction,
  input: CombatInput,
  records: readonly EffectStepRecord[],
  by?: Pick<TimedChange, 'title' | 'sourceId'>,
  costShip?: string,
  sourceId?: string,
): { table: TableState; record: EffectStepRecord } | null {
  if (!step.stage) {
    const group = beginGroupsOf(table, step, costShip, records, sourceId).find(
      (g) => g.missionIndex === input.missionIndex && g.shipId === input.shipId,
    );
    if (!group) return null;
    const record: CombatBeginRecord = {
      step: 'combat',
      missionIndex: group.missionIndex,
      mission: missionName(table, group.missionIndex),
      ...(group.shipId ? { ship: cardName(table, group.shipId) } : {}),
      involved: group.involved.map((c) => c.id),
      cards: group.involved.map((c) => cardName(table, c.id)),
      ...(step.compare && !step.engagement ? { compare: step.compare } : {}),
      ...(step.engagement && group.shipId
        ? { ships: [group.shipId], ...(step.engagement.weapons ? { weapons: step.engagement.weapons } : {}) }
        : {}),
    };
    const change = by ? engagementChangeOf(record, by) : null;
    return { table: change ? setUntil(table, change, true) : table, record };
  }
  const begin = combatInProgressOf(records);
  if (!begin) return null;
  if (step.stage === 'result') {
    const opponent = input.opponentTotal;
    if (typeof opponent !== 'number' || !Number.isFinite(opponent) || opponent < 0) return null;
    const total = beginTotalOf(table, begin);
    const added = combatAddedOf(table, begin);
    const won = combatResultOf(total, opponent);
    // "When you are about to win, your opponent may prevent this combat and return each personnel involved to their
    // owners' hands." (#2736): only a preventable combat the player is about to win takes the input.
    if (input.opponentPrevents !== undefined && (typeof input.opponentPrevents !== 'boolean' || !step.preventable || won !== 'won'))
      return null;
    const result: CombatResult = input.opponentPrevents ? 'prevented' : won;
    const inPlay = personnelInPlay(table);
    const returned = result === 'prevented' ? begin.involved.filter((id) => inPlay.has(id)) : [];
    const after = returned.length ? moveCards(table, returned, { to: 'hand' }) : table;
    if (!after) return null;
    return {
      table: after,
      record: {
        step: 'combatResult',
        ...(begin.ships ? { engagement: true as const } : {}),
        missionIndex: begin.missionIndex,
        total,
        // The additions to the total (#2655), which `total` holds, so the log says where the total came from.
        ...(added ? { added } : {}),
        opponent,
        result,
        // The begin's cards (#2651), so the result's event names them in an entry of its own.
        involved: begin.involved,
        cards: begin.cards,
        ...(begin.ships ? { ships: begin.ships } : {}),
        ...(result === 'won' && step.ifWinByHand ? { byHand: step.ifWinByHand } : {}),
        ...((result === 'lost' || result === 'tied') && step.otherwiseByHand ? { byHand: step.otherwiseByHand } : {}),
        ...(result === 'prevented' ? { returned: returned.map((id) => cardName(table, id)) } : {}),
      },
    };
  }
  const inPlay = personnelInPlay(table);
  // The additions to the total end with the combat (#2655).
  table = withoutCombatAdditions(table, begin);
  if (!begin.ships) {
    const ids = begin.involved.filter((id) => inPlay.has(id) && !inPlay.get(id)!.stopped && !cannotBeStoppedOn(table, id));
    return {
      table: setStatus(table, ids, { stopped: true }),
      record: { step: 'combatEnd', missionIndex: begin.missionIndex, cards: ids.map((id) => cardName(table, id)) },
    };
  }
  // An engagement's end (#2650): "all your ships and all your personnel that were involved are stopped" (p. 14), the
  // ships still in play and the personnel aboard them, those of the begin and any that came aboard since. The change for
  // the engagement only ends with it.
  const ships = shipsInPlay(table);
  const involvedShips = begin.ships.flatMap((id) => ships.get(id) ?? []);
  const personnel = [...new Set([...begin.involved, ...involvedShips.flatMap((s) => (s.crew ?? []).map((c) => c.id))])];
  const ids = [...involvedShips.map((s) => s.id), ...personnel.filter((id) => inPlay.get(id)?.card?.type === 'personnel')].filter(
    (id) => !(ships.get(id) ?? inPlay.get(id))?.stopped && !cannotBeStoppedOn(table, id),
  );
  const change = by ? engagementChangeOf(begin, by) : null;
  const at = change
    ? (table.turnTimed ?? []).findIndex(
        (c) => c.sourceId === change.sourceId && c.targetId === change.targetId && c.changes.weapons === change.changes.weapons,
      )
    : -1;
  const ended = at < 0 ? table : { ...table, turnTimed: (table.turnTimed ?? []).filter((_, i) => i !== at) };
  return {
    table: setStatus(ended, ids, { stopped: true }),
    record: { step: 'combatEnd', engagement: true, missionIndex: begin.missionIndex, cards: ids.map((id) => cardName(table, id)) },
  };
}
