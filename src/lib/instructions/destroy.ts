// The data half of the instruction kind `destroy` (#3222, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/destroy.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a destroy from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import type { EventsInPlayOf } from './shared';

/**
 * Which cards a destroy takes (#2329, `DestroyInstruction`):
 * - `thisCard`: the trigger's source card, an event of the core, with the cards placed on it ("At the end of your turn,
 *   destroy this event.", #2190, Sickbay);
 * - `eventsInPlay` (#2347): the events in play the player picks, in the core or placed on a mission card, each to its
 *   owner's discard pile, which in a practice game is the player's own (`destroyEventCandidates`). With no `exactly`,
 *   one event ("Destroy an event.", #2014), or none while no event is in play: "you may take that action even if it
 *   will have no effect." (Glossary › actions › Effects, p. 15). With `exactly`, exactly `count` events of `test`,
 *   picked in one stage (#2282, Azetbur Visionary Chancellor's "destroy three of your Assault and/or Maneuver events to
 *   score 10 points"); the row offers only while that many are in play.
 */
export type DestroyOf = { kind: 'thisCard' } | EventsInPlayOf;

/**
 * The verb destroy (#2329, Play and Draw Cards › Important Game Terms, p. 9): "Destroy and Kill mean that the card comes
 * from in play." The cards of `of` to the discard pile. `thisCard` needs no pick, so a take runs it at once; with the
 * card gone already, the instruction has no effect. `eventsInPlay` waits for the player's pick (`destroyNeedsNoPick`).
 */
export interface DestroyInstruction {
  kind: 'destroy';
  of: DestroyOf;
  /** A "may" (#2873), the lead of its stage: Kira Nerys Defiant Leader's "you may destroy an event", whose Skip destroys none. */
  may?: true;
}

/** "Destroy an event." (#2014, #2347): the verb destroy, one event in play the player picks; "you may destroy" with `may`. */
export const destroyEvent = (opts: { may?: boolean } = {}): DestroyInstruction => ({
  kind: 'destroy',
  of: { kind: 'eventsInPlay' },
  ...(opts.may ? { may: true as const } : {}),
});
/** Exactly `count` events in play of `test` (#2282, #2347): the verb destroy. */
export const destroyEvents = (count: number, testText: string, test: DownloadTest[]): DestroyInstruction => ({
  kind: 'destroy',
  of: { kind: 'eventsInPlay', exactly: { count, test, testText } },
});
export const destroyThis = (): DestroyInstruction => ({ kind: 'destroy', of: { kind: 'thisCard' } });
/** Whether a destroy runs with no pick of the player (#2347): this card does, the events in play wait for the pick. */
export const destroyNeedsNoPick = (step: DestroyInstruction): boolean => step.of.kind === 'thisCard';

export const destroySpec: InstructionSpec<DestroyInstruction> = {
  follows: destroyNeedsNoPick,
};
