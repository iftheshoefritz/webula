// The data half of the instruction kind `discard` (#3222, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/discard.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a discard from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import type { FromHand } from './shared';

/**
 * Which cards a discard takes (#2329, `DiscardInstruction`): `drawDeckTop`, the top of the draw deck, a fixed `count` or as
 * many as the printed cost of the card the download before it took (#1904, Quintessence), as many as the deck holds;
 * `fromHand` (#2353), the cards of the hand the player picks; or `randomFromHand` (#2531, Disruptive Presence's "then
 * discard a random card from hand"), one card of the hand as the instructions before it leave it, at random, which the page
 * rolls before the dispatch (`withShuffleOrders`), so undo, redo and a reload discard the same card. Glossary ›
 * selections (p. 19): "When a card is to be chosen by random selection, shuffle together all eligible cards … and let
 * your opponent indicate a single card, at random". A resolving event is not in the hand, so never a candidate; an
 * empty hand discards nothing.
 */
export type DiscardOf = DrawDeckTopDiscard | DrawDeckBottomDiscard | FromHand | { kind: 'randomFromHand' };

/**
 * The bottom of the draw deck a discard takes (#2911, Kira Nerys Rescuer's "place the bottom two cards of your deck in
 * your discard pile"): the bottom `count` cards, as many as the deck holds, with no pick.
 */
export interface DrawDeckBottomDiscard {
  kind: 'drawDeckBottom';
  count: number;
}

/** The top of the draw deck a discard takes (`DiscardOf`). */
export interface DrawDeckTopDiscard {
  kind: 'drawDeckTop';
  // `perPick` (#3056, Robin Lefler Mission Specialist's "Discard a card from the top of your deck for each personnel
  // beamed this way"): one for each card the stage's lead moved, as many as the deck holds.
  count: number | { kind: 'downloadedCost' } | { kind: 'perPick' };
  /**
   * A cost (#2872, Broca "Leader" of the Cardassian Union's "you may discard the top six cards of your deck to score 5
   * points"): "The costs for an action are usually listed before the word 'to'" (Glossary › actions, p. 15), and a cost
   * is paid in full or not at all, so with fewer than `count` cards in the deck the stage is refused. Absent: as many as
   * the deck holds.
   */
  cost?: true;
}

/**
 * The verb discard (#2329, Play and Draw Cards › Important Game Terms, p. 9): "Discard means that the card comes from
 * a player's hand or deck." The cards of `of` to the discard pile. The top of the draw deck needs no input, so it runs
 * with the instruction before; cards of the hand are the player's pick, a stage of their own, a "may" with `may`.
 */
export interface DiscardInstruction {
  kind: 'discard';
  of: DiscardOf;
  may?: boolean;
}

/** The verb discard on cards of the hand the player picks (#2353): the instruction the one-card kind `discardFromHand` was. */
export const discardFromHand = (count: number, may = false, test?: DownloadTest[]): DiscardInstruction & { of: FromHand } => ({
  kind: 'discard',
  of: { kind: 'fromHand', count, ...(test ? { test } : {}) },
  ...(may ? { may } : {}),
});
/** "discard a random card from hand" (#2531): the verb discard, one card of the hand at random, with no pick. */
export const discardRandomFromHand = (): DiscardInstruction => ({ kind: 'discard', of: { kind: 'randomFromHand' } });
export const discardTopByDownloadedCost = (): DiscardInstruction => ({
  kind: 'discard',
  of: { kind: 'drawDeckTop', count: { kind: 'downloadedCost' } },
});

export const discardSpec: InstructionSpec<DiscardInstruction> = {
  // The top or the bottom of the draw deck, and a random card of the hand, need no pick; the hand's pick leads a stage.
  follows: (i) => i.of.kind === 'drawDeckTop' || i.of.kind === 'drawDeckBottom' || i.of.kind === 'randomFromHand',
};
