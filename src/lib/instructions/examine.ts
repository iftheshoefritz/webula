// The data half of the instruction kind `examine` (#3225, #3167): its types, its builders and its spec. The game half
// is `src/app/decks/practice/game/instructions/examine.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports an examine from there as before. The checks of the take that read a card's test
// (`examineTakes`, `examineTakeMax`, `examineTakeMin`) stay in `effectSteps.ts`, beside `downloadTakes`.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import type { ExamineOf, ShownCount } from './shared';

/** How many cards an examine may take: a fixed number, or one for each different card of the core with a keyword. */
export type ExamineTakeCount = { kind: 'fixed'; count: number } | { kind: 'differentCoreKeyword'; keyword: string };

/** Where the cards not taken go; `'shuffled'` (#3089, Areel Shaw) leaves them on top for the shuffle instruction after it. */
export type ExamineRest = 'bottomOrdered' | 'topOrdered' | 'topOrBottom' | 'shuffled';

/** An examine of the top of the draw deck, the default selector: the player takes some and places the rest. */
export interface ExamineDrawDeckInstruction {
  kind: 'examine';
  of?: { kind: 'drawDeckTop' };
  /** The cards of the top of the draw deck it examines. */
  count: number;
  /**
   * A count read when the stage runs (#3051), which replaces `count` (`withExamineCount`): Kilana Dissembling Envoy's
   * "a number of cards from the top of your deck equal to the number of your Changelings present".
   */
  countOf?: Exclude<ShownCount, number>;
  /**
   * The cards of the bottom of the draw deck it examines too (#3089), Hikaru Sulu Senior Helmsman's "the top two cards of
   * your deck and the bottom two cards of your deck". A card that is both is examined once.
   */
  andBottom?: number;
  take: ExamineTakeCount;
  /** Whether a card must be taken once the cards are examined (Requisitions Drone), or "you may" take one. */
  mustTake: boolean;
  /**
   * The examined cards a later instruction of the effect places (#2439, #2497): Cardassian Protectorate's "place one of them
   * on this event, and take the other two", `leaves: 1`. The take is then exactly `min(count, examined - leaves)`, not
   * "up to" it: with fewer cards the effect does as much as it can, in the card's order (Glossary › actions ›
   * Effects, p. 15: "you must perform as much as you can and ignore the rest").
   */
  leaves?: number;
  /**
   * The shared card test of a download (#2309), OR-ed across the list by `downloadTakes`: "an interrupt or a Temporal
   * card" is two tests, `{ types: ['interrupt'] }` and `{ keywords: ['temporal'] }`.
   */
  test?: DownloadTest[];
  /** The words of the test, for the panel: "an event". */
  testText?: string;
  /**
   * Where the cards not taken go, in the player's order: the bottom of the draw deck (`'bottomOrdered'`), back on
   * top (`'topOrdered'`, "Replace those cards in any order"), or each to the top or the bottom (`'topOrBottom'`,
   * "place it on the top or bottom of your deck").
   */
  rest: ExamineRest;
  /**
   * The places of the cards not taken, one card each, in the card's order (#2619, Cryptic Revelation): "Take one card
   * into hand, place one card on the bottom of your deck, and remove one card from the game", `['bottom', 'removed']`
   * with `rest: 'bottomOrdered'`. The player assigns them (`input.bottom`, `input.removed`); with fewer cards the first
   * places get them, "as much as you can" (Glossary › actions › Effects, p. 15). A card removed from the game stays in
   * the discard pile, flagged (`removeFromGame.ts`).
   */
  restEach?: ('bottom' | 'removed')[];
  /**
   * "Reveal the top four cards of your deck" (#2619, You Could Be Invaluable): the cards are shown to all players, not
   * the player alone (Glossary › reveal, p. 19), so the record names every one of them and the event is `cardsRevealed`.
   */
  reveal?: true;
  may?: boolean;
  /**
   * The end of the dilemma pile it examines instead of the top of the draw deck (#2567, Tampering With Time's "examine
   * the top three cards of an opponent's dilemma pile", or "the bottom three"): with no take, the cards go back to
   * the top or the bottom of that pile in the player's order (`rest: 'topOrBottom'`). In a practice game the opponent's
   * pile is the bot's, the table's dilemma pile, so the record counts the cards and names none (#1561).
   */
  dilemmaPile?: 'top' | 'bottom';
}

/**
 * An examine of another selector (#2307): the cards are shown to the player and stay where they are, "return it to where
 * it came from" (Glossary › examine, p. 17). The record counts them and names none, so neither the save nor the log
 * holds the bot's dilemmas (#1561).
 */
export interface ExamineInPlaceInstruction {
  kind: 'examine';
  of: Exclude<ExamineOf, { kind: 'drawDeckTop' }>;
  may?: boolean;
}

export type ExamineInstruction = ExamineDrawDeckInstruction | ExamineInPlaceInstruction;

/** The selector of an examine: its `of`, or the top of the draw deck. */
export const examineOf = (step: ExamineInstruction): ExamineOf => step.of ?? { kind: 'drawDeckTop' };

/** Whether an examine is of the top of the draw deck, the one that takes cards into hand. */
export const examinesDrawDeck = (step: ExamineInstruction): step is ExamineDrawDeckInstruction => examineOf(step).kind === 'drawDeckTop';

/** The cards an examine looks at: the instruction's number, or the whole draw deck when it holds fewer. */
export const examineCount = (step: Pick<ExamineDrawDeckInstruction, 'count'>, deck: number): number =>
  Math.max(0, Math.min(step.count, deck));

/** An examine that takes no card and puts the `count` examined cards back, on top or to either end (#2017). */
export const examineReplace = (count: number, rest: 'topOrdered' | 'topOrBottom'): ExamineDrawDeckInstruction => ({
  kind: 'examine',
  count,
  take: { kind: 'fixed', count: 0 },
  mustTake: false,
  rest,
});
/** An examine of `count` cards of one end of the dilemma pile, each put back on its top or its bottom (#2567). */
export const examineDilemmaPileReplace = (count: number, end: 'top' | 'bottom'): ExamineDrawDeckInstruction => ({
  ...examineReplace(count, 'topOrBottom'),
  dilemmaPile: end,
});
/** An examine of a selector other than the draw deck (#2307): the cards shown to the player, none moved. */
export const examineCards = (of: ExamineInPlaceInstruction['of']): ExamineInPlaceInstruction => ({ kind: 'examine', of });

export const examineSpec: InstructionSpec<ExamineInstruction> = {
  // Every examine leads a stage of its own.
  follows: () => false,
};
