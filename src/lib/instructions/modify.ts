// The data half of the instruction kind `modify` (#3229, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/modify.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a modify from there as before. `modifyChangesOf` stays in `effectSteps.ts`, as it reads a card
// test (`downloadTakes`).
//
// This file imports no value from `effectSteps.ts`, only types.

import type { CardSelector, CardSource, DownloadTest, YourShipOf } from '../effectSteps';
import type { AmountQuantity } from '../modifiers/model';
import type { InstructionSpec } from './index';

/**
 * Whose numbers a `modify` instruction changes (#2557): `costShip`, the ship the order's cost recorded (Preeminent Precision's
 * "that ship", the ship the stopped personnel is aboard); `commandedPersonnel`, each unstopped personnel the player
 * commands that passes `test` when the instruction runs (Face Off's "each of your [Vid] personnel"): "You cannot use the …
 * icons, or any other characteristic of any of your personnel … that are stopped" (Glossary › stopped, p. 20); `yourShip` (#2624),
 * the ship the player picks at the instruction among `YourShipOf`'s, none with no candidate (Full Throttle's "that ship");
 * `commandedShips` (#2624), each ship the player commands that passes `test` when the instruction runs (Hidden Resource's
 * "each of your [Baj] ships"); `eventSubject` (#2636), the personnel a trigger's use named (`CardSelector`), Delegated
 * Assignment's "that [DS9] personnel", the one its prevent is for.
 */
export type ModifyOf =
  | { kind: 'costShip' }
  | { kind: 'eventSubject' }
  // The ability's own card (#2865), Lursa Romulan Conspirator's "this personnel may gain …", with `gainsSkillOf`;
  // of a play (#2910), the played card, Koral Dour Smuggler's "he is attributes +2 until the end of this turn"; of a
  // trigger (#2949), its source card, Arridor "Great Sage"'s "make this personnel gain all of the revealed personnel's skills".
  | { kind: 'thisCard' }
  // The personnel present the trigger's use names (#2949, `presentSubject`), T'Les Syrrannite's "you may choose a
  // personnel present. That personnel gains Dissident until the end of this turn".
  | Extract<CardSelector, { kind: 'presentSubject' }>
  // The mission of the attempt in progress (#2954), with `requirementAttributes`: Chakotay Steadfast Commander's "reduce all
  // attribute requirements of that mission".
  | { kind: 'attemptedMission' }
  | { kind: 'commandedPersonnel'; test: DownloadTest[] }
  | YourShipOf
  | { kind: 'commandedShips'; test: DownloadTest[] }
  // The cards the download of the same stage took (#2698, A Royal Welcome's "That personnel is attributes +1 until the end
  // of this turn"), wherever it placed them; none with no download. The modify counterpart of `PlaceTo` `onPlacedShip`.
  | { kind: 'downloaded' }
  // "your total Strength" (#2655, Vision of Violence): the player's total of the combat in progress, not a card. Its
  // change is an addition to that total, kept on the table's `combatTotals` until the combat ends (`game/combat.ts`).
  // The "+N to your total" texts of the combat batches (#2652, #2653) are its other users.
  | { kind: 'combatTotal' };

/**
 * The verb modify of an order (#2557): a change of numbers to the cards of `of`, kept on the table's `turnTimed` until
 * `nextTurn` clears it. On this table that is both "until the end of this turn" (Preeminent Precision) and "until the
 * start of your next turn" (Face Off). Each change is keyed to its card, so a card that comes into play after the instruction
 * gets none. `text` is the card's words for the panel, "make that ship Range +2 until the end of this turn".
 */
