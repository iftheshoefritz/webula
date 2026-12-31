// The data half of the instruction kind `draw` (#3219, #3167): its types, its builders and its spec. The game half,
// the run, the prompt and the record, is still in `src/app/decks/practice/game` (#3217). `src/lib/effectSteps.ts`
// re-exports this file, so a card definition imports a draw from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSelector, CardSource, CostBound, DownloadTest, PerMissionTest } from '../effectSteps';
import type { Condition } from '../tableView';
import type { InstructionSpec } from './index';
import { coverUsers } from './shared';

/** The cards of a draw instruction. */
export type DrawCount =
  // A fixed number; `withoutCompleted` instead while the player commands no completed mission (#1745), or `instead`'s
  // count while its condition of the table holds at the played card's place, read when the stage runs (#2874): Vash
  // Treasure Hunter's "draw a card (or, if {Jean-Luc Picard} is at this mission, draw two cards instead)".
  | { kind: 'fixed'; count: number; withoutCompleted?: number; instead?: DrawInstead }
  // Up to `count`, a number the player picks from 0 (#1800).
  | { kind: 'upTo'; count: number }
  // The printed cost of a personnel the player picks, stopped or not, never the brig (#1739). With `present` (#2916),
  // only an unstopped personnel present with the trigger's source card, the source too: "Each of your cards in the same
  // place … is present with each other card in that place" (Other Important Rules › Present, p. 13). With `upTo`, any
  // number from 0 to that cost, the player's pick: Jadzia Dax Soldier of Fortune's "draw cards up to the cost of a
  // personnel present".
  | { kind: 'personnelCost'; present?: true; upTo?: true }
  // `count` when the card the instruction before picked passes the shared card test, else none (#1746, #2319): Second
  // Edition's "If that personnel is an [AU] personnel, draw a card".
  // With `andPlayed` (#2512), the card of the trigger's `played` event must pass the test too, the card the use recorded
  // (`eventPlayed`): Noble Intentions' "If neither of those personnel are Human, you may draw a card".
  | { kind: 'ifPicked'; test: DownloadTest[]; count: number; andPlayed?: true }
  // One for each mission of the player that passes the test, read when the stage runs (#2148): Purification Drone's "a
  // card for each of your missions worth 50 or more points", Ortakin's "for each non-headquarters mission you command
  // that requires Treachery".
  | ({ kind: 'perMission' } & PerMissionTest)
  // One for each card of the selector `of` that passes the test (#2283, #2315): Building a Bridge's "for each Vorta that
  // used any of his or her skills to complete that mission, … you may draw a card", the users of the cover; Fajo's
  // Menagerie's "draw a card for each non-Hand Weapon equipment you command" (#2403), the cards the player commands.
  // With `distinctTitles` (#2697), two cards of one title count once, and with `limit` the count stops there: Historical
  // Monitor's "Draw a card for each different Temporal event you command (limit 4)".
  | { kind: 'perUser'; of: CardSelector; test: DownloadTest[]; distinctTitles?: true; limit?: number }
  // One for each different affiliation among the personnel of the selector `of`, read when the stage runs (#2544):
  // Common Cause's "Count the number of different affiliations among your personnel, then draw that many cards."
  | { kind: 'perAffiliation'; of: CardSelector }
  // The printed cost of the card the instruction before picked, none with no pick (#2547): Worth the Price's "Destroy an event.
  // The player who commands that event may draw cards equal to its cost." The destroy's pick (`eventsInPlay`) feeds it,
  // as a pick feeds `ifPicked`.
  | { kind: 'pickedCost' }
  // As many as the cards the stage's lead took (#2543): Bajoran Gratitude Festival's "Remove up to four cards in your
  // discard pile from the game, then draw an equal number of cards." The removal's pick feeds it; none with no pick.
  | { kind: 'perPick' }
  // As many as the cards of the hand the player sets aside (#2569): "choose any number of cards in your hand and set them
  // aside face down. Draw an equal number of cards". The draw leads its stage and its pick is any number of cards of the
  // hand (`ids`), none included. The table has no place aside: the cards stay in the hand while the draw takes the top of
  // the deck, which they are not in, and a `place` of `setAside` after it puts them where the card says.
  | { kind: 'setAsideFromHand' }
  // The printed costs of the cards of the selector `of`, added up, read wherever the cards are as the stage runs (#2637):
  // Shri-tal's "draw cards equal to that personnel's cost", the killed personnel in the discard pile.
  | { kind: 'selectedCost'; of: CardSelector }
  // One for each card of `source` that passes the test, read on the table as the stage started, so a take of the same
  // cards earlier in the stage does not change it, and never more than `limit` (#2639): Rebuilding the Fleet's "counts the
  // number of ships costs 6 or more in his or her discard pile. Then … shuffles each personnel and ship … into his or her
  // deck and draws cards equal to the number of ships counted (limit 6)."
  | { kind: 'perSourceCard'; source: CardSource; test: DownloadTest[]; limit?: number }
  // A number the order's cost recorded (#3052, `CostBound`), 0 with none: Seven of Nine Part of the Greater Whole's "Place
  // your Drone present on the bottom of his or her owner's deck to draw a number of cards equal to that Drone's cost", the
  // printed cost of the card the cost placed (`placedCost`).
  | { kind: 'recordedCost'; of: CostBound };

