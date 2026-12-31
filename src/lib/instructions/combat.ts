// The data half of the instruction kind `combat` (#3226, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/combat.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a combat from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { ChooseOneInstruction, DownloadTest, Instruction } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The verb begin combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14), the effect of an order such as
 * "Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.". It runs
 * as the stages `stagesOf` gives it, each led by this instruction with its `stage`:
 * - the begin (no `stage`): the player picks a group, an away team or one ship's crew, at a mission that is not a
 *   headquarters mission ("You cannot begin combat at a headquarters mission.", p. 14), where at least `involving.count`
 *   of its unstopped personnel pass `involving.test`. "The combat involves all of your unstopped personnel there"
 *   (p. 13): every unstopped personnel of the group, fixed at the begin. The opponent's personnel are not on the table,
 *   so the player confirms they are there by going on;
 * - `result`: the opponent's total, typed or later supplied by a modelled opponent (#2242), through the one input
 *   `opponentTotal`. "The player with the higher total is the winner. If the totals are tied, there is no winner."
 *   (p. 14). The player's total is the Strength of the involved personnel, every change in effect;
 * - the stages of `ifWin`, only on a win. A part of "If you win, …" with nothing on the table to act on, such as Brutal
 *   Struggle's "randomly kill an opponent's personnel involved" (#2676), is `ifWinByHand`: on a win the result's record
 *   keeps it, and the log and the panel tell the player to do it by hand;
 * - the stages of `otherwise`, only on a loss or a tie (#2653), "If you win, … Otherwise, destroy this event.": "If the
 *   totals are tied, there is no winner." (Other Important Rules › Engagements, p. 14), so a tie runs them too;
 * - `end`: "When combat ends, all your personnel who were involved are stopped." (p. 14), on a win, a loss and a tie.
 *
 * With `engagement` it begins an engagement between ships instead (#2650, Other Important Rules › Engagements, p. 14),
 * on the same stages: "The engagement involves one of your ships (which must be staffed)", at a mission that is not a
 * headquarters mission, picked among those where `involving.test` passes the ship itself ("your [Kli] ship") or at
 * least `involving.count` of its unstopped personnel aboard ("your [Kli] Officer personnel": "You must have at least one
 * [Kli] personnel who has Treachery aboard a ship involved in the engagement."). The player's total is "the Weapons of
 * all your ships involved", the opponent's their Shields, and "When an engagement ends, all your ships and all your
 * personnel that were involved are stopped."
 */
export interface CombatInstruction {
  kind: 'combat';
  /**
   * The cards the text requires among those involved, "your Bajoran Resistance personnel", and how many. In an
   * engagement the test reads the ship and its unstopped personnel aboard.
   */
  involving: { testText: string; test: DownloadTest[]; count: number };
  /**
   * An engagement between ships (#2650), not a combat. `weapons`: the begun ship's change for the engagement only,
   * "That ship is Weapons +1", from the begin until the end. `costShip` (#2737, The Killers Are Here's "Kill your [TOS]
   * Assassin aboard your [TOS] ship to begin an engagement involving that ship"): only the ship the order's cost
   * recorded (`aboard`) may begin it. `placedShip` (#2738, Silent Strike's "place it at a non-headquarters mission … and
   * begin an engagement involving your personnel aboard that ship"): only the ship an earlier place of the same effect
   * put on a ship row (`yourShip`, its record's `shipId`); none with no ship placed.
   */
  engagement?: { weapons?: number; costShip?: true; placedShip?: true };
  /**
   * The begin's tie to the ability's own card (#3068): `atMission`, Metreon Cloud's "Begin an engagement at this
   * mission", only a group at the mission of the source mission card; `involved`, Limara'Son's "Begin combat involving
   * this personnel", only a group whose involved personnel hold the source.
   */
  source?: 'atMission' | 'involved';
  /** The instructions of "If you win, …". */
  ifWin: Exclude<Instruction, CombatInstruction | ChooseOneInstruction>[];
  /** The words of a part of "If you win, …" the player does by hand, "randomly kill an opponent's personnel involved". */
  ifWinByHand?: string;
  /** The words of a part of "Otherwise, …" the player does by hand, on a loss or a tie (#3070), "you lose the game". */
  otherwiseByHand?: string;
  /** The instructions of "Otherwise, …" after "If you win, …" (#2653): on a loss or a tie, never on a win. */
  otherwise?: Exclude<Instruction, CombatInstruction | ChooseOneInstruction>[];
  /**
   * The attribute each side totals (#2736): Strength when absent, or `'cost'`, Bar Brawl's "comparing total cost instead
   * of Strength", the printed cost of each personnel involved.
   */
  compare?: 'cost';
  /**
   * "When you are about to win, your opponent may prevent this combat and return each personnel involved to their
   * owners' hands." (#2736, Bar Brawl): `text` its words. When the player's total is higher, the result also asks whether
   * the opponent prevents it, a second input beside the opponent's total (`opponentPrevents`), so a modelled opponent
   * (#2242) can supply it later. A prevented combat has no winner and runs neither `ifWin` nor `otherwise`; each involved
   * personnel still in play returns to the hand, and the end has no one left to stop.
   */
  preventable?: { text: string };
  /** The stage the instruction leads, set by `stagesOf` only: none for the begin. */
  stage?: 'result' | 'end';
}

export const beginCombat = (
  testText: string,
  test: DownloadTest[],
  ifWin: CombatInstruction['ifWin'],
  opts: {
    count?: number;
    byHand?: string;
    otherwise?: CombatInstruction['otherwise'];
    otherwiseByHand?: string;
    compare?: CombatInstruction['compare'];
    preventable?: CombatInstruction['preventable'];
    source?: CombatInstruction['source'];
  } = {},
): CombatInstruction => ({
  kind: 'combat',
  involving: { testText, test, count: opts.count ?? 1 },
  ...(opts.source ? { source: opts.source } : {}),
  ifWin,
  ...(opts.byHand ? { ifWinByHand: opts.byHand } : {}),
  ...(opts.otherwise?.length ? { otherwise: opts.otherwise } : {}),
  ...(opts.otherwiseByHand ? { otherwiseByHand: opts.otherwiseByHand } : {}),
  ...(opts.compare ? { compare: opts.compare } : {}),
  ...(opts.preventable ? { preventable: opts.preventable } : {}),
});
export const beginEngagement = (
  testText: string,
  test: DownloadTest[],
  ifWin: CombatInstruction['ifWin'],
  opts: {
    weapons?: number;
    byHand?: string;
    otherwise?: CombatInstruction['otherwise'];
    costShip?: true;
    placedShip?: true;
    source?: CombatInstruction['source'];
  } = {},
): CombatInstruction => ({
  ...beginCombat(testText, test, ifWin, { byHand: opts.byHand, otherwise: opts.otherwise, source: opts.source }),
  engagement: {
    ...(opts.weapons ? { weapons: opts.weapons } : {}),
    ...(opts.costShip ? { costShip: true as const } : {}),
    ...(opts.placedShip ? { placedShip: true as const } : {}),
  },
});

export const combatSpec: InstructionSpec<CombatInstruction> = {
  // Each stage of a combat, its begin, its result and its end, leads a stage of its own.
  follows: () => false,
};