export interface ModifyEffectInstruction {
  kind: 'modify';
  of: ModifyOf;
  changes: Partial<Record<AmountQuantity, number>>;
  /**
   * An amount read from the card the instruction before picked (#2689), the `modify` twin of the draw counts `pickedCost` and
   * `ifPicked`: each quantity of `on` changes by that card's printed cost when it passes `test`, else by 0. Warrior's
   * Resolve's "If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli]
   * ships". A change of 0 adds no `turnTimed` entry. Such an instruction runs with the instruction before it (`isAutomaticInstruction`).
   */
  byPickedCost?: { test: DownloadTest[]; on: AmountQuantity[] };
  /**
   * A gain of skills taken from a card the player picks (#2605, Torture's "Choose one of your captives. Each of your
   * Intelligence personnel gains that captive's skills"): one card of `source`, a personnel, whose printed skills, each
   * at its level, each target gains as a `TimedChange.skills`. With no card in the source the targets gain none. `text`
   * names the pick for the panel: "one of your captives".
   */
  gainsSkillsOf?: { source: CardSource; text: string };
  /**
   * A gain of one skill, the player's pick, on the trigger's own card (`thisCard`), until `until`. The skills offered:
   * - `eventSubject` (#2865): those the personnel the trigger's use named has on the table now, Lursa Romulan
   *   Conspirator's "this personnel may gain one of his or her skills until the end of that mission attempt";
   * - `presentSubject` (#2949): those the personnel present the use named has now, Hoshi Sato Damaged Linguist's "she
   *   may gain a skill from a non-Human present until the end of the mission attempt";
   * - `anySkill` (#2949): every skill of `SKILLS`, Kathryn Janeway Mostly Assimilated's "gain a skill of your choice".
   * - `itsMission` (#3073): those the requirements of the mission the card is at name (`skillsRequiredBy`), Brathaw
   *   First Mate's "gain a skill required by this mission until the end of this turn".
   * With no skill to pick it gains none.
   */
  gainsSkillOf?:
    { kind: 'eventSubject' } | Extract<CardSelector, { kind: 'presentSubject' }> | { kind: 'anySkill' } | { kind: 'itsMission' };
  /**
   * A gain of the printed skills, each at its level, of the card the reveal before it revealed (#2949), when that card
   * passes `test`: Arridor "Great Sage"'s "reveal the top card of your deck. If it is a personnel, make this personnel
   * gain all of the revealed personnel's skills". It runs with the reveal (`isAutomaticInstruction`); a card that fails the test
   * gives none.
   */
  gainsSkillsOfPicked?: DownloadTest[];
  /** The keywords each target gains (#2949), lowercased as `keywordsOf` reads them: T'Les Syrrannite's "gains Dissident". */
  gainsKeywords?: string[];
  /**
   * A change of each attribute requirement of the attempted mission (`attemptedMission`, #2954), `by` (negative: reduced)
   * for each of the player's completed missions of the mission type `perCompletedMission` ("p" or "s"), a `TimedChange`
   * with a `reduceAttributes` `requirement` keyed to the mission card, which `requirementAttributesReductionOf` reads.
   * Chakotay Steadfast Commander's "reduce all attribute requirements of that mission by 2 for each of your completed
   * space missions". A change of 0 adds no entry. It needs no input, so a take runs it at once.
   */
  requirementAttributes?: { by: number; perCompletedMission: 'p' | 's' };
  /**
   * Each quantity of the list changes by the printed span of the attempted mission (#2954), Wixiban Old Friend's "add the
   * span of that mission to his Cunning"; none with no attempt.
   */
  bySpanOfAttemptedMission?: AmountQuantity[];
  /**
   * A gain of one level of each skill the attempted mission's requirements name (#2954), over every branch, as the cards
   * in play change them: Wixiban Old Friend's "he gains one level of each skill in that mission's requirements".
   */
  gainsRequirementSkillsOfAttemptedMission?: true;
  /**
   * The change lasts until the end of the attempt (#2949), on `Attempt.timed`, which `endAttempt` clears: "until the end
   * of that mission attempt". `'dilemma'` (#2975): until the end of the faced dilemma, on `Attempt.timed` keyed to it
   * (`TimedChange.untilDilemma`), Rom Younger Brother's "make that personnel attributes +1 until the end of the
   * dilemma". Absent: until the end of the turn, on `turnTimed`.
   */
  until?: 'attempt' | 'dilemma';
  /**
   * A gain of a text for the time of the instruction (#2913), "he gains "This personnel and each [TOS] personnel present who has
   * a cost of 4 or more may be excluded from random selections" until the end of this turn" (James T. Kirk Experienced
   * Commander): each target's `TimedChange` has `mayExcludeFromRandomSelections`, which the attempt ability row that
   * quotes the gained text reads as its condition. It needs no number in `changes`.
   */
  grantsExclusionFromRandomSelections?: true;
  /** A "may" (#2902), the lead of its stage: Stadi Focused's "you may make your [Voy] ship Range +2", whose Skip changes none. */
  may?: true;
  /**
   * An amount read from a card the player picks (#2655, Vision of Violence's "add the Strength of a [Baj] personnel in
   * your discard pile to your total Strength"): one card of `source` that passes `test`, whose printed value of each
   * quantity of `changes` is added to that quantity. The pick is the instruction's input, so the instruction leads its stage. With no
   * such card it adds nothing: "you must perform as much as you can" (Glossary › actions › Effects, p. 15). The card
   * stays where it is. `text` names the pick for the panel: "a [Baj] personnel in your discard pile".
   */
  byPickedAttributeOf?: { source: CardSource; test: DownloadTest[]; text: string };
  /**
   * An amount read from the instruction's own card (#3067, I.K.S. Lukara's "add this ship's Weapons to your total Strength"):
   * its value of this quantity as the table reads it now, every change in effect, added to each quantity of `changes`.
   * A card no longer in play adds nothing. With `of` `combatTotal` only.
   */
  byOwnAttribute?: AmountQuantity;
  text: string;
}

/**
 * The changes of a `modify` instruction with `byPickedAttributeOf` (#2655): each quantity of its `changes` plus the printed
 * value of that quantity on `picked`, the card the player picked, none of them 0. No card adds nothing.
 */
export function pickedAttributeChangesOf(
  step: Pick<ModifyEffectInstruction, 'changes'>,
  picked: Partial<Record<AmountQuantity, unknown>> | null | undefined,
): Partial<Record<AmountQuantity, number>> {
  const changes = Object.entries(step.changes).map(([q, n]) => [q, (n ?? 0) + (picked ? Number(picked[q as AmountQuantity]) || 0 : 0)]);
  return Object.fromEntries(changes.filter(([, n]) => n !== 0));
}

/**
 * "add the Strength of a [Baj] personnel in your discard pile to your total Strength" (#2655): an addition to the total
 * of the combat in progress, the printed `quantity` of the card of `source` the player picks.
 */
export const addToCombatTotal = (
  quantity: AmountQuantity,
  by: NonNullable<ModifyEffectInstruction['byPickedAttributeOf']> | { own: AmountQuantity },
  text: string,
): ModifyEffectInstruction => ({
  kind: 'modify',
  of: { kind: 'combatTotal' },
  changes: { [quantity]: 0 },
  ...('own' in by ? { byOwnAttribute: by.own } : { byPickedAttributeOf: by }),
  text,
});

/** The data half of `modify`. */
export const modifySpec: InstructionSpec<ModifyEffectInstruction> = {
  follows: (step) =>
    // A modify of the picked card's cost (#2689) runs with the instruction that picked it; one of a ship the player picks
    // does not.
    (step.byPickedCost !== undefined && step.of.kind !== 'yourShip') ||
    step.of.kind === 'downloaded' ||
    // A gain of the skills of the card the reveal before it revealed (#2949) runs with the reveal.
    step.gainsSkillsOfPicked !== undefined,
};
