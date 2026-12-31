// The data half of the instruction kind `take` (#3228, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/take.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a take from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { CardSource, DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The cards a `take` takes (#2360), a selector of the verb take:
 * - `pickedFromSource`: the player picks 0 to `upTo` cards of `source` that pass `test`, then those of `orFrom` after
 *   them; one must be taken while one is there. A cost paid first, such as a discard from the top of the deck, has
 *   already put its cards in the discard pile, so they are candidates. "take a [TNG] card in your discard pile into
 *   hand" (#2197, U.S.S. Phoenix Wayward Starship), "take an Artifact or event from your discard pile into hand" (#2264,
 *   T'Pol Non-believer), "take one of your personnel from an opponent's brig or from your discard pile into hand"
 *   (#2264, #2318, Kira Nerys Impassioned Major, the bot's brig);
 * - `eachFromSource`: each card of `source` that passes `test`, with no pick: "shuffle each non-Human [SF] personnel
 *   that you own that has been removed from the game into his or her owner's deck" (#2282, Elder T'Pol Displaced
 *   Survivor, the source `removedFromGame`).
 * `testText` names the cards for the panel: "[TNG] card".
 */
export type TakeOf =
  | {
      kind: 'pickedFromSource';
      source: CardSource;
      upTo: number;
      orFrom?: CardSource;
      test: DownloadTest[];
      testText: string;
      /** Exactly `upTo`, or every candidate when fewer (#2531, Invocation of Kosst Amojan's "take two personnel"). */
      exactly?: true;
    }
  | { kind: 'eachFromSource'; source: CardSource; test: DownloadTest[]; testText: string };

/**
 * Where a take puts its cards (#2360): into the `hand`, which is not in play, so a take there is no place (Glossary ›
 * play and place, p. 18); or into the `drawDeck`, at its top, for the row's `shuffle` after it to shuffle in; or into
 * the `discardPile` (#2879), for the cards removed from the game, which the table keeps there flagged: the take clears
 * the flag, so they are back in the game. Benjamin Sisko Man of Two Worlds' "take each personnel you own that has been
 * removed from the game and place them in your discard pile".
 */
export type TakeTo = { kind: 'hand' } | { kind: 'drawDeck' } | { kind: 'discardPile' };

/**
 * The verb take (#2360, `game/instructions/take.ts`): the cards of `of` go to `to`. A card taken from the discard pile into the hand
 * goes through the show primitive, shown to all players: Glossary › discarding (p. 17), "Whenever you take a card from
 * your discard pile, you must reveal that card to all players." Its event is `taken`. The records keep the shape the
 * one-card kind `fromDiscardToDeck` wrote, `fromDiscard`.
 */
export interface TakeInstruction {
  kind: 'take';
  of: TakeOf;
  to: TakeTo;
  /** A take the player may skip (#2872, Ilia Probing Simulacrum's "you may shuffle two personnel from your discard pile"). */
  may?: true;
}

/**
 * "take a [TNG] card in your discard pile into hand" (#2197, #2360): the verb take, revealed to all players. With
 * `exactly` (#2531), "take two personnel": exactly `upTo`, or each candidate when fewer.
 */
export const fromDiscardToHand = (upTo: number, testText: string, test: DownloadTest[], exactly?: true): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText, ...(exactly ? { exactly } : {}) },
  to: { kind: 'hand' },
});
/**
 * "shuffle up to ten cards that are personnel or ships from your discard pile into your deck" (#2530, Tacking Into the
 * Wind): the verb take, 0 to `upTo` picked cards of the discard pile that pass `test`, into the draw deck, for the row's
 * `shuffle` after it to shuffle in.
 */
export const fromDiscardIntoDeck = (upTo: number, testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText },
  to: { kind: 'drawDeck' },
});
/** "shuffle each … that has been removed from the game into his or her owner's deck" (#2282, #2360): the verb take, each one. */
export const removedToDeck = (testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'eachFromSource', source: { kind: 'removedFromGame' }, test, testText },
  to: { kind: 'drawDeck' },
});
/** "take one of your personnel from an opponent's brig or from your discard pile into hand" (#2264, #2360): the verb take. */
export const fromDiscardOrBotBrigToHand = (upTo: number, testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, orFrom: { kind: 'botBrig' }, test, testText },
  to: { kind: 'hand' },
});

// It leads a stage of its own: it waits for the player's input.
export const takeSpec: InstructionSpec<TakeInstruction> = {
  follows: () => false,
};
