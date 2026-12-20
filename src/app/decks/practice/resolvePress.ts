// The press of Resolve in a bot game (#2070): `botResolveSplitOf` with the game's log, so a press stops at the first
// moment between the revealed dilemma's actions where a "While ... facing a dilemma" offer exists, the offers the
// revealed dilemma shows (`facingDilemmaOffersOf`). "While attempting a mission" offers never stop a press: they stay
// on the attempt strip. The page's preview and its press both read it, so the two never disagree.
// Since #2075 a "When … facing a dilemma" response that would stand at the moment stops it too
// (`facingDilemmaTriggersOf`), and the trigger offers then show it through the response window. With no such row on
// the table, the press is the same as before.
// Since #2076 it also stops before a pending action that an "about to" response answers (`aboutToTriggersOf`), the first
// action too, and the preview then names that action. Since #2170 it stops before the dilemma's overcome too, when a
// "When … about to be overcome" response answers it (`aboutToOvercomeTriggersOf`), and since #2491 before its return to
// the dilemma pile, when a "When … about to be returned" response answers it (`aboutToReturnTriggersOf`).

import { botResolveSplitOf, type BotResolveSplit } from './attempt';
import { facingDilemmaOffersOf } from './attemptAbilities';
import type { RecordEntry } from './game/record/entries';
import type { TableState } from './tableReducer';
import {
  aboutToOvercomeTriggersOf,
  aboutToReturnTriggersOf,
  aboutToTriggersOf,
  dilemmaPreventionOf,
  facingDilemmaTriggersOf,
} from './triggers';

export function botResolveStepOf(
  game: { table: TableState; log: RecordEntry[] },
  selected: ReadonlyArray<string> = [],
  prevented: string | null = dilemmaPreventionOf(game),
): BotResolveSplit | null {
  return botResolveSplitOf(
    game.table,
    selected,
    prevented,
    (table) => facingDilemmaOffersOf({ table, log: game.log }).length > 0 || facingDilemmaTriggersOf({ table, log: game.log }).length > 0,
    (table) =>
      aboutToTriggersOf({ table, log: game.log }).length > 0 ||
      aboutToOvercomeTriggersOf({ table, log: game.log }).length > 0 ||
      aboutToReturnTriggersOf({ table, log: game.log }).length > 0,
  );
}
