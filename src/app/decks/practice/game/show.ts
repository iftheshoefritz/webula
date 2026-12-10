// The show primitive of the shared interpreter (#2307, #2266 › "The design"): which cards, to whom, and where they go
// afterwards. It is internal to the interpreter: no card row names it, and no step kind is one. The verbs `examine` and
// `reveal` (`game/examine.ts`) are built on it. Rulebook v4, Glossary › examine (p. 17): "When an effect says a player
// should examine a card, that card is shown only to that player. … If you are not told where to place the card
// afterward, return it to where it came from." Glossary › reveal (p. 19): "When an effect says to reveal a card, that
// card is shown to all players. … If you are not told where to place the card afterward, return it to where it came
// from." So by default nothing moves; an "afterwards" goes through the move primitive (`moveCards`).

import type { ExamineOf } from '../../../../lib/effectSteps';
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
 * `botAttempt` entry records them); those still on the dilemma pile are the `unchosenDilemmas`.
 */
export function shownCardsOf(table: TableState, of: ExamineOf, context: { count?: number; used?: RecordEntry } = {}): CardInstance[] {
  switch (of.kind) {
    case 'drawDeckTop':
      return table.drawDeck.slice(0, Math.max(0, context.count ?? 0));
    case 'dilemmaStack':
      return of.top ? table.dilemmaStack.slice(0, 1) : table.dilemmaStack;
    case 'unchosenDilemmas': {
      const used = context.used;
      const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventUnchosen) ? used.eventUnchosen : [];
      return table.dilemmaPile.filter((c) => ids.includes(c.id));
    }
    case 'hand':
      return table.hand;
  }
}

/**
 * Shows the cards `ids` to `to`, then, with `afterwards`, moves them there (`moveCards`); with none they stay where they
 * came from. Null when a move does not happen, so the caller keeps its table.
 */
export function showCards(table: TableState, ids: readonly string[], to: ShownTo, afterwards?: MovePlace): { table: TableState; shown: Shown } | null {
  const next = afterwards ? moveCards(table, ids, afterwards) : table;
  return next ? { table: next, shown: { ids: [...ids], to } } : null;
}
