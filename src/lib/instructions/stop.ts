// The data half of the instruction kind `stop` (#3224, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/stop.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a stop from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSelector } from '../effectSteps';
import type { InstructionSpec } from './index';
import { coverUsers } from './shared';

/**
 * The verb stop (#2315, Glossary › stopped, p. 19): the cards of the selector `of` that are still on the table and
 * unstopped, stopped. "Stop each personnel that used a skill to complete that mission." (#2263, Hostile Takeover) names
 * the users of the cover. It needs no input, so a take runs it at once.
 *
 * `randomPresent` (#2960, Tolian Soran Renegade Scientist's "randomly stop one of your personnel present"): one
 * unstopped personnel of the player's in the away team or crew of the ability's own card, that card among them, on the roll the page made at the take (`withShuffleOrders`), with no pick. With none
 * left, no one is stopped.
 */
export interface StopInstruction {
  kind: 'stop';
  of: CardSelector | { kind: 'randomPresent' };
}

/** "stop each personnel that used a skill to complete that mission" (#2263). */
export const stopEachUser = (): StopInstruction => ({ kind: 'stop', of: coverUsers() });
/** "stop that personnel" (#2600): the personnel of the trigger's event the use names (`eventSubject`). */
export const stopEventSubject = (): StopInstruction => ({ kind: 'stop', of: { kind: 'eventSubject' } });
/** "Stop this personnel." (#2784, Larson Security Team Member): the verb stop on the ability's own card. */
export const stopThis = (): StopInstruction => ({ kind: 'stop', of: { kind: 'thisCard' } });
/** "randomly stop one of your personnel present" (#2960): the verb stop on one personnel present, rolled by the page. */
export const stopRandomPresent = (): StopInstruction => ({ kind: 'stop', of: { kind: 'randomPresent' } });

export const stopSpec: InstructionSpec<StopInstruction> = {
  follows: () => true,
};