/** Another count of a fixed draw while `while` holds (#2874), a condition of the table at the played card's place. */
export interface DrawInstead {
  count: number;
  while: Condition;
}

export interface DrawInstruction {
  kind: 'draw';
  count: DrawCount;
  may?: boolean;
  /** "Make each player draw a card" (#2175, U.S.S. Oberth): the bot of a bot game draws too, with no effect. */
  eachPlayer?: true;
  /**
   * "draw an additional dilemma", "draw an equal number of dilemmas" (#2657): from the dilemma pile into the dilemma hand,
   * each a counted draw of the attempt's choice (`Attempt.drawn`), as a tap on the pile in the choice draws, and a draw
   * that reaches a face-up dilemma shuffles the pile first (`drawReshuffles`). It follows the instruction whose picks it counts.
   */
  from?: 'dilemmaPile';
}

// The instruction builders of the registries' rows.
export const draw = (count: number, opts: { withoutCompleted?: number; instead?: DrawInstead; may?: boolean } = {}): DrawInstruction => ({
  kind: 'draw',
  count: {
    kind: 'fixed',
    count,
    ...(opts.withoutCompleted !== undefined ? { withoutCompleted: opts.withoutCompleted } : {}),
    ...(opts.instead ? { instead: opts.instead } : {}),
  },
  ...(opts.may ? { may: true } : {}),
});
export const drawUpTo = (count: number, may = true): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'upTo', count },
  ...(may ? { may } : {}),
});
export const drawPersonnelCost = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'personnelCost' } });
export const drawIfPicked = (test: DownloadTest[], count: number, andPlayed?: true): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'ifPicked', test, count, ...(andPlayed ? { andPlayed } : {}) },
});
/**
 * "The player who commands that event may draw cards equal to its cost" (#2547, Worth the Price): a draw of the printed
 * cost of the card the instruction before picked. It runs with that instruction, an automatic instruction, so its "may" is taken: a player
 * declines a draw only with an empty deck, where it draws none, as Noble Intentions' "you may draw a card" (#2512).
 */
export const drawPickedCost = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'pickedCost' } });
export const eachPlayerDraws = (count: number): DrawInstruction => ({ kind: 'draw', count: { kind: 'fixed', count }, eachPlayer: true });
export const drawPerMission = (test: PerMissionTest): DrawInstruction => ({ kind: 'draw', count: { kind: 'perMission', ...test } });
/** "for each Vorta that used any of his or her skills to complete that mission, … draw a card" (#2283). */
export const drawPerUser = (test: DownloadTest[]): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: coverUsers(), test },
});
/** "draw a card for each staffed ship they command here" (#2857, Sherman's Planet): a "may" draw, one per staffed ship. */
export const drawPerStaffedShipHere = (): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'staffedShipsHere' }, test: [{ types: ['ship'] }] },
  may: true,
});
/** "Draw a card for each non-Hand Weapon equipment you command" (#2403): one per card the player commands that passes `test`. */
export const drawPerCommanded = (test: DownloadTest[]): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'commanded' }, test },
});
/**
 * "Draw a card for each different Temporal event you command (limit 4)." (#2697, Historical Monitor): one per title among
 * the cards the player commands that pass `test`, at most `limit`.
 */
export const drawPerDifferentCommanded = (test: DownloadTest[], limit: number): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'commanded' }, test, distinctTitles: true, limit },
});
/**
 * "Count the number of different affiliations among your personnel, then draw that many cards." (#2544, Common Cause):
 * one card for each different affiliation among the personnel the player commands.
 */
export const drawPerAffiliationCommanded = (): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perAffiliation', of: { kind: 'commanded' } },
});
/** "draws cards equal to the number of ships counted (limit 6)" (#2639, Rebuilding the Fleet): counted as the stage starts. */
export const drawPerDiscardCard = (test: DownloadTest[], limit?: number): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perSourceCard', source: { kind: 'discardPile' }, test, ...(limit === undefined ? {} : { limit }) },
});
/** "then draw an equal number of cards" (#2543): as many as the cards the stage's lead took. */
export const drawPerPick = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'perPick' } });
/** "Choose any number of cards in your hand and set them aside face down. Draw an equal number of cards" (#2569). */
export const drawForSetAside = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'setAsideFromHand' } });

export const drawSpec: InstructionSpec<DrawInstruction> = {
  // Every count the stage can read with no input of the player; `upTo`, `personnelCost` and `setAsideFromHand` wait
  // for the player's pick, so such a draw leads a stage of its own.
  follows: (i) =>
    i.count.kind === 'fixed' ||
    i.count.kind === 'ifPicked' ||
    i.count.kind === 'perMission' ||
    i.count.kind === 'perUser' ||
    i.count.kind === 'perAffiliation' ||
    i.count.kind === 'pickedCost' ||
    i.count.kind === 'perPick' ||
    i.count.kind === 'selectedCost' ||
    i.count.kind === 'perSourceCard' ||
    i.count.kind === 'recordedCost',
};
