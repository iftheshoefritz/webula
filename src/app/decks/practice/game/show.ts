// The show primitive of the shared interpreter (#2307, #2266 › "The design"): which cards, to whom, and where they go
// afterwards. It is internal to the interpreter: no card row names it, and no step kind is one. The verbs `examine` and
// `reveal` (`game/examine.ts`) are built on it. Rulebook v4, Glossary › examine (p. 17): "When an effect says a player
// should examine a card, that card is shown only to that player. … If you are not told where to place the card
// afterward, return it to where it came from." Glossary › reveal (p. 19): "When an effect says to reveal a card, that
// card is shown to all players. … If you are not told where to place the card afterward, return it to where it came
// from." So by default nothing moves; an "afterwards" goes through the move primitive (`moveCards`).

import type { ExamineOf, ShownCount } from '../../../../lib/effectSteps';
import { completedPlanetMissionCount, presentPersonnelCount } from '../orders';
import type { CardInstance, TableState } from '../tableReducer';
import type { RecordEntry } from './record/entries';
import { moveCards, type MovePlace } from './move';

/** To whom the cards are shown: the player alone (examine), or all players (reveal). */
export type ShownTo = 'player' | 'allPlayers';

/** What the primitive showed: the cards by id, and to whom. */
export interface Shown {
  ids: string[];
  to: ShownTo;
}

/**
 * The cards a selector names on `table`, in order. `count` is the top N of a `drawDeckTop`; `used` is the trigger entry
 * of a trigger's stage, whose `eventUnchosen` names the unchosen dilemmas of its `dilemmasChosen` event (by id, as the
 * `botAttempt` entry records them); those still on the dilemma pile are the `unchosenDilemmas`. The top of the dilemma
 * pile reads its own count (`shownCountOf`).
 */
export function shownCardsOf(
  table: TableState,
  of: ExamineOf,
  context: { count?: number; used?: RecordEntry; discardedCost?: number } = {},
): CardInstance[] {
  switch (of.kind) {
    case 'drawDeckTop':
      return table.drawDeck.slice(0, Math.max(0, context.count ?? of.count ?? 0));
    case 'dilemmaStack':
      return of.top ? table.dilemmaStack.slice(0, 1) : of.bottom ? table.dilemmaStack.slice(-1) : table.dilemmaStack;
    case 'unchosenDilemmas': {
      const used = context.used;
      const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventUnchosen) ? used.eventUnchosen : [];
      return table.dilemmaPile.filter((c) => ids.includes(c.id));
    }
    case 'hand':
      return table.hand;
    case 'dilemmaPileTop':
      return table.dilemmaPile.slice(0, shownCountOf(table, of.count, { discardedCost: context.discardedCost }));
  }
}

/**
 * The cards a `ShownCount` shows on `table` (#2308): its number, the player's completed missions of its type, or
 * `discardedCost`, the printed cost of the card the order's cost discarded (#2604), or (#3051) the personnel of a test
 * present with the ability's card `sourceId`, none with no source.
 */
export const shownCountOf = (table: TableState, count: ShownCount, context: { discardedCost?: number; sourceId?: string } = {}): number =>
  typeof count === 'number'
    ? Math.max(0, count)
    : count.kind === 'discardedCost'
      ? Math.max(0, context.discardedCost ?? 0)
      : count.kind === 'personnelPresent'
        ? presentPersonnelCount(table, context.sourceId, count.test)
        : completedPlanetMissionCount(table);

/**
 * Shows the cards `ids` to `to`, then, with `afterwards`, moves them there (`moveCards`); with none they stay where they
 * came from. Null when a move does not happen, so the caller keeps its table.
 */
export function showCards(
  table: TableState,
  ids: readonly string[],
  to: ShownTo,
  afterwards?: MovePlace,
): { table: TableState; shown: Shown } | null {
  const next = afterwards ? moveCards(table, ids, afterwards) : table;
  return next ? { table: next, shown: { ids: [...ids], to } } : null;
}
