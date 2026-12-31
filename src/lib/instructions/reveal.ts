// The data half of the instruction kind `reveal` (#3225, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/reveal.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a reveal from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import type { ExamineOf } from './shared';

/**
 * "Reveal your hand" (#2175, Briori Sector, #2307): the cards of the selector, shown to all players, named in the log.
 * A reveal of one card of the top of the draw deck (#2874) makes it the stage's pick, which a draw after it reads
 * (`ifPicked`): Rata Profiteer's "you may reveal the top card of your deck. If it is an event, you may draw two cards."
 * With `may`, the lead of a "may" stage.
 */
export interface RevealInstruction {
  kind: 'reveal';
  of: ExamineOf;
  may?: boolean;
  /**
   * "Reveal cards from the top of your deck equal to the cost of an event in your core" (#2875, B'Etor Ambitious
   * Renegade), with a `drawDeckTop` of no `count`: as many as the printed cost of the event of the core the player picks
   * (`input.ids`). With no event in the core, none.
   */
  byCoreEventCost?: true;
  /** "Take each Treachery personnel revealed into your hand" (#2875): each revealed card of the test goes to the hand. */
  takeEach?: { test: DownloadTest[]; testText: string };
  /**
   * "Discard all interrupts revealed this way" (#3053, Edward Jellico Brusque Martinet): each revealed card of the test
   * goes to the discard pile; the rest stay on top in the same order.
   */
  discardEach?: { test: DownloadTest[]; testText: string };
}

/** A reveal of the cards of a selector (#2307): shown to all players, none moved. */
export const revealCards = (of: ExamineOf): RevealInstruction => ({ kind: 'reveal', of });

export const revealSpec: InstructionSpec<RevealInstruction> = {
  // Every reveal leads a stage of its own.
  follows: () => false,
};
