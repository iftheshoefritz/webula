// The data half of the instruction kind `return` (#3223, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/return.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a return from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import type { EventsInPlayOf } from './shared';

/**
 * The verb return (#2553), the effect's: the events in play of its selector, which the player picks, each to its
 * owner's hand, which in a practice game is the player's own. Rule of Acquisition #76's "Return a Rule to its owner's
 * hand.": `exactly` one event of the test, the order's own card among the candidates (`destroyEventCandidates`); with
 * fewer candidates than `count`, every one, so with none the instruction has no effect: "you may take that action even if it
 * will have no effect." (Glossary › actions › Effects, p. 15). The cards placed on an event go to the discard pile, as
 * a destroy's do. A cost's return is the cost step's (`CostReturnOf`). Its event is `returned`.
 *
 * `randomPresent` (#2784, Rachel Garrett Displaced Captain's "randomly return one of your personnel present to his or her
 * owner's hand"): one other unstopped personnel of the player's in the away team or crew of the ability's own card, which
 * the page rolls (`withShuffleOrders`), with no pick. "You cannot use another card's text to affect one of your stopped
 * personnel" (Glossary › stopped, p. 20). With none left the instruction has no effect.
 *
 * `eventSubject` (#2880): the personnel the trigger's use named (`CardSelector`), each still in play, to the hand, with
 * no pick: Phlox Damaged Doctor's "return that personnel to his or her owner's hand", Elim Garak Plain, Simple Tailor's
 * "take this personnel into your hand". With none in play the instruction has no effect.
 *
 * `commandedPersonnel` (#2910): one unstopped personnel the player commands that passes `test`, the player's pick, Willard
 * Decker Recommended Replacement's "return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand":
 * the played card itself may be the one. Not a "may": with a candidate the player must pick one; with none the instruction has
 * no effect. "You cannot use another card's text to affect one of your stopped personnel" (Glossary › stopped, p. 20).
 */
export interface ReturnInstruction {
  kind: 'return';
  of: ReturnOf;
}

/** The selectors of the effect's verb return (`ReturnInstruction`). */
export type ReturnOf =
  | EventsInPlayOf
  | { kind: 'randomPresent' }
  | { kind: 'eventSubject' }
  | { kind: 'commandedPersonnel'; test: DownloadTest[]; testText: string };

/** "Return a Rule to its owner's hand." (#2553): the verb return, one event in play of `test` the player picks. */
export const returnEvent = (testText: string, test: DownloadTest[]): ReturnInstruction => ({
  kind: 'return',
  of: { kind: 'eventsInPlay', exactly: { count: 1, test, testText } },
});
/** "Randomly return one of your personnel present to his or her owner's hand" (#2784): the verb return, on the page's roll. */
export const returnRandomPresent = (): ReturnInstruction => ({ kind: 'return', of: { kind: 'randomPresent' } });

export const returnSpec: InstructionSpec<ReturnInstruction> = {
  // Every return leads a stage of its own.
  follows: () => false,
};
