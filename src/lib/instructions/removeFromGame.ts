// The data half of the instruction kind `removeFromGame` (#3223, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/removeFromGame.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a removeFromGame from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSource, DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The cards a `removeFromGame` takes (#2297), a selector of the verb remove from the game:
 * - `pickedDilemma`: "choose a dilemma with no cards on it in your core or on your mission and remove it from the game"
 *   (#2013, Borg Nanoprobes). The player picks one dilemma of the core or placed on any of their mission cards whose own
 *   `placedOn` is empty, never one under a mission. With `inCore` (#2402, Old Feelings' "a dilemma that has no cards on it in
 *   your core"), only those of the core. With `onMission` (#3053, Jane Taylor's "remove a Harbinger dilemma on a mission
 *   from the game"), only one placed on a mission card that passes its test, cards on it or not. With no such dilemma the
 *   instruction has no effect, and the player ends it (Glossary › actions › Effects, p. 15). With `pileTop` (#3090, Spock
 *   Science Officer's "examine the top four dilemmas of an opponent's dilemma pile and remove one from the game"), only
 *   one of the top `pileTop` cards of the table's dilemma pile; the others stay on top in the same order.
 * - `dilemmaPileTop`: the top `count` cards of the player's own dilemma pile, with no pick (#2284, Rayva Bureaucratic
 *   Ally's "each player removes the top two cards of his or her dilemma pile from the game"). In a bot game the dilemma
 *   pile of the table is the bot's, and no bot instruction removes from it, so the instruction removes nothing there.
 * - `revealedThisWay`: the cards the reveal of the stage's lead revealed (#2308, "the cards revealed this way", a
 *   selector of control flow), each with a copy beneath one of the player's missions of `withCopyBeneath`, by dilemma
 *   title, completed or not, with no pick: Joachim Sensible Challenger's "Remove each revealed dilemma that has a copy
 *   beneath your planet mission from the game."
 * - `thisCard`: the resolving event itself, "Remove this event from the game." (#2545, Common Purpose), as the last instruction
 *   of its resolve model, with no pick. The end of that stage (`finishResolving`) moves the event out of the resolving
 *   zone, removed from the game because its text says so (`removesItselfFromGame`), so the instruction moves nothing itself. A
 *   stage of its own lets the player confirm it after the play's choice. In an order (#2697), the interrupt the order
 *   played, which leaves the resolving zone removed from the game at once: Historical Monitor's "remove this interrupt
 *   from the game", one answer of a `chooseOne`, so no static `removeFromGame` of the row.
 * - `pickedFromSource` (#2543): 0 to `upTo` cards of `source` the player picks, Bajoran Gratitude Festival's "Remove up
 *   to four cards in your discard pile from the game". The discard pile's source leaves out the cards already removed
 *   from the game, which the table keeps there too (`sourceCardsOf`). With `atLeast` (#2657), the pick takes that many
 *   or more, Frantic Probe's "remove one or more of those dilemmas from the game" from the drawn dilemmas; with fewer
 *   cards in the source the instruction cannot run.
 * - `randomFromSource` (#2689): one card of `source` at random, with no pick, Warrior's Resolve's "Randomly select a card
 *   in your discard pile to be removed from the game". Glossary › selections (p. 19): "shuffle together all eligible cards
 *   … and let your opponent indicate a single card, at random". The page rolls it before the dispatch, as it rolls
 *   `randomFromHand`, so undo and reload remove the same card. The removed card is the stage's pick, which a `modify`'s
 *   `byPickedCost` after it reads. An empty source removes nothing (Glossary › actions › Effects, p. 15).
 * - `sourceCard` (#2457): the trigger row's own card wherever it now is, with no pick: Annexation Drone's and
 *   Pemberton's "When you lose command of this personnel, remove it from the game.", from the bot's `botCommanded`. A
 *   card gone already removes nothing. Distinct from `thisCard`, the resolving event.
 * - `eventSubject` (#3276): the personnel the trigger's use named (`eventSubjects` of its `triggerUsed` entry), fixed
 *   before its cost is paid, with no pick: Singular Purpose's "destroy this event to remove that personnel from the
 *   game". A personnel who left the table or was removed already is not removed (Glossary › actions › Effects, p. 15).
 */
export type RemoveOf =
  | { kind: 'pickedDilemma'; inCore?: true; onMission?: { test: DownloadTest[]; testText: string }; pileTop?: number }
  | { kind: 'thisCard' }
  | { kind: 'sourceCard' }
  // With `orEach` (#3044), `atLeast` or each card of the source when it holds fewer: Dukat Pah-Wraith Puppet's "remove two
  // cards", an effect that does as much as it can (Glossary › actions › Effects, p. 15), where a cost must be paid in full.
  | { kind: 'pickedFromSource'; source: CardSource; upTo: number; atLeast?: number; orEach?: true }
  | { kind: 'randomFromSource'; source: CardSource }
  // Each card of `source` that passes `test`, with no pick (#2639): Cultist Attack's "removes all interrupts in his or
  // her discard pile from the game". The discard pile's source leaves out the cards removed already (`sourceCardsOf`).
  | { kind: 'eachFromSource'; source: CardSource; test: DownloadTest[]; testText: string }
  | { kind: 'dilemmaPileTop'; count: number }
  // Joachim (#2308): each revealed dilemma with a copy beneath the player's planet mission. Helen Noel Enterprise
  // Psychiatrist (#3090): each with a printed cost of `costAtLeast` or more that `requiresNoSkill`, read from its text
  // (`textRequiresSkill`), since a play has no attempt for the bot's model to read.
  | { kind: 'revealedThisWay'; withCopyBeneath: 'planet' }
  | { kind: 'revealedThisWay'; costAtLeast: number; requiresNoSkill: true }
  // The dilemma the trigger's `aboutToReturn` event names, while it is the face-up top card of the dilemma stack (#2637,
  // Ambitious Intellect's "remove that dilemma from the game"), no pick. Its Resolve ends there, as Playing by the
  // Rules' place ends it, so the return does not follow.
  | { kind: 'eventDilemma' }
  | { kind: 'eventSubject' };

/**
 * The verb remove from the game (#2297, `game/instructions/removeFromGame.ts`), of the cards of its selector (`RemoveOf`). Glossary ›
 * remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other cards in the
 * game." The table keeps such a card in the discard pile, flagged `removedFromGame`.
 */
export interface RemoveFromGameInstruction {
  kind: 'removeFromGame';
  of: RemoveOf;
  /**
   * "You may remove two cards in your discard pile from the game to …" (#2849, Winn Adami Uneasy Shepherd): a "may" cost
   * instruction, whose Skip leaves the instructions after it unrun, as Pemberton's "you may lose 5 points to …".
   */
  may?: true;
}

/** "Remove up to `upTo` cards in your discard pile from the game" (#2543, Bajoran Gratitude Festival): the player's pick. */
export const removeFromDiscardUpTo = (upTo: number): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo },
});
/** "removes all interrupts in his or her discard pile from the game" (#2639, Cultist Attack): each card of the test. */
export const removeEachFromDiscard = (testText: string, test: DownloadTest[]): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'eachFromSource', source: { kind: 'discardPile' }, test, testText },
});
export const removeDilemmaFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'pickedDilemma' } });
/** "Remove this event from the game." (#2545): the resolving event, as the last instruction of its resolve model. */
export const removeThisFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'thisCard' } });
/** "remove that personnel from the game" of a trigger row (#3276): the personnel its use named. */
export const removeEventSubjectFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'eventSubject' } });
/** "remove it from the game" of a trigger row (#2457): the row's own card, wherever it now is. */
export const removeSourceFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'sourceCard' } });
export const removeTopDilemmasFromGame = (count: number): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'dilemmaPileTop', count },
});
/** "Remove each revealed dilemma that has a copy beneath your planet mission from the game." (#2308) */
export const removeRevealedDilemmasFromGame = (withCopyBeneath: 'planet'): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'revealedThisWay', withCopyBeneath },
});

export const removeFromGameSpec: InstructionSpec<RemoveFromGameInstruction> = {
  // A pick, and a card of a source at random, lead a stage; every other selector needs no input.
  follows: (i) => i.of.kind !== 'pickedDilemma' && i.of.kind !== 'pickedFromSource' && i.of.kind !== 'randomFromSource',
};
